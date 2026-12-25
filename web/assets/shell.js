// 共用外框：每頁加 <script type="module" src="(相對路徑)/assets/shell.js" data-page="status|control|wiring|install"></script>
// 插入標題列、導覽、狀態列（連線／WALL-E／感測頭指示燈）和連線設定。
import './haptic.js';
import { bus, ready, ROOT, loadSettings, saveSettings, PUBLIC_BROKER } from './bus.js';

const me = document.querySelector('script[src$="assets/shell.js"]'), page = me?.dataset.page || '';
const link = (rel, href, extra = {}) => { const l = document.createElement('link'); l.rel = rel; l.href = href; Object.assign(l, extra); document.head.append(l); };
link('preconnect', 'https://fonts.googleapis.com'); link('preconnect', 'https://fonts.gstatic.com', { crossOrigin: '' });
link('stylesheet', 'https://fonts.googleapis.com/css2?family=Barlow:wght@400;500;600;700&display=swap');
link('stylesheet', new URL('assets/ui.css', ROOT));
link('icon', "data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 16 16'%3E%3Crect x='2' y='3' width='12' height='10' rx='1' fill='%23e3a919'/%3E%3Crect x='4' y='5' width='2' height='6' fill='%2323251f'/%3E%3Crect x='7' y='5' width='2' height='6' fill='%2323251f'/%3E%3Crect x='10' y='5' width='2' height='6' fill='%239d9886'/%3E%3C/svg%3E");
if (!document.title.includes('控制中心')) document.title += '｜WALL-E 控制中心';

const NAV = [['manual', 'manual.html', '手動操控'], ['wiring', 'bench/', '接線'], ['install', 'install/', '安裝']];   // 首頁只有他；其他都收在「工具」
const top = document.createElement('header'); top.className = 'top';
top.innerHTML = `<a class="mark" href="${new URL('./', ROOT)}">WALL-E</a><details class="tools"><summary>工具</summary><div id="toolsMenu">${NAV.map(([k, h, t]) => `<a href="${new URL(h, ROOT)}"${k === page ? ' aria-current="page"' : ''}>${t}</a>`).join('')}</div></details>`;
const menu = top.querySelector('.tools');
const isQuiet = () => { try { return localStorage.getItem('walle.quiet') === '1'; } catch { return false; } }; window.walleQuiet = isQuiet;
const hush = document.createElement('button'), hushText = () => { hush.textContent = isQuiet() ? '聲音和震動：關' : '聲音和震動：開'; }; hushText(); top.querySelector('#toolsMenu').append(hush);
hush.onclick = () => { try { localStorage.setItem('walle.quiet', isQuiet() ? '0' : '1'); } catch {} hushText(); };
document.addEventListener('click', e => { if (menu.open && (!menu.contains(e.target) || e.target.closest('#toolsMenu'))) menu.open = false; });
document.addEventListener('keydown', e => { if (e.key === 'Escape') menu.open = false; });
const rail = document.createElement('div'); rail.className = 'rail'; rail.setAttribute('aria-live', 'polite');
rail.innerHTML = `<button class="lamp conn" id="lConn" data-s="off" aria-haspopup="dialog"><i></i>連線 <b>連線中…</b></button>
<span class="lamp" id="lRobot" data-s="off"><i></i>WALL-E <b>未連線</b></span>
<span class="lamp" id="lSensor" data-s="off"><i></i>感測頭 <b>未連線</b></span>
<span class="spacer"></span><span class="muted num" id="lClock"></span>`;
document.body.prepend(top, rail);
document.body.classList.add('shell'); if (page === 'home') document.body.classList.add('home');

