import { origem, pattern } from './origem.js';

const ids = ['owui-adapter', 'owui-transport'];
async function register(origin, polling) {
  const installed = await chrome.scripting.getRegisteredContentScripts({ ids });
  const scripts = origin
    ? [
        { id: ids[0], js: ['ponte.js'], world: 'ISOLATED' },
        ...(polling ? [{ id: ids[1], js: ['transporte.js'], world: 'MAIN' }] : [])
      ].map((script) => ({
        ...script,
        matches: [pattern(origin)],
        allFrames: true,
        runAt: 'document_start',
        persistAcrossSessions: true
      }))
    : [];
  if (installed.length)
    await chrome.scripting.unregisterContentScripts({ ids: installed.map((s) => s.id) });
  if (scripts.length) await chrome.scripting.registerContentScripts(scripts);
}

async function configure(value, polling) {
  const origin = value ? origem(value) : '';
  const old = await chrome.storage.local.get(['origin', 'polling']);
  if (origin && !(await chrome.permissions.contains({ origins: [pattern(origin)] })))
    throw Error('Autorize o acesso ao seu servidor para continuar.');
  try {
    await register(origin, polling);
  } catch (err) {
    await register(old.origin, old.polling);
    throw err;
  }
  current.clear();
  await chrome.storage.session.clear();
  await chrome.storage.local.set({ origin, polling, revision: crypto.randomUUID() });
  if (old.origin && (!origin || pattern(origin) !== pattern(old.origin)))
    await chrome.permissions.remove({ origins: [pattern(old.origin)] });
}

chrome.runtime.onInstalled.addListener(async ({ reason }) => {
  if (reason === 'install') await chrome.runtime.openOptionsPage();
  else {
    const { origin, polling } = await chrome.storage.local.get(['origin', 'polling']);
    if (origin && (await chrome.permissions.contains({ origins: [pattern(origin)] })))
      await register(origin, polling);
  }
});

// Cada aba tem um painel nativo independente. A ativação de uma aba nunca lê o site.
const panelPath = (id) => 'painel.html?tab=' + id;
const current = new Map();
async function launch(tab, open = true) {
  if (!tab?.id) return;
  const id = crypto.randomUUID();
  current.set(tab.id, id);
  if (open) {
    // open() deve ser chamado ainda durante o gesto do usuário.
    await Promise.all([
      chrome.sidePanel.setOptions({ tabId: tab.id, path: panelPath(tab.id), enabled: true }),
      chrome.sidePanel.open({ tabId: tab.id })
    ]);
  }
  const { origin, revision } = await chrome.storage.local.get(['origin', 'revision']);
  if (!origin || !(await chrome.permissions.contains({ origins: [pattern(origin)] }))) return;
  if (current.get(tab.id) !== id) return;
  // Apenas o sinal de abertura atravessa o armazenamento de sessão.
  const request = { id, tabId: tab.id, revision, at: Date.now() };
  await chrome.storage.session.set({ ['panel:' + tab.id]: request });
}
chrome.action.onClicked.addListener((tab) =>
  launch(tab).catch((err) => console.warn('Painel indisponível', err.message))
);
chrome.tabs.onUpdated.addListener((id, change) => {
  if ((change.url || change.status === 'loading') && current.delete(id))
    chrome.storage.session.remove('panel:' + id);
});
chrome.tabs.onRemoved.addListener((id) => {
  current.delete(id);
  chrome.storage.session.remove(['panel:' + id, 'chat:' + id]);
});
chrome.runtime.onMessage.addListener((msg, sender, reply) => {
  if (sender.id !== chrome.runtime.id) return;
  let task;
  if (sender.url === chrome.runtime.getURL('config.html') && msg?.type === 'configure') {
    task = configure(msg.origin, !!msg.polling);
  } else if (
    msg?.type === 'refresh' &&
    Number.isInteger(msg.tabId) &&
    sender.url === chrome.runtime.getURL(panelPath(msg.tabId))
  ) {
    task = chrome.tabs.get(msg.tabId).then((tab) => tab.active && launch(tab, false));
  } else return;
  task.then(
    () => reply({ ok: true }),
    (err) => reply({ error: err.message })
  );
  return true;
});
