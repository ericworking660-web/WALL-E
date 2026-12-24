// walle_engine.js — 瀏覽器版的 WALL-E 動作引擎與聲音合成器
// 和 ESP32 韌體（firmware/walle_body/walle_motion.h、walle_voice.h）同一套演算法；
// 表格來自 walle_data.json（由 tools/sound_preview/export_json.cpp 從 C++ 匯出），
// tools/sound_preview/verify_js.mjs 會把兩邊的輸出拿來比對。
const f32 = Math.fround, PI = Math.PI;

export function createEngine(D) {
  const SR = D.SR, NS = D.NS;

  // ---------- 動作 ----------
  const ax = D.servos.map(s => ({ pos: s.rest, vel: 0, target: s.rest }));
  function stepAxis(i, dt) {
    const a = ax[i], s = D.servos[i];
    const err = a.target - a.pos;
    if (Math.abs(err) < 0.05 && Math.abs(a.vel) < 1) { a.pos = a.target; a.vel = 0; return; }
    const dir = err > 0 ? 1 : -1;
    const stopDist = a.vel * a.vel / (2 * s.amax);
    if (a.vel * dir > 0 && stopDist >= Math.abs(err)) a.vel -= dir * s.amax * dt;
    else a.vel += dir * s.amax * dt;
    a.vel = Math.max(-s.vmax, Math.min(s.vmax, a.vel));
    a.pos += a.vel * dt;
    if ((a.target - a.pos) * dir < 0) { a.pos = a.target; a.vel = 0; }
  }
  let anim = null, frame = 0, frameLeft = 0;
  function applyFrame(f, onSound) {
    f.p.forEach((v, i) => { if (v >= 0) ax[i].target = v; });
    if (f.sound && onSound) onSound(f.sound);
  }
  function startAnim(name, onSound) {
    const a = D.anims[name]; if (!a) return false;
    anim = { name, frames: a }; frame = 0; frameLeft = a[0].ms / 1000; applyFrame(a[0], onSound); return true;
  }
  function step(dt, onSound) {
    if (anim) {
      frameLeft -= dt;
      if (frameLeft <= 0) {
        if (++frame >= anim.frames.length) anim = null;
        else { frameLeft += anim.frames[frame].ms / 1000; applyFrame(anim.frames[frame], onSound); }
      }
    }
    for (let i = 0; i < NS; i++) stepAxis(i, dt);
  }
  function setTarget(i, v) { anim = null; ax[i].target = Math.max(0, Math.min(100, v)); }

  // ---------- 聲音 ----------
  function render(name, seed = 1) {
    const snd = D.sounds[name]; if (!snd) return new Int16Array(0);
    const segs = snd.segs.map(g => ({ ms: g[0], v0: g[1], v1: g[2], f0a: g[3], f0b: g[4], amp0: g[5], amp1: g[6], breath: g[7], wobble: g[8] }));
    const total = segs.reduce((n, s) => n + Math.floor(s.ms * SR / 1000), 0);
    const out = new Int16Array(total);
    let rng = (Math.imul(seed >>> 0, 2654435761 | 0) + 1) >>> 0;
    const noise = () => { rng ^= rng << 13; rng >>>= 0; rng ^= rng >>> 17; rng ^= rng << 5; rng >>>= 0; return f32((rng & 0xFFFF) / 32768 - 1); };
    const res = [0, 1, 2].map(() => ({ x1: 0, x2: 0, y1: 0, y2: 0 }));
    const reso = (r, x, f, bw) => {
      const rr = f32(Math.exp(-PI * bw / SR)), c = f32(2 * rr * Math.cos(2 * PI * f / SR));
      const y = f32(0.5 * (1 - rr * rr) * (x - r.x2) + c * r.y1 - rr * rr * r.y2);
      r.x2 = r.x1; r.x1 = x; r.y2 = r.y1; r.y1 = y; return y;
    };
    const sizeScale = 1.22, volume = 0.8, GAIN = 6;
    let phase = 0, hold = 0, holdN = 0, lp = 0, hum = 0, idx = 0;
    for (const s of segs) {
      const segLen = Math.floor(s.ms * SR / 1000), A = D.vowels[s.v0], B = D.vowels[s.v1];
      for (let t = 0; t < segLen; t++) {
        const u = f32(t / segLen);
        let amp = f32(s.amp0 + (s.amp1 - s.amp0) * u), y = 0;
        if (snd.kind === 'voice') {
          let semis = 12 * Math.log2(s.f0b / s.f0a) * u;
          semis += s.wobble * Math.sin(2 * PI * 6 * t / SR);
          semis = Math.round(semis * 4) / 4;
          const f0 = s.f0a * Math.pow(2, semis / 12);
          phase = f32(phase + f0 / SR); if (phase >= 1) phase = f32(phase - 1);
          const g = phase < 0.6 ? 0.5 * (1 - Math.cos(PI * phase / 0.6)) : (phase < 0.85 ? Math.cos(PI * (phase - 0.6) / 0.5) : 0);
          let src = f32(g - lp); lp = f32(g);
          src = f32(src * 6 * (1 - s.breath) + noise() * 0.25 * s.breath);
          const f1 = (A[0] + (B[0] - A[0]) * u) * sizeScale, f2 = (A[1] + (B[1] - A[1]) * u) * sizeScale, f3 = (A[2] + (B[2] - A[2]) * u) * sizeScale;
          const yy = reso(res[0], src, f1, 90) + reso(res[1], src, f2, 120) * 0.6 + reso(res[2], src, f3, 160) * 0.35;
          if (holdN-- <= 0) { hold = yy; holdN = 1; }
          y = hold * GAIN;
        } else if (snd.kind === 'mech') {
          const f = s.f0a + (s.f0b - s.f0a) * u;
          phase = f32(phase + f / SR); if (phase >= 1) phase = f32(phase - 1);
          const buzz = phase < 0.5 ? 1 : -1;
          const n = reso(res[0], noise(), 900 + f * 6, 500) * 3;
          hum = f32(0.97 * hum + 0.03 * buzz);
          y = hum * 0.9 + n * s.breath * 2.5;
        } else if (s.f0a > 0) {
          phase = f32(phase + s.f0a / SR); if (phase >= 1) phase = f32(phase - 1);
          y = 0.35 * (phase < 0.5 ? 1 : -1) + 0.5 * Math.sin(2 * PI * phase);
        }
        const edge = SR / 250; let e = 1;
        if (t < edge) e = t / edge; else if (segLen - t < edge) e = (segLen - t) / edge;
        if (snd.kind !== 'voice') amp *= e;
        let v = y * amp * volume;
        v = Math.tanh(v * 1.3) / 1.3 * 1.15;
        v = Math.max(-1, Math.min(1, v));
        out[idx++] = Math.trunc(v * 30000);
      }
    }
    return out;
  }

  return { ax, step, startAnim, setTarget, render, get anim() { return anim && anim.name; }, stopAnim() { anim = null; } };
}
