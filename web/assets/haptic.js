// 手機震動。Android 用 vibrate；iPhone 用切換一個隱藏的開關（Safari 的開關切換時會輕震一下），連切幾下就變成節奏。
const P = { tick: 8, turn: 14, learn: [12, 70, 12, 70, 28], hello: [16, 90, 16], startle: [55, 40, 30] };   // Android：震、停、震…（毫秒）
const T = { tick: [0], turn: [0], learn: [0, 90, 180, 230], hello: [0, 110], startle: [0, 35, 70, 105, 140, 210] };   // iPhone：每一下的時間點
const canSwitch = 'switch' in HTMLInputElement.prototype && navigator.maxTouchPoints > 0;
let sw = null;
function tap() {
  if (!sw) { sw = document.createElement('label'); sw.style.cssText = 'position:fixed;left:-99px;opacity:0;pointer-events:none'; sw.setAttribute('aria-hidden', 'true'); sw.innerHTML = '<input type="checkbox" switch tabindex="-1">'; document.body.append(sw); }
  sw.click();
}
export function buzz(kind) {
  if (window.walleQuiet?.()) return;
  try {
    if (navigator.vibrate) navigator.vibrate(P[kind]);
    else if (canSwitch) for (const t of T[kind]) t ? setTimeout(tap, t) : tap();
  } catch {}
}
addEventListener('click', e => { if (e.isTrusted && e.target.closest?.('button,summary')) buzz('tick'); });
// 滑桿拉到兩端會頓一下
const ends = new WeakMap();
addEventListener('input', e => { const i = e.target; if (i.type !== 'range') return; const end = i.value === i.min || i.value === i.max; if (end && !ends.get(i)) buzz('turn'); ends.set(i, end); });
window.buzz = buzz;   // 接線台不是模組，從這裡拿
