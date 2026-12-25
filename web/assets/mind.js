// 腦袋：一句話 → { say 他的反應, frames 動作和聲音, light 燈, remember 要記住的事 }
// 有 Gemini 金鑰：AI 現場編動作。沒有金鑰、斷線或額度用完：用下面 local() 的規則，還是會動。
const SOUNDS = ['curious', 'wonder', 'happy', 'sad', 'startled', 'greet', 'no', 'servo', 'tracks', 'boot', 'alert'];
const JOINTS = ['head', 'nod', 'neck', 'eyeR', 'eyeL', 'armL', 'armR'];
export const REST = { head: 50, nod: 20, neck: 0, eyeR: 30, eyeL: 30, armL: 40, armR: 40 };
const MODELS = ['gemini-3.5-flash-lite', 'gemini-3.1-flash-lite', 'gemini-3.8-flash'];   // 由快到慢，前一個不能用就換下一個
const API = 'https://generativelanguage.googleapis.com/v1beta/models/';
const get = (k, d) => { try { return JSON.parse(localStorage.getItem(k)) ?? d; } catch { return d; } };
const set = (k, v) => { try { v == null ? localStorage.removeItem(k) : localStorage.setItem(k, JSON.stringify(v)); } catch {} };
const num = (v, a, b) => typeof v === 'number' && Number.isFinite(v) ? Math.max(a, Math.min(b, Math.round(v))) : null;

export const key = { get: () => get('walle.gemini', ''), set: v => set('walle.gemini', v || null) };
export const memory = { all: () => get('walle.memory', []), clear: () => { set('walle.memory', null); turns.length = 0; } };
const turns = [];

const SYSTEM = `你是一台真實的小機器人，好奇、膽小、善良、有點笨拙。你不會說人話，只會用身體和聲音表達。
有人對你說話時，真的理解他的意思再回應；沒有人說話時，做你自己想做的事：研究看到的東西、試著交朋友、玩、發呆都可以。像默劇演員：先有反應（停頓、看一眼），再有情緒，最後收尾。每次都不一樣，不要套公式。

只輸出 JSON：
{"say":"…","light":null,"remember":null,"frames":[…]}
- say：你心裡的話，繁體中文，20 字以內。被問問題時，答案寫在這裡。不知道就老實說不知道。
- light：要開燈給 true，關燈給 false，不關燈的事給 null。
- remember：對方說了值得長久記住的事（名字、喜好、約定）就用一句話寫下來，否則 null。
- frames：依序執行，2 到 14 格，總長 2 到 12 秒。每格 {"ms":這格停多久, 要動的關節…, "sound":"…", "drive":[左,右]}，沒寫的關節維持不動。

關節都是 0–100：
head 轉頭（0 最左、50 正前、100 最右）；nod 頭的高低（0 低頭、20 平常、60 仰頭）；neck 脖子伸長（0 縮起、100 伸長）；
eyeR、eyeL 右眼與左眼的角度（0 垂下像難過或閉眼、30 平常、90 睜大；一高一低是疑惑）；armL、armR 左右手（0 放下、40 平常、95 舉高）。
速度有限：轉頭、點頭和伸脖子移動 40 大約要 1 秒，手約 0.6 秒，眼睛 0.3 秒，ms 要給夠。
sound 只能用：curious 疑問、wonder 讚嘆、happy 開心、sad 難過、startled 驚嚇、greet 打招呼、no 不要、servo 馬達聲、tracks 履帶聲、boot 開機、alert 警報。一段用 1 到 3 個。
drive 是履帶 -60 到 60，只有對方要你移動時才用，用完那一格之後要給 [0,0]。
最後一格回到平常姿勢：head 50, nod 20, neck 0, eyeR 30, eyeL 30, armL 40, armR 40。`;

// ---------- AI 給的東西一律檢查過才送到機器人 ----------
export function tidy(raw) {
  const frames = []; let total = 0, driving = 0;
  for (const f of (Array.isArray(raw?.frames) ? raw.frames : []).slice(0, 24)) {
    const o = { ms: num(f?.ms, 100, 3000) ?? 500 }; if ((total += o.ms) > 20000) break;
    for (const j of JOINTS) { const v = num(f[j], 0, 100); if (v !== null) o[j] = v; }
    if (SOUNDS.includes(f.sound)) o.sound = f.sound;
    if (Array.isArray(f.drive)) { o.drive = [num(f.drive[0], -60, 60) ?? 0, num(f.drive[1], -60, 60) ?? 0]; }
    const on = o.drive ? o.drive.some(Boolean) : driving > 0;
    if (on) { driving += o.ms; if (driving > 4000) o.drive = [0, 0]; }      // 一次最多開 4 秒
    if (o.drive && !o.drive.some(Boolean)) driving = 0;
    frames.push(o);
  }
  return { say: String(raw?.say ?? '').slice(0, 60), light: typeof raw?.light === 'boolean' ? raw.light : null, remember: raw?.remember ? String(raw.remember).slice(0, 80) : null, frames };
}

