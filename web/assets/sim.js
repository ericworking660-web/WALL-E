// 模擬模式：在瀏覽器裡假裝有感測頭和 WALL-E，行為和真的韌體一樣（同一份動作表）
import { createEngine } from '../walle_engine.js';
export async function startSim(emit, root) {
  const D = await (await fetch(new URL('walle_data.json', root))).json();
  const E = createEngine(D), rnd = (a, b) => a + Math.floor(Math.random() * (b - a));
  let target = [0, 0], now = [0, 0], lastHb = 0, idle = true, lastCmd = Date.now(), nextIdle = 0, lastPose = 0, led = 0;
  let dist = 80, phase = 0;
  // 感測頭：每 3 秒一筆，偶爾有東西靠近
  const sensor = () => {
    phase += 0.35; dist = Math.max(6, 90 + 60 * Math.sin(phase) + rnd(-8, 8) - (Math.random() < 0.12 ? 75 : 0));
    const d = +dist.toFixed(1);
    emit('sensor/data', JSON.stringify({ time: new Date().toISOString().slice(0, 19), temperature: +(25 + Math.random() * 2).toFixed(1), humidity: +(60 + Math.random() * 3).toFixed(1), distance: d, alert: d < 20 ? 1 : 0 }));
  };
  sensor(); setInterval(sensor, 3000);
  emit('light', 'light=0');
  E.startAnim('boot', () => {});
  const onCmd = (t, m) => {
    lastCmd = Date.now();
    if (t === 'walle/heartbeat') { lastHb = Date.now(); return; }
    if (t === 'walle/cmd/anim') E.startAnim(m, () => {});
    else if (t === 'walle/cmd/idle') idle = m[0] === '1';
    else if (t === 'walle/cmd/pose') m.split(',').forEach((v, i) => { if (+v >= 0 && i < 7) E.setTarget(i, +v); });
    else if (t === 'walle/cmd/drive') {
      lastHb = Date.now();
      const S = 60, map = { f: [S, S], b: [-S, -S], l: [-S, S], r: [S, -S], s: [0, 0] };
      target = map[m] || m.split(',').map(Number).map(v => Math.max(-100, Math.min(100, v || 0)));
    } else if (t === 'control') {
      if (m[0] === 'b') E.startAnim('greet', () => {});
      else if (m === '1' || m === '0') { led = +m; emit('light', 'light=' + m); }
    }
  };
  let last = Date.now();
  setInterval(() => {
    const t = Date.now(), dt = (t - last) / 1000; last = t;
    if (idle && !E.anim && t - lastCmd > 5000 && t > nextIdle) {
      if (rnd(0, 2)) E.ax[0].target = rnd(30, 71);
      if (rnd(0, 3) === 0) E.ax[1].target = rnd(10, 45);
      if (rnd(0, 2)) { const e = rnd(15, 60); E.ax[3].target = e; E.ax[4].target = rnd(0, 2) ? e : 75 - e; }
      nextIdle = t + rnd(1500, 4500);
    }
    E.step(dt);
    if (t - lastHb > 1000) target = [0, 0];
    for (let s = 0; s < 2; s++) { const d = target[s] - now[s], m = 250 * dt; now[s] += Math.max(-m, Math.min(m, d)); }
    const moving = now[0] || now[1] || E.ax.some(a => a.vel || a.pos !== a.target);
    if (t - lastPose > (moving ? 100 : 1000)) {
      lastPose = t;
      emit('walle/pose', [...E.ax.map(a => Math.round(a.pos)), Math.round(now[0]), Math.round(now[1]), ...E.ax.map(a => Math.round(a.target))].join(','));
    }
  }, 20);
  const state = () => emit('walle/state', JSON.stringify({ online: true, pose: E.ax.map(a => Math.round(a.pos)), drive: now.map(Math.round), anim: E.anim || '', idle: +idle, sim: true }));
  state(); setInterval(state, 2000);
  return onCmd;
}
