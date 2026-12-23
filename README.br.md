# Painel lateral do Chrome para Open WebUI

[English](README.md) · **Português (Brasil)**

Faça perguntas sobre uma página ou um trecho selecionado sem sair da aba. A extensão abre sua instância do [Open WebUI](https://github.com/open-webui/open-webui) no painel lateral do Chrome e mantém uma conversa por aba.

![Receita de espaguete ao pesto para duas pessoas no Chrome e lista de compras para seis no painel lateral do Open WebUI](docs/side-panel.webp)

Este projeto é independente e não tem vínculo com a equipe do Open WebUI. A interface da extensão está em português do Brasil.

## Instalação

Use o Chrome 116 ou superior e uma instância do Open WebUI que permita a exibição em um quadro incorporado. A integração foi testada com o [Open WebUI v0.14.3](https://github.com/open-webui/open-webui/releases/tag/v0.14.3). Mudanças no editor do chat podem afetar a compatibilidade.

1. Baixe `open-webui-side-panel.zip` em [Releases](https://github.com/lippelima5/Open-WebUI-Extension/releases) e extraia o arquivo. Você também pode [baixar o código-fonte](https://github.com/lippelima5/Open-WebUI-Extension/archive/refs/heads/main.zip).
2. Abra `chrome://extensions`, ative o **Modo do desenvolvedor**, clique em **Carregar sem compactação** e selecione a pasta que contém `manifest.json`.
3. Informe o endereço do servidor, como `https://chat.exemplo.com` ou `http://localhost:3000`. Use a raiz do servidor, sem caminho adicional. O acesso por HTTP é limitado a `localhost`, `127.0.0.1` e `[::1]`.
4. Autorize o acesso ao servidor e entre na sua conta na aba que abrir. Fixe a extensão para facilitar o acesso.

## Uso

- Clique no ícone da extensão ou pressione **Alt + Shift + O** para iniciar um novo chat. Para compartilhar um trecho, selecione o texto antes de abrir o painel. Volte à aba para retomar a conversa.
- Clique no título da página para revisar o texto, os links e as referências de imagens. Em páginas longas, a extensão seleciona trechos por padrão. Você pode ampliar o texto ou remover o contexto antes do envio.
- Com uma página anexada, use o botão de envio ou **Ctrl + Enter** (**⌘ + Enter** no Mac). Enter sozinho quebra a linha. O contexto acompanha apenas a primeira mensagem.
- Para compartilhar uma captura de tela, abra a prévia, clique em **Capturar área visível** e confira a imagem antes de escolher **Anexar ao chat**. Use um modelo com suporte a imagens.

## Privacidade e permissões

A extensão usa `sidePanel` para exibir o chat e `activeTab` com `scripting` para ler a aba ativa a seu pedido. Ela solicita acesso ao servidor configurado para conectar o editor do chat. A permissão pode abranger outras portas do mesmo domínio. O painel verifica a origem do servidor, inclusive a porta.

O Chrome guarda a configuração do servidor localmente e mantém os identificadores das abas e conversas na sessão. O painel descarta o texto pendente após 15 minutos, quando você o remove ou ao navegar para outra página. Desconectar o servidor nas opções da extensão mantém sua sessão ativa no Open WebUI.

> **Revise antes de compartilhar.** A primeira mensagem inclui o título, o endereço e o texto extraído da página. Todos podem conter dados sensíveis. Ao anexar uma captura, a imagem pode ser enviada imediatamente, inclusive com campos de formulário visíveis. Seu servidor e os provedores dos modelos podem processar ou armazenar o conteúdo enviado.

## Build e release

Execute `python build.py` com Python 3.10 ou superior para gerar a extensão descompactada e o arquivo `out/open-webui-side-panel.zip`. O build usa a biblioteca padrão do Python e verifica a sintaxe do JavaScript quando o Node.js está disponível. Durante o desenvolvimento, use `python build.py --watch`, carregue a pasta `out/` e recarregue a extensão no Chrome após cada alteração.

Para publicar uma release, faça o commit da versão em `manifest.json` e envie a tag correspondente. Por exemplo, para a versão `1.1.0`, execute

```sh
git tag v1.1.0
git push origin v1.1.0
```

O [workflow de release](.github/workflows/release.yml) confere a tag, gera o pacote e anexa apenas `open-webui-side-panel.zip` à release do GitHub.

## Licença

A [licença MIT](LICENSE) cobre esta extensão. O [Open WebUI](https://github.com/open-webui/open-webui) é distribuído separadamente sob sua própria licença.
