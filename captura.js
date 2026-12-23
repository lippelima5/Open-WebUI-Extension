// O Chrome serializa a função inteira para execução no mundo isolado da aba.
export function extrair(whole = false) {
  const maxChars = 96000;
  const maxNodes = 45000;
  const excluded = [
    'input,textarea,select,option,button,form,script,style,template,noscript,iframe,object,embed',
    'nav,footer,aside,[inert],[hidden],[aria-hidden="true"],[role="navigation"],[role="textbox"]',
    '[role="searchbox"],[contenteditable]:not([contenteditable="false"]),[data-private],[data-sensitive]'
  ].join(',');
  const blocked = new WeakMap();
  const scrub = (s) =>
    s.replace(/[\u0000-\u0008\u000b-\u001f\u007f\u200b\u202a-\u202e\u2066-\u2069]/g, '');
  const label = (s) =>
    scrub(s || '')
      .replace(/\s+/g, ' ')
      .trim()
      .slice(0, 420);
  function omit(el) {
    if (!el) return false;
    if (blocked.has(el)) return blocked.get(el);
    const css = getComputedStyle(el);
    const hidden =
      el.matches(excluded) ||
      css.display === 'none' ||
      css.visibility !== 'visible' ||
      css.opacity === '0' ||
      css.contentVisibility === 'hidden' ||
      omit(el.parentElement);
    blocked.set(el, hidden);
    return hidden;
  }
  // Sem download, credenciais, parâmetros de rastreamento, assinaturas ou fragmentos.
  function address(raw) {
    if (!raw || raw.startsWith('#') || /^(data|blob|javascript|file):/i.test(raw.trim())) return '';
    try {
      const u = new URL(raw, document.baseURI);
      if (!['http:', 'https:'].includes(u.protocol) || u.username || u.password) return '';
      const path = u.pathname
        .split('/')
        .map((s) =>
          /^[a-z\d_-]{48,}$/i.test(s) || /^[\w-]+\.[\w-]+\.[\w-]{24,}$/.test(s) ? '[oculto]' : s
        )
        .join('/');
      return path.length > 480 ? u.origin : u.origin + path.replace(/\(/g, '%28').replace(/\)/g, '%29');
    } catch {
      return '';
    }
  }

  const selection = getSelection();
  const range =
    !whole && selection?.rangeCount && !selection.isCollapsed ? selection.getRangeAt(0) : null;
  const active = document.activeElement;
  const parent = (node) => (node.nodeType === Node.ELEMENT_NODE ? node : node.parentElement);
  if (!whole && !range && active?.matches('iframe,frame'))
    return { error: 'Selecione um trecho na página principal, fora do quadro incorporado.' };
  if (
    active?.matches('textarea,input,[role="textbox"]') ||
    active?.isContentEditable ||
    (range && (omit(parent(range.startContainer)) || omit(parent(range.endContainer))))
  ) {
    return { error: 'Selecione um trecho fora do formulário.' };
  }

  const visible = (el) => !omit(el) && el.getClientRects().length;
  const main = [...document.querySelectorAll('main,[role="main"]')].filter(visible);
  const articles = main.length ? [] : [...document.querySelectorAll('article')].filter(visible);
  const roots = range
    ? [parent(range.commonAncestorContainer)?.closest('a,pre') || range.commonAncestorContainer]
    : main.length
      ? main.filter((el) => !el.parentElement?.closest('main,[role="main"]'))
      : articles.length === 1
        ? articles
        : [document.body];
  const block =
    /^(P|DIV|ARTICLE|SECTION|MAIN|HEADER|FIGURE|ADDRESS|DT|DD|DL|UL|OL|DETAILS|SUMMARY|CAPTION)$/;
  let scanned = 0,
    remaining = maxChars,
    cut = false,
    images = 0,
    tables = 0,
    links = 0,
    codeBlocks = 0;
  const tableHeaders = new WeakSet();
  const asBlock = (text) => (text.trim() ? '\n\n' + text.trim() + '\n\n' : '');
  const escapeLabel = (s) => s.replace(/[[\]]/g, (c) => '\\' + c);
  const cell = (s) => s.trim().replace(/\n+/g, ' / ').replace(/\|/g, '\\|');

  function render(node, depth = 0, verbatim = false) {
    if (!node || cut || (range && !range.intersectsNode(node))) return '';
    if (++scanned > maxNodes || remaining <= 0 || depth > 160) {
      cut = true;
      return '';
    }
    if (node.nodeType === Node.TEXT_NODE) {
      const start = range?.startContainer === node ? range.startOffset : 0;
      const end = range?.endContainer === node ? range.endOffset : node.length;
      if (end <= start) return '';
      const el = node.parentElement;
      if (
        !el ||
        omit(el) ||
        (!el.getClientRects().length && getComputedStyle(el).display !== 'contents')
      )
        return '';
      const raw = node.data.slice(start, Math.min(end, start + remaining + 1));
      const text = verbatim ? scrub(raw) : scrub(raw).replace(/\s+/g, ' ');
      if (end - start > raw.length || text.length > remaining) cut = true;
      const result = text.slice(0, remaining);
      remaining -= result.length;
      return result;
    }
    if (node.nodeType !== Node.ELEMENT_NODE || omit(node)) return '';
    const el = node,
      tag = el.tagName.toUpperCase();
    if (tag === 'BR') return '\n';
    if (tag === 'HR') return '\n\n---\n\n';
    if (
      tag === 'IMG' ||
      tag === 'VIDEO' ||
      tag === 'SVG' ||
      tag === 'CANVAS' ||
      tag === 'AUDIO' ||
      el.getAttribute('role') === 'img'
    ) {
      if (!el.getClientRects().length) return '';
      const isImg = tag === 'IMG';
      const alt = [
        ...new Set(
          [
            el.getAttribute('alt'),
            el.getAttribute('aria-label'),
            el.getAttribute('title'),
            tag === 'SVG' ? el.querySelector('title')?.textContent : '',
            tag === 'SVG' ? el.querySelector('desc')?.textContent : ''
          ]
            .map(label)
            .filter(Boolean)
        )
      ]
        .join(' — ')
        .slice(0, 600);
      if (
        !alt &&
        (tag === 'SVG' ||
          el.matches('[role="presentation"],[role="none"]') ||
          (isImg && el.width <= 3 && el.height <= 3))
      )
        return '';
      const src =
        address(el.currentSrc) ||
        address(el.getAttribute('src')) ||
        address(
          el.getAttribute('data-src') || el.getAttribute('data-original') || el.getAttribute('poster')
        );
      const type =
        { VIDEO: 'Vídeo', AUDIO: 'Áudio', CANVAS: 'Gráfico', SVG: 'Ilustração' }[tag] || 'Imagem';
      const index = tag === 'AUDIO' || tag === 'VIDEO' ? '' : ' ' + ++images;
      const text = type + index + (alt ? ' — ' + escapeLabel(alt) : '');
      const ref = src
        ? (isImg ? '!' : '') + '[' + text + '](' + src + ')'
        : '[' + text + ' · sem URL pública]';
      remaining -= ref.length;
      return ' ' + ref + ' ';
    }
    let content = '';
    const pre = verbatim || tag === 'PRE';
    for (const child of el.childNodes) {
      if (cut) break;
      content += render(child, depth + 1, pre);
    }
    if (verbatim) return content;
    const body = content.trim();
    if (tag === 'A') {
      const href = address(el.getAttribute('href'));
      let text = body || (!range && label(el.getAttribute('aria-label') || el.title));
      if (/^https?:\/\/\S+$/i.test(text)) text = address(text) || '[endereço oculto]';
      if (!href || !text) return text || content;
      remaining -= href.length;
      links++;
      return text === href ? href : '[' + text + '](' + href + ')';
    }
    if (tag === 'TD' || tag === 'TH') return '| ' + cell(content) + ' ';
    if (/^(THEAD|TBODY|TFOOT)$/.test(tag)) return content;
    if (!body) return content ? ' ' : '';
    if (/^H[1-6]$/.test(tag)) return asBlock('#'.repeat(Number(tag[1])) + ' ' + body);
    if (tag === 'PRE') {
      codeBlocks++;
      const lang = el.querySelector('code')?.className?.match?.(/language-([\w+-]+)/)?.[1] || '';
      const fence = '~'.repeat(Math.max(3, ...(content.match(/~{3,}/g) || []).map((s) => s.length + 1)));
      return asBlock(fence + lang + '\n' + content.replace(/\n$/, '') + '\n' + fence);
    }
    if (tag === 'CODE') return '`' + body + '`';
    if (tag === 'STRONG' || tag === 'B') return '**' + body + '**';
    if (tag === 'EM' || tag === 'I') return '*' + body + '*';
    if (tag === 'BLOCKQUOTE') return asBlock('> ' + body.replace(/\n+/g, '\n> '));
    if (tag === 'FIGCAPTION') return asBlock('Legenda — ' + body);
    if (tag === 'TIME' && !range && el.dateTime && body !== el.dateTime)
      return body + ' (' + label(el.dateTime) + ')';
    if (tag === 'LI') {
      const list = el.parentElement;
      const num =
        list?.tagName === 'OL'
          ? (el.hasAttribute('value')
              ? el.value
              : list.start + Array.prototype.indexOf.call(list.children, el)) + '. '
          : '- ';
      return num + body.replace(/\n+/g, '\n  ') + '\n';
    }
    if (tag === 'UL' || tag === 'OL') return asBlock(body.replace(/\n (?=([-]|\d+\.) )/g, '\n'));
    if (tag === 'TR') {
      const table = el.closest('table');
      let row = body + ' |';
      if (table && el.querySelector('th') && !tableHeaders.has(table)) {
        tableHeaders.add(table);
        row += '\n|' + ' --- |'.repeat(el.cells.length);
      }
      return row + '\n';
    }
    if (tag === 'TABLE') {
      tables++;
      return asBlock(body.replace(/\n +\|/g, '\n|'));
    }
    if (block.test(tag)) return asBlock(body);
    return content;
  }

  let text = roots
    .map((el) => render(el))
    .join('\n\n')
    .replace(/[ \t]+\n/g, '\n')
    .replace(/\n{3,}/g, '\n\n')
    .trim();
  if (!text && !range && document.querySelector('canvas,svg'))
    text = '[Conteúdo visual. Use a captura da área visível para incluir a imagem.]';
  if (!text) return { error: 'Nenhum conteúdo disponível para compartilhar.' };
  if (text.length > maxChars) {
    cut = true;
    text = text.slice(0, maxChars);
  }
  return {
    title: label(document.title).slice(0, 160) || location.hostname,
    host: location.host,
    url: address(location.href) || location.origin,
    text,
    cut,
    selection: !!range,
    images,
    links,
    tables,
    kind: codeBlocks ? 'code' : tables ? 'table' : images ? 'images' : 'text'
  };
}
