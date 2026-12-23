# Chrome Side Panel for Open WebUI

**English** · [Português (Brasil)](README.br.md)

Ask questions about a page or a selected passage without leaving the tab. This Chrome extension opens your own [Open WebUI](https://github.com/open-webui/open-webui) instance in the side panel and keeps a separate conversation for each tab.

![A pesto spaghetti recipe for two in Chrome and a shopping list scaled to six people in the Open WebUI side panel](docs/side-panel.webp)

This is an independent project, unaffiliated with the Open WebUI team. The extension interface is in Brazilian Portuguese.

## Install

You need Chrome 116 or later and an Open WebUI instance that allows embedding in a frame. The integration was tested with [Open WebUI v0.14.3](https://github.com/open-webui/open-webui/releases/tag/v0.14.3). Changes to its chat editor may affect compatibility.

1. Download `open-webui-side-panel.zip` from [Releases](https://github.com/lippelima5/Open-WebUI-Extension/releases) and extract it. You can also [download the source](https://github.com/lippelima5/Open-WebUI-Extension/archive/refs/heads/main.zip).
2. Open `chrome://extensions`, enable **Developer mode**, click **Load unpacked** and select the folder containing `manifest.json`.
3. Enter your server address, for example `https://chat.example.com` or `http://localhost:3000`. Use the server root without a path. HTTP is limited to `localhost`, `127.0.0.1` and `[::1]`.
4. Grant access to the server and sign in on the tab that opens. Pin the extension for quick access.

## Use the panel

- Click the extension icon or press **Alt + Shift + O** to start a new chat. Select text on the page first to share a passage. Switch tabs to return to an existing chat.
- Click the page title in the panel to review the text, links and image references. Long pages use excerpts by default. You can expand the text or remove the context before sending.
- While a page is attached, use the send button or **Ctrl + Enter** (**⌘ + Enter** on Mac). Enter alone starts a new line. The context is included once, with your first message.
- To share a screenshot, open the preview, choose **Capturar área visível** and review the image before clicking **Anexar ao chat**. Use a model that supports images.

## Privacy and permissions

The extension uses `sidePanel` for the chat and `activeTab` with `scripting` to read the active page on request. It asks for access to the configured server to connect the embedded editor. The host permission can cover other ports on the same host. The panel checks the server origin, including the port.

Server settings stay in local Chrome storage. Tab and chat identifiers stay in session storage. The panel discards pending page text after 15 minutes, when you remove it or when the page navigates. Disconnecting the server in the extension options leaves your Open WebUI session signed in.

> **Review before sharing.** The first message includes the page title, source URL and extracted text. Sensitive data can appear in any of them. Attaching a screenshot can upload it immediately, including visible form fields. Your server and its model providers may process or retain what you share.

## Build and release

Run `python build.py` with Python 3.10+ to create the unpacked extension and `out/open-webui-side-panel.zip`. The build uses the Python standard library and checks JavaScript syntax when Node.js is available. Use `python build.py --watch` during development, load `out/` and reload the extension in Chrome after changes.

To publish a release, commit the version in `manifest.json`, then push a matching tag. For example, for version `1.1.0`, run

```sh
git tag v1.1.0
git push origin v1.1.0
```

The [release workflow](.github/workflows/release.yml) checks the tag, builds the extension and attaches only `open-webui-side-panel.zip` to the GitHub release.

## License

[MIT](LICENSE) covers this extension. [Open WebUI](https://github.com/open-webui/open-webui) is distributed separately under its own license.
