// 連線：所有頁面共用一條連線。三種方式：
//   sim    模擬：不用任何設備，瀏覽器裡假裝有感測頭和 WALL-E
//   public 公開測試伺服器（EMQX）＋房間代碼：GitHub Pages 直接能用，電腦不用開伺服器
//   own    自己的伺服器（docker compose）：多了 PHP＋MySQL 存歷史資料
export const ROOT = new URL('..', import.meta.url);
const KEY = 'walle.conn';
export const PUBLIC_BROKER = { url: 'wss://broker.emqx.io:8084/mqtt', label: 'broker.emqx.io' };

const listeners = { message: new Set(), status: new Set() };
export const bus = {
  mode: 'sim', prefix: '', hasServer: false, connected: false, detail: '',
  on(ev, fn) { listeners[ev].add(fn); if (ev === 'status') fn(bus); },
  publish(t, m, opt) { send?.(t, String(m), opt); },
  settings: null,
};
let send = null;
const fire = (ev, ...a) => listeners[ev].forEach(f => { try { f(...a); } catch (e) { console.error(e); } });
const setStatus = (connected, detail) => { bus.connected = connected; bus.detail = detail; fire('status', bus); };
const TOPICS = ['sensor/data', 'light', 'control', 'walle/state', 'walle/pose', 'walle/cmd/#', 'walle/heartbeat'];

export function loadSettings() {
  try { return JSON.parse(localStorage.getItem(KEY)) || null; } catch { return null; }
}
export function saveSettings(s) { try { localStorage.setItem(KEY, JSON.stringify(s)); } catch {} location.reload(); }

async function serverConfig() {
  if (location.hostname.endsWith('github.io')) return null;   // GitHub Pages 沒有 PHP
  try { const r = await fetch(new URL('client_config.php', ROOT), { cache: 'no-store' }); if (!r.ok) return null; return await r.json(); }
  catch { return null; }
}
function loadMqtt() {
  return new Promise((ok, no) => {
    if (window.mqtt) return ok();
    const s = document.createElement('script'); s.src = new URL('mqtt.min.js', ROOT); s.onload = ok; s.onerror = no; document.head.append(s);
  });
}

export const ready = (async () => {
  const srv = await serverConfig();
  bus.hasServer = !!srv;
  let s = loadSettings() || (srv ? { mode: 'own' } : { mode: 'sim' });
  if (s.mode === 'own' && !srv && !s.host) s = { mode: 'sim' };
  bus.settings = s; bus.mode = s.mode;

  if (s.mode === 'sim') {
    const { startSim } = await import('./sim.js');
    let onCmd;
    const emit = (t, m) => queueMicrotask(() => { fire('message', t, m); onCmd?.(t, m); });
    send = (t, m) => emit(t, m);
    onCmd = await startSim((t, m) => fire('message', t, m), ROOT);
    setStatus(true, '模擬中');
    return bus;
  }

  await loadMqtt();
  let url, opts = { reconnectPeriod: 3000, connectTimeout: 6000 };
  if (s.mode === 'public') {
    bus.prefix = (s.room || '').trim().replace(/\/+$/, '') + '/';
    url = PUBLIC_BROKER.url;
  } else {
    const c = { ...(srv || {}), ...s };
    url = `ws://${c.host || location.hostname}:${c.port || 9001}`;
    opts.username = c.user; opts.password = c.pass;
  }
  const strip = t => bus.prefix && t.startsWith(bus.prefix) ? t.slice(bus.prefix.length) : t;
  const client = mqtt.connect(url, opts);
  send = (t, m, o) => client.connected && client.publish(bus.prefix + t, m, o || {});
  client.on('connect', () => { client.subscribe(TOPICS.map(t => bus.prefix + t)); setStatus(true, bus.mode === 'public' ? `${PUBLIC_BROKER.label}・房間 ${bus.prefix.slice(0, -1)}` : url); });
  client.on('close', () => setStatus(false, '連不上 ' + url));
  client.on('error', e => setStatus(false, e.message));
  client.on('message', (t, b) => fire('message', strip(t), b.toString()));
  return bus;
})();
