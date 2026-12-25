// 跟人學揮手。輸入：鏡頭抓到的人體關鍵點（MediaPipe Pose，33 點）。輸出：他右手此刻的位置，以及學到的揮手曲線。
// 這裡沒有任何預設的揮手；learned 是空的時候，他就是不會。
export const HOME = 40, STEP = 50;              // 手的平常位置（0–100）；曲線每 50 ms 一點
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));

// 一隻手臂 → { up 手腕比肩膀高多少（以軀幹長為單位）, swing 前臂左右擺, ok }
function arm(p, sh, el, wr, body) {
  const ok = [sh, el, wr].every(i => (p[i].visibility ?? 1) > .5); if (!ok) return null;
  const f = Math.hypot(p[wr].x - p[el].x, p[wr].y - p[el].y) || 1;
  return { up: (p[sh].y - p[wr].y) / body, over: (p[el].y - p[wr].y) / f, swing: (p[wr].x - p[el].x) / f };
}
export function read(p) {                       // p 的 x、y 要用同樣的單位（像素），不是 0–1
  if (!p) return null;
  const w = Math.hypot(p[11].x - p[12].x, p[11].y - p[12].y), hip = (p[23].visibility ?? 0) > .5 && (p[24].visibility ?? 0) > .5;
  const body = hip ? Math.hypot((p[11].x + p[12].x - p[23].x - p[24].x) / 2, (p[11].y + p[12].y - p[23].y - p[24].y) / 2) : w * 1.4;
  const a = [arm(p, 11, 13, 15, body), arm(p, 12, 14, 16, body)].filter(Boolean).sort((x, y) => y.up - x.up);
  return { arm: a[0] || null };                 // 哪隻手舉得高就跟哪隻
}

export function createLearner({ learned = [], onLearn = () => {} } = {}) {
  let y = HOME, sw = 0, mid = null, raised = false, buf = [], here = false, lastSeen = -1e9, firstSeen = 0, goneFor = Infinity, lost = 0;
  let prev = 0; const ease = (dt, tau) => 1 - Math.exp(-dt / tau);           // 照時間平滑：快電腦、慢手機學到的都一樣
  function toPose(a, dt) {
    if (mid === null) mid = a.swing; mid += (a.swing - mid) * ease(dt, 900);  // 每個人手擺的中心不同，慢慢對準
    sw += (a.swing - mid - sw) * ease(dt, 25);
    const lift = clamp((a.up + .55) / 1.1, 0, 1);                           // 手腕在腰上方開始算，過頭頂是滿
    return clamp(HOME + lift * 34 + sw * 42 * clamp(a.over, 0, 1), 0, 100);
  }
  function turns(c) {                           // 來回擺了幾次（忽略小抖動）
    let n = 0, dir = 0, hi = c[0], lo = c[0];
    for (const v of c) {
      hi = Math.max(hi, v); lo = Math.min(lo, v);
      if (dir <= 0 && v - lo > 7) { if (dir) n++; dir = 1; hi = v; } else if (dir >= 0 && hi - v > 7) { if (dir) n++; dir = -1; lo = v; }
    }
    return n;
  }
  function finish() {
    const raw = buf; buf = []; if (raw.length < 8) return null;
    const t0 = raw[0][0], dur = Math.min(6000, raw.at(-1)[0] - t0), c = [];
    for (let t = 0, i = 0; t <= dur; t += STEP) { while (i + 2 < raw.length && raw[i + 1][0] - t0 < t) i++; const [a, va] = raw[i], [b, vb] = raw[i + 1]; c.push(va + (vb - va) * clamp((t0 + t - a) / Math.max(1, b - a), 0, 1)); }
    if (dur < 600 || turns(c) < 3) return null;                              // 只是舉手或伸懶腰，不算揮手
    const curve = [...c]; while (Math.abs(curve.at(-1) - HOME) > 4) curve.push(curve.at(-1) + (HOME - curve.at(-1)) * .35); curve.push(HOME);
    while (Math.abs(curve[0] - HOME) > 4) curve.unshift(curve[0] + (HOME - curve[0]) * .35); curve.unshift(HOME);
    const g = curve.map(v => Math.round(v)); learned = [...learned, g].slice(-5); onLearn(g, learned); return g;
  }
  // 回傳 { y 手的位置, follow 現在要不要跟, learned 剛學會的曲線, arrive 有人來了 }
  function see(t, p) {
    const dt = clamp(t - prev, 1, 300); prev = t;
    const r = read(p), out = { y, follow: raised };
    if (r) { if (!here) { firstSeen ||= t; if (t - firstSeen > 500) { here = true; out.arrive = goneFor; } } lastSeen = t; }
    else { if (!here) firstSeen = 0; if (here && t - lastSeen > 4000) { here = false; firstSeen = 0; } if (!here) goneFor = t - lastSeen; }
    const a = r?.arm;
    if (a) { lost = t; const up = raised ? a.over > -.1 && a.up > -.6 : a.over > .35 && a.up > -.35;
      if (up) { if (!raised) { raised = true; mid = null; sw = 0; buf = [[t, y]]; } y += (toPose(a, dt) - y) * ease(dt, 30); buf.push([t, y]); if (buf.at(-1)[0] - buf[0][0] > 6000) { out.learned = finish(); buf = [[t, y]]; } }
      else if (raised) { raised = false; out.learned = finish(); } }
    else if (raised && t - lost > 600) { raised = false; out.learned = finish(); }
    if (!raised) y += (HOME - y) * ease(dt, 90);
    out.y = y; out.follow = raised || Math.abs(y - HOME) > 1; return out;
  }
  return { see, get learned() { return learned; }, pick: (rnd = Math.random) => learned.length ? learned[learned.length - 1 - Math.floor(rnd() * rnd() * learned.length)] : null, forget() { learned = []; } };
}
