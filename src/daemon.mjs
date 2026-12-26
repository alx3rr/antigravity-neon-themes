/**
 * src/daemon.mjs — Lightweight zero-dependency CDP daemon for Antigravity · Neon Themes
 */
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { WORLDLINES, DEFAULT_CONFIG, normalizeConfig, buildThemeCss } from './themes.mjs';
import { createGeminiMetricsService } from './metrics.mjs';
import { buildBrowserBundle } from './browser-bundle.mjs';

export function getLegacyDataDir() {
  return path.join(os.homedir(), '.antigravity-worldline');
}

export function getDataDir() {
  return path.join(os.homedir(), '.antigravity-neon-themes');
}

export function migrateLegacyDataDir() {
  const legacyDir = getLegacyDataDir();
  const nextDir = getDataDir();
  const legacyCfg = path.join(legacyDir, 'config.json');
  const nextCfg = path.join(nextDir, 'config.json');
  try {
    if (fs.existsSync(legacyCfg) && !fs.existsSync(nextCfg)) {
      fs.mkdirSync(nextDir, { recursive: true });
      fs.copyFileSync(legacyCfg, nextCfg);
    }
  } catch {}
}

export function getConfigPath() {
  return path.join(getDataDir(), 'config.json');
}

export function getPidPath() {
  return path.join(getDataDir(), 'daemon.pid');
}

export function getConversationsDir() {
  return path.join(os.homedir(), '.gemini', 'antigravity', 'conversations');
}

export function loadConfig() {
  migrateLegacyDataDir();
  try {
    const raw = JSON.parse(fs.readFileSync(getConfigPath(), 'utf8'));
    return normalizeConfig(raw);
  } catch {
    return { ...DEFAULT_CONFIG };
  }
}

export function saveConfig(cfg) {
  const dir = getDataDir();
  fs.mkdirSync(dir, { recursive: true });
  const normalized = normalizeConfig(cfg);
  fs.writeFileSync(getConfigPath(), JSON.stringify(normalized, null, 2) + '\n', 'utf8');
  return normalized;
}

export function getAntigravityUserDataDirs() {
  const userDataDirs = [];
  if (process.platform === 'win32') {
    const appData = process.env.APPDATA || path.join(os.homedir(), 'AppData', 'Roaming');
    userDataDirs.push(path.join(appData, 'Antigravity'));
  } else if (process.platform === 'darwin') {
    userDataDirs.push(path.join(os.homedir(), 'Library', 'Application Support', 'Antigravity'));
  } else {
    userDataDirs.push(path.join(os.homedir(), '.config', 'Antigravity'));
  }
  return userDataDirs;
}

export function getDevToolsPortInfo() {
  const candidates = [];
  const envPort = Number(process.env.WORLDLINE_CDP_PORT || 0);
  if (envPort > 0) candidates.push({ port: envPort, mtimeMs: 0, isFilePort: false, browserWsPath: '' });

  for (const dir of getAntigravityUserDataDirs()) {
    const portFile = path.join(dir, 'DevToolsActivePort');
    try {
      const st = fs.statSync(portFile);
      const lines = String(fs.readFileSync(portFile, 'utf8')).split(/\r?\n/);
      const firstLine = Number((lines[0] || '').trim());
      const secondLine = String(lines[1] || '').trim();
      const browserWsPath = secondLine.startsWith('/') ? secondLine : '';
      if (firstLine > 0 && firstLine < 65536 && !candidates.some((c) => c.port === firstLine)) {
        candidates.push({ port: firstLine, mtimeMs: st.mtimeMs, isFilePort: true, browserWsPath });
      }
    } catch {}
  }

  return candidates;
}

export function getDevToolsPortCandidates() {
  return getDevToolsPortInfo().map((c) => c.port);
}