async function ask(model, k, body, signal) {
  const r = await fetch(`${API}${model}:generateContent`, { method: 'POST', signal, headers: { 'Content-Type': 'application/json', 'x-goog-api-key': k }, body: JSON.stringify(body) });
  if (!r.ok) { const e = Error((await r.json().catch(() => null))?.error?.message || r.statusText); e.status = r.status; throw e; }
  const j = await r.json(), t = (j.candidates?.[0]?.content?.parts || []).filter(p => !p.thought).map(p => p.text || '').join('');
  const m = t.match(/\{[\s\S]*\}/); if (!m) throw Error('沒有回答'); return JSON.parse(m[0]);
}
let good = null;
async function gemini(k, contents, system) {
  const body = { systemInstruction: { parts: [{ text: system }] }, contents, generationConfig: { responseMimeType: 'application/json', temperature: 1 } };
  let err; const end = AbortSignal.timeout(15000);
  for (const m of good ? [good, ...MODELS.filter(x => x !== good)] : MODELS) {
    try { const out = await ask(m, k, body, end); good = m; return out; }
    catch (e) { err = e; if (e.name === 'TimeoutError' || (e.status === 400 && /key/i.test(e.message)) || e.status === 401 || e.status === 403) break; }
  }
  throw err;
}
export async function testKey(k) { await gemini(k, [{ role: 'user', parts: [{ text: '你好' }] }], SYSTEM); }

// ---------- 對外：想一想 ----------
export async function think(text, ctx, image) {
  const k = key.get(); if (!k) return { ...tidy(local(text, ctx)), by: 'local' };
  const now = new Date().toLocaleString('zh-TW', { weekday: 'long', hour: 'numeric', minute: '2-digit' });
  const facts = [`現在：${now}`, ctx.distance != null && `前方 ${Math.round(ctx.distance)} 公分有東西`, ctx.temperature != null && `溫度 ${ctx.temperature} 度、濕度 ${ctx.humidity}%`, ctx.light != null && `燈${ctx.light ? '開著' : '關著'}`].filter(Boolean).join('；');
  const mem = memory.all(), parts = [{ text }]; if (image) parts.push({ inlineData: { mimeType: 'image/jpeg', data: image } }, { text: '（附圖是你眼睛現在看到的）' });
  try {
    const raw = await gemini(k, [...turns, { role: 'user', parts }], `${SYSTEM}\n\n你感覺到的：${facts}\n${mem.length ? '你記得：' + mem.join('；') : ''}`);
    const out = tidy(raw); if (!out.frames.length) throw Error('沒有動作');
    turns.push({ role: 'user', parts: [{ text }] }, { role: 'model', parts: [{ text: JSON.stringify(raw) }] }); while (turns.length > 12) turns.splice(0, 2);
    if (out.remember) set('walle.memory', [...mem.filter(x => x !== out.remember), out.remember].slice(-30));
    return { ...out, by: 'ai' };
  } catch (e) { console.warn('AI', e); return { ...tidy(local(text, ctx)), by: 'local', error: e.status === 429 ? '免費額度暫時用完' : e.status === 401 || e.status === 403 || /key/i.test(e.message) ? '金鑰不能用' : 'AI 沒回應' }; }
}

