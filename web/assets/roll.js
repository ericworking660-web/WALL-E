// 動作譜：把關節、履帶、聲音錄在同一條時間軸上，可以重播、疊錄、拖著改、用連結分享。
// 時間單位毫秒。一段譜（clip）：
//   { n: 名稱, d: 長度, j: [7 個關節的點 [t, 位置0–100, 斜線?]], m: [履帶點 [t, 左, 右]], s: [聲音 [t, 名稱]] }
// 關節的點：斜線 = 1 表示從上一點慢慢移過來（手拖的），0 表示到那一刻才跳到新目標（動作表的）。
import { createEngine } from '../walle_engine.js';

const KEY = 'walle.clips', MAX = 60000, LIVE = 12000, TICK = 50;
const LABEL = ['轉頭', '點頭', '伸脖子', '右眼', '左眼', '左手', '右手', '履帶', '聲音'];
const C = { ink: '#23251f', soft: '#5b5d52', faint: '#d8d0ba', paper: '#f8f4e8', rust: '#a8512a', yellow: '#e3a919', hole: '#dcd6c8' };
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
const r10 = t => Math.round(t / 10) * 10;
const copy = o => JSON.parse(JSON.stringify(o));

// ---------- 內建的三段（原創編排，用同一套動作和聲音） ----------
const AX = { h: 0, n: 1, k: 2, r: 3, l: 4, a: 5, b: 6 };   // 轉頭 點頭 伸脖子 右眼 左眼 左手 右手
function score(n, frames) {
  const c = { n, d: 0, j: LABEL.slice(0, 7).map(() => []), m: [], s: [] };
  for (const [ms, p, snd, drv] of frames) {
    for (const k in p) c.j[AX[k]].push([c.d, p[k], 0]);
    if (snd) c.s.push([c.d, snd]);
    if (drv) c.m.push([c.d, ...drv]);
    c.d += ms;
  }
  return c;
}
const REST = { h: 50, n: 20, k: 0, r: 30, l: 30, a: 40, b: 40 };
const PRESETS = [
  score('登場', [
    [700, { h: 50, n: 0, k: 0, r: 0, l: 0, a: 20, b: 20 }], [600, { r: 45 }, 'servo'], [450, { r: 0 }],
    [700, { r: 40, l: 40, k: 20 }, 'curious'], [950, { h: 25, k: 50, n: 35 }], [1050, { h: 75, r: 70, l: 25 }, 'wonder'],
    [800, { h: 50, n: 50, r: 40, l: 40 }], [450, { a: 90 }, 'greet'], [350, { a: 65 }], [350, { a: 95 }], [400, { a: 65 }],
    [350, { a: 85, b: 85, r: 70, l: 70 }, 'happy'], [280, { a: 60, b: 60 }], [350, { a: 85, b: 85 }], [1100, REST]]),
  score('好奇', [
    [500, REST], [900, { h: 30, r: 65, l: 20 }, 'curious'], [900, { n: 45, k: 40 }], [1300, { h: 50 }, 'tracks', [35, 35]],
    [1000, { n: 20, k: 60, r: 45, l: 45 }, 'wonder', [0, 0]], [700, { r: 80, l: 80 }],
    [500, { n: 60, k: 85, r: 95, l: 95, a: 95, b: 95 }, 'startled', [-60, -60]], [500, {}, null, [0, 0]],
    [1700, { n: 0, k: 0, r: 5, l: 5, a: 25, b: 25 }], [450, { r: 35 }], [500, { r: 5 }],
    [900, { r: 40, l: 40, k: 15, n: 25 }, 'curious'], [1100, REST, 'happy']]),
  score('謝幕', [
    [500, REST], [1300, { n: 0, k: 0, r: 15, l: 15, a: 20, b: 20 }, 'servo'], [900, { n: 45, k: 45, r: 45, l: 45, a: 60, b: 60 }, 'happy'],
    [700, { h: 30, a: 90 }, 'greet'], [350, { a: 68 }], [350, { a: 92 }], [900, { h: 70, a: 40, b: 90 }], [350, { b: 68 }], [350, { b: 92 }],
    [1000, { h: 50, b: 40 }], [2600, { n: 0, k: 0, r: 0, l: 0, a: 15, b: 15 }, 'sad']]),
];

