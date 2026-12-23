// O mesmo recorte é usado na prévia e no envio ao editor.
const $ = (id) => document.getElementById(id);
const budget = 32000;
const number = (n) => n.toLocaleString('pt-BR');
let expanded = false,
  imageRequest,
  timer;
export function excerpt({ text }) {
  if (expanded || text.length <= budget) return text;
  // Distribuir o excedente entre dois cortes, sem repetir trechos próximos do limite.
  const middleStart = 15800 + Math.floor((text.length - 31400) / 2);
  const gap = '\n\n[… trecho omitido …]\n\n';
  return (
    text.slice(0, 15800) + gap + text.slice(middleStart, middleStart + 7800) + gap + text.slice(-7800)
  );
}
export function render(capture, origin) {
  const text = excerpt(capture);
  const partial = capture.cut || text !== capture.text;
  const shortcut = navigator.platform.startsWith('Mac') ? '⌘ + Enter' : 'Ctrl + Enter';
  $('meta').textContent =
    (partial ? 'Revisar texto parcial' : 'Revisar') + ' · ' + shortcut + ' para enviar';
  if (!$('preview').open) return;
  $('name').textContent = capture.title;
  $('whole').hidden = !capture.selection;
  $('source').textContent = capture.url;
  $('summary').textContent = [
    number(text.length) + ' caracteres',
    text === capture.text &&
      capture.images &&
      (capture.images === 1 ? '1 imagem' : capture.images + ' imagens'),
    text === capture.text &&
      capture.links &&
      (capture.links === 1 ? '1 link' : capture.links + ' links'),
    text === capture.text &&
      capture.tables &&
      (capture.tables === 1 ? '1 tabela' : capture.tables + ' tabelas')
  ]
    .filter(Boolean)
    .join(' · ');
  $('explain').textContent =
    (capture.images ? 'As imagens aparecem como referências. ' : '') +
    (text !== capture.text
      ? 'Trechos do início, meio e fim. '
      : expanded
        ? 'Verifique o limite de contexto do modelo. '
        : '') +
    (capture.cut ? 'A página excede o limite de leitura. ' : '') +
    'O conteúdo será enviado a ' +
    origin +
    '.';
  $('body').textContent = text;
  $('expand').hidden = capture.text.length <= budget;
  $('expand').textContent = expanded
    ? 'Usar versão reduzida'
    : 'Incluir os ' + number(capture.text.length) + ' caracteres';
}
function discard() {
  clearTimeout(timer);
  imageRequest = null;
  $('screen').removeAttribute('src');
  $('screen').hidden = $('visualActions').hidden = true;
  $('captureImage').hidden = $('attachImage').disabled = false;
  $('visualNote').textContent = 'Use uma captura para mostrar gráficos e imagens ao modelo.';
  $('visualStatus').textContent = '';
}
export function clearPreview() {
  expanded = false;
  discard();
  for (const id of ['name', 'source', 'summary', 'body', 'explain']) $(id).textContent = '';
}

// Validar a mesma aba e o mesmo documento antes e depois da captura do Chrome.
async function checkSource(original) {
  const { tabId, documentId } = original;
  const tab = await chrome.tabs.get(tabId);
  if (!tab.active || !documentId || !$('preview').open || !/^https?:/.test(tab.url)) throw Error();
  const [result] = await chrome.scripting.executeScript({
    target: { tabId, documentIds: [documentId] },
    func: () => document.visibilityState
  });
  if (result?.result !== 'visible' || result.documentId !== documentId) throw Error();
  return tab;
}
export function setupPreview(getCapture, getOrigin, attach) {
  $('info').onclick = () => {
    if (!getCapture()?.text) return;
    $('preview').showModal();
    render(getCapture(), getOrigin());
  };
  $('expand').onclick = () => {
    expanded = !expanded;
    render(getCapture(), getOrigin());
  };
  $('preview').onclose = discard;
  $('cancelImage').onclick = discard;
  $('captureImage').onclick = async () => {
    const original = getCapture();
    $('captureImage').disabled = true;
    try {
      const tab = await checkSource(original);
      const image = await chrome.tabs.captureVisibleTab(tab.windowId, { format: 'jpeg', quality: 90 });
      const after = await checkSource(original);
      if (
        tab.url !== after.url ||
        tab.windowId !== after.windowId ||
        getCapture() !== original ||
        !$('preview').open
      )
        throw Error();
      $('screen').src = image;
      $('visualActions').hidden = $('screen').hidden = false;
      $('captureImage').hidden = true;
      $('visualStatus').textContent = '';
      $('visualNote').textContent =
        'Confira os dados visíveis, inclusive formulários. Ao anexar, a imagem será enviada ao Open WebUI. Use um modelo com visão.';
      await $('screen').decode();
      if ($('preview').open) $('visualActions').scrollIntoView({ block: 'nearest' });
    } catch {
      if (!$('preview').open || getCapture() !== original) return;
      discard();
      $('visualStatus').textContent =
        'Não foi possível capturar a aba. Atualize a página compartilhada e tente novamente.';
    } finally {
      $('captureImage').disabled = false;
    }
  };
  $('attachImage').onclick = () => {
    if (!getCapture() || !$('screen').getAttribute('src') || imageRequest) return;
    const id = crypto.randomUUID();
    imageRequest = { id, data: $('screen').src };
    $('attachImage').disabled = true;
    timer = setTimeout(() => {
      discard();
      $('visualStatus').textContent = 'Confira o anexo no chat antes de tentar novamente.';
    }, 8000);
    if (!attach(id)) {
      discard();
      $('visualStatus').textContent = 'Aguarde o carregamento do chat.';
    }
  };
}

export function imageMessage(msg, reply) {
  if (!imageRequest || msg.id !== imageRequest.id || !$('preview').open) return;
  if (msg.type === 'image') {
    reply(imageRequest.data);
    imageRequest.data = null;
  } else if (msg.type === 'imageResult') {
    discard();
    if (msg.ok) $('preview').close();
    else $('visualStatus').textContent = 'Anexo indisponível. Confira o modelo e as permissões no chat.';
    reply(true);
  }
}
