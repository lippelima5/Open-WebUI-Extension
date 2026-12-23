export function origem(value) {
  let raw = value.trim();
  if (!raw) throw Error('Informe o endereço do Open WebUI.');
  if (!raw.includes('://')) raw = 'https://' + raw;
  const url = new URL(raw);
  if (!url.hostname || /[%*]/.test(url.hostname)) throw Error('Informe o domínio exato do servidor.');
  const local = /^(localhost|127\.0\.0\.1|\[::1\])$/.test(url.hostname);
  if (url.protocol !== 'https:' && !(local && url.protocol === 'http:'))
    throw Error('Use HTTPS. HTTP só está disponível no computador local.');
  if (url.username || url.password || url.search || url.hash || url.pathname !== '/')
    throw Error('Use apenas o domínio e a porta, se houver.');
  return url.origin;
}

export function pattern(origin) {
  const u = new URL(origem(origin));
  return u.protocol + '//' + u.hostname + '/*';
}