export async function discoverAntigravityTargets(deadPortState = null) {
  const candidates = getDevToolsPortInfo();
  for (const { port, mtimeMs, isFilePort, browserWsPath } of candidates) {
    if (
      deadPortState &&
      isFilePort &&
      deadPortState.port === port &&
      deadPortState.mtimeMs === mtimeMs
    ) {
      continue;
    }
    try {
      const res = await fetch(`http://127.0.0.1:${port}/json/list`, {
        signal: AbortSignal.timeout(900)
      });
      if (!res.ok) continue;
      const list = await res.json();
      if (!Array.isArray(list)) continue;
      const pages = list.filter(
        (t) =>
          t &&
          t.type === 'page' &&
          t.webSocketDebuggerUrl &&
          !String(t.url || '').startsWith('devtools://') &&
          !String(t.url || '').startsWith('chrome-extension://') &&
          !String(t.url || '').startsWith('data:')
      );
      const splashTargets = list.filter(
        (t) =>
          t &&
          t.type === 'page' &&
          t.webSocketDebuggerUrl &&
          String(t.url || '').startsWith('data:text/html') &&
          String(t.url || '').includes('agy-loading.invalid')
      );
      const browserWsUrl = browserWsPath ? `ws://127.0.0.1:${port}${browserWsPath}` : null;
      if (pages.length > 0 || splashTargets.length > 0 || browserWsUrl) {
        if (deadPortState) {
          deadPortState.port = 0;
          deadPortState.mtimeMs = 0;
        }
        return { port, browserWsUrl, targets: pages, splashTargets };
      }
    } catch {
      if (deadPortState && isFilePort && Date.now() - mtimeMs >= 10_000) {
        deadPortState.port = port;
        deadPortState.mtimeMs = mtimeMs;
      }
    }
  }
  return { port: null, browserWsUrl: null, targets: [], splashTargets: [] };
}

class CdpSession {
  constructor(target, hooks) {
    this.target = target;
    this.hooks = hooks;
    this.ws = null;
    this.seq = 1;
    this.pending = new Map();
    this.closed = false;
    this.cascadeId = '';
    this.lastMetricsSig = '';
    this.newDocScriptId = null;
  }

  connect() {
    return new Promise((resolve, reject) => {
      const ws = new WebSocket(this.target.webSocketDebuggerUrl);
      this.ws = ws;

      ws.addEventListener('open', async () => {
        try {
          await Promise.all([
            this.send('Runtime.enable'),
            this.send('Runtime.addBinding', { name: '__wlUpdateConfig' }),
            this.send('Runtime.addBinding', { name: '__wlRequestMetrics' }),
            this.send('Page.enable').catch(() => {})
          ]);
          resolve();
        } catch (err) {
          reject(err);
        }
      });

      ws.addEventListener('message', (ev) => {
        let msg;
        try {
          msg = JSON.parse(String(ev.data));
        } catch {
          return;
        }
        if (msg.id && this.pending.has(msg.id)) {
          const { res, rej } = this.pending.get(msg.id);
          this.pending.delete(msg.id);
          if (msg.error) rej(new Error(msg.error.message || 'CDP error'));
          else res(msg.result);
          return;
        }
        if (msg.method === 'Runtime.bindingCalled' && msg.params) {
          const { name, payload } = msg.params;
          if (name === '__wlUpdateConfig' && this.hooks.onConfigPatch) {
            try {
              this.hooks.onConfigPatch(JSON.parse(payload));
            } catch {}
          } else if (name === '__wlRequestMetrics' && this.hooks.onMetricsRequest) {
            this.cascadeId = String(payload || '').trim();
            this.lastMetricsSig = '';
            this.hooks.onMetricsRequest(this);
          }
        }
      });

      ws.addEventListener('close', () => {
        this.closed = true;
        for (const [, { rej }] of this.pending) rej(new Error('Closed'));
        this.pending.clear();
        if (this.hooks.onClose) this.hooks.onClose(this);
      });

      ws.addEventListener('error', () => {
        if (!this.closed) reject(new Error('WebSocket connection error'));
      });
    });
  }

  send(method, params = {}) {
    if (!this.ws || this.closed || this.ws.readyState !== WebSocket.OPEN) {
      return Promise.reject(new Error('Not connected'));
    }
    const id = this.seq++;
    return new Promise((resolve, reject) => {
      this.pending.set(id, { res: resolve, rej: reject });
      this.ws.send(JSON.stringify({ id, method, params }));
    });
  }

