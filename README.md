# YouTube Discord Rich Presence

A local Node.js app and browser extension that show the current YouTube video in Discord Rich Presence. The large presence image is the video thumbnail, not an uploaded YouTube logo.

## Requirements

- Node.js 22.9 or newer
- Discord Desktop (the browser version of Discord cannot receive local RPC updates)
- Chrome, Edge, or another Chromium browser with Manifest V3 extension support

## 1. Configure Discord

1. Open the [Discord Developer Portal](https://discord.com/developers/applications) and create an application. You do **not** need a bot, bot token, OAuth secret, or uploaded artwork.
2. Copy the application's **Application ID**.
3. In this folder, copy `.env.example` to `.env` and replace `DISCORD_CLIENT_ID` with that ID.
4. Replace `BRIDGE_TOKEN` with a private random string. One way to generate it is:

   ```sh
   node -e "console.log(require('node:crypto').randomBytes(24).toString('hex'))"
   ```

## 2. Start the local bridge

```sh
npm install
npm start
```

Leave Discord Desktop and this command running. The bridge listens only on `127.0.0.1:8765` and reconnects automatically if Discord is restarted.

## 3. Install the browser extension

1. Open `chrome://extensions` (or `edge://extensions`).
2. Enable **Developer mode**.
3. Choose **Load unpacked** and select this project's `extension` folder.
4. If the extension was already installed, reload it from `chrome://extensions` (or `edge://extensions`) so the toolbar popup change takes effect. Pin the extension from the browser's Extensions menu, then click its pinned toolbar icon—not the Extensions menu button—to open settings. Enter `ws://127.0.0.1:8765` and the same `BRIDGE_TOKEN` from `.env`, then save. You can also open the extension's **Options** page.
5. Open a YouTube watch page and play a video. Reload an already-open YouTube tab after installing the extension.

Discord will show the video title, channel, playback progress, a **Watch on YouTube** button, and `https://i.ytimg.com/vi/<video-id>/hqdefault.jpg` as the large image. Pause removes the elapsed-time display and marks the video as paused. Leaving watch pages clears the presence.

If several YouTube tabs are open, the most recently active playing tab is preferred. If nothing is playing, the active paused tab is shown.

## Configuration

| Variable | Default | Purpose |
| --- | --- | --- |
| `DISCORD_CLIENT_ID` | required | Discord application ID |
| `BRIDGE_TOKEN` | required | Shared local authentication token (minimum 16 characters) |
| `BRIDGE_HOST` | `127.0.0.1` | Loopback listen address; non-loopback addresses are rejected |
| `BRIDGE_PORT` | `8765` | Local WebSocket/health-check port |
| `SHOW_TIMESTAMPS` | `true` | Set to `false` to hide playback progress |

The health check is available at `http://127.0.0.1:8765/health`. No video history or credentials are stored by the Node.js app. The extension stores only its local bridge URL and token in browser extension storage.

## Tests

```sh
npm test
```

Tests cover input validation, thumbnail/timestamp activity generation, token authentication, and local WebSocket message forwarding. They do not require Discord to be running.