// ---------- 連線設定 ----------
const dlg = document.createElement('dialog'); dlg.className = 'conn-dlg';
const s = loadSettings() || {};
dlg.innerHTML = `<form method="dialog">
  <h2>連到哪裡？</h2>
  <label class="opt"><input type="radio" name="mode" value="sim"><span><b>模擬</b>不用任何設備，先看看系統怎麼運作。</span></label>
  <label class="opt"><input type="radio" name="mode" value="public"><span><b>公開測試伺服器</b>板子和網頁都連到 ${PUBLIC_BROKER.label}，電腦不用開任何東西。房間代碼要和 secrets.h 的 TOPIC_PREFIX 一樣。
    <input name="room" placeholder="房間代碼，例如 eric42" autocomplete="off" pattern="[A-Za-z0-9_-]{4,32}" value="${s.room || ''}"></span></label>
  <label class="opt"><input type="radio" name="mode" value="own"><span><b>自己的伺服器</b>電腦上跑 docker compose，會多存歷史資料。
    <span class="row"><input name="host" placeholder="主機（空白 = 這個網址）" value="${s.host || ''}"><input name="port" placeholder="9001" value="${s.port || ''}" inputmode="numeric"></span>
    <span class="row"><input name="user" placeholder="帳號" value="${s.user || ''}"><input name="pass" placeholder="密碼" type="password" value="${s.pass || ''}"></span></span></label>
  <p class="muted" id="connWarn"></p>
  <menu><button class="btn" value="cancel" formnovalidate>取消</button><button class="btn primary" value="ok">連線</button></menu>
</form>`;
document.body.append(dlg);
const form = dlg.querySelector('form');
document.getElementById('lConn').onclick = () => {
  form.mode.value = bus.mode;
  dlg.querySelector('#connWarn').textContent = location.protocol === 'https:' ? '這個網址是 https，瀏覽器只能連 wss:// 的伺服器；自己的伺服器請直接開 http://電腦IP:8080。' : '';
  dlg.showModal();
};
dlg.addEventListener('close', () => {
  if (dlg.returnValue !== 'ok') return;
  const f = Object.fromEntries(new FormData(form));
  if (f.mode === 'public' && !/^[A-Za-z0-9_-]{4,32}$/.test(f.room || '')) return;
  saveSettings(f.mode === 'public' ? { mode: 'public', room: f.room } : f.mode === 'own' ? { mode: 'own', host: f.host, port: f.port, user: f.user, pass: f.pass } : { mode: 'sim' });
});
form.addEventListener('submit', e => {
  const f = new FormData(form);
  if (e.submitter?.value === 'ok' && f.get('mode') === 'public' && !/^[A-Za-z0-9_-]{4,32}$/.test(f.get('room') || '')) {
    e.preventDefault(); form.room.focus(); dlg.querySelector('#connWarn').textContent = '房間代碼用 4–32 個英數字（可含 - 和 _），別人猜不到比較好。';
  }
});

// ---------- 指示燈 ----------
const set = (id, st, text) => { const el = document.getElementById(id); el.dataset.s = st; el.querySelector('b').textContent = text; };
const started = Date.now(); let robotSeen = 0, sensorSeen = 0, robotOnline = false;
function tick() {
  const label = { sim: '模擬', public: '公開伺服器', own: '自己的伺服器' }[bus.mode];
  set('lConn', bus.connected ? (bus.mode === 'sim' ? 'warn' : 'on') : 'bad', bus.connected ? label : '連不上');
  document.getElementById('lConn').title = bus.detail;
  document.documentElement.classList.toggle('away', Date.now() - started > 6000 && !(bus.connected && robotOnline && Date.now() - robotSeen < 6000));   // 離線：光會退掉
  const r = robotOnline && Date.now() - robotSeen < 6000, sn = Date.now() - sensorSeen < 10000;
  set('lRobot', r ? 'on' : 'off', r ? '在線' : '未連線'); set('lSensor', sn ? 'on' : 'off', sn ? '在線' : '未連線');
  document.getElementById('lClock').textContent = new Date().toLocaleTimeString('zh-TW', { hour12: false });
}
bus.on('status', tick);
bus.on('message', (t, m) => {
  if (t === 'sensor/data') sensorSeen = Date.now();
  else if (t === 'walle/pose') { robotSeen = Date.now(); robotOnline = true; }
  else if (t === 'walle/state') { try { const j = JSON.parse(m); robotOnline = !!j.online; if (j.online) robotSeen = Date.now(); } catch {} }
});
setInterval(tick, 1000);
await ready;
tick();
