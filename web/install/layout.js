// 機身內部安裝配置（單位 mm）
// 座標和原作者 STL 組裝檔相同：x 向 WALL-E 的左手為正、y 向上、z 向前（前蓋方向）為正。
// 機身內部空間、開孔、禁區是從原設計零件檔量出來的；零件尺寸標「估」的請用實物量過再改。
// 改這個檔案後重新整理 install/index.html，干涉檢查和線長會自動重算。

// 機身內部（面板內表面）：側板內面 x=±64.7、底板上面 y=69.7、頂板下面 y=195.7、背板內面 z=-59、前蓋內面 z=58.2
export const BODY = { min: [-64.7, 69.7, -59], max: [64.7, 195.7, 58.2] };

// 面板上的開孔（從零件檔量出）
export const OPENINGS = [
  { id: 'door',   name: '前艙門開口',       face: 'front', x: [-60.7, 60.3], y: [74.2, 157.7] },
  { id: 'window', name: '前蓋方窗（放鏡頭）', face: 'front', x: [3.0, 26.5], y: [167.4, 199.9] },
  { id: 'grille', name: '前蓋格柵（12 條細縫）', face: 'front', x: [-25.0, -5.2], y: [184.2, 197.9] },
  { id: 'neck',   name: '頂板脖子開孔（頭部的線從這裡下來）', face: 'top', x: [-15.8, 15.7], z: [-41.3, -7.8] },
  { id: 'holeL',  name: '要自己鑽：左馬達線孔 Ø8', face: 'bottom', x: [41, 49], z: [-29, -21], drill: true },
  { id: 'holeR',  name: '要自己鑽：右馬達線孔 Ø8', face: 'bottom', x: [-49, -41], z: [-29, -21], drill: true },
];

// 會動或原本就有的東西，不能放零件（從原設計零件檔量出）
export const KEEPOUT = [
  { id: 'neck',  name: '脖子下段機構（會轉動）', min: [-17.5, 164.4, -44.0], max: [17.5, 195.7, 49.3] },
  { id: 'armL',  name: '左手舵機支架',          min: [50.2, 172.3, -56.4],  max: [64.7, 195.7, -3.2] },
  { id: 'armR',  name: '右手舵機支架',          min: [-64.7, 172.3, -56.4], max: [-50.2, 195.7, -3.2] },
];

// 零件：center 中心、size 在 x/y/z 三個方向的長度；est = 尺寸是估的
export const PARTS = [
  { id: 'bat',  name: '3S 2200mAh 鋰電池', center: [0, 88, 37],      size: [106, 25, 34], color: '#3b6ea5', est: true,
    note: '平躺在前艙門後面，下面墊一片約 5 mm 的托板，打開艙門就能抽出來換。' },
  { id: 'fuse', name: '10A 保險絲座',       center: [-42, 78, 12],    size: [30, 12, 12],  color: '#c62828', est: true,
    note: '串在電池紅線上，靠近電池。' },
  { id: 'blk',  name: '分電端子（6 位）',    center: [0, 80, -20],     size: [75, 18, 22],  color: '#616161', est: true,
    note: '鎖在底板後半，+ 排朝前、− 排朝後。' },
  { id: 'L',    name: '左驅動板 IBT-2',      center: [30, 110, -46.5], size: [50, 50, 25],  color: '#1e63c4', texture: 'bts.svg',
    note: '散熱片朝前，用 M3 銅柱鎖在背板內側。' },
  { id: 'R',    name: '右驅動板 IBT-2',      center: [-30, 110, -46.5], size: [50, 50, 25], color: '#1e63c4', texture: 'bts.svg',
    note: '和左板並排。' },
  { id: 'pca',  name: 'PCA9685',            center: [0, 152, -54],    size: [62.2, 25.4, 10], color: '#2a5db0', texture: 'pca.svg',
    note: '鎖在背板上半部，舵機插頭朝上，離手臂、脖子舵機都近。' },
  { id: 'py',   name: 'PY-1205（舵機 5V）',  center: [-47, 154, -48],  size: [30, 26, 20],  color: '#37474f', est: true,
    note: 'PCA9685 旁邊，輸出線短。' },
  { id: 'm5',   name: 'mini560（ESP32 5V）', center: [47, 154, -52],   size: [22, 18, 6],   color: '#263238', est: true,
    note: 'PCA9685 另一邊。' },
  { id: 'esp',  name: 'ESP32-S3-CAM',       center: [57, 149, 12],    size: [15, 28.3, 62.6], color: '#1d1d1b', texture: 'esp32s3cam.svg', textureFace: 'side',
    note: '直立貼在左側板內側（WALL-E 的左手邊），TTL 孔朝後方便插 USB。' },
  { id: 'bb',   name: '迷你麵包板',          center: [59, 112, 12],    size: [9.5, 35.6, 45.8], color: '#eeeeee', texture: 'minibb.svg', textureFace: 'side',
    note: '直立貼在 ESP32 下面，分 3V3、5V、GND。離電池只有約 1 mm，裝時要確認。' },
  { id: 'cam',  name: 'OV5640 鏡頭',         center: [14.7, 190, 54],  size: [8.5, 8.5, 6],  color: '#111111',
    note: '鏡頭貼近方窗（離前蓋外表面 16 mm 以內），排線接到 ESP32。' },
  { id: 'mic',  name: 'INMP441 麥克風',      center: [20, 176, 55],    size: [14, 17, 4],   color: '#3b3f9a', texture: 'inmp441.svg', textureFace: 'front',
    note: '方窗下半部角落，收音孔朝外。' },
  { id: 'spk',  name: '喇叭（4Ω 3W）',        center: [-31.25, 175.5, 50.5], size: [27.5, 39, 15], color: '#212121', est: true,
    note: '貼前蓋內側、格柵左邊。正對格柵會撞到脖子機構，所以往外偏；只有部分對到格柵。' },
  { id: 'amp',  name: 'MAX98357 擴大機',     center: [-55, 175, 50],   size: [17.8, 19.1, 6], color: '#1b4fb3', texture: 'max98357.svg', textureFace: 'front',
    note: '喇叭旁邊，喇叭線短。' },
];