// ---------- 取樣與整理 ----------
function sample(pts, t) {
  let i = -1; while (i + 1 < pts.length && pts[i + 1][0] <= t) i++;
  if (i < 0) return null;
  const p = pts[i], q = pts[i + 1];
  return q && q[2] ? p[1] + (q[1] - p[1]) * (t - p[0]) / Math.max(1, q[0] - p[0]) : p[1];
}
const sampleDrive = (m, t) => { let r = null; for (const e of m) { if (e[0] > t) break; r = [e[1], e[2]]; } return r; };
function thin(pts, tol = 2.5) {               // 手拖出來的點很密，留下轉折就好（Douglas–Peucker）
  const out = [], cut = (a, b) => {
    let k = -1, far = tol;
    for (let i = a + 1; i < b; i++) {
      const y = pts[a][1] + (pts[b][1] - pts[a][1]) * (pts[i][0] - pts[a][0]) / Math.max(1, pts[b][0] - pts[a][0]);
      const e = Math.abs(pts[i][1] - y); if (e > far) { far = e; k = i; }
    }
    if (k > 0) { cut(a, k); cut(k, b); } else out.push(pts[b]);
  };
  for (let i = 0; i < pts.length;) {
    let e = i; while (e + 1 < pts.length && pts[e + 1][2]) e++;
    out.push(pts[i]); if (e > i) cut(i, e); i = e + 1;
  }
  return out.map(([t, v, r]) => [r10(t), Math.round(v), r]);
}

// ---------- 分享連結：整段譜壓縮後放在網址 # 後面，不經過任何伺服器 ----------
const pipe = async (u8, s) => new Uint8Array(await new Response(new Blob([u8]).stream().pipeThrough(s)).arrayBuffer());
async function encode(c) {
  const z = await pipe(new TextEncoder().encode(JSON.stringify([1, c.n, c.d, c.j, c.m, c.s])), new CompressionStream('deflate-raw'));
  return btoa(String.fromCharCode(...z)).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
}
async function decode(str, D) {
  if (str.length > 30000) throw Error('too long');
  const z = Uint8Array.from(atob(str.replace(/-/g, '+').replace(/_/g, '/')), x => x.charCodeAt(0));
  return clean(JSON.parse(new TextDecoder().decode(await pipe(z, new DecompressionStream('deflate-raw')))), D);
}
function clean([ver, n, d, j, m, s], D) {      // 連結是別人給的：數字夾在範圍內，不認得的丟掉
  if (ver !== 1) throw Error('version');
  const N = (v, a, b) => { v = Number(v); if (!Number.isFinite(v)) throw Error('number'); return clamp(Math.round(v), a, b); };
  d = N(d, 200, MAX);
  const by = (a, b) => a[0] - b[0];
  return {
    n: String(n).slice(0, 20) || '分享的譜', d,
    j: Array.from({ length: 7 }, (_, i) => (j[i] || []).slice(0, 2000).map(p => [N(p[0], 0, d), N(p[1], 0, 100), p[2] ? 1 : 0]).sort(by)),
    m: (m || []).slice(0, 2000).map(p => [N(p[0], 0, d), N(p[1], -100, 100), N(p[2], -100, 100)]).sort(by),
    s: (s || []).slice(0, 300).filter(p => Object.hasOwn(D.sounds, p[1])).map(p => [N(p[0], 0, d), p[1]]).sort(by),
  };
}

