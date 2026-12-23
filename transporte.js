// No quadro do painel, faz o cliente Socket.IO iniciar pela sessão HTTP.
// Não altera a configuração persistida nem as abas normais.
(() => {
  if (
    top === self ||
    !location.ancestorOrigins[0]?.startsWith('chrome-extension://') ||
    window.name !== 'owui-poll-' + location.origin
  )
    return;
  const original = window.fetch;
  window.fetch = async function (...args) {
    const res = await original.apply(this, args);
    if (res.ok && res.url === location.origin + '/api/config') {
      const parse = res.json.bind(res);
      res.json = async () => {
        const data = await parse();
        if (typeof data?.features?.enable_websocket === 'boolean')
          data.features.enable_websocket = false;
        return data;
      };
    }
    return res;
  };
})();
