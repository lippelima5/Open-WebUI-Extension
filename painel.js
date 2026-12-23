import { pattern } from './origem.js';
import { extrair } from './captura.js';
import { setupPreview, render, clearPreview, excerpt, imageMessage } from './previa.js';
const $ = (id) => document.getElementById(id);
const tabId = Number(new URL(location.href).searchParams.get('tab'));
const key = 'panel:' + tabId,
  savedKey = 'chat:' + tabId;
let config,
  frame,
  capture,
  ticket,
  doc,
  timeout,
  expires,
  chatPath = '/',
  identified = false;
let currentId,
  reading,
  receiving = false,
  loginTab,
  restarting = false;
const settings = () => chrome.runtime.openOptionsPage();
$('settings').onclick = settings;
$('open').onclick = () =>
  config.origin ? chrome.tabs.create({ url: config.origin + chatPath }) : settings();
$('new').onclick = () =>
  config.origin ? chrome.runtime.sendMessage({ type: 'refresh', tabId }) : settings();
$('close').onclick = () => $('preview').close();
setupPreview(
  () => capture,
  () => config.origin,
  (id) => {
    if (!identified || !doc || !frame || restarting) return false;
    frame.contentWindow.postMessage({ owui: 'attachImage', ticket, id }, config.origin);
    return true;
  }
);
function notice(text = '') {
  $('notice').textContent = text;
  $('notice').hidden = !text;
}
function reset() {
  reading = null;
  $('preview').close();
  clearPreview();
  $('title').textContent = '';
  $('strip').hidden = true;
  clearTimeout(expires);
  capture = null;
  receiving = false;
}
function remove(message = '') {
  reset();
  notice(message);
  sync();
}
$('remove').onclick = $('detach').onclick = () => remove('Conteúdo removido da mensagem.');
$('refresh').onclick = () => update();
$('whole').onclick = () => {
  $('preview').close();
  update(true);
};
const changed = 'A página mudou. Clique no ícone da extensão para compartilhar de novo.';
async function update(whole = false) {
  const id = crypto.randomUUID();
  reading = id;
  try {
    const tab = await chrome.tabs.get(tabId);
    if (reading !== id) return;
    if (!tab.active || !/^https?:\/\//.test(tab.url)) throw Error();
    const [updated] = await chrome.scripting.executeScript({
      target: { tabId: tab.id },
      func: extrair,
      args: [whole]
    });
    const live = await chrome.tabs.get(tabId);
    if (reading !== id) return;
    if (!live.active || live.url !== tab.url) return remove(changed);
    if (!updated?.result?.text) return remove(updated?.result?.error || 'Não foi possível atualizar.');
    show({ ...updated.result, id, tabId, documentId: updated.documentId });
  } catch {
    if (reading === id)
      remove('Conteúdo indisponível. Use o ícone da extensão em uma página HTTP ou HTTPS.');
  }
}
function show(data) {
  reset();
  capture = data;
  $('strip').hidden = false;
  $('title').textContent = (data.selection ? 'Trecho · ' : 'Página · ') + data.title;
  render(data, config.origin);
  notice('');
  expires = setTimeout(
    () => remove('A captura expirou. Clique no ícone para ler a página novamente.'),
    15 * 60 * 1000
  );
  sync();
}
function cover(title, detail = '', label = '', action = null, retry = false) {
  $('heading').textContent = title;
  $('details').textContent = detail;
  $('go').hidden = !label;
  $('go').textContent = label;
  $('go').onclick = action;
  $('retry').hidden = !retry;
  $('cover').classList.toggle('busy', !label);
  $('cover').hidden = false;
}
function sync() {
  if (!doc || !frame || restarting) return;
  frame.contentWindow.postMessage(
    { owui: 'sync', ticket, kind: capture?.selection ? 'selection' : capture?.kind || '' },
    config.origin
  );
}
async function login() {
  const tab = await chrome.tabs.create({ url: config.origin + '/' });
  loginTab = tab.id;
  await chrome.storage.session.set({ loginTab });
}
function bind() {
  frame?.contentWindow.postMessage({ owui: 'bind', ticket }, config.origin);
}
function mount(path = '/') {
  restarting = false;
  clearTimeout(timeout);
  frame?.remove();
  doc = null;
  identified = false;
  chatPath = '/';
  ticket = crypto.randomUUID();
  cover('Abrindo o Open WebUI…', new URL(config.origin).host);
  frame = document.createElement('iframe');
  frame.name = (config.polling ? 'owui-poll-' : 'owui-web-') + config.origin;
  frame.title = 'Chat do Open WebUI';
  frame.allow = "microphone 'src'; camera 'src'; fullscreen 'src'; clipboard-write 'src'";
  frame.referrerPolicy = 'no-referrer';
  frame.src = config.origin + path;
  frame.onload = bind;
  $('stage').prepend(frame);
  timeout = setTimeout(() => {
    if (identified) return;
    cover(
      'Painel indisponível',
      'Verifique o endereço, a sessão e as permissões de exibição do servidor.',
      'Abrir no navegador',
      login,
      true
    );
  }, 14000);
}
$('retry').onclick = () => mount();

// Aproveitar a tela já carregada depois de uma conversa salva. Qualquer dúvida
// sobre o estado do editor volta ao caminho de inicialização completa.
function freshChat() {
  if (!identified || !doc || !frame || chatPath === '/' || restarting) return mount();
  restarting = true;
  identified = false;
  cover('Novo chat…');
  frame.contentWindow.postMessage({ owui: 'fresh', ticket, id: currentId }, config.origin);
  clearTimeout(timeout);
  timeout = setTimeout(() => mount(), 850);
}

chrome.runtime.onMessage.addListener((msg, sender, reply) => {
  if (
    !ticket ||
    msg?.ticket !== ticket ||
    !config?.origin ||
    sender.id !== chrome.runtime.id ||
    sender.origin !== config.origin ||
    !msg.instance
  )
    return;
  if (msg.type === 'hello') {
    if (doc && doc !== msg.instance && (capture || reading))
      remove('O WebUI recarregou. Compartilhe a página novamente.');
    doc = msg.instance;
    reply(true);
    sync();
    return;
  }
  if (doc !== msg.instance) return;
  if (restarting) {
    if (msg.type === 'fresh' && msg.id === currentId) {
      clearTimeout(timeout);
      restarting = false;
      if (!msg.ok) mount();
      else {
        identified = true;
        chatPath = '/';
        $('cover').hidden = true;
        sync();
      }
    }
    reply(true);
    return;
  }
  if (msg.type === 'state') {
    document.body.classList.toggle('light', !msg.dark);
    if (msg.auth) {
      clearTimeout(timeout);
      if (identified) remove();
      identified = false;
      cover(
        'Entre no Open WebUI',
        'Use sua conta de ' + new URL(config.origin).host + '. Depois de entrar, volte ao painel.',
        'Abrir login',
        login,
        true
      );
    } else if (msg.ready) {
      clearTimeout(timeout);
      identified = true;
      $('cover').hidden = true;
      chatPath = /^\/c\/[a-z0-9_-]+$/i.test(msg.path) ? msg.path : '/';
      if (chatPath !== '/')
        chrome.storage.session.set({ [savedKey]: { revision: config.revision, path: chatPath } });
      else if (msg.fresh) chrome.storage.session.remove(savedKey);
      if (!msg.fresh && (capture || reading)) remove();
    }
    reply(true);
  } else if (msg.type?.startsWith('image') && identified && capture) {
    imageMessage(msg, reply);
  } else if (msg.type === 'take' && identified && capture && !reading && !receiving) {
    receiving = true;
    const text = excerpt(capture);
    reply({
      id: capture.id,
      text,
      url: capture.url,
      title: capture.title,
      host: capture.host,
      selection: capture.selection,
      cut: capture.cut || text !== capture.text
    });
  } else if (msg.type === 'used' && receiving && capture && capture.id === msg.id) {
    remove();
    reply(true);
  } else if (msg.type === 'failed') {
    receiving = false;
    notice('Não foi possível incluir a página. Revise a mensagem e tente novamente.');
    reply(true);
  } else if (msg.type === 'clear') {
    remove();
    reply(true);
  }
});

function receive(data) {
  if (!config?.origin || !data || data.tabId !== tabId || data.id === currentId) return;
  chrome.storage.session.remove(key);
  if (data.revision !== config.revision || Date.now() - data.at > 30000) return;
  currentId = data.id;
  chrome.storage.session.remove(savedKey);
  reset();
  notice();
  freshChat();
  update();
}
async function init() {
  const saved = await chrome.storage.local.get(['origin', 'revision', 'polling']);
  config = saved;
  $('host').textContent = saved.origin ? new URL(saved.origin).host : '';
  if (!saved.origin || !(await chrome.permissions.contains({ origins: [pattern(saved.origin)] }))) {
    return cover(
      'Conectar ao Open WebUI',
      'Informe o endereço do servidor.',
      'Configurar servidor',
      settings
    );
  }
  const session = await chrome.storage.session.get([key, savedKey, 'loginTab']);
  loginTab = session.loginTab;
  receive(session[key]);
  const previous = session[savedKey];
  if (!frame)
    mount(
      previous?.revision === saved.revision && /^\/c\/[a-z0-9_-]+$/i.test(previous.path)
        ? previous.path
        : '/'
    );
}
chrome.storage.onChanged.addListener((changes, area) => {
  if (area === 'local' && changes.revision) location.reload();
  if (area === 'session' && changes[key]?.newValue) receive(changes[key].newValue);
  if (area === 'session' && changes.loginTab) loginTab = changes.loginTab.newValue;
});
chrome.permissions.onRemoved.addListener(({ origins }) => {
  if (config?.origin && origins?.includes(pattern(config.origin))) location.reload();
});
chrome.tabs.onActivated.addListener(({ tabId: active }) => {
  if (tabId === active && !identified && loginTab && doc && frame && !restarting) mount();
});
chrome.tabs.onUpdated.addListener((id, change) => {
  if (tabId === id && (capture || reading) && (change.url || change.status === 'loading'))
    remove(changed);
});
await init();