export async function createRoll({ D, root, render, send, hear, live, isSim }) {
  root.innerHTML = `<div class="rbar"><h2>表演</h2><div class="clips" role="group" aria-label="選一段譜"></div></div>
    <div class="paper"><canvas aria-label="動作譜：每一列是一個關節，往右是時間"></canvas><p class="hint" hidden>開車、擺姿勢或按動作，一動就開始錄</p></div>
    <div class="rbar rctl">
      <button class="btn primary" data-a="play">播放</button><button class="btn rec" data-a="rec">疊錄</button>
      <span class="clock num"></span><button class="sw" data-a="loop" aria-pressed="false"><i></i>循環</button>
      <span class="grow"></span>
      <button class="btn" data-a="cut" hidden>刪掉這個點</button><button class="btn" data-a="undo" disabled>復原</button>
      <input class="nm" maxlength="20" aria-label="名稱"><button class="btn" data-a="del">刪除</button><button class="btn" data-a="share">分享</button>
    </div>`;
  const q = s => root.querySelector(s), btn = Object.fromEntries([...root.querySelectorAll('[data-a]')].map(b => [b.dataset.a, b]));
  const cv = q('canvas'), g = cv.getContext('2d'), clipsEl = q('.clips'), hint = q('.hint'), nameEl = q('.nm'), clock = q('.clock');

  let mine = []; try { mine = JSON.parse(localStorage.getItem(KEY) || '[]').map(c => clean([1, c.n, c.d, c.j, c.m, c.s], D)); } catch {}
  const save = () => { try { localStorage.setItem(KEY, JSON.stringify(mine)); } catch {} };

  let cur = null, own = false;                 // 現在這段譜；own = 是自己的（內建的一改就自動複製一份）
  let state = 'stop', t0 = 0, at = 0, prev = -1, loop = false, dirty = true;
  let take = null, animEnd = 0, sent = [], sentDrive = null, drove = false, lastAll = 0;
  let plan = null, actual = [], hist = [], heard = [], undo = [], sel = null, drag = null;
  const mute = new Set(isSim() ? [] : [7]);    // 接真機時履帶預設不重播，免得在桌上衝出去

  // ---------- 預測：用和韌體相同的加減速算出舵機實際會走的曲線 ----------
  function predict(c) {
    const E = createEngine(D), dt = 0.02, out = [];
    c.j.forEach((p, i) => { if (p.length) { E.ax[i].pos = p[0][1]; E.ax[i].target = p[0][1]; } });
    for (let t = 0, k = 0; t <= c.d; t += 20, k++) {
      c.j.forEach((p, i) => { const v = sample(p, t); if (v !== null) E.ax[i].target = v; });
      E.step(dt); if (k % 2 === 0) out.push(E.ax.map(a => a.pos));
    }
    return out;                                // 每 40 ms 一筆
  }
  const peaks = {};
  function wave(name) {
    return peaks[name] ??= (() => { const a = render(name), n = 48, w = Math.max(1, Math.floor(a.length / n)); return { ms: a.length / D.SR * 1000, p: Array.from({ length: n }, (_, i) => { let m = 0; for (let k = i * w; k < (i + 1) * w; k += 4) m = Math.max(m, Math.abs(a[k] || 0)); return m / 32768; }) }; })();
  }

  // ---------- 選譜 ----------
  function show(c, isMine) {
    halt(); cur = c; own = isMine; at = 0; actual = []; sel = null; undo = []; changed(false);
  }
  function changed(persist = true) {
    plan = cur ? predict(cur) : null; dirty = true;
    if (persist && own) save();
    ui();
  }
  function touch() {                           // 要改譜了：先記一步，內建的複製成自己的
    if (!own) { cur = copy(cur); cur.n = (cur.n + ' 2').slice(0, 20); mine.push(cur); own = true; }
    undo.push(copy(cur)); if (undo.length > 40) undo.shift(); actual = [];
  }
  function put(c) { Object.assign(cur, copy(c)); }

  function ui() {
    clipsEl.replaceChildren(...[[null, '現場'], ...PRESETS.map(c => [c, c.n]), ...mine.map(c => [c, c.n])].map(([c, n]) => {
      const b = document.createElement('button'); b.textContent = n; b.setAttribute('aria-pressed', c === cur && state !== 'armed' && !(state === 'rec' && !cur));
      b.onclick = () => show(c, mine.includes(c)); return b;
    }));
    const add = document.createElement('button'); add.className = 'new'; add.textContent = '錄新的'; add.onclick = () => { show(null, false); arm(); }; clipsEl.append(add);
    const on = clipsEl.querySelector('[aria-pressed=true]'); if (on) clipsEl.scrollLeft = on.offsetLeft - clipsEl.offsetLeft - 40;
    const busy = state !== 'stop';
    btn.play.textContent = busy ? '停止' : '播放'; btn.play.hidden = !cur && !busy;
    btn.play.classList.toggle('primary', state !== 'rec' && state !== 'armed'); btn.play.classList.toggle('stop', state === 'rec' || state === 'armed');
    btn.rec.hidden = busy || !cur; btn.undo.disabled = !undo.length || busy; btn.cut.hidden = !sel || busy;
    btn.share.hidden = btn.loop.hidden = !cur || state === 'rec'; btn.del.hidden = nameEl.hidden = btn.undo.hidden = !own || busy;
    btn.del.textContent = '刪除'; delete btn.del.dataset.sure;
    if (cur && document.activeElement !== nameEl) nameEl.value = cur.n;
    hint.hidden = state !== 'armed'; root.dataset.state = state;
  }

  // ---------- 播放與錄製共用同一個節拍器 ----------
  const row = i => take && take.j[i].length ? [...(cur ? cur.j[i].filter(p => p[0] < take.j[i][0][0]) : []), ...take.j[i]] : cur ? cur.j[i] : [];
  const drives = () => take && take.m.length ? [...(cur ? cur.m.filter(p => p[0] < take.m[0][0]) : []), ...take.m] : cur ? cur.m : [];
  function start(rec) {
    if (cur && at >= cur.d - 60) at = 0;
    t0 = performance.now() - at; prev = at - 1; sent = []; sentDrive = null; drove = false; lastAll = 0; actual = []; sel = null; animEnd = 0;
    take = rec ? { j: LABEL.slice(0, 7).map(() => []), m: [], s: [] } : null;
    state = rec ? 'rec' : 'play'; ui();
  }
  function arm() { state = 'armed'; ui(); dirty = true; }
  function halt() {
    if (state === 'stop') return;
    const was = state; state = 'stop';
    if (drove) send('walle/cmd/drive', '0,0');
    if (was === 'rec') finish();
    take = null; dirty = true; ui();
  }
  function finish() {
    const any = take.j.some(p => p.length) || take.m.length || take.s.length; if (!any) return;
    const now = Math.max(animEnd, performance.now() - t0), d = cur ? cur.d : r10(clamp(now, 200, MAX));
    if (cur) touch(); else { cur = { n: `第 ${mine.length + 1} 段`, d, j: LABEL.slice(0, 7).map(() => []), m: [], s: [] }; mine.push(cur); own = true; undo = []; }
    const j = LABEL.slice(0, 7).map((_, i) => thin(row(i)).filter(p => p[0] <= d));
    const m = drives().map(([t, a, b]) => [r10(t), a, b]).filter(p => p[0] <= d);
    const s = [...(cur.s || []), ...take.s.map(e => [r10(e[0]), e[1]])].filter(e => e[0] <= d).sort((a, b) => a[0] - b[0]);
    Object.assign(cur, { d, j, m, s }); at = 0; actual = []; take = null; changed();
  }
  setInterval(() => {
    if (state !== 'play' && state !== 'rec') return;
    let t = performance.now() - t0; const end = cur ? cur.d : MAX, last = t >= end; if (last) t = end;
    const all = t - lastAll > 2000 || !sent.length; if (all) lastAll = t;   // 每 2 秒重送一次整個姿勢：掉一則訊息也會補回來，也讓閒置小動作不插隊
    let any = false;
    const msg = LABEL.slice(0, 7).map((_, i) => {
      if (mute.has(i)) return -1;
      const v = sample(row(i), t); if (v === null) return -1;
      const r = Math.round(v); if (!all && r === sent[i]) return -1; sent[i] = r; any = true; return r;
    });
    if (any) send('walle/cmd/pose', msg.join(','));
    if (!mute.has(7) || take?.m.length) { const dv = sampleDrive(drives(), t); if (dv && dv.join() !== sentDrive) { sentDrive = dv.join(); if (dv[0] || dv[1]) drove = true; send('walle/cmd/drive', sentDrive); } }
    if (!mute.has(8)) for (const e of [...(cur?.s || []), ...(take?.s.filter(e => e[2]) || [])]) if (e[0] > prev && e[0] <= t) { send('walle/cmd/sound', e[1]); hear(e[1]); }
    prev = t; at = t;
    if (last) { if (state === 'play' && loop) { t0 = performance.now(); prev = -1; at = 0; actual = []; sent = []; } else { halt(); at = 0; dirty = true; } }
  }, TICK);
  document.addEventListener('visibilitychange', () => document.hidden && halt());

  // ---------- 使用者的操作從這裡經過。回傳 true = 錄音中已代為處理，不用再送 ----------
  function capture(topic, m) {
    const kind = topic.startsWith('walle/cmd/') ? topic.slice(10) : ''; if (!['anim', 'pose', 'drive', 'sound'].includes(kind)) return false;
    const stopMsg = kind === 'drive' && m === '0,0';
    if (state === 'play') { if (kind !== 'sound' && !stopMsg) halt(); return false; }     // 手一碰就把控制權還給人
    if (state === 'armed') {
      if (stopMsg) return false;
      at = 0; start(true); live().target.forEach((v, i) => take.j[i].push([0, clamp(Math.round(v), 0, 100), 0]));
    }
    if (state !== 'rec') return false;
    const t = performance.now() - t0;
    if (kind === 'sound') { take.s.push([t, m, 0]); return false; }
    if (kind === 'drive') {
      const [l, r] = m.split(',').map(Number), e = take.m.at(-1) || [0, 0, 0];
      if (Number.isFinite(l) && Number.isFinite(r) && (l !== e[1] || r !== e[2])) take.m.push([t, l, r]);
      drove = true; sentDrive = `${l},${r}`; return false;
    }
    if (t < animEnd) { take.j = take.j.map(p => p.filter(x => x[0] <= t)); take.s = take.s.filter(x => x[0] <= t); }
    if (kind === 'pose') {
      animEnd = 0;
      m.split(',').forEach((v, i) => { if (+v < 0 || i > 6) return; const l = take.j[i].at(-1); take.j[i].push([t, +v, l && l[3] && t - l[0] < 260 ? 1 : 0, 1]); sent[i] = +v; });
      return false;
    }
    let u = t; for (const f of D.anims[m] || []) { f.p.forEach((v, i) => v >= 0 && take.j[i].push([u, v, 0])); if (f.sound) take.s.push([u + 1, f.sound, 1]); u += f.ms; }
    animEnd = u; return true;
  }

  // ---------- 畫譜 ----------
  let W = 0, H = 0, G = 52, rows = [];
  function size() {
    const b = cv.getBoundingClientRect(), dpr = Math.min(2, devicePixelRatio || 1); W = b.width; H = b.height;
    cv.width = W * dpr; cv.height = H * dpr; g.setTransform(dpr, 0, 0, dpr, 0, 0);
    const top = 16, unit = (H - top * 2) / 9.6; let y = top;
    rows = LABEL.map((_, i) => { const h = i === 8 ? unit * 1.6 : unit, r = { y, h }; y += h; return r; }); dirty = true;
  }
  new ResizeObserver(size).observe(cv);
  const yOf = (i, v) => rows[i].y + 4 + (1 - v / 100) * (rows[i].h - 8);
  const span = () => cur ? cur.d : state === 'rec' ? Math.max(LIVE, performance.now() - t0) : LIVE;
  const xOf = t => G + t / span() * (W - G - 10);
  function line(pts, color, w) { if (pts.length < 2) return; g.beginPath(); pts.forEach(([x, y], k) => k ? g.lineTo(x, y) : g.moveTo(x, y)); g.strokeStyle = color; g.lineWidth = w; g.lineJoin = 'round'; g.stroke(); }
  function drawSound(x, name, on, i) {
    const w = wave(name), r = rows[8], wd = Math.max(6, w.ms / span() * (W - G - 10)), mid = r.y + r.h / 2, n = w.p.length;
    g.fillStyle = on ? C.rust : C.ink; g.beginPath(); g.moveTo(x, mid);
    w.p.forEach((p, k) => g.lineTo(x + (k + .5) / n * wd, mid - 1 - p ** .8 * (r.h / 2 - 3)));
    for (let k = n - 1; k >= 0; k--) g.lineTo(x + (k + .5) / n * wd, mid + 1 + w.p[k] ** .8 * (r.h / 2 - 3));
    g.closePath(); g.fill();
  }
  function draw() {
    const now = performance.now(), roll = !cur && state !== 'rec', sp = span();
    g.fillStyle = C.paper; g.fillRect(0, 0, W, H);
    // 走紙孔：現場模式會跟著時間走
    g.fillStyle = C.hole; const off = roll ? (now / LIVE * (W - G - 10)) % 18 : 0;
    for (let x = G - off + 9; x < W; x += 18) { if (x < G) continue; for (const y of [4, H - 9]) { g.beginPath(); g.roundRect(x - 4, y, 8, 5, 2); g.fill(); } }
    g.font = '500 12px Barlow,"Noto Sans TC",sans-serif'; g.textBaseline = 'middle';
    rows.forEach((r, i) => {
      g.fillStyle = C.faint; g.fillRect(G, r.y + r.h - .5, W - G, 1);
      const off = mute.has(i); g.fillStyle = off ? '#a89f89' : C.soft; g.textAlign = 'left'; g.fillText(LABEL[i], 8, r.y + r.h / 2);
      if (off) g.fillRect(6, r.y + r.h / 2, g.measureText(LABEL[i]).width + 4, 1.3);
    });
    const sec = sp > 25000 ? 5000 : 1000; g.fillStyle = C.faint;
    if (!roll) for (let t = sec; t < sp; t += sec) g.fillRect(xOf(t), rows[0].y, 1, rows[8].y + rows[8].h - rows[0].y);
    g.save(); g.beginPath(); g.rect(G - 5, 0, W - G + 5, H); g.clip();

    if (roll) {                                 // 現場：最近 12 秒的實際動作往左流
      const X = a => G + (1 - (now - a) / LIVE) * (W - G - 10);
      while (hist.length > 2 && hist[1].a < now - LIVE) hist.shift();
      while (heard.length && heard[0][0] < now - LIVE - 2000) heard.shift();
      const L = hist.at(-1), h = L ? [...hist, { ...L, a: now }] : [];
      for (let i = 0; i < 7; i++) line(h.map(p => [X(p.a), yOf(i, p.p[i])]), C.ink, 1.6);
      for (const k of [0, 1]) line(h.map(p => [X(p.a), yOf(7, 50 + p.m[k] / 2)]), k ? C.soft : C.ink, 1.6);
      for (const [a, n] of heard) if (a <= now) drawSound(X(a), n, false);
    } else {
      const dvs = drives();
      for (let i = 0; i < 7; i++) {
        g.globalAlpha = mute.has(i) ? .25 : 1; const pts = row(i);
        if (state !== 'rec' && plan) line(plan.map((p, k) => [xOf(k * 40), yOf(i, p[i])]), C.ink, 1.6);
        else { const s = []; const lim = state === 'rec' && !cur ? now - t0 : sp; for (let t = 0; t <= lim; t += 60) { const v = sample(pts, t); if (v !== null) s.push([xOf(t), yOf(i, v)]); } line(s, take?.j[i].length ? C.rust : C.ink, 1.6); }
        if (state === 'stop') pts.forEach((p, k) => { const on = sel && sel.r === i && sel.k === k; g.fillStyle = on ? C.rust : C.ink; g.beginPath(); g.arc(xOf(p[0]), yOf(i, p[1]), on ? 5.5 : 3, 0, 7); g.fill(); });
      }
      g.globalAlpha = mute.has(7) ? .25 : 1;
      for (const k of [1, 2]) { const s = []; const lim = state === 'rec' && !cur ? now - t0 : sp; dvs.forEach((e, n) => { const nx = dvs[n + 1]?.[0] ?? lim; s.push([xOf(e[0]), yOf(7, 50 + e[k] / 2)], [xOf(nx), yOf(7, 50 + e[k] / 2)]); }); line([[xOf(0), yOf(7, 50)], [xOf(dvs[0]?.[0] ?? lim), yOf(7, 50)], ...s], k === 1 ? C.ink : C.soft, 1.6); }
      g.globalAlpha = mute.has(8) ? .25 : 1;
      (cur?.s || []).forEach((e, k) => drawSound(xOf(e[0]), e[1], sel && sel.r === 8 && sel.k === k));
      (take?.s || []).filter(e => e[0] <= now - t0).forEach(e => drawSound(xOf(e[0]), e[1], true));
      g.globalAlpha = 1;
      if (state !== 'rec') for (let i = 0; i < 7; i++) line(actual.map(a => [xOf(a[0]), yOf(i, a[1][i])]), C.rust, 2);   // 紅線：WALL-E 回報的回報位置
      g.fillStyle = state === 'rec' ? C.rust : C.yellow; g.fillRect(xOf(state === 'rec' ? now - t0 : at) - 1.5, 0, 3, H);
    }
    g.restore();
    const f = t => (t / 1000).toFixed(1); clock.textContent = cur ? `${f(at)}／${f(cur.d)} 秒` : state === 'rec' ? `${f(now - t0)} 秒` : '';
  }
  (function loopDraw() { if (W && (dirty || state !== 'stop' || !cur)) { dirty = false; draw(); } requestAnimationFrame(loopDraw); })();

  // ---------- 在譜上直接改 ----------
  const pos = e => { const b = cv.getBoundingClientRect(); return [e.clientX - b.left, e.clientY - b.top]; };
  function hit(x, y, R) {
    if (!cur || state !== 'stop') return null; let best = null, bd = R;
    cur.j.forEach((p, i) => p.forEach((pt, k) => { const d = Math.hypot(xOf(pt[0]) - x, yOf(i, pt[1]) - y); if (d < bd) { bd = d; best = { r: i, k }; } }));
    if (!best && y >= rows[8].y) cur.s.forEach((e, k) => { const a = xOf(e[0]), b = a + Math.max(12, wave(e[1]).ms / cur.d * (W - G - 10)); if (x >= a - 3 && x <= b) best = { r: 8, k }; });
    return best;
  }
  const rowAt = y => rows.findIndex(r => y >= r.y && y < r.y + r.h);
  cv.addEventListener('touchstart', e => { const [x, y] = pos(e.touches[0]); if (x > G && hit(x, y, 18)) e.preventDefault(); }, { passive: false });
  cv.addEventListener('pointerdown', e => {
    const [x, y] = pos(e), i = rowAt(y);
    if (x < G - 6) { if (i >= 0) { mute.has(i) ? mute.delete(i) : mute.add(i); if (i === 7 && mute.has(7) && drove) { send('walle/cmd/drive', '0,0'); sentDrive = null; } dirty = true; } return; }
    if (!cur || state !== 'stop') return;
    const h = hit(x, y, e.pointerType === 'touch' ? 18 : 10); sel = h; dirty = true;
    if (h) { drag = { x, y, moved: false }; cv.setPointerCapture(e.pointerId); } else { at = clamp((x - G) / (W - G - 10) * cur.d, 0, cur.d); }
    ui();
  });
  cv.addEventListener('pointermove', e => {
    const [x, y] = pos(e);
    if (!drag) { cv.style.cursor = x < G - 6 ? 'pointer' : hit(x, y, 10) ? 'grab' : cur ? 'text' : 'default'; return; }
    if (!drag.moved) { if (Math.hypot(x - drag.x, y - drag.y) < 3) return; drag.moved = true; touch(); }
    const t = r10(clamp((x - G) / (W - G - 10) * cur.d, 0, cur.d));
    if (sel.r === 8) cur.s[sel.k][0] = t;
    else { const p = cur.j[sel.r], pt = p[sel.k]; pt[0] = clamp(t, p[sel.k - 1] ? p[sel.k - 1][0] + 10 : 0, p[sel.k + 1] ? p[sel.k + 1][0] - 10 : cur.d); pt[1] = Math.round(clamp((1 - (y - rows[sel.r].y - 4) / (rows[sel.r].h - 8)) * 100, 0, 100)); }
    plan = predict(cur); dirty = true;
  });
  const drop = () => { if (drag?.moved) { if (sel.r === 8) { const e = cur.s[sel.k]; cur.s.sort((a, b) => a[0] - b[0]); sel.k = cur.s.indexOf(e); } changed(); } drag = null; };
  cv.addEventListener('pointerup', drop); cv.addEventListener('pointercancel', drop);
  cv.addEventListener('dblclick', e => {
    const [x, y] = pos(e), i = rowAt(y); if (!cur || state !== 'stop' || x < G || i < 0 || i > 6 || hit(x, y, 10)) return;
    touch(); const t = r10((x - G) / (W - G - 10) * cur.d), v = Math.round(clamp((1 - (y - rows[i].y - 4) / (rows[i].h - 8)) * 100, 0, 100));
    cur.j[i].push([t, v, 0]); cur.j[i].sort((a, b) => a[0] - b[0]); sel = { r: i, k: cur.j[i].findIndex(p => p[0] === t) }; changed();
  });
  function cutSel() { if (!sel || state !== 'stop') return; const s = sel; touch(); (s.r === 8 ? cur.s : cur.j[s.r]).splice(s.k, 1); sel = null; changed(); }
  function back() { if (!undo.length || state !== 'stop') return; put(undo.pop()); sel = null; actual = []; changed(); }
  addEventListener('keydown', e => {
    if (/^(INPUT|DIALOG)$/.test(e.target.tagName) && e.target.type !== 'range') return;
    if ((e.key === 'Delete' || e.key === 'Backspace') && sel) { e.preventDefault(); cutSel(); }
    else if (e.key.toLowerCase() === 'z' && (e.ctrlKey || e.metaKey)) { e.preventDefault(); back(); }
    else if (e.key === ' ') halt();              // 空白鍵永遠是停
  });

  btn.play.onclick = () => state === 'stop' ? start(false) : halt();
  btn.rec.onclick = () => { at = 0; start(true); };
  btn.loop.onclick = () => { loop = !loop; btn.loop.setAttribute('aria-pressed', loop); };
  btn.cut.onclick = cutSel; btn.undo.onclick = back;
  btn.del.onclick = () => { if (!btn.del.dataset.sure) { btn.del.dataset.sure = 1; btn.del.textContent = '確定刪除？'; return; } mine = mine.filter(c => c !== cur); save(); show(PRESETS[0], false); };
  nameEl.onchange = () => { cur.n = nameEl.value.trim() || cur.n; changed(); };
  btn.share.onclick = async () => {
    const url = new URL('#p=' + await encode(cur), location.href).href; let msg = '已複製連結';
    try { if (matchMedia('(pointer:coarse)').matches && navigator.share) { await navigator.share({ title: `WALL-E：${cur.n}`, url }); msg = '已分享'; } else await navigator.clipboard.writeText(url); }
    catch (e) { if (e.name === 'AbortError') return; prompt('複製這個連結', url); return; }
    btn.share.textContent = msg; setTimeout(() => btn.share.textContent = '分享', 1800);
  };

  async function fromLink() {
    const m = location.hash.match(/^#p=([\w-]+)$/); if (!m) return false;
    try {
      const c = await decode(m[1], D), key = JSON.stringify(c); let same = mine.find(x => JSON.stringify(x) === key);
      if (!same) { same = c; mine.push(c); save(); }
      history.replaceState(null, '', location.pathname + location.search); show(same, true); return true;
    } catch { return false; }
  }
  addEventListener('hashchange', fromLink);
  if (!await fromLink()) show(PRESETS[0], false);

  return {
    capture, busy: () => state === 'play' || state === 'rec',
    actual(p, m) { const a = performance.now(); hist.push({ a, p, m }); if (state === 'play') actual.push([a - t0, p]); },
    heard(topic, m) {
      const a = performance.now();
      if (topic === 'walle/cmd/sound' && Object.hasOwn(D.sounds, m)) heard.push([a, m]);
      else if (topic === 'walle/cmd/anim' && Object.hasOwn(D.anims, m)) { let u = a; for (const f of D.anims[m]) { if (f.sound) heard.push([u, f.sound]); u += f.ms; } }
    },
  };
}