  async evalJs(expression) {
    return this.send('Runtime.evaluate', {
      expression,
      silent: true,
      returnByValue: true
    });
  }

  async setNewDocumentScript(source) {
    if (this.newDocScriptId) {
      try {
        await this.send('Page.removeScriptToEvaluateOnNewDocument', {
          identifier: this.newDocScriptId
        });
      } catch {}
      this.newDocScriptId = null;
    }
    try {
      const res = await this.send('Page.addScriptToEvaluateOnNewDocument', { source });
      this.newDocScriptId = res?.identifier || null;
    } catch {}
  }

  close() {
    this.closed = true;
    try {
      this.ws?.close();
    } catch {}
  }
}

function buildFastCssScript(config, cssText) {
  const payload = JSON.stringify({
    enabled: config.enabled !== false,
    preset: config.preset || DEFAULT_CONFIG.preset,
    cssText: cssText || ''
  });
  return `((p) => {
  if (window.top !== window) return;
  const root = document.documentElement;
  if (!root) return;
  let st = document.getElementById('wl-theme-style');
  if (!st) {
    st = document.createElement('style');
    st.id = 'wl-theme-style';
    (document.head || root).appendChild(st);
  }
  if (st.textContent !== p.cssText) st.textContent = p.cssText;
  if (p.enabled) {
    root.setAttribute('data-wl-active', '1');
    root.setAttribute('data-wl-preset', p.preset);
  } else {
    root.removeAttribute('data-wl-active');
    root.removeAttribute('data-wl-preset');
  }
})(${payload});`;
}

export async function injectDisabledOnce() {
  const { targets } = await discoverAntigravityTargets();
  const disableScript = buildBrowserBundle({
    config: { ...DEFAULT_CONFIG, enabled: false, uninstall: true },
    cssText: ''
  });
  for (const t of targets) {
    const sess = new CdpSession(t, {});
    try {
      await sess.connect();
      await sess.evalJs(disableScript);
    } catch {}
    sess.close();
  }
}

