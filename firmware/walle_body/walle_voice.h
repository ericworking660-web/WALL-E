// walle_voice.h — 原創的「小機器人」聲音合成器（不含任何電影錄音）
// 同一份程式碼：電腦上產生 WAV 試聽（tools/sound_preview），ESP32 上即時合成送 I2S。
//
// 原理：聲帶脈衝（Rosenberg 脈衝）→ 三個共振峰濾波器（決定 a/e/i/o/u 的母音色）
//       → 小體型：共振峰整體往上移、音高偏高 → 加一點階梯式音高與取樣保持，聽起來像電子嗓音。
//       機械聲（伺服馬達、履帶）用濾波雜訊加低頻嗡聲。
#pragma once
#include <math.h>
#include <stdint.h>
#include <string.h>

namespace walle {

const int SR = 16000;                 // 取樣率（MAX98357 支援）

enum Vowel : uint8_t { A, E, I, O, U, M };   // M = 閉口哼聲
struct Formant { float f1, f2, f3; };
static const Formant VOWELS[] = {
  {730, 1090, 2440}, {530, 1840, 2480}, {300, 2290, 3010},
  {570,  840, 2410}, {320,  870, 2240}, {280,  900, 2200},
};

// 一段聲音：在 dur 毫秒內，母音、音高、音量、氣音都從 from 線性變到 to
struct Seg {
  uint16_t ms;
  Vowel v0, v1;
  float f0a, f0b;      // 音高 Hz
  float amp0, amp1;    // 0..1
  float breath;        // 0..1 氣音（雜訊）比例
  float wobble;        // 顫音深度（半音）
};

enum Kind : uint8_t { VOICE, MECH, BLIPS };
struct Sound { const char *name; Kind kind; const Seg *segs; uint8_t n; };

// ---- 聲音表（全部是原創的音高曲線與母音組合）----
static const Seg S_CURIOUS[] = {               // 「欸？」尾音上揚
  { 60, E, E, 330, 340, 0.0, 0.9, 0.15, 0.0},
  {260, E, E, 340, 560, 0.9, 0.8, 0.05, 0.3},
  { 90, E, I, 560, 600, 0.8, 0.0, 0.10, 0.3},
};
static const Seg S_WONDER[] = {                // 「喔～」驚嘆
  { 80, O, O, 420, 440, 0.0, 0.9, 0.20, 0.0},
  {500, O, U, 440, 400, 0.9, 0.8, 0.05, 0.6},
  {350, U, U, 400, 360, 0.8, 0.0, 0.10, 0.8},
};
static const Seg S_HAPPY[] = {                 // 開心的兩聲「咿咿！」
  { 40, I, I, 520, 520, 0.0, 0.9, 0.10, 0.0},
  {110, I, I, 520, 540, 0.9, 0.7, 0.05, 0.2},
  { 50, I, I, 540, 540, 0.2, 0.2, 0.30, 0.0},
  {150, I, E, 700, 760, 0.9, 0.0, 0.05, 0.4},
};
static const Seg S_SAD[] = {                   // 失落的「嗚…」往下掉
  {120, U, U, 380, 370, 0.0, 0.7, 0.25, 0.0},
  {700, U, O, 370, 210, 0.7, 0.4, 0.15, 0.4},
  {300, O, M, 210, 180, 0.4, 0.0, 0.30, 0.2},
};
static const Seg S_STARTLED[] = {              // 嚇一跳「哇！」
  { 30, A, A, 300, 360, 0.0, 1.0, 0.40, 0.0},
  {120, A, A, 360, 700, 1.0, 1.0, 0.10, 0.0},
  {220, A, O, 700, 420, 1.0, 0.0, 0.10, 0.5},
};
static const Seg S_GREET[] = {                 // 打招呼：三個音節「欸—喔—咿」
  { 50, E, E, 380, 380, 0.0, 0.8, 0.10, 0.0},
  {180, E, E, 380, 420, 0.8, 0.8, 0.05, 0.2},
  { 40, E, O, 420, 340, 0.8, 0.5, 0.10, 0.0},
  {200, O, O, 340, 330, 0.8, 0.8, 0.05, 0.2},
  { 40, O, I, 330, 520, 0.6, 0.8, 0.10, 0.0},
  {260, I, I, 520, 600, 0.8, 0.0, 0.05, 0.4},
};
static const Seg S_NO[] = {                    // 「嗯嗯」搖頭
  { 40, M, M, 300, 300, 0.0, 0.8, 0.10, 0.0},
  {150, M, E, 300, 260, 0.8, 0.0, 0.10, 0.0},
  { 80, M, M, 260, 260, 0.0, 0.0, 0.00, 0.0},
  {200, M, E, 290, 220, 0.8, 0.0, 0.10, 0.0},
};
static const Seg S_SERVO[] = {                 // 伺服馬達轉動「滋—」
  {500, A, A, 140, 190, 0.0, 0.7, 0.8, 0.0},
  {200, A, A, 190, 120, 0.7, 0.0, 0.8, 0.0},
};
static const Seg S_TRACKS[] = {                // 履帶啟動
  {900, A, A,  45,  70, 0.0, 0.9, 0.9, 0.0},
  {400, A, A,  70,  40, 0.9, 0.0, 0.9, 0.0},
};
static const Seg S_BOOT[] = {                  // 開機：四個上行電子音 + 低頻上升（不是任何電腦的開機和弦）
  {110, A, A, 392,   0, 0.7, 0.6, 0, 0}, { 40, A, A, 0, 0, 0, 0, 0, 0},
  {110, A, A, 587,   0, 0.7, 0.6, 0, 0}, { 40, A, A, 0, 0, 0, 0, 0, 0},
  {110, A, A, 880,   0, 0.7, 0.6, 0, 0}, { 40, A, A, 0, 0, 0, 0, 0, 0},
  {500, A, A, 1175,  0, 0.7, 0.0, 0, 0},
};
static const Seg S_ALERT[] = {                 // 太近了：兩聲短嗶
  { 90, A, A, 1320, 0, 0.6, 0.6, 0, 0}, { 70, A, A, 0, 0, 0, 0, 0, 0},
  { 90, A, A, 1320, 0, 0.6, 0.6, 0, 0},
};

#define WALLE_N(a) (uint8_t)(sizeof(a) / sizeof(a[0]))
static const Sound SOUNDS[] = {
  {"curious",  VOICE, S_CURIOUS,  WALLE_N(S_CURIOUS)},
  {"wonder",   VOICE, S_WONDER,   WALLE_N(S_WONDER)},
  {"happy",    VOICE, S_HAPPY,    WALLE_N(S_HAPPY)},
  {"sad",      VOICE, S_SAD,      WALLE_N(S_SAD)},
  {"startled", VOICE, S_STARTLED, WALLE_N(S_STARTLED)},
  {"greet",    VOICE, S_GREET,    WALLE_N(S_GREET)},
  {"no",       VOICE, S_NO,       WALLE_N(S_NO)},
  {"servo",    MECH,  S_SERVO,    WALLE_N(S_SERVO)},
  {"tracks",   MECH,  S_TRACKS,   WALLE_N(S_TRACKS)},
  {"boot",     BLIPS, S_BOOT,     WALLE_N(S_BOOT)},
  {"alert",    BLIPS, S_ALERT,    WALLE_N(S_ALERT)},
};
const int SOUND_COUNT = sizeof(SOUNDS) / sizeof(SOUNDS[0]);

inline int findSound(const char *name) {
  for (int i = 0; i < SOUND_COUNT; i++) if (strcmp(SOUNDS[i].name, name) == 0) return i;
  return -1;
}

// 二階帶通共振器（峰值增益約為 1，不論頻率高低，音量才會一致）
struct Reso {
  float x1 = 0, x2 = 0, y1 = 0, y2 = 0;
  inline float run(float x, float f, float bw) {
    float r = expf(-(float)M_PI * bw / SR);
    float c = 2 * r * cosf(2 * (float)M_PI * f / SR);
    float y = 0.5f * (1 - r * r) * (x - x2) + c * y1 - r * r * y2;
    x2 = x1; x1 = x; y2 = y1; y1 = y; return y;
  }
};

// 串流合成器：start() 後反覆呼叫 render() 填滿緩衝區，回傳 0 代表播完
class Voice {
 public:
  float volume = 0.8f;
  float sizeScale = 1.22f;      // 共振峰上移倍率：越大聽起來越小隻

