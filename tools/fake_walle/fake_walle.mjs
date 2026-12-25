// 假 WALL-E：行為和 firmware/walle_body 一樣（同一份動作表與加減速），只是跑在電腦上
// 用法：npm install；node fake_walle.mjs [mqtt://localhost:1883] [帳號] [密碼]
import fs from 'node:fs';
import mqtt from 'mqtt';
import { createEngine } from '../../web/walle_engine.js';

const [url = 'mqtt://localhost:1883', username = 'john', password = '123'] = process.argv.slice(2);
const D = JSON.parse(fs.readFileSync(new URL('../../web/walle_data.json', import.meta.url)));
const E = createEngine(D);
const c = mqtt.connect(url, { username, password, will: { topic: 'walle/state', payload: '{"online":false}', retain: true } });
let target = [0, 0], now = [0, 0], lastHb = 0, idle = true, lastCmd = Date.now(), nextIdle = 0, lastPose = 0;
const rnd = (a, b) => a + Math.floor(Math.random() * (b - a));

c.on('connect', () => { console.log('已連上', url); c.subscribe(['walle/cmd/#', 'walle/heartbeat', 'control']); E.startAnim('boot', s => console.log('♪', s)); });
c.on('error', e => console.log('MQTT 錯誤：', e.message));
c.on('message', (t, b) => {
  const m = b.toString();
  if (t === 'walle/heartbeat') { lastHb = Date.now(); return; }
  lastCmd = Date.now();   // 心跳不算操作
  console.log(t, m);
  if (t === 'walle/cmd/anim') E.startAnim(m, s => console.log('♪', s));
  else if (t === 'walle/cmd/sound') console.log('♪', m);
  else if (t === 'walle/cmd/idle') idle = m[0] === '1';
  else if (t === 'walle/cmd/pose') m.split(',').forEach((v, i) => { if (+v >= 0 && i < 7) E.setTarget(i, +v); });
  else if (t === 'walle/cmd/drive') {
    lastHb = Date.now();
    const S = 60, map = { f: [S, S], b: [-S, -S], l: [-S, S], r: [S, -S], s: [0, 0] };
    target = map[m] || m.split(',').map(Number).map(v => Math.max(-100, Math.min(100, v || 0)));
  } else if (t === 'control' && m[0] === 'b') E.startAnim('greet', s => console.log('♪', s));
});

let last = Date.now();
setInterval(() => {
  const t = Date.now(), dt = (t - last) / 1000; last = t;
  if (idle && !E.anim && t - lastCmd > 5000 && t > nextIdle) {          // 閒置小動作（和韌體同一套規則）
    if (rnd(0, 2)) E.ax[0].target = rnd(30, 71);
    if (rnd(0, 3) === 0) E.ax[1].target = rnd(10, 45);
    if (rnd(0, 2)) { const e = rnd(15, 60); E.ax[3].target = e; E.ax[4].target = rnd(0, 2) ? e : 75 - e; }
    nextIdle = t + rnd(1500, 4500);
  }
  E.step(dt);
  if (t - lastHb > 1000) target = [0, 0];                               // 斷線保護
  for (let s = 0; s < 2; s++) { const d = target[s] - now[s], m = 250 * dt; now[s] += Math.max(-m, Math.min(m, d)); }
  const moving = now[0] || now[1] || E.ax.some(a => a.vel || a.pos !== a.target);
  if (c.connected && t - lastPose > (moving ? 100 : 1000)) {
    lastPose = t;
    c.publish('walle/pose', [...E.ax.map(a => Math.round(a.pos)), Math.round(now[0]), Math.round(now[1]), ...E.ax.map(a => Math.round(a.target))].join(','));
  }
}, 20);
setInterval(() => c.connected && c.publish('walle/state', JSON.stringify({ online: true, pose: E.ax.map(a => Math.round(a.pos)), drive: now.map(Math.round), anim: E.anim || '', idle: +idle, fake: true }), { retain: true }), 2000);
