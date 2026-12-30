import { Client } from '@xhayper/discord-rpc';

export class DiscordPresence {
  constructor({ clientId, logger = console, clientFactory = (id) => new Client({ clientId: id }) }) {
    this.clientId = clientId;
    this.logger = logger;
    this.clientFactory = clientFactory;
    this.client = null;
    this.connected = false;
    this.connecting = false;
    this.stopped = false;
    this.desiredActivity = null;
    this.appliedSignature = null;
    this.flushing = false;
    this.lastSentAt = 0;
    this.flushTimer = null;
    this.retryDelay = 5_000;
    this.reconnectTimer = null;
    this.failureDelay = 5_000;
    this.revision = 0;
  }

  start() {
    if (this.stopped) return;
    void this.connect();
  }

  // Call with the current track's Rich Presence payload when playback begins.
  update(activity) {
    if (this.stopped) return;
    this.desiredActivity = activity ?? null;
    this.revision++;
    if (!this.connected) void this.connect();
    void this.flush();
  }

  // Call from the player's track-ended event, or when playback stops.
  // Discord decides whether the completed session appears in Recent Activity.
  songFinished() {
    this.update(null);
  }

  async connect() {
    if (this.stopped || this.connected || this.connecting) return;
    this.connecting = true;
    clearTimeout(this.reconnectTimer);
    this.reconnectTimer = null;
    const client = this.clientFactory(this.clientId);
    this.client = client;

    client.on('ready', () => {
      if (this.client !== client || this.stopped) return;
      this.connected = true;
      this.connecting = false;
      this.retryDelay = 5_000;
      this.appliedSignature = null;
      this.logger.log('Connected to Discord.');
      void this.flush();
    });

    client.on('disconnected', () => {
      if (this.client !== client || this.stopped) return;
      this.connected = false;
      this.connecting = false;
      this.client = null;
      this.appliedSignature = null;
      this.logger.warn('Discord disconnected; reconnecting…');
      this.scheduleReconnect();
    });

    try {
      await client.login();
    } catch (error) {
      if (this.client === client && !this.stopped) {
        this.client = null;
        this.connected = false;
        this.connecting = false;
        this.logger.warn(`Could not connect to Discord: ${error.message}`);
        this.scheduleReconnect();
      }
      try { await client.destroy(); } catch { /* Already closed. */ }
    }
  }

  scheduleReconnect() {
    if (this.stopped || this.reconnectTimer) return;
    this.reconnectTimer = setTimeout(() => {
      this.reconnectTimer = null;
      void this.connect();
    }, this.retryDelay);
    this.reconnectTimer.unref?.();
    this.retryDelay = Math.min(this.retryDelay * 2, 60_000);
  }

  scheduleFlush(wait) {
    if (this.flushTimer || this.stopped) return;
    this.flushTimer = setTimeout(() => {
      this.flushTimer = null;
      void this.flush();
    }, wait);
    this.flushTimer.unref?.();
  }

  async flush() {
    if (this.flushing || !this.connected || !this.client || this.stopped) return;
    const signature = JSON.stringify(this.desiredActivity);
    if (signature === this.appliedSignature) return;
    const wait = Math.max(0, 4_000 - (Date.now() - this.lastSentAt));
    if (wait > 0) {
      this.scheduleFlush(wait);
      return;
    }

    const client = this.client;
    const activity = this.desiredActivity;
    const revision = this.revision;
    this.flushing = true;
    let failed = false;
    try {
      if (activity !== null) await client.user.setActivity(activity);
      else await client.user.clearActivity();
      if (this.client === client && !this.stopped) {
        this.lastSentAt = Date.now();
        this.appliedSignature = signature;
        this.failureDelay = 5_000;
      }
    } catch (error) {
      failed = true;
      this.logger.error(`Could not update Discord Rich Presence: ${error.message}`);
    } finally {
      this.flushing = false;
      if (!this.stopped && this.client === client && this.connected) {
        if (failed) {
          // Keep desired state pending, and retry unless newer state superseded it.
          this.scheduleFlush(this.revision !== revision ? 0 : this.failureDelay);
          if (this.revision === revision) this.failureDelay = Math.min(this.failureDelay * 2, 60_000);
        } else if (JSON.stringify(this.desiredActivity) !== this.appliedSignature) {
          void this.flush();
        }
      }
    }
  }

  async stop() {
    this.stopped = true;
    clearTimeout(this.reconnectTimer);
    clearTimeout(this.flushTimer);
    this.reconnectTimer = null;
    this.flushTimer = null;
    const client = this.client;
    this.client = null;
    const wasConnected = this.connected;
    this.connected = false;
    this.connecting = false;
    if (!client) return;
    try {
      if (wasConnected) await client.user.clearActivity();
    } catch { /* Discord may already have closed the IPC connection. */ }
    try { await client.destroy(); } catch { /* Continue shutdown. */ }
  }
}