  void start(int id, uint32_t seed = 1) {
    if (id < 0 || id >= SOUND_COUNT) { snd = nullptr; return; }
    snd = &SOUNDS[id]; seg = 0; t = 0; phase = 0; hold = 0; holdN = 0;
    rng = seed * 2654435761u + 1; lp = 0; hum = 0;
    for (auto &r : res) r = Reso();
    segLen = snd->segs[0].ms * SR / 1000;
  }
  bool playing() const { return snd != nullptr; }

  int render(int16_t *out, int n) {
    int i = 0;
    while (i < n && snd) {
      const Seg &s = snd->segs[seg];
      float u = segLen ? (float)t / segLen : 1;
      float amp = s.amp0 + (s.amp1 - s.amp0) * u;
      float y = 0;
      if (snd->kind == VOICE)      y = voiceSample(s, u);
      else if (snd->kind == MECH)  y = mechSample(s, u);
      else                         y = blipSample(s);
      // 每段頭尾 4 ms 淡入淡出，避免爆音
      int edge = SR / 250; float e = 1;
      if (t < edge) e = (float)t / edge; else if (segLen - t < edge) e = (float)(segLen - t) / edge;
      if (snd->kind != VOICE) amp *= e;
      float v = y * amp * volume;
      v = tanhf(v * 1.3f) / 1.3f * 1.15f;      // 柔性限幅：大聲時圓滑地壓住，不會硬削波
      v = v > 1 ? 1 : (v < -1 ? -1 : v);
      out[i++] = (int16_t)(v * 30000);
      if (++t >= segLen) {
        t = 0;
        if (++seg >= snd->n) { snd = nullptr; break; }
        segLen = snd->segs[seg].ms * SR / 1000;
      }
    }
    return i;
  }