async function runDaemon() {
  const dataDir = getDataDir();
  fs.mkdirSync(dataDir, { recursive: true });
  fs.writeFileSync(getPidPath(), String(process.pid), 'utf8');

  let config = loadConfig();
  const metricsService = createGeminiMetricsService(getConversationsDir());
  const sessions = new Map();
  const styledSplashIds = new Set();
  const deadPortState = { port: 0, mtimeMs: 0 };
  let cachedScriptKey = '';
  let cachedScripts = null;
  let isSyncing = false;
  let syncRequested = false;
  let targetTimer = null;
  let watchDebounceTimer = null;
  let burstUntil = 0;
  let browserWs = null;
  let browserWsUrlActive = '';
  let browserSeq = 1;
  const fsWatchers = [];
  let stopping = false;

  function buildCurrentScripts() {
    const key = JSON.stringify(config);
    if (cachedScripts && key === cachedScriptKey) return cachedScripts;
    const cssText = buildThemeCss(config);
    cachedScripts = {
      cssText,
      fastCssScript: buildFastCssScript(config, cssText),
      fullScript: buildBrowserBundle({ config, cssText })
    };
    cachedScriptKey = key;
    return cachedScripts;
  }

  // Pre-compile scripts on daemon startup so first attach injects immediately
  buildCurrentScripts();

  async function styleSplashTarget(target) {
    if (!config.enabled || !target?.webSocketDebuggerUrl || styledSplashIds.has(target.id)) return;
    styledSplashIds.add(target.id);
    const wl = WORLDLINES[config.preset] || WORLDLINES[DEFAULT_CONFIG.preset];
    const bgGradient = wl?.vars?.['--wl-bg-gradient'] || '';
    if (!bgGradient) return;
    let ws;
    try {
      ws = new WebSocket(target.webSocketDebuggerUrl);
      await new Promise((resolve, reject) => {
        ws.addEventListener('open', resolve, { once: true });
        ws.addEventListener('error', reject, { once: true });
      });
      const expr = `(() => {
        const bg = ${JSON.stringify(bgGradient)};
        if (document.documentElement) document.documentElement.style.background = bg;
        if (document.body) document.body.style.background = bg;
      })()`;
      ws.send(JSON.stringify({ id: 1, method: 'Runtime.evaluate', params: { expression: expr, silent: true } }));
      await new Promise((r) => setTimeout(r, 40));
    } catch {
      styledSplashIds.delete(target.id);
    } finally {
      try { ws?.close(); } catch {}
    }
  }

  async function pushMetrics(sess) {
    if (!config.enabled || !config.showMetrics || sess.closed || sess.pushInFlight) return;
    sess.pushInFlight = true;
    try {
      if (!sess.cascadeId) {
        const res = await sess.evalJs('typeof window.__wl_get_cid === "function" ? window.__wl_get_cid() : ""');
        if (res?.result?.value) sess.cascadeId = String(res.result.value);
      }
      const wl = WORLDLINES[config.preset] || WORLDLINES[DEFAULT_CONFIG.preset];
      const payload = metricsService.buildPayload(sess.cascadeId, wl.code || wl.divergence);
      if (sess.lastPayloadRef === payload) return;
      const sig = JSON.stringify(payload);
      if (sig === sess.lastMetricsSig) {
        sess.lastPayloadRef = payload;
        return;
      }
      sess.lastMetricsSig = sig;
      sess.lastPayloadRef = payload;
      await sess.evalJs(`window.__wl_render_metrics && window.__wl_render_metrics(${sig});`);
    } catch {
    } finally {
      sess.pushInFlight = false;
    }
  }

  async function injectAll() {
    const { fullScript } = buildCurrentScripts();
    for (const sess of sessions.values()) {
      if (sess.closed) continue;
      try {
        await Promise.all([
          sess.setNewDocumentScript(fullScript),
          sess.evalJs(fullScript)
        ]);
        sess.lastMetricsSig = '';
        sess.lastPayloadRef = null;
        await pushMetrics(sess);
      } catch {}
    }
  }

  function scheduleNextSync(delayMs) {
    if (stopping) return;
    if (targetTimer) clearTimeout(targetTimer);
    targetTimer = setTimeout(() => {
      syncTargets().catch(() => {});
    }, delayMs);
  }

  function triggerFastSync() {
    if (stopping) return;
    if (isSyncing) {
      syncRequested = true;
      return;
    }
    if (targetTimer) {
      clearTimeout(targetTimer);
      targetTimer = null;
    }
    syncTargets().catch(() => {});
  }

  function connectBrowserWatcher(browserWsUrl) {
    if (stopping || !browserWsUrl) return;
    if (browserWs && browserWsUrlActive === browserWsUrl && browserWs.readyState <= WebSocket.OPEN) return;
    if (browserWs) {
      try { browserWs.close(); } catch {}
      browserWs = null;
      browserWsUrlActive = '';
    }
    try {
      const ws = new WebSocket(browserWsUrl);
      browserWs = ws;
      browserWsUrlActive = browserWsUrl;

      ws.addEventListener('open', () => {
        try {
          ws.send(JSON.stringify({
            id: browserSeq++,
            method: 'Target.setDiscoverTargets',
            params: { discover: true }
          }));
        } catch {}
      });

      ws.addEventListener('message', (ev) => {
        let msg;
        try {
          msg = JSON.parse(String(ev.data));
        } catch {
          return;
        }
        if ((msg.method === 'Target.targetCreated' || msg.method === 'Target.targetInfoChanged') && msg.params?.targetInfo) {
          const info = msg.params.targetInfo;
          const url = String(info.url || '');
          if (
            info.type === 'page' &&
            !sessions.has(info.targetId) &&
            url &&
            !url.startsWith('devtools://') &&
            !url.startsWith('chrome-extension://') &&
            url !== 'about:blank'
          ) {
            triggerFastSync();
          }
        }
      });

      ws.addEventListener('close', () => {
        if (browserWs === ws) {
          browserWs = null;
          browserWsUrlActive = '';
          styledSplashIds.clear();
          deadPortState.port = 0;
          deadPortState.mtimeMs = 0;
          scheduleNextSync(1000);
        }
      });

      ws.addEventListener('error', () => {});
    } catch {
      browserWs = null;
      browserWsUrlActive = '';
    }
  }

  function setupPortWatchers() {
    for (const dir of getAntigravityUserDataDirs()) {
      if (!fs.existsSync(dir)) continue;
      try {
        const watcher = fs.watch(dir, { persistent: false }, (_event, filename) => {
          if (stopping) return;
          if (filename && String(filename).toLowerCase() !== 'devtoolsactiveport') return;
          deadPortState.port = 0;
          deadPortState.mtimeMs = 0;
          burstUntil = Date.now() + 6000;
          if (watchDebounceTimer) clearTimeout(watchDebounceTimer);
          watchDebounceTimer = setTimeout(() => {
            watchDebounceTimer = null;
            triggerFastSync();
          }, 25);
        });
        watcher.on('error', () => {});
        fsWatchers.push(watcher);
      } catch {}
    }
  }

  async function syncTargets() {
    if (stopping || isSyncing) return;
    isSyncing = true;
    syncRequested = false;
    try {
      const { browserWsUrl, targets, splashTargets } = await discoverAntigravityTargets(deadPortState);
      if (browserWsUrl) {
        connectBrowserWatcher(browserWsUrl);
      }

      if (splashTargets.length > 0 && config.enabled) {
        for (const st of splashTargets) {
          styleSplashTarget(st).catch(() => {});
        }
      }

      const activeIds = new Set(targets.map((t) => t.id));
      for (const [id, sess] of sessions.entries()) {
        if (!activeIds.has(id) || sess.closed) {
          sess.close();
          sessions.delete(id);
        }
      }

      if (targets.length > 0) {
        const { fastCssScript, fullScript } = buildCurrentScripts();
        for (const target of targets) {
          if (sessions.has(target.id)) continue;
          const sess = new CdpSession(target, {
            onConfigPatch: (patch) => {
              config = saveConfig({ ...config, ...patch });
              injectAll();
            },
            onMetricsRequest: (s) => {
              pushMetrics(s);
            },
            onClose: (s) => {
              sessions.delete(s.target.id);
              deadPortState.port = 0;
              deadPortState.mtimeMs = 0;
              burstUntil = Date.now() + 4000;
              scheduleNextSync(400);
            }
          });
          try {
            await sess.connect();
            sessions.set(target.id, sess);
            await Promise.all([
              sess.evalJs(fastCssScript).catch(() => {}),
              sess.setNewDocumentScript(fullScript).catch(() => {})
            ]);
            await sess.evalJs(fullScript);
            pushMetrics(sess).catch(() => {});
          } catch {
            sess.close();
          }
        }
      }
    } finally {
      isSyncing = false;
      if (syncRequested && !stopping) {
        syncRequested = false;
        scheduleNextSync(0);
      } else if (sessions.size === 0 && Date.now() < burstUntil) {
        scheduleNextSync(120);
      } else {
        scheduleNextSync(sessions.size > 0 ? 30_000 : 4000);
      }
    }
  }

  setupPortWatchers();
  await syncTargets();

  const metricsInterval = setInterval(() => {
    if (!config.enabled || !config.showMetrics || sessions.size === 0) return;
    for (const sess of sessions.values()) {
      pushMetrics(sess).catch(() => {});
    }
  }, 3000);

  const shutdown = () => {
    stopping = true;
    if (targetTimer) clearTimeout(targetTimer);
    if (watchDebounceTimer) clearTimeout(watchDebounceTimer);
    clearInterval(metricsInterval);
    for (const w of fsWatchers) {
      try { w.close(); } catch {}
    }
    try { browserWs?.close(); } catch {}
    for (const sess of sessions.values()) sess.close();
    try {
      const curPid = fs.readFileSync(getPidPath(), 'utf8').trim();
      if (curPid === String(process.pid)) fs.unlinkSync(getPidPath());
    } catch {}
    process.exit(0);
  };

  process.on('uncaughtException', () => {});
  process.on('unhandledRejection', () => {});
  process.on('SIGINT', shutdown);
  process.on('SIGTERM', shutdown);
}

// Run when executed directly as a daemon process
const isDirect =
  process.argv[1] && path.resolve(process.argv[1]) === path.resolve(fileURLToPath(import.meta.url));
if (isDirect) {
  runDaemon();
}