// 在機身外面、看位置用（履帶馬達在機身底板下方）
export const OUTSIDE = [
  { id: 'mL', name: '左履帶馬達（底板下方）', center: [45, 42, -28], radius: 18.5, length: 67, axis: 'x', color: '#9e9e9e' },
  { id: 'mR', name: '右履帶馬達（底板下方）', center: [-45, 42, -28], radius: 18.5, length: 67, axis: 'x', color: '#9e9e9e' },
];

// 線：path 是經過的點；gauge 線材；step 在第幾步裝
export const WIRES = [
  { id: 'bat+', name: '電池 + → 保險絲 → 分電端子 +', path: [[45, 92, 30], [30, 92, 10], [-42, 84, 12], [-30, 89, -14]], color: '#d32f2f', gauge: '14 AWG（保險絲座附線）', step: 'power' },
  { id: 'bat-', name: '電池 − → 分電端子 −', path: [[45, 84, 30], [25, 80, 0], [20, 86, -28]], color: '#212121', gauge: '14 AWG', step: 'power' },
  { id: 'L+',   name: '分電端子 → 左驅動板 B+/B−', path: [[25, 89, -14], [30, 92, -30], [40, 132, -36]], color: '#d32f2f', gauge: '18 AWG 紅黑絞線', step: 'tracks' },
  { id: 'R+',   name: '分電端子 → 右驅動板 B+/B−', path: [[-25, 89, -14], [-30, 92, -30], [-40, 132, -36]], color: '#d32f2f', gauge: '18 AWG 紅黑絞線', step: 'tracks' },
  { id: 'mL',   name: '左驅動板 M+/M− → 左馬達', path: [[48, 120, -36], [48, 85, -30], [45, 69.7, -25], [45, 50, -28]], color: '#ef6c00', gauge: '18 AWG，經底板 Ø8 孔', step: 'tracks' },
  { id: 'mR',   name: '右驅動板 M+/M− → 右馬達', path: [[-48, 120, -36], [-48, 85, -30], [-45, 69.7, -25], [-45, 50, -28]], color: '#ef6c00', gauge: '18 AWG，經底板 Ø8 孔', step: 'tracks' },
  { id: 'pyin', name: '分電端子 → PY-1205 輸入', path: [[-20, 89, -26], [-45, 100, -32], [-47, 141, -40]], color: '#d32f2f', gauge: '20 AWG', step: 'power' },
  { id: 'm5in', name: '分電端子 → mini560 輸入', path: [[20, 89, -26], [42, 100, -32], [47, 145, -50]], color: '#d32f2f', gauge: '20 AWG', step: 'power' },
  { id: 'pyout', name: 'PY-1205 5V → PCA9685 綠色端子＋2200µF 電容', path: [[-40, 160, -46], [-28, 162, -50]], color: '#fbc02d', gauge: '20 AWG', step: 'servo' },
  { id: 'm5out', name: 'mini560 5V → 麵包板 5V 排', path: [[50, 150, -49], [58, 132, -10], [58, 125, 0]], color: '#ef6c00', gauge: '杜邦線或 22 AWG', step: 'brain' },
  { id: 'i2c',  name: 'ESP32 G21/G47、3V3、GND → PCA9685', path: [[52, 155, -12], [40, 160, -40], [28, 158, -49]], color: '#1565c0', gauge: '杜邦線 ×4', step: 'servo' },
  { id: 'sigL', name: 'ESP32 → 左驅動板 RPWM/LPWM、3V3', path: [[52, 140, -12], [52, 120, -30], [40, 90, -34]], color: '#2e7d32', gauge: '杜邦線', step: 'tracks' },
  { id: 'sigR', name: 'ESP32 → 右驅動板 RPWM/LPWM、3V3', path: [[52, 138, -14], [30, 138, -32], [-20, 138, -33], [-40, 90, -34]], color: '#2e7d32', gauge: '杜邦線', step: 'tracks' },
  { id: 'arms', name: 'PCA9685 → 兩隻手臂舵機', path: [[20, 165, -50], [55, 180, -30]], color: '#6d4c41', gauge: '舵機原線', step: 'servo', alsoPath: [[-20, 165, -50], [-55, 180, -30]] },
  { id: 'neckB', name: 'PCA9685 → 脖子下段舵機', path: [[5, 165, -50], [22, 175, -20], [7, 188, 20]], color: '#6d4c41', gauge: '舵機原線', step: 'servo' },
  { id: 'head', name: 'PCA9685 → 經頂板開孔 → 頭部、眼睛、脖子上段 4 顆舵機', path: [[0, 165, -50], [0, 180, -30], [0, 195.7, -25], [0, 225, -22], [0, 250, 15], [0, 285, 0], [25, 305, -30]], color: '#8e24aa', gauge: '30 cm 舵機延長線 ×4（接舵機原線）', step: 'servo', slack: 100 },
  { id: 'i2s',  name: 'ESP32 → MAX98357（BCLK/LRC/DIN、5V、GND）', path: [[52, 160, 30], [30, 166, 52], [-20, 163, 52], [-48, 172, 50]], color: '#1565c0', gauge: '杜邦線', step: 'sound' },
  { id: 'spkw', name: 'MAX98357 → 喇叭', path: [[-48, 178, 50], [-40, 180, 50]], color: '#d32f2f', gauge: '喇叭原線', step: 'sound' },
  { id: 'micw', name: 'ESP32 → INMP441（SCK/WS 共用、SD、3V3、GND）', path: [[52, 162, 30], [30, 170, 52], [22, 172, 53]], color: '#3b3f9a', gauge: '杜邦線', step: 'sound' },
  { id: 'fpc',  name: 'ESP32 → 鏡頭排線', path: [[50, 152, 12], [35, 178, 40], [16, 188, 52]], color: '#c9a227', gauge: '鏡頭排線（建議 100 mm）', step: 'brain' },
];

