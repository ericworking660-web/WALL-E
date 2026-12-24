// 比對瀏覽器版（walle_engine.js）和 C++ 版（render.cpp 產生的 WAV、timeline.csv）是否一致
// 用法：node verify_js.mjs <render 輸出的資料夾>
import fs from 'node:fs';
import { createEngine } from '../../web/walle_engine.js';
const dir = process.argv[2] || 'out';
const D = JSON.parse(fs.readFileSync(new URL('../../web/walle_data.json', import.meta.url)));
const E = createEngine(D);
let bad = 0;
const env = a => { const o = []; for (let i = 0; i < a.length; i += 160) { let m = 0; for (let k = i; k < Math.min(a.length, i + 160); k++) m = Math.max(m, Math.abs(a[k])); o.push(m); } return o; };
const corr = (a, b) => { const n = Math.min(a.length, b.length); let ma = 0, mb = 0; for (let i = 0; i < n; i++) { ma += a[i]; mb += b[i]; } ma /= n; mb /= n;
  let s = 0, sa = 0, sb = 0; for (let i = 0; i < n; i++) { s += (a[i] - ma) * (b[i] - mb); sa += (a[i] - ma) ** 2; sb += (b[i] - mb) ** 2; } return s / Math.sqrt(sa * sb || 1); };
Object.keys(D.sounds).forEach((name, id) => {
  const wav = fs.readFileSync(`${dir}/${name}.wav`); const c = new Int16Array(wav.buffer.slice(wav.byteOffset + 44, wav.byteOffset + wav.length));
  const j = E.render(name, id + 7);
  let exact = 0; for (let i = 0; i < Math.min(c.length, j.length); i++) if (Math.abs(c[i] - j[i]) <= 2) exact++;
  const r = corr(env(c), env(j)), ok = c.length === j.length && r > 0.98;
  if (!ok) bad++;
  console.log(`${ok ? 'OK ' : 'BAD'} ${name.padEnd(9)} len ${c.length}/${j.length}  envelope r=${r.toFixed(4)}  samples within ±2: ${(100 * exact / c.length).toFixed(1)}%`);
});
// 動作：照 timeline.cpp 的順序重跑，逐格比對舵機位置
const rows = fs.readFileSync(`${dir}/timeline.csv`, 'utf8').trim().split('\n').slice(1).map(l => l.split(','));
const E2 = createEngine(D); let maxErr = 0, r = 0;
const rec = () => { for (let i = 0; i < D.NS; i++) maxErr = Math.max(maxErr, Math.abs(E2.ax[i].pos - +rows[r][2 + i])); r++; };
for (const name of ['boot', 'greet', 'curious', 'happy', 'sad', 'startled', 'no']) {
  for (const f of D.anims[name]) {
    f.p.forEach((v, i) => { if (v >= 0) E2.ax[i].target = v; });
    for (let s = 0; s < Math.floor(f.ms / 20); s++) { E2.step(0.02); rec(); }
  }
  for (let s = 0; s < 25; s++) { E2.step(0.02); rec(); }
}
const motionOk = r === rows.length && maxErr < 0.05;
if (!motionOk) bad++;
console.log(`${motionOk ? 'OK ' : 'BAD'} 動作  ${r}/${rows.length} 格，最大誤差 ${maxErr.toFixed(4)}（0–100 單位）`);
console.log(bad ? `${bad} 項不一致` : '瀏覽器版和 ESP32 版一致');
process.exit(bad ? 1 : 0);
