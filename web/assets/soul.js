// 內心：沒有人下指令，他自己決定要做什麼。
// 每 0.1 秒餵一次感官 → 回傳 { gaze 看哪裡, frames 要演的動作, thought 心裡的話, wonder 想請 AI 想一想的事 }。
// 裡面沒有「聽到 A 就做 B」：同一件事的反應會隨著熟悉度、習慣、心情和離開多久而不同。
import { REST } from './mind.js';
const KEY = 'walle.soul', clamp = (v, a = 0, b = 1) => Math.max(a, Math.min(b, v));
export const load = () => { try { return JSON.parse(localStorage.getItem(KEY)) || {}; } catch { return {}; } };

export function createSoul({ saved = {}, now = Date.now(), rnd = Math.random, save = () => {} } = {}) {
  const s = {
    bond: clamp(saved.bond ?? 0), last: saved.last ?? 0, met: saved.met ?? 0,   // 會記住的：跟你多熟、上次見到你
    joy: .5, fear: 0, bored: 0, sleepy: 0,                                      // 現在的心情
    habit: { loud: 0, close: 0 }, here: false, seen: 0, gone: now, still: 0, tries: 0, asleep: false,
    look: { x: .5, y: .4 }, nextLook: 0, nextWhim: now + 9000, nextWonder: now + 12000, voice: 0, leftStep: 2, dark: false, closeOn: false, loudOn: false, saved: now,
  };
  const pick = a => a[Math.floor(rnd() * a.length)];
  function act(frames, amp = 1) {               // 同一個動作每次大小、快慢、左右都不一樣
    const flip = rnd() < .5, k = amp * (.85 + rnd() * .3), t = .85 + rnd() * .35;
    return [...frames, { ms: 700, ...REST, head: undefined }].map(f => {
      const o = { ms: Math.round(f.ms * t) }; if (f.sound) o.sound = f.sound;
      const g = flip ? { ...f, eyeR: f.eyeL, eyeL: f.eyeR, armL: f.armR, armR: f.armL } : f;
      for (const j of ['nod', 'neck', 'eyeR', 'eyeL', 'armL', 'armR']) if (g[j] != null) o[j] = Math.round(clamp(REST[j] + (g[j] - REST[j]) * k, 0, 100));
      const at = 15 + s.look.x * 70; if (f.turn != null) o.head = Math.round(clamp(at + (flip ? -1 : 1) * f.turn * k, 0, 100));
      return o;
    });
  }
  const A = {
    startle: [{ ms: 420, nod: 60, neck: 85, eyeR: 95, eyeL: 95, armL: 95, armR: 95, sound: 'startled' }, { ms: 900 }, { ms: 1500, nod: 0, neck: 0, eyeR: 10, eyeL: 10, armL: 25, armR: 25 }, { ms: 700, eyeR: 45 }],
    flinch: [{ ms: 300, neck: 0, nod: 5, eyeR: 70, eyeL: 70 }, { ms: 700, turn: 18, eyeR: 50, eyeL: 20 }],
    glance: [{ ms: 600, nod: 35, neck: 20, eyeR: 55, eyeL: 25 }],
    shy: [{ ms: 900, turn: 22, nod: 5, neck: 0, eyeR: 15, eyeL: 15, armL: 25, armR: 25 }, { ms: 1100 }, { ms: 800, turn: 0, eyeR: 50 }],
    hello: [{ ms: 500, nod: 42, neck: 40, eyeR: 50, eyeL: 50, armL: 90, sound: 'greet' }, { ms: 330, armL: 65 }, { ms: 330, armL: 92 }],
    joy: [{ ms: 330, nod: 48, neck: 55, eyeR: 75, eyeL: 75, armL: 88, armR: 88, sound: 'happy' }, { ms: 270, armL: 60, armR: 60 }, { ms: 270, armL: 88, armR: 88 }, { ms: 300, turn: 12, armL: 60, armR: 60 }, { ms: 300, turn: -12, armL: 85, armR: 85 }],
    nuzzle: [{ ms: 900, nod: 30, neck: 65, eyeR: 12, eyeL: 12, turn: 10, sound: 'wonder' }, { ms: 700, turn: -10 }, { ms: 700, turn: 8 }],
    tilt: [{ ms: 800, turn: 14, nod: 40, neck: 35, eyeR: 72, eyeL: 18, sound: 'curious' }, { ms: 1000 }],
    poke: [{ ms: 450, armR: 80 }, { ms: 400, armR: 50 }, { ms: 450, armR: 85, eyeR: 60, eyeL: 60, sound: 'curious' }],
    show: [{ ms: 380, turn: 16, armL: 92, armR: 30, sound: 'happy' }, { ms: 380, turn: -16, armL: 30, armR: 92 }, { ms: 380, turn: 16, armL: 92, armR: 30 }, { ms: 380, turn: -16, armL: 30, armR: 92 }, { ms: 600, turn: 0, nod: 50, eyeR: 60, eyeL: 60 }],
    sulk: [{ ms: 1400, turn: 34, nod: 0, neck: 0, eyeR: 5, eyeL: 5, armL: 15, armR: 15, sound: 'sad' }, { ms: 1800 }, { ms: 700, turn: 12, eyeR: 40 }],
    hands: [{ ms: 900, nod: 2, armL: 70, eyeR: 40, eyeL: 40 }, { ms: 800, armL: 45, sound: 'servo' }, { ms: 800, armL: 70, armR: 65 }],
    wake: [{ ms: 900, eyeR: 25, eyeL: 0, nod: 2 }, { ms: 700, eyeL: 30 }, { ms: 900, nod: 35, neck: 30, sound: 'wonder' }],
  };
  const sleep = [{ ms: 1500, nod: 0, neck: 0, eyeR: 12, eyeL: 12, armL: 20, armR: 20, sound: 'wonder' }, { ms: 1200, eyeR: 0, eyeL: 0 }];

  // sense: { motion 0–1 動了多少, x y 在哪裡動, near 0–1 靠多近, loud 0–1 聲音, talking 有人在說話, dark, busy 正在演 }
  function tick(n, dt, q) {
    const out = {}, say = (t, f, amp) => { out.thought = t; if (f) out.frames = act(f, amp); };
    for (const k in s.habit) s.habit[k] = clamp(s.habit[k] - dt / 90);
    s.fear = clamp(s.fear - dt / 12);
    const moving = q.motion > .012, quiet = q.motion > .002, signal = moving || q.near > .35 || q.talking;
    if (signal) { s.seen = n; if (moving) { s.look.x += (q.x - s.look.x) * .5; s.look.y += (q.y - s.look.y) * .5; } }
    else if (quiet && s.here) s.seen = n;                                       // 坐著不動也有呼吸、滑手機的小動靜：還在
    s.still = signal ? 0 : s.still + dt;
    const wasHere = s.here; s.here = n - s.seen < (s.here ? 25000 : 600);
    const away = wasHere ? 0 : n - s.gone;
    if (wasHere && !s.here) { s.gone = n; s.leftStep = 0; s.tries = 0; }
    if (s.here) { s.bond = clamp(s.bond + dt / 1500 * (1 - s.fear)); s.sleepy = clamp(s.sleepy - dt / 10); s.last = n; }
    else s.sleepy = clamp(s.sleepy + dt / (q.dark ? 25 : 90));
    s.bored = s.here ? clamp(s.bored + dt / 45 * (s.still > 3 ? 2 : 1) - (q.talking ? dt / 4 : 0)) : 0;
    if (n - s.saved > 10000) { s.saved = n; save({ bond: s.bond, last: s.last, met: s.met }); }

    // ---- 嚇到不挑時間，正在演也會中斷；聽多了就習慣 ----
    if (s.habit.loud < .3) s.used = false;
    const loud = q.loud > .55; const bang = loud && !s.loudOn; s.loudOn = loud;
    if (bang) {
      const k = (1 - s.habit.loud) * (1.15 - s.bond * .5); s.habit.loud = clamp(s.habit.loud + .34); s.asleep = false; s.sleepy = 0;
      if (k > .6) { s.fear = 1; out.interrupt = true; say(pick(['！！', '什麼聲音！', '嚇死我了']), A.startle, k); return out; }
      if (k > .3) { out.interrupt = true; say(pick(['又來了', '那個聲音…']), A.flinch, 1); return out; }
      if (!q.busy && !s.used) { s.used = true; say(pick(['我已經不怕了', '哼，又是那個']), A.glance); }   // 只說一次，之後就當背景
      return out;
    }
    if (q.busy) return out;

    // ---- 有人出現：反應大小看離開多久、多熟 ----
    if (s.here && !wasHere) {
      out.arrived = away > 800;
      const days = saved.last ? (n - saved.last) / 864e5 : 0, first = !s.met; s.met++; s.bored = 0; s.tries = 0;
      if (s.asleep) { s.asleep = false; s.sleepy = 0; say(s.bond > .3 ? '嗯…你回來了？' : '嗯…誰？', A.wake); }
      else if (first) say('你是誰？', s.bond > .2 ? A.tilt : A.shy);
      else if (s.met === (saved.met ?? 0) + 1 && days > .5) say(days > 2 ? `你${Math.round(days)}天沒來了！` : '你回來了！', A.joy, 1.1);
      else if (away > 60000) say(pick(['你回來了！', '你去哪了']), s.bond > .25 ? A.joy : A.hello);
      else say(pick(['喔，你還在', '有動靜']), A.glance);
      s.nextWhim = n + 6000 + rnd() * 6000; s.nextWonder = Math.min(s.nextWonder, n + 4000); return out;
    }

    // ---- 靠得很近：不熟會躲，熟了會蹭 ----
    const close = q.near > .8, came = close && !s.closeOn; s.closeOn = close;
    if (came) {
      const trust = s.bond * 1.4 + s.habit.close * .5 - s.fear; s.habit.close = clamp(s.habit.close + .3); s.bond = clamp(s.bond + .015);
      say(...(trust > .45 ? [pick(['靠近一點', '喜歡你']), A.nuzzle] : trust > .15 ? ['好近…', A.tilt] : [pick(['太近了', '有點怕']), A.shy])); return out;
    }

    // ---- 有人在說話：湊過去聽，講完會回一聲 ----
    if (q.talking) { s.voice += dt; if (n > s.nextLook) { s.nextLook = n + 900 + rnd() * 1500; out.gaze = gaze(s, 25 + rnd() * 25, 38 + rnd() * 10); } if (s.voice > .6) out.thought = '在聽'; return out; }
    if (s.voice > 1.2 && !q.words) { s.voice = 0; s.bored = 0; say(pick(['嗯？', '喔～', '然後呢']), A.tilt, .8); return out; }
    if (!q.words) s.voice = 0;

    if (s.here) {
      // ---- 你在但不理他：試著引起注意 → 表演 → 生悶氣 → 自己玩 ----
      if (s.bored > .75 && n > s.nextWhim) {
        const step = s.tries++; s.bored = step < 3 ? .35 : 0; s.nextWhim = n + 7000 + rnd() * 9000;
        if (step >= 3) s.tries = 0;
        say(...[[pick(['喂', '看我一下']), A.poke], ['看我！', A.show], ['不理我…', A.sulk], [pick(['我自己玩', '手指好有趣']), A.hands]][Math.min(step, 3)]); return out;
      }
      if (q.motion > .2 && n > s.nextWhim) { s.nextWhim = n + 9000; s.bored = 0; s.tries = 0; s.joy = clamp(s.joy + .2); say(pick(['好玩！', '再一次！']), A.joy, .7 + s.joy * .4); return out; }
      if (n > s.nextWonder) { s.nextWonder = n + 40000 + rnd() * 30000; out.wonder = `沒有人叫你做事。${s.still > 5 ? '旁邊的人很安靜，沒在看你' : '旁邊有人在動'}；你跟他${s.bond > .5 ? '很熟' : s.bond > .15 ? '有點熟' : '還不熟'}，你現在${s.fear > .3 ? '有點怕' : s.bored > .5 ? '有點無聊' : '心情不錯'}。看看四周，做一件你自己想做的事。`; }
      if (n > s.nextLook) {                       // 眼神：跟著動的東西，偶爾飄開
        s.nextLook = n + (moving ? 350 : 1200) + rnd() * (moving ? 500 : 2600);
        out.gaze = rnd() < .14 ? { head: Math.round(15 + rnd() * 70), nod: Math.round(12 + rnd() * 30), neck: 5, eyeR: 30, eyeL: 30 } : gaze(s, 4 + s.bond * 18, 28 + rnd() * 16);
      }
      return out;
    }
    // ---- 你走了：看著你離開的方向 → 等 → 睡著 ----
    const alone = n - s.gone;
    if (!s.asleep && s.sleepy >= 1) { s.asleep = true; out.thought = '睡著了'; out.frames = sleep.map(f => ({ ...f })); return out; }
    if (s.asleep) { if (n > s.nextLook) { s.nextLook = n + 3200; s.breath = !s.breath; out.gaze = { nod: s.breath ? 7 : 0 }; } return out; }
    if (s.leftStep === 0 && alone > 500 && s.met) { s.leftStep = 1; say('你要走了？', [{ ms: 1500, turn: 0, nod: 38, neck: 45, eyeR: 45, eyeL: 45, sound: 'curious' }]); return out; }
    if (s.leftStep === 1 && alone > 22000 && s.bond > .1) { s.leftStep = 2; say('…', A.sulk, .8); return out; }
    if (n > s.nextLook) { s.nextLook = n + 2500 + rnd() * 5000; s.look = { x: .15 + rnd() * .7, y: .3 + rnd() * .4 }; out.gaze = gaze(s, 0, 28); out.thought = s.met ? '等人' : '這是哪裡'; }
    return out;
  }
  const gaze = (st, neck, eye) => ({ head: Math.round(15 + st.look.x * 70), nod: Math.round(clamp(55 - st.look.y * 50, 5, 60)), neck: Math.round(neck), eyeR: Math.round(eye), eyeL: Math.round(eye + rnd() * 8 - 4) });
  return { s, tick };
}