// 安裝順序
export const STEPS = [
  { id: 'empty', view: 'iso',  title: '先看空機身', text: '透明盒子是機身內部（約 129 × 126 × 117 mm）。紅色半透明的是會動或原本就有的東西，不能放零件：脖子下段機構、兩個手臂舵機支架。履帶馬達在底板下方。', show: [] },
  { id: 'power', view: 'iso',  title: '1. 電源：電池、保險絲、分電端子、兩個降壓模組', text: '電池躺在前艙門後面；分電端子鎖在底板後半；PY-1205 和 mini560 鎖在背板上半部兩側。先只接電源線，用電表確認兩個模組都輸出 5V 再往下。', show: ['bat', 'fuse', 'blk', 'py', 'm5'] },
  { id: 'tracks', view: 'front', title: '2. 履帶：兩塊驅動板', text: '兩塊 IBT-2 並排鎖在背板下半部。底板要自己鑽兩個 Ø8 孔讓馬達線上來，孔邊用膠帶或熱縮管包住免得割破線。', show: ['L', 'R'] },
  { id: 'brain', view: 'left',  title: '3. 大腦：ESP32-S3、麵包板、鏡頭', text: 'ESP32 直立貼在左側板內側，下面是麵包板。鏡頭排線接到方窗後面的鏡頭。', show: ['esp', 'bb', 'cam'] },
  { id: 'servo', view: 'front',  title: '4. 舵機：PCA9685 與 7 顆舵機的線', text: 'PCA9685 在背板上半部中間。頭部的 4 條舵機線先接延長線，從頂板的脖子開孔往上，每個關節留 3–4 cm 的 U 形餘線。', show: ['pca'] },
  { id: 'sound', view: 'front',  title: '5. 聲音：喇叭、擴大機、麥克風', text: '喇叭貼前蓋內側、格柵左邊，擴大機在旁邊；麥克風在方窗下半部角落。正對格柵會撞到脖子機構，所以喇叭往外偏。', show: ['spk', 'amp', 'mic'] },
  { id: 'all', view: 'iso',    title: '全部裝好', text: '細線（杜邦線、舵機線）走上方和側面；粗電源線走底板和背板下半部，兩邊分開。最後用束線帶整理，並在每條線兩端貼標籤。', show: 'all' },
];

