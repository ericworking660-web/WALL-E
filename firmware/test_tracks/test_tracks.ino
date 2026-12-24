// 履帶單獨測試：只用 ESP32-S3 + 兩塊 IBT-2 + 馬達 + 電池，不用 Wi-Fi、不用舵機。
// 先把履帶架空（輪子離地）再通電。序列埠 115200，行尾選 Newline 或 Both NL & CR，輸入：
//   t        自動測試：左前、左後、右前、右後各 1 秒（25%）
//   l 30     左履帶 30%（-100..100，負的是後退）
//   r -30    右履帶 -30%
//   f / b    兩邊一起前進 / 後退（目前的上限）
//   s        停車（任何時候按 Enter 空白一行也會停）
//   max 40   速度上限 %（預設 40，確認方向都對再調高）
// 超過 3 秒沒收到指令會自己停。腳位和 walle_body 一樣。
const int PIN_L_FWD = 14, PIN_L_REV = 38, PIN_R_FWD = 19, PIN_R_REV = 20;   // 19/20 是 OTG 孔的線：燒錄一律插 TTL 孔
const int PWM_FREQ = 20000, PWM_BITS = 8;
int maxPct = 40;
float target[2] = {0, 0}, now[2] = {0, 0};
uint32_t lastCmd = 0;

void outSide(int side, float pct) {
  int fwd = side ? PIN_R_FWD : PIN_L_FWD, rev = side ? PIN_R_REV : PIN_L_REV;
  int duty = (int)(fabsf(pct) * 255 / 100);
  ledcWrite(fwd, pct > 0 ? duty : 0);
  ledcWrite(rev, pct < 0 ? duty : 0);
}
void setTarget(int side, int pct) { target[side] = constrain(pct, -maxPct, maxPct); lastCmd = millis(); }
void stopAll() { target[0] = target[1] = 0; }

void runFor(float l, float r, uint32_t ms, const char *what) {   // 自動測試用：邊跑邊更新加減速
  Serial.printf("→ %s\n", what);
  setTarget(0, l); setTarget(1, r);
  uint32_t t0 = millis();
  while (millis() - t0 < ms + 400) { if (millis() - t0 > ms) stopAll(); step(); delay(10); lastCmd = millis(); }
}
void autoTest() {
  int p = min(25, maxPct);
  runFor(p, 0, 1000, "左履帶 前進：左邊應該往前轉");
  runFor(-p, 0, 1000, "左履帶 後退");
  runFor(0, p, 1000, "右履帶 前進：右邊應該往前轉");
  runFor(0, -p, 1000, "右履帶 後退");
  Serial.println("完成。方向反了：把那一邊馬達的 M+、M− 對調。完全不動：看下面的檢查清單。");
}

float lastStep = 0;
void step() {   // 加減速：每秒最多變化 250%，避免電流突波
  uint32_t t = millis(); float dt = (t - lastStep) / 1000.0f; lastStep = t;
  if (millis() - lastCmd > 3000) stopAll();
  for (int s = 0; s < 2; s++) {
    float d = target[s] - now[s], m = 250 * dt;
    now[s] += constrain(d, -m, m);
    outSide(s, now[s]);
  }
}

void handle(String c) {
  c.trim(); lastCmd = millis();
  if (c == "" || c == "s") { stopAll(); Serial.println("停"); }
  else if (c == "t") autoTest();
  else if (c == "f") { setTarget(0, maxPct); setTarget(1, maxPct); Serial.printf("前進 %d%%\n", maxPct); }
  else if (c == "b") { setTarget(0, -maxPct); setTarget(1, -maxPct); Serial.printf("後退 %d%%\n", maxPct); }
  else if (c.startsWith("l ")) { setTarget(0, c.substring(2).toInt()); Serial.printf("左 %d%%\n", (int)target[0]); }
  else if (c.startsWith("r ")) { setTarget(1, c.substring(2).toInt()); Serial.printf("右 %d%%\n", (int)target[1]); }
  else if (c.startsWith("max ")) { maxPct = constrain(c.substring(4).toInt(), 0, 100); Serial.printf("上限 %d%%\n", maxPct); }
  else Serial.println("指令：t / l 30 / r -30 / f / b / s / max 40");
}

void setup() {
  for (int p : {PIN_L_FWD, PIN_L_REV, PIN_R_FWD, PIN_R_REV}) { ledcAttach(p, PWM_FREQ, PWM_BITS); ledcWrite(p, 0); }
  Serial.begin(115200); delay(1500);
  Serial.println("\n履帶測試。先把履帶架空！輸入 t 開始自動測試，s 停車。");
  lastStep = millis();
}
void loop() {
  static String line;
  while (Serial.available()) { char ch = Serial.read(); if (ch == '\r') continue; if (ch == '\n') { handle(line); line = ""; } else line += ch; }
  step(); delay(10);
}