 private:
  const Sound *snd = nullptr;
  int seg = 0, t = 0, segLen = 0, holdN = 0;
  float phase = 0, hold = 0, lp = 0, hum = 0;
  static constexpr float GAIN = 6.0f;
  uint32_t rng = 1;
  Reso res[3];

  inline float noise() { rng ^= rng << 13; rng ^= rng >> 17; rng ^= rng << 5; return (rng & 0xFFFF) / 32768.0f - 1; }

  float voiceSample(const Seg &s, float u) {
    // 音高：線性滑動＋顫音，再量化到 1/4 半音，帶出「電子」感
    float semis = 12 * log2f(s.f0b / s.f0a) * u;
    semis += s.wobble * sinf(2 * (float)M_PI * 6.0f * (float)(t) / SR);
    semis = roundf(semis * 4) / 4;
    float f0 = s.f0a * powf(2, semis / 12);
    phase += f0 / SR; if (phase >= 1) phase -= 1;
    // Rosenberg 聲門脈衝
    float g = phase < 0.6f ? 0.5f * (1 - cosf((float)M_PI * phase / 0.6f))
                           : (phase < 0.85f ? cosf((float)M_PI * (phase - 0.6f) / 0.5f) : 0);
    float src = (g - lp); lp = g;             // 微分：讓聲音明亮
    src = src * 6 * (1 - s.breath) + noise() * 0.25f * s.breath;
    const Formant &a = VOWELS[s.v0], &b = VOWELS[s.v1];
    float f1 = (a.f1 + (b.f1 - a.f1) * u) * sizeScale;
    float f2 = (a.f2 + (b.f2 - a.f2) * u) * sizeScale;
    float f3 = (a.f3 + (b.f3 - a.f3) * u) * sizeScale;
    float y = res[0].run(src, f1, 90) * 1.0f + res[1].run(src, f2, 120) * 0.6f + res[2].run(src, f3, 160) * 0.35f;
    // 取樣保持（約 8 kHz 的數位顆粒感）
    if (holdN-- <= 0) { hold = y; holdN = 1; }
    return hold * GAIN;
  }

  float mechSample(const Seg &s, float u) {
    float f = s.f0a + (s.f0b - s.f0a) * u;          // 馬達嗡聲頻率
    phase += f / SR; if (phase >= 1) phase -= 1;
    float buzz = phase < 0.5f ? 1 : -1;               // 方波：齒輪/馬達
    float n = res[0].run(noise(), 900 + f * 6, 500) * 3;  // 跟著轉速移動的摩擦聲
    hum = 0.97f * hum + 0.03f * buzz;
    return hum * 0.9f + n * s.breath * 2.5f;
  }

  float blipSample(const Seg &s) {
    if (s.f0a <= 0) return 0;
    phase += s.f0a / SR; if (phase >= 1) phase -= 1;
    float sq = phase < 0.5f ? 1 : -1;                 // 方波加一點正弦，像小喇叭的電子音
    return 0.35f * sq + 0.5f * sinf(2 * (float)M_PI * phase);
  }
};

}  // namespace walle
