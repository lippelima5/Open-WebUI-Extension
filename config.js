import { origem, pattern } from './origem.js';
const $ = (id) => document.getElementById(id);
const saved = await chrome.storage.local.get(['origin', 'polling']);
$('server').value = saved.origin || '';
$('forget').hidden = !saved.origin;
$('polling').checked = saved.polling !== false;
function status(message, failed = false) {
  $('error').hidden = !failed;
  $('result').hidden = failed;
  $(failed ? 'error' : 'result').textContent = message;
}

async function save(server) {
  const result = await chrome.runtime.sendMessage({
    type: 'configure',
    origin: server,
    polling: $('polling').checked
  });
  if (!result?.ok) throw Error(result?.error || 'Não foi possível guardar a configuração.');
}
$('server').oninput = () => {
  $('error').hidden = true;
  $('result').hidden = true;
};
document.querySelector('form').onsubmit = async (event) => {
  event.preventDefault();
  try {
    const url = origem($('server').value);
    $('connect').disabled = true;
    if (!(await chrome.permissions.request({ origins: [pattern(url)] })))
      throw Error('Autorize o acesso ao servidor para continuar.');
    await save(url);
    $('server').value = url;
    $('forget').hidden = false;
    // A aba oficial lida com a senha, MFA e redirecionamentos.
    const tab = await chrome.tabs.create({ url: url + '/' });
    await chrome.storage.session.set({ loginTab: tab.id });
    status('Endereço salvo. Conclua o login na aba do Open WebUI.');
  } catch (e) {
    status(e instanceof TypeError ? 'Verifique o endereço informado.' : e.message, true);
  } finally {
    $('connect').disabled = false;
  }
};
$('forget').onclick = async () => {
  try {
    await save('');
    $('server').value = '';
    $('forget').hidden = true;
    status('Servidor desconectado. A sessão no Open WebUI continua ativa.');
  } catch (e) {
    status(e.message, true);
  }
};
