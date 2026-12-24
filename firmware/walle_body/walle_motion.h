// walle_motion.h — 舵機動作引擎（加減速）與關鍵影格動畫表
// 韌體與電腦上的預覽工具（tools/sound_preview）共用同一份
#pragma once
#include <math.h>
#include <stdint.h>
#include <string.h>

const int NS = 7;
inline const char *SERVO_NAME[NS] = {"head", "neckTop", "neckBot", "eyeR", "eyeL", "armL", "armR"};
// 動作表的關節 → PCA9685 通道。head（左右轉頭）實際插在通道 1，neckTop（點頭／低頭）插在通道 0。
inline const int CH[NS] = {1, 0, 2, 3, 4, 5, 6};
// 每個「通道」0 與 100 對應的脈寬（微秒），順序是通道 0–6，直接貼校正程式 p 印出來的兩行。
inline int US_LOW[NS]  = {1100, 1100, 1100, 1100, 1100, 1100, 1100};
inline int US_HIGH[NS] = {1900, 1900, 1900, 1900, 1900, 1900, 1900};
// 動作手感：最高速度（單位/秒）與加速度（單位/秒²），位置單位是 0–100
inline float VMAX[NS] = { 70,  55,  55, 260, 260, 110, 110};
inline float AMAX[NS] = {160, 120, 120, 700, 700, 260, 260};
inline const float REST[NS] = {50, 20, 0, 30, 30, 40, 40};

struct Axis { float pos, vel, target; };
struct Frame { uint16_t ms; int8_t p[NS]; const char *sound; };
struct Anim { const char *name; const Frame *f; uint8_t n; };


inline float clampf(float v, float lo, float hi) { return v < lo ? lo : (v > hi ? hi : v); }

// 梯形速度曲線：先加速、到最高速、快到時提早減速，停在目標上
inline void stepAxis(Axis &a, int i, float dt) {
  float err = a.target - a.pos;
  if (fabsf(err) < 0.05f && fabsf(a.vel) < 1) { a.pos = a.target; a.vel = 0; return; }
  float dir = err > 0 ? 1 : -1;
  float stopDist = a.vel * a.vel / (2 * AMAX[i]);
  bool sameWay = a.vel * dir > 0;
  if (sameWay && stopDist >= fabsf(err)) a.vel -= dir * AMAX[i] * dt;   // 該煞車了
  else a.vel += dir * AMAX[i] * dt;
  a.vel = clampf(a.vel, -VMAX[i], VMAX[i]);
  a.pos += a.vel * dt;
  if ((a.target - a.pos) * dir < 0) { a.pos = a.target; a.vel = 0; }   // 不要衝過頭
}

// ---------- 關鍵影格動畫 ----------
#define K -1
// 每一格：停留毫秒、7 顆舵機的目標（-1 不動）、這一格開始時要播的聲音
inline const Frame A_BOOT[] = {
  { 900, {50, 20,  0,  0,  0, 40, 40}, "boot"},
  { 600, { K,  K,  K, 60,  0,  K,  K}, nullptr},
  { 600, { K,  K,  K,  0, 60,  K,  K}, nullptr},
  { 700, { K, 45, 60, 40, 40,  K,  K}, "servo"},
  { 800, { K,  K,  K,  K,  K,  K,  K}, "curious"},
};
inline const Frame A_GREET[] = {
  { 500, {50, 40, 50, 35, 35, 90, 40}, "servo"},
  { 900, { K, 50,  K, 45, 45, 70,  K}, "greet"},
  { 400, { K,  K,  K,  K,  K, 95,  K}, nullptr},
  { 400, { K,  K,  K,  K,  K, 70,  K}, nullptr},
  { 600, {50, 20,  0, 30, 30, 40, 40}, nullptr},
};
inline const Frame A_CURIOUS[] = {
  { 700, {30, 40, 40, 70, 20,  K,  K}, "curious"},
  {1200, { K,  K,  K,  K,  K,  K,  K}, nullptr},
  { 900, {50, 20,  0, 30, 30,  K,  K}, nullptr},
};
inline const Frame A_SAD[] = {
  {1400, {50,  0,  0,  0,  0, 20, 20}, "sad"},
  {1200, { K,  K,  K,  K,  K,  K,  K}, nullptr},
  { 900, {50, 20,  0, 30, 30, 40, 40}, nullptr},
};
inline const Frame A_STARTLED[] = {
  { 400, {50, 60, 80, 90, 90, 95, 95}, "startled"},
  { 900, { K,  K,  K,  K,  K,  K,  K}, nullptr},
  { 900, {50, 20,  0, 30, 30, 40, 40}, nullptr},
};
inline const Frame A_NO[] = {
  { 350, {30,  K,  K,  K,  K,  K,  K}, "no"},
  { 350, {70,  K,  K,  K,  K,  K,  K}, nullptr},
  { 350, {30,  K,  K,  K,  K,  K,  K}, nullptr},
  { 500, {50,  K,  K,  K,  K,  K,  K}, nullptr},
};
inline const Frame A_HAPPY[] = {
  { 300, { K, 40,  K, 60, 60, 80, 80}, "happy"},
  { 250, { K,  K,  K,  K,  K, 60, 60}, nullptr},
  { 250, { K,  K,  K,  K,  K, 80, 80}, nullptr},
  { 700, {50, 20,  0, 30, 30, 40, 40}, nullptr},
};
inline const Frame A_REST[] = { { 800, {50, 20, 0, 30, 30, 40, 40}, nullptr} };

#define AN(name, arr) {name, arr, (uint8_t)(sizeof(arr) / sizeof(arr[0]))}
inline const Anim ANIMS[] = {AN("boot", A_BOOT), AN("greet", A_GREET), AN("curious", A_CURIOUS), AN("sad", A_SAD),
                      AN("startled", A_STARTLED), AN("no", A_NO), AN("happy", A_HAPPY), AN("rest", A_REST)};