// ---------- 計算 ----------
export function box(p) {
  return { min: p.center.map((c, i) => c - p.size[i] / 2), max: p.center.map((c, i) => c + p.size[i] / 2) };
}
const overlap = (a, b) => [0, 1, 2].every(i => a.min[i] < b.max[i] && b.min[i] < a.max[i]);
const depth = (a, b) => Math.min(...[0, 1, 2].map(i => Math.min(a.max[i], b.max[i]) - Math.max(a.min[i], b.min[i])));

export function checkLayout() {
  const issues = [];
  const all = [...PARTS.map(p => ({ ...p, ...box(p), kind: 'part' })), ...KEEPOUT.map(k => ({ ...k, kind: 'keep' }))];
  for (let i = 0; i < all.length; i++) for (let j = i + 1; j < all.length; j++) {
    const a = all[i], b = all[j];
    if (a.kind === 'keep' && b.kind === 'keep') continue;
    if (overlap(a, b)) issues.push({ level: 'bad', a: a.id, b: b.id, text: `${a.name} 和 ${b.name} 重疊約 ${depth(a, b).toFixed(1)} mm` });
  }
  for (const p of PARTS) {
    const b = box(p);
    for (let i = 0; i < 3; i++) {
      if (b.min[i] < BODY.min[i] - 0.01 || b.max[i] > BODY.max[i] + 0.01)
        issues.push({ level: 'bad', a: p.id, text: `${p.name} 超出機身內部（${'xyz'[i]} 方向）` });
    }
  }
  // 太近（< 2 mm）提醒
  for (let i = 0; i < PARTS.length; i++) for (let j = i + 1; j < PARTS.length; j++) {
    const a = box(PARTS[i]), b = box(PARTS[j]);
    const gap = Math.max(...[0, 1, 2].map(k => Math.max(a.min[k] - b.max[k], b.min[k] - a.max[k])));
    if (gap >= 0 && gap < 2) issues.push({ level: 'warn', a: PARTS[i].id, b: PARTS[j].id, text: `${PARTS[i].name} 和 ${PARTS[j].name} 只差 ${gap.toFixed(1)} mm，裝的時候確認` });
  }
  return issues;
}

export function wireLength(w) {
  let L = 0;
  for (const path of [w.path, w.alsoPath].filter(Boolean)) for (let i = 1; i < path.length; i++) L += Math.hypot(...path[i].map((v, k) => v - path[i - 1][k]));
  const n = w.alsoPath ? 2 : 1;
  // 每條加 30 mm 接頭與彎折餘量；頭部的線另外加關節餘線
  return Math.round((L / n + 30 + (w.slack || 0)) / 10) * 10;
}
