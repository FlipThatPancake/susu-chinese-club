import { spawn } from 'node:child_process';
import { randomUUID } from 'node:crypto';
import { accessSync, constants, statSync } from 'node:fs';
import net from 'node:net';
import { delimiter, dirname, isAbsolute, join } from 'node:path';
import { homedir } from 'node:os';

const agents = {
  claude: { label: 'Claude Code', program: 'claude' },
  codex: { label: 'Codex', program: 'codex' },
  antigravity: { label: 'Gemini Antigravity', program: 'agy' },
};
const terminal = new Set(['answered', 'failed', 'interrupted']);
const identifier = /^[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}$/i;
const maxPrompt = 96_000;
const childLimit = 2_000_000;

function programFor(name, env) {
  const folders = [
    ...(env.PATH || '').split(delimiter).filter(isAbsolute),
    join(homedir(), '.local/bin'), join(homedir(), '.npm-global/bin'), '/opt/homebrew/bin', '/usr/local/bin',
  ];
  for (const folder of folders) {
    const path = join(folder, process.platform === 'win32' ? name + '.exe' : name);
    try {
      accessSync(path, constants.X_OK);
      if (statSync(path).isFile()) return path;
    } catch {}
  }
  if (name === 'codex') {
    const bundled = '/Applications/ChatGPT.app/Contents/Resources/codex-cli/CodexCLI.app/Contents/MacOS/codex';
    try { accessSync(bundled, constants.X_OK); return bundled; } catch {}
  }
  return null;
}

function stdoutOf(program, args, prompt, { cwd, env, timeout }) {
  return new Promise((resolve, reject) => {
    const child = spawn(program, args, { cwd, env, stdio: ['pipe', 'pipe', 'ignore'] });
    let text = '';
    const timer = setTimeout(() => {
      child.kill();
      reject(new Error('The agent did not finish in time.'));
    }, timeout);
    child.stdout.setEncoding('utf8');
    child.stdout.on('data', chunk => {
      if (text.length + chunk.length > childLimit) {
        child.kill();
        reject(new Error('The agent returned too much output.'));
      } else text += chunk;
    });
    child.stdin.on('error', () => {});
    child.once('error', () => {
      clearTimeout(timer);
      reject(new Error('The agent program could not be started.'));
    });
    child.once('close', code => {
      clearTimeout(timer);
      if (code === 0) resolve(text);
      else reject(new Error('The agent program returned an error. Check its sign-in and availability.'));
    });
    child.stdin.end(prompt);
  });
}

function openClaude({ socket, token }, prompt) {
  return new Promise((resolve, reject) => {
    const connection = net.createConnection(socket);
    let answer = '', wrote = false;
    connection.setEncoding('utf8');
    connection.setTimeout(3000);
    connection.on('connect', () => connection.end(
      JSON.stringify({ type: 'auth', token }) + '\n' +
      JSON.stringify({ type: 'user', message: { role: 'user', content: prompt } }) + '\n',
      () => { wrote = true; },
    ));
    connection.on('data', chunk => { answer += chunk.slice(0, 4000 - answer.length); });
    connection.on('timeout', () => connection.destroy());
    connection.on('error', () => reject(new Error('The Claude Code mailbox did not accept the connection.')));
    connection.on('close', () => {
      if (!wrote || /error|unauthori|invalid|denied|reject|refus/i.test(answer)) {
        reject(new Error('The Claude Code mailbox did not accept the message.'));
      } else resolve();
    });
  });
}

const records = text => text.split(/\r?\n/).flatMap(line => {
  try { const value = JSON.parse(line); return value && typeof value === 'object' ? [value] : []; } catch { return []; }
});

function answerOf(agent, output) {
  const events = records(output);
  if (agent === 'codex') {
    if (events.some(event => event.type === 'turn.failed')) return '';
    return events.filter(event => event.type === 'item.completed' && event.item?.type === 'agent_message').at(-1)?.item.text || '';
  }
  const result = events.filter(event => event.type === 'result').at(-1) || events.at(-1);
  if (!result || result.is_error || (result.subtype?.startsWith('error'))) return '';
  const value = result.response || result.result?.response || result.result || result.text;
  return typeof value === 'string' ? value : '';
}

const quote = value => "'" + String(value).replaceAll("'", "'\\''") + "'";

function messageFor(page, thread, message, callback = '') {
  const recent = thread.msgs.slice(0, thread.msgs.indexOf(message)).slice(-8)
    .map(entry => ({ role: entry.who, text: entry.text.slice(0, 4000) }));
  const data = JSON.stringify({
    page, conversation: thread.n, target: thread.target, selector: thread.selector,
    context: message.context ?? thread.context, previousMessages: recent, message: message.text,
  }, null, 2);
  const instructions = callback
    ? 'This is a message explicitly sent by the user from the prototype browser. Reply to the same pin when you have an answer, using this local command with your response as its last argument:\n' + callback + " 'Your reply'"
    : 'Answer the user’s prototype review message. Work from the supplied context and return a concise text reply. This background route is for advice and explanations. Leave files and settings untouched.';
  return instructions + '\n\nTalkback message JSON:\n' + data;
}

function background(agent, program, prompt, options) {
  if (agent === 'claude') {
    return stdoutOf(program, ['--print', '--output-format', 'json', '--permission-mode', 'dontAsk',
      '--tools', '', '--strict-mcp-config', '--mcp-config', '{"mcpServers":{}}', '--setting-sources', ''], prompt, options);
  }
  if (agent === 'codex') {
    return stdoutOf(program, ['exec', '--json', '--ephemeral', '--ignore-user-config',
      '--sandbox', 'read-only', '--skip-git-repo-check', '-'], prompt, options);
  }
  return stdoutOf(program, ['--sandbox', '--mode', 'plan', '--disable-slash-commands',
    '--print-timeout', '160', '--output-format', 'stream-json', '-p', prompt], '', options);
}

