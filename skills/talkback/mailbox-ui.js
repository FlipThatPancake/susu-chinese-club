/* Optional local agent mailbox. Transport and the pin store are supplied by Talkback. */
function installTalkbackMailbox({ request, context, live, liveLink }) {
  const mount = document.querySelector('[data-talkback-chat]');
  const trigger = document.createElement('button');
  trigger.type = 'button';
  trigger.textContent = 'Chat ';
  const keyHint = document.createElement('kbd');
  keyHint.textContent = 'T';
  keyHint.setAttribute('aria-hidden', 'true');
  trigger.append(keyHint);
  trigger.setAttribute('aria-keyshortcuts', 'T');
  trigger.setAttribute('aria-controls', 'talkback-agent-chat');
  trigger.setAttribute('aria-expanded', 'false');
  if (mount) mount.append(trigger);
  else {
    Object.assign(trigger.style, { position: 'fixed', left: '12px', bottom: '12px', zIndex: 2147483645 });
    document.body.append(trigger);
  }

  const host = document.createElement('div');
  host.id = 'talkback-agent-chat';
  host.hidden = true;
  document.body.append(host);
  const page = document.documentElement;
  const navigationKeys = new Set(['Tab', 'Enter', ' ', 'ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'Home', 'End', 'PageUp', 'PageDown']);
  function setFocusInput(input) {
    page.dataset.talkbackFocus = input;
    host.dataset.focusInput = input;
  }
  setFocusInput('pointer');
  window.addEventListener('pointerdown', () => setFocusInput('pointer'), true);
  window.addEventListener('keydown', event => {
    if (navigationKeys.has(event.key) && !event.isComposing && !event.ctrlKey && !event.altKey && !event.metaKey) {
      setFocusInput('keyboard');
    }
  }, true);
  const root = host.attachShadow({ mode: 'open' });
  root.innerHTML = `<style>
    :host{position:fixed;z-index:2147483646;left:12px;top:62px;bottom:12px;width:min(300px,calc(100vw - 24px));
      font:13px/1.45 -apple-system,BlinkMacSystemFont,"Segoe UI",sans-serif;color:var(--ink,#252526)}
    :host([hidden]),[hidden]{display:none!important}
    *{box-sizing:border-box}
    .chat{height:100%;display:grid;grid-template-rows:auto auto auto minmax(0,1fr) auto;gap:9px;padding:12px;
      border:1px solid var(--border,#ddd);border-radius:12px;background:var(--surface,#fff);box-shadow:0 4px 20px #291e1118}
    header,.row,.message-head{display:flex;gap:6px;align-items:center;justify-content:space-between}
    h2,p{margin:0}
    h2{font-size:16px}
    label{display:grid;gap:3px;font-size:11px;font-weight:650;min-width:0}
    .route{display:grid;gap:5px}
    .route .row{display:grid;grid-template-columns:minmax(0,1fr) minmax(0,1fr)}
    button,select,textarea{font:inherit;color:inherit;background:var(--surface,#fff);border:1px solid var(--border,#ddd);border-radius:6px}
    button{cursor:pointer;font-weight:650;padding:4px 7px}
    button:disabled{cursor:default;opacity:.6}
    button:focus-visible,select:focus-visible,textarea:focus-visible{outline:2px solid var(--focus,#4160d6);outline-offset:1px}
    :host([data-focus-input=pointer]) :focus-visible{outline:none}
    select{width:100%;min-height:28px}
    .threads{padding-top:6px;border-top:1px solid var(--border,#ddd)}
    .messages{min-height:0;overflow:auto;overscroll-behavior:contain;display:grid;align-content:start;gap:7px}
    .message{padding:7px;border:1px solid var(--border,#ddd);border-radius:7px}
    .message.agent{background:var(--subtle,#f3f4f6)}
    .message p{white-space:pre-wrap;overflow-wrap:anywhere}
    .message-head{align-items:baseline;margin-bottom:3px;flex-wrap:wrap}
    .small{font-size:11px;color:var(--muted,#605f61)}
    .message button{margin-top:5px}
    textarea{width:100%;min-height:50px;padding:5px;resize:vertical}
    form{display:grid;gap:4px}
    form button{justify-self:end}
    #error:empty,#info:empty{display:none}
  </style>
  <section class="chat" aria-label="Chat">
    <header><h2>Chat</h2><button id="close" type="button">Close</button></header>
    <div class="route">
      <div class="row">
        <label>Agent <select id="agent"><option value="claude">Claude Code</option><option value="codex">Codex</option><option value="antigravity">Gemini Antigravity</option></select></label>
        <label>Delivery <select id="mode"><option value="background">Start on demand</option><option value="mailbox">Open chat mailbox</option></select></label>
      </div>
      <p id="info" class="small"></p>
      <button id="connect" type="button" hidden>Copy connect command</button>
      <button id="copy-link" type="button" hidden>Copy live link</button>
      <label class="row"><span>Enable T shortcut</span><input id="shortcut" type="checkbox" checked></label>
    </div>
    <div class="threads row"><label>Conversation <select id="thread"></select></label><button id="new" type="button">New</button></div>
    <div id="messages" class="messages" aria-live="polite"></div>
    <form id="compose">
      <p id="error" class="small" role="status"></p>
      <label>Message <textarea id="draft" maxlength="12000" rows="2"></textarea></label>
      <button id="submit" type="submit">Save message</button>
    </form>
  </section>`;

  const q = id => root.getElementById(id);
  const error = text => { q('error').textContent = text; };
  let current = null;
  let selected = '';
  let writingNew = false;
  let signature = '';
  let busy = false;
  let modePicked = false;
  q('agent').value = 'codex';
  const states = {
    queued:'Queued', working:'Delivering…', sent:'Waiting for reply', answered:'Answered',
    failed:'Couldn’t send', interrupted:'Interrupted',
  };

  function toggle(show) {
    const restoreFocus = !show && !!root.activeElement;
    host.hidden = !show;
    trigger.setAttribute('aria-expanded', String(show));
    document.dispatchEvent(new CustomEvent('talkback:chat-layout', { detail: { open: show } }));
    if (show) {
      draw();
      if (page.dataset.talkbackFocus === 'keyboard') q('close').focus({ preventScroll:true });
    } else if (restoreFocus) trigger.focus({ preventScroll:true });
  }

  function open(id) {
    if (id) {
      selected = id;
      writingNew = false;
    }
    toggle(true);
  }

  function update(state) {
    current = state;
    if (!modePicked) q('mode').value = route().agent?.mailbox ? 'mailbox' : 'background';
    if (!host.hidden) draw();
  }

  function route() {
    const id = q('agent').value;
    return { id, mode: q('mode').value, agent: current?.agents?.find(item => item.id === id) };
  }

  const newId = () => crypto.randomUUID();

  function draw() {
    const agents = current?.agents;
    const threads = current?.threads || [];
    q('mode').options[1].disabled = q('agent').value === 'antigravity';
    if (q('mode').options[1].disabled && q('mode').value === 'mailbox') q('mode').value = 'background';
    const { agent, mode } = route();
    q('info').textContent = !live()
      ? 'This copy is offline. Open the link printed by the Talkback helper to connect.'
      : !agents ? 'Start the local Talkback helper with --mailbox to connect agents.'
      : mode === 'mailbox' ? (agent.mailbox ? 'Connected to an open chat.' : 'Run the connect command from the chat you want to pair.')
      : agent.background ? 'Starts the installed agent when you send a message. It uses your existing sign-in.'
      : 'The agent command is missing on this computer.';
    q('connect').hidden = !agents || mode !== 'mailbox' || agent.mailbox;
    q('copy-link').hidden = !agents;
    q('draft').disabled = q('submit').disabled = !agents || busy;
    q('submit').textContent = agent?.[mode] ? 'Send' : 'Save message';
    q('new').disabled = !agents;
    if (!writingNew && !threads.some(thread => thread.id === selected)) selected = threads.at(-1)?.id || '';
    const thread = threads.find(item => item.id === selected);
    const next = JSON.stringify([threads, selected, agent, mode, busy]);
    if (next === signature) return;
    signature = next;

    const threadPicker = q('thread');
    threadPicker.replaceChildren(new Option('New conversation', ''),
      ...threads.map(item => new Option('#' + item.n + ' ' + (item.target?.name || item.target?.text || 'Message').slice(0, 55), item.id)));
    threadPicker.value = selected;
    const view = q('messages');
    const scroll = view.scrollTop;
    const tail = view.scrollHeight - scroll <= view.clientHeight + 16;
    view.replaceChildren();
    if (!thread) {
      const empty = document.createElement('p');
      empty.className = 'small';
      empty.textContent = 'Pin a note with Talkback or write a message below.';
      view.append(empty);
    }
    for (const message of thread?.msgs || []) {
      const row = document.createElement('article');
      row.className = 'message ' + message.who;
      const head = document.createElement('div');
      head.className = 'message-head';
      const name = document.createElement('strong');
      name.textContent = message.who === 'user' ? 'You' : message.provider || 'Agent';
      const status = document.createElement('span');
      status.className = 'small';
      status.textContent = states[message.delivery?.state] || (message.who === 'user' && !message.picked ? 'Saved' : '');
      head.append(name, status);
      const paragraph = document.createElement('p');
      paragraph.textContent = message.text;
      row.append(head, paragraph);
      if (message.delivery?.detail) {
        const detail = document.createElement('p');
        detail.className = 'small';
        detail.textContent = message.delivery.detail;
        row.append(detail);
      }
      if (message.who === 'user' && !message.picked && (!message.delivery || ['failed','interrupted'].includes(message.delivery.state))) {
        const send = document.createElement('button');
        send.type = 'button';
        send.textContent = message.delivery ? 'Retry' : 'Send to agent';
        send.disabled = busy || !agent?.[mode] || thread.resolved;
        send.onclick = () => dispatch(thread.id, message.mid);
        row.append(send);
      }
      view.append(row);
    }
    view.scrollTop = tail ? view.scrollHeight : scroll;
  }

  async function refresh() {
    update(await request('state'));
  }

  async function deliver(id, mid) {
    const { id: agent, mode } = route();
    await request('mailbox', { id, mid, agent, mode });
  }

  async function dispatch(id, mid) {
    if (busy) return;
    busy = true;
    error('');
    draw();
    try { await deliver(id, mid); await refresh(); }
    catch (err) { error(err.message); }
    finally { busy = false; draw(); }
  }

  q('compose').addEventListener('submit', async event => {
    event.preventDefault();
    const text = q('draft').value.trim();
    if (!text || busy) return;
    busy = true;
    error('');
    draw();
    const id = selected || newId();
    const mid = newId();
    const snapshot = context();
    const existing = current?.threads.find(thread => thread.id === id);
    const thread = existing || { id, target: { type: 'page', name: 'Page conversation' }, context: snapshot };
    try {
      update(await request('send', { thread, mid, text, context: snapshot, hold: true }));
      selected = id;
      writingNew = false;
      q('draft').value = '';
      const { agent, mode } = route();
      if (agent?.[mode]) { await deliver(id, mid); await refresh(); }
    } catch (err) { error(err.message); }
    finally { busy = false; draw(); q('draft').focus(); }
  });

  q('new').onclick = () => {
    writingNew = true;
    selected = '';
    draw();
    q('draft').focus();
  };
  q('thread').onchange = () => {
    selected = q('thread').value;
    writingNew = !selected;
    draw();
  };
  q('agent').onchange = () => {
    modePicked = false;
    q('mode').value = route().agent?.mailbox ? 'mailbox' : 'background';
    draw();
  };
  q('mode').onchange = () => { modePicked = true; draw(); };
  q('connect').onclick = async () => {
    const quote = value => "'" + value.replaceAll("'", "'\\''") + "'";
    const command = 'node ' + quote(current.cli) + ' connect ' + route().id + ' ' + quote('--dir=' + current.folder);
    try { await navigator.clipboard.writeText(command); error('Connect command copied.'); }
    catch { error(command); }
  };
  q('copy-link').onclick = async () => {
    const link = liveLink();
    if (!link) return;
    try { await navigator.clipboard.writeText(link); error('Live link copied.'); }
    catch { error(link); }
  };
  q('close').onclick = () => toggle(false);
  trigger.onclick = () => toggle(host.hidden);
  q('shortcut').onchange = () => {
    keyHint.hidden = !q('shortcut').checked;
    if (q('shortcut').checked) trigger.setAttribute('aria-keyshortcuts', 'T');
    else trigger.removeAttribute('aria-keyshortcuts');
  };
  document.addEventListener('keydown', event => {
    if (!q('shortcut').checked || event.key.toLowerCase() !== 't' || event.defaultPrevented ||
        event.altKey || event.ctrlKey || event.metaKey || event.shiftKey || event.repeat || event.isComposing ||
        !window.getSelection()?.isCollapsed || document.querySelector('dialog[open]')) return;
    if (event.composedPath().some(node => node instanceof HTMLElement &&
        (node.isContentEditable || node.matches('input,textarea,select,[role=textbox],[role=combobox]')))) return;
    event.preventDefault();
    toggle(host.hidden);
  });
  root.addEventListener('keydown', event => {
    if (event.key === 'Escape') { event.stopPropagation(); toggle(false); }
  });
  draw();
  const owns = event => event.composedPath().includes(host) || event.composedPath().includes(trigger);
  return { open, update, owns };
}
