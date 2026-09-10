let state,
  selectedBot = '',
  selectedChat = '',
  fetching = false;
const $ = (selector) => document.querySelector(selector);
const el = (tag, value, className) => {
  const node = document.createElement(tag);
  if (value !== undefined) node.textContent = value;
  if (className) node.className = className;
  return node;
};
const notify = (message, error = false) => {
  $('#notice').textContent = message;
  $('#notice').className = error ? 'error' : '';
};
async function api(path, input) {
  const response = await fetch(
    `/api/${path}`,
    input
      ? {
          method: 'POST',
          headers: { 'Content-Type': 'application/json', 'X-Workbench': '1' },
          body: JSON.stringify(input),
        }
      : {},
  );
  const data = await response.json();
  if (!response.ok) throw new Error(data.error);
  return data;
}
function button(label, action, className) {
  const b = el('button', label, className);
  b.type = 'button';
  b.onclick = async () => {
    b.disabled = true;
    try {
      await action();
      await refresh();
    } catch (error) {
      notify(error.message, true);
    } finally {
      b.disabled = false;
    }
  };
  return b;
}
function render() {
  if (!state.bots.some((b) => b.id === selectedBot)) selectedBot = state.bots[0]?.id || '';
  const chats = state.chats.filter((c) => c.botId === selectedBot);
  if (!chats.some((c) => c.id === selectedChat)) selectedChat = chats[0]?.id || '';
  $('#bots').replaceChildren(
    ...state.bots.map((b) =>
      button(
        `${b.name} · ${b.provider}`,
        () => {
          selectedBot = b.id;
          selectedChat = '';
          render();
        },
        b.id === selectedBot ? 'selected' : 'list-button',
      ),
    ),
  );
  $('#chats').replaceChildren(
    ...chats.map((c) =>
      button(
        c.title,
        () => {
          selectedChat = c.id;
          render();
        },
        c.id === selectedChat ? 'selected' : 'list-button',
      ),
    ),
  );
  const bot = state.bots.find((b) => b.id === selectedBot);
  $('#provider-label').textContent = bot
    ? `${bot.name} · ${bot.provider}${bot.provider === 'echo' ? ' · no model calls' : ''}`
    : 'Create your first bot';
  $('#chat-title').textContent =
    chats.find((c) => c.id === selectedChat)?.title || 'Start a conversation';
  $('#runtime').textContent =
    `${state.runtime.running}/${state.runtime.concurrency} execution slots`;
  const tasks = state.tasks.filter((t) => t.chatId === selectedChat);
  const openDetails = new Set(
    [...document.querySelectorAll('#tasks details[open]')].map((d) => d.dataset.taskId),
  );
  const scroll = window.scrollY;
  $('#tasks').replaceChildren(
    ...tasks.map((t) => {
      const card = el('article', undefined, 'task');
      const head = el('div', undefined, 'section-head');
      head.append(el('strong', t.prompt), el('span', t.status, `status ${t.status}`));
      card.append(head);
      card.append(
        el('p', `${new Date(t.createdAt).toLocaleString()} · depth ${t.depth} · ${t.id}`, 'hint'),
      );
      if (t.parentId) card.append(el('p', `Parent task: ${t.parentId}`, 'hint'));
      if (t.output) card.append(el('pre', t.output));
      if (t.error) card.append(el('p', t.error, 'error'));
      if (['queued', 'running'].includes(t.status))
        card.append(button('Cancel task and children', () => api('tasks/cancel', { id: t.id })));
      if (['interrupted', 'failed', 'cancelled'].includes(t.status))
        card.append(
          button('Retry as a new task', () => {
            if (
              confirm(
                'Inspect any side effects first. Retry creates a new execution and may repeat actions. Continue?',
              )
            )
              return api('tasks/retry', { id: t.id });
          }),
        );
      const details = el('details');
      details.dataset.taskId = t.id;
      details.open = openDetails.has(t.id);
      details.append(el('summary', 'Provider events and delegation'));
      details.append(
        el(
          'pre',
          t.providerEvents
            .map(
              (e) =>
                `${e.type}${e.taskId ? ` · task ${e.taskId}` : ''}${e.parentId ? ` · parent ${e.parentId}` : ''}`,
            )
            .join('\n') || 'No provider events. Echo is a local test backend.',
        ),
      );
      details.append(
        button('Use as parent for a delegated task', () => {
          $('#parent').value = t.id;
          $('#task-form textarea').focus();
        }),
      );
      card.append(details);
      return card;
    }),
  );
  const value = $('#parent').value;
  $('#parent').replaceChildren(
    new Option('No parent — independent task', ''),
    ...state.tasks
      .filter((t) => t.depth < 2)
      .map((t) => new Option(`${t.prompt.slice(0, 65)} · ${t.id.slice(0, 8)}`, t.id)),
  );
  $('#parent').value = value;
  $('#schedules').replaceChildren(
    ...state.schedules
      .filter((s) => s.chatId === selectedChat)
      .map((s) => {
        const row = el('div', undefined, 'schedule');
        row.append(
          el(
            'p',
            `${s.prompt} · next ${new Date(s.nextAt).toLocaleString()} · ${s.enabled ? 'enabled' : 'disabled'}`,
          ),
          button(s.enabled ? 'Disable' : 'Enable', () =>
            api('schedules/toggle', { id: s.id, enabled: !s.enabled }),
          ),
        );
        return row;
      }),
  );
  $('#events').replaceChildren(
    ...state.events
      .slice(-40)
      .reverse()
      .map((e) =>
        el('p', `${new Date(e.at).toLocaleTimeString()} · ${e.kind} · ${e.detail}`, 'hint'),
      ),
  );
  for (const form of [$('#task-form'), $('#schedule-form')])
    form.querySelector('button').disabled = !selectedChat;
  $('#chat-form button').disabled = !selectedBot;
  window.scrollTo(0, scroll);
}
async function refresh() {
  if (fetching) return;
  fetching = true;
  try {
    state = await api('state');
    render();
    notify('Connected · state persists on this machine');
  } catch (error) {
    notify(`Connection problem: ${error.message}`, true);
  } finally {
    fetching = false;
  }
}
for (const [id, path] of [
  ['bot-form', 'bots'],
  ['chat-form', 'chats'],
  ['task-form', 'tasks'],
  ['schedule-form', 'schedules'],
]) {
  $(`#${id}`).onsubmit = async (event) => {
    event.preventDefault();
    const form = event.target,
      submit = form.querySelector('button');
    submit.disabled = true;
    try {
      const input = Object.fromEntries(new FormData(form));
      if (path === 'chats') input.botId = selectedBot;
      if (['tasks', 'schedules'].includes(path)) input.chatId = selectedChat;
      const result = await api(path, input);
      if (path === 'bots') {
        selectedBot = result.id;
        selectedChat = '';
      }
      if (path === 'chats') selectedChat = result.id;
      form.reset();
      await refresh();
    } catch (error) {
      notify(error.message, true);
    } finally {
      submit.disabled = false;
    }
  };
}
refresh();
setInterval(() => {
  if (!document.hidden) refresh();
}, 1800);