export function createMailbox({ dir, cli, entries, save, env = process.env }) {
  const destinations = {};
  const owned = new Set();
  const active = new Map();
  const programs = Object.fromEntries(Object.entries(agents).map(([agent, data]) => [agent, programFor(data.program, env)]));
  const options = {
    cwd: dir, timeout: 180_000,
    env: {
      ...Object.fromEntries(Object.entries(env).filter(([key]) => !key.startsWith('CLAUDE_CODE_MESSAGING_') && key !== 'CLAUDECODE' && key !== 'CLAUDE_CODE_ENTRYPOINT')),
      PATH: [...new Set([...Object.values(programs).filter(Boolean).map(dirname), ...(env.PATH || '').split(delimiter)])].join(delimiter),
    },
  };

  function deliveries() {
    return entries().flatMap(([page, store]) => store.threads.flatMap(thread => thread.msgs
      .filter(message => message.delivery).map(message => ({ page, thread, message, job: message.delivery }))));
  }

  function recover() {
    for (const { job, page } of deliveries()) {
      if (['queued', 'working'].includes(job.state) && !owned.has(job.id)) {
        job.state = 'interrupted';
        job.detail = 'The helper restarted. Review this message before sending again.';
        save(page);
      }
    }
  }

  function status() {
    recover();
    return Object.entries(agents).map(([id, { label }]) => ({
      id, label, background: !!programs[id],
      mailbox: id === 'codex' ? !!(programs[id] && destinations.codex)
        : id === 'claude' && !!destinations.claude && isSocket(destinations.claude.socket),
    }));
  }

  function isSocket(path) {
    try { return isAbsolute(path) && statSync(path).isSocket(); } catch { return false; }
  }

  function connect(agent, target) {
    if (agent === 'codex' && identifier.test(target.thread || '') && programs.codex) {
      destinations.codex = target.thread;
    } else if (agent === 'claude' && typeof target.token === 'string' && target.token &&
               target.token.length <= 600 && isSocket(target.socket)) {
      destinations.claude = { socket: target.socket, token: target.token };
    } else throw new Error('Open the intended Codex or Claude Code chat and run Connect from that chat.');
    return { connected: agents[agent].label };
  }

  function answer(task, text) {
    const { job, message, thread, page } = task;
    const now = new Date().toISOString();
    job.state = 'answered';
    message.picked ||= now;
    thread.msgs.push({ who: 'agent', provider: agents[job.agent].label, text, at: now, inReplyTo: message.mid });
    save(page);
  }

  async function deliver(task, destination, prompt) {
    const { job, page, message } = task;
    job.state = 'working';
    save(page);
    try {
      if (job.mode === 'mailbox') {
        if (job.agent === 'claude') await openClaude(destination, prompt);
        else await stdoutOf(programs.codex, ['queue', '--thread', destination, '--message', prompt, '--resume'], '', { ...options, timeout: 20_000 });
        if (job.state === 'answered') return;
        job.state = 'sent';
        message.picked ||= new Date().toISOString();
        save(page);
      } else {
        const output = await background(job.agent, programs[job.agent], prompt, options);
        const reply = answerOf(job.agent, output).trim();
        if (!reply) throw new Error('The agent returned no reply. Check the agent program in your terminal.');
        answer(task, reply.slice(0, 24_000));
      }
    } catch (error) {
      if (job.state !== 'answered') {
        job.state = 'failed';
        job.detail = error.message;
        save(page);
      }
    } finally {
      active.delete(job.agent);
      owned.delete(job.id);
    }
  }

  function dispatch(page, thread, message, agent, mode) {
    recover();
    if (!Object.hasOwn(agents, agent) || !['background', 'mailbox'].includes(mode)) throw new Error('Choose an agent and a delivery route.');
    if (thread.resolved) throw new Error('Reopen the conversation before sending another message.');
    if (message.delivery && !terminal.has(message.delivery.state)) return { delivery: message.delivery };
    if (message.picked) throw new Error('This message already reached an agent. Write a follow-up to send again.');
    if (!status().find(entry => entry.id === agent)?.[mode]) throw new Error('That route is not connected. Select another route or connect the intended chat.');
    if (active.has(agent)) throw new Error('This agent is delivering another message. Try again after delivery finishes.');
    const job = { id: randomUUID(), agent, mode, state: 'queued' };
    const callback = mode === 'mailbox' ? [process.execPath, cli, 'mailbox-reply', '--dir=' + dir, job.id].map(quote).join(' ') : '';
    const prompt = messageFor(page, thread, message, callback);
    if (Buffer.byteLength(prompt) > maxPrompt) throw new Error('This message and its context are too large to send.');
    message.delivery = job;
    owned.add(job.id);
    active.set(agent, job.id);
    save(page);
    void deliver({ job, page, thread, message }, destinations[agent], prompt);
    return { delivery: job };
  }

  function reply(id, text) {
    const task = deliveries().find(entry => entry.job.id === id);
    if (!task || task.job.mode !== 'mailbox') throw new Error('That mailbox message was not found.');
    if (task.job.state === 'answered') return { ok: true, duplicate: true };
    if (!['working', 'sent'].includes(task.job.state)) throw new Error('That mailbox delivery is no longer active.');
    if (typeof text !== 'string' || !text.trim() || text.length > 24_000) throw new Error('Enter a reply of up to 24,000 characters.');
    answer(task, text.trim());
    return { ok: true };
  }

  return { connect, status, dispatch, reply, recover };
}
