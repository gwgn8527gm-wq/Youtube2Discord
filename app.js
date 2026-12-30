import { createBridge } from './src/bridge.js';
import { DiscordPresence } from './src/discord.js';
import { buildActivity } from './src/presence.js';

const clientId = process.env.DISCORD_CLIENT_ID?.trim();
const token = process.env.BRIDGE_TOKEN;
if (!clientId || !/^\d{17,20}$/.test(clientId)) {
  console.error('Set DISCORD_CLIENT_ID in .env to your Discord application ID.');
  process.exit(1);
}
if (!token || token.length < 16) {
  console.error('Set BRIDGE_TOKEN in .env to a private value of at least 16 characters.');
  process.exit(1);
}

const host = process.env.BRIDGE_HOST || '127.0.0.1';
if (host !== '127.0.0.1' && host !== '::1' && host !== 'localhost') {
  console.error('BRIDGE_HOST must be loopback-only (127.0.0.1, ::1, or localhost).');
  process.exit(1);
}
const port = Number(process.env.BRIDGE_PORT || 8765);
if (!Number.isInteger(port) || port < 1024 || port > 65535) {
  console.error('BRIDGE_PORT must be an integer between 1024 and 65535.');
  process.exit(1);
}
const showTimestamps = process.env.SHOW_TIMESTAMPS !== 'false';

const discord = new DiscordPresence({ clientId });
const bridge = createBridge({
  host,
  port,
  token,
  onState: (state) => discord.update(buildActivity(state, { showTimestamps })),
  onClear: () => discord.update(null),
});

discord.start();
await bridge.listen();
console.log('Open YouTube in a browser with the companion extension installed.');

let shuttingDown = false;
async function shutdown() {
  if (shuttingDown) return;
  shuttingDown = true;
  await bridge.close();
  await discord.stop();
}
process.on('SIGINT', () => { void shutdown(); });
process.on('SIGTERM', () => { void shutdown(); });