// ---------- 沒有 AI 時：把一句話拆成幾步，每一步對到動作 ----------
const N = { 一: 1, 兩: 2, 二: 2, 三: 3, 四: 4, 五: 5 };
const mood = {
  greet: [{ ms: 500, nod: 40, neck: 40, armL: 90, eyeR: 45, eyeL: 45, sound: 'greet' }, { ms: 350, armL: 65 }, { ms: 350, armL: 92 }, { ms: 400, armL: 65 }],
  happy: [{ ms: 350, nod: 45, neck: 40, eyeR: 70, eyeL: 70, armL: 85, armR: 85, sound: 'happy' }, { ms: 280, armL: 60, armR: 60 }, { ms: 280, armL: 85, armR: 85 }, { ms: 300, armL: 60, armR: 60 }],
  sad: [{ ms: 1500, nod: 0, neck: 0, eyeR: 0, eyeL: 0, armL: 15, armR: 15, sound: 'sad' }, { ms: 900 }],
  no: [{ ms: 450, head: 32, sound: 'no' }, { ms: 500, head: 68 }, { ms: 500, head: 32 }, { ms: 400, head: 50 }],
  startled: [{ ms: 450, nod: 60, neck: 85, eyeR: 95, eyeL: 95, armL: 95, armR: 95, sound: 'startled' }, { ms: 1100 }],
  curious: [{ ms: 800, head: 32, nod: 40, neck: 40, eyeR: 70, eyeL: 20, sound: 'curious' }, { ms: 1000 }],
  sleep: [{ ms: 1300, nod: 0, neck: 0, armL: 20, armR: 20, eyeR: 15, eyeL: 15, sound: 'wonder' }, { ms: 1800, eyeR: 0, eyeL: 0 }],
};
const go = (l, r, ms = 1100) => [{ ms, drive: [l, r], sound: 'tracks' }, { ms: 300, drive: [0, 0] }];
export const knows = t => local(t).say !== '嗯？';
export function local(text, ctx = {}) {
  let say = '', light = null; const frames = [], says = s => { say ||= s; };
  const rules = [
    [/幾度|多熱|多冷|溫度|濕度/, () => { says(ctx.temperature != null ? `${ctx.temperature} 度，濕度 ${ctx.humidity}%` : '我還沒有感覺到溫度'); return mood.curious; }],
    [/多遠|多近|距離/, () => { says(ctx.distance != null ? `前面大約 ${Math.round(ctx.distance)} 公分` : '我還看不到距離'); return mood.curious; }],
    [/幾點|時間/, () => { says(new Date().toLocaleTimeString('zh-TW', { hour: 'numeric', minute: '2-digit' })); return mood.curious; }],
    [/關燈|太亮/, () => { light = false; says('關燈'); return [{ ms: 600, nod: 5, eyeR: 15, eyeL: 15, sound: 'servo' }]; }],
    [/開燈|太暗|好暗|有點暗/, () => { light = true; says('開燈'); return [{ ms: 700, nod: 55, eyeR: 80, eyeL: 80, sound: 'wonder' }]; }],
    [/搖頭/, n => Array.from({ length: n }, () => [{ ms: 480, head: 30 }, { ms: 520, head: 70 }]).flat().concat({ ms: 350, head: 50 })],
    [/點頭/, n => Array.from({ length: n }, () => [{ ms: 420, nod: 5 }, { ms: 450, nod: 40 }]).flat()],
    [/眨.*眼|眨眼/, n => Array.from({ length: n }, () => [{ ms: 220, eyeR: 0, eyeL: 0 }, { ms: 260, eyeR: 50, eyeL: 50 }]).flat()],
    [/左轉|往左(走|開|轉)/, () => go(-45, 45, 700)], [/右轉|往右(走|開|轉)/, () => go(45, -45, 700)],
    [/前進|往前|過來|來這/, () => go(45, 45)], [/後退|退後|往後|走開/, () => go(-45, -45)],
    [/轉.*圈/, () => go(-50, 50, 2200)],
    [/左.*右|右.*左|四處看|到處看/, () => [{ ms: 900, head: 20 }, { ms: 1400, head: 80, sound: 'curious' }, { ms: 700, head: 50 }]],
    [/看?.*左(邊|手邊)|看左|向左/, () => [{ ms: 1000, head: 15 }]], [/看?.*右(邊|手邊)|看右|向右/, () => [{ ms: 1000, head: 85 }]],
    [/抬頭|看上|仰/, () => [{ ms: 1000, nod: 65, neck: 40 }]], [/低頭|看下/, () => [{ ms: 900, nod: 0 }]],
    [/(雙手|舉手|兩手)/, () => [{ ms: 800, armL: 95, armR: 95, sound: 'servo' }]], [/左手/, () => [{ ms: 800, armL: 95, sound: 'servo' }]], [/右手/, () => [{ ms: 800, armR: 95, sound: 'servo' }]],
    [/跳舞|表演/, () => { says('看我的'); return [0, 1, 2].flatMap(i => [{ ms: 420, head: 35, armL: 90, armR: 30, eyeR: 70, eyeL: 30, ...(i === 0 ? { sound: 'happy' } : {}) }, { ms: 420, head: 65, armL: 30, armR: 90, eyeR: 30, eyeL: 70 }]); }],
    [/睡|晚安|閉眼|休息/, () => mood.sleep], [/拜拜|再見|掰/, () => { says('再見'); return [...mood.greet, ...mood.sad]; }],
    [/嚇|小心|鬼|爆炸/, () => mood.startled], [/不要|不行|不可以|討厭|笨|壞/, () => mood.sad], [/難過|傷心|哭|累|對不起/, () => mood.sad],
    [/你好|嗨|哈囉|早安|午安|hello|\bhi\b/i, () => { says('嗨'); return mood.greet; }], [/開心|好棒|厲害|讚|喜歡|愛你|乖|可愛|謝謝|生日/, () => mood.happy],
  ];
  if (/停|別動|不要動/.test(text)) return { say: '停', light, frames: [{ ms: 300, drive: [0, 0] }] };
  let known = false;
  for (const part of text.split(/[，,。；;、！!？?\s]+|然後|接著|之後|最後|再(?!見)/).filter(Boolean)) {
    const n = /([一兩二三四五1-5])\s*(下|次)/.exec(part), hit = rules.find(([re]) => re.test(part)); if (!hit) continue;
    known = true; frames.push(...hit[1](n ? N[n[1]] || +n[1] : 2));
  }
  if (known) says('好');
  else { frames.push(...mood.curious); says('嗯？'); }
  return { say, light, frames: [...frames.map(f => ({ ...f })), { ms: 900, ...REST }] };
}
