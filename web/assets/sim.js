// 模擬模式：在瀏覽器裡假裝有感測頭和 WALL-E，行為和真的韌體一樣（同一份動作表）
import { createEngine } from '../walle_engine.js';
export async function startSim(emit, root) {
  const D = await (await fetch(new URL('walle_data.json', root))).json();
  const E = createEngine(D), rnd = (a, b) => a + Math.floor(Math.random() * (b - a));
  let target = [0, 0], now = [0, 0], lastHb = 0, idle = true, lastCmd = Date.now(), nextIdle = 0, lastPose = 0, led = 0;
  const hold = Array(7).fill(null);
  let dist = 80, phase = 0, lastDist = -1, lastReact = 0;
  // 感測頭：每 3 秒一筆，偶爾有東西靠近
  const sensor = () => {
    phase += 0.35; dist = Math.max(6, 90 + 60 * Math.sin(phase) + rnd(-8, 8) - (Math.random() < 0.12 ? 75 : 0));
    const d = +dist.toFixed(1);
    react(d);
    emit('sensor/data', JSON.stringify({ time: new Date().toISOString().slice(0, 19), temperature: +(25 + Math.random() * 2).toFixed(1), humidity: +(60 + Math.random() * 3).toFixed(1), distance: d, alert: d < 20 ? 1 : 0 }));
  };
  // 和韌體一樣：有東西靠近會好奇、太近嚇一跳、人走了會失落
  function react(d) {
    const calm = idle && !E.anim && Date.now() - lastCmd > 3000 && Date.now() - lastReact > 6000;
    if (calm && lastDist > 0) {
      if (d < 20 && lastDist >= 20) { E.startAnim('startled', () => {}); lastReact = Date.now(); }
      else if (d < 60 && lastDist >= 60) { E.startAnim('curious', () => {}); lastReact = Date.now(); }
      else if (d > 100 && lastDist <= 60 && Math.random() < .5) { E.startAnim(Math.random() < .5 ? 'sad' : 'rest', () => {}); lastReact = Date.now(); }
    }
    lastDist = d;
  }
  sensor(); setInterval(sensor, 3000);
  emit('light', 'light=0');
  E.startAnim('boot', () => {});
  const onCmd = (t, m) => {
    if (t === 'walle/heartbeat') { lastHb = Date.now(); return; }   // 心跳不算操作，否則網頁開著就永遠不會閒置
    lastCmd = Date.now();
    if (t === 'walle/cmd/anim') E.startAnim(m, () => {});
    else if (t === 'walle/cmd/idle') idle = m[0] === '1';
    else if (t === 'walle/cmd/raw') { const [i, us] = m.split(',').map(Number); if (m === 'release') hold.fill(null); else if (i >= 0 && i < 7 && us > 0) hold[i] = Math.max(0, Math.min(100, (us - 1100) / 8)); }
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
    if (idle && !E.anim && t - lastCmd > 5000 && t > nextIdle && hold.every(v => v === null)) {
      if (rnd(0, 2)) E.ax[0].target = rnd(30, 71);
      if (rnd(0, 3) === 0) E.ax[1].target = rnd(10, 45);
      if (rnd(0, 2)) { const e = rnd(15, 60); E.ax[3].target = e; E.ax[4].target = rnd(0, 2) ? e : 75 - e; }
      nextIdle = t + rnd(1500, 4500);
    }
    E.step(dt); hold.forEach((v, i) => { if (v !== null) E.ax[i].pos = v; });
    if (t - lastHb > 1000) target = [0, 0];
    for (let s = 0; s < 2; s++) { const d = target[s] - now[s], m = 250 * dt; now[s] += Math.max(-m, Math.min(m, d)); }
    const moving = now[0] || now[1] || E.ax.some(a => a.vel || a.pos !== a.target);
    if (t - lastPose > (moving ? 100 : 1000)) {
      lastPose = t;
      emit('walle/pose', [...E.ax.map(a => Math.round(a.pos)), Math.round(now[0]), Math.round(now[1]), ...E.ax.map(a => Math.round(a.target))].join(','));
    }
  }, 20);
  const state = () => emit('walle/state', JSON.stringify({ online: true, pose: E.ax.map(a => Math.round(a.pos)), drive: now.map(Math.round), anim: E.anim || '', idle: +idle, sim: true, cal: Array.from({ length: 7 }, () => [1100, 1900]) }));
  state(); setInterval(state, 2000);
  return onCmd;
}
