// WALL-E 身體：ESP32-S3-CAM（N16R8）
// - 7 顆舵機（PCA9685），每顆有最高速度與加速度限制，動作有加減速
// - 關鍵影格動畫：每一格可以同時指定姿勢和要播的聲音，動作與聲音同一條時間軸
// - 閒置時自己做小動作（偶爾出聲）
// - 兩條履帶（IBT-2 / BTS7960），速度會漸變；超過 1 秒沒收到心跳就停車
// - 聲音：walle_voice.h 即時合成，經 MAX98357 播出
//
// MQTT 主題
//   walle/cmd/anim    boot | greet | curious | sad | startled | no | happy | rest
//   walle/cmd/sound   curious | wonder | happy | sad | startled | greet | no | servo | tracks | boot | alert
//   walle/cmd/pose    7 個 0–100 的數字，逗號分隔（head,neckTop,neckBot,eyeR,eyeL,armL,armR），-1 表示不動
//   walle/cmd/drive   "左,右"（-100..100），或 f / b / l / r / s
//   walle/cmd/idle    1 開、0 關
//   walle/cmd/raw     "關節,微秒" 校正用：直接轉到某個脈寬（0 放鬆，release 全部交回）
//   walle/cmd/cal     "關節,0的脈寬,100的脈寬" 存成新範圍（存在板子上，不用改程式）
//   walle/cmd/volume  0–100 音量（存在板子上）
//   walle/cmd/enable  7 個 0/1：停用的關節放鬆不出力（例如 1110011 停用兩眼），存在板子上
//   walle/heartbeat   遙控端每 0.3 秒送一次（內容不拘）
//   walle/state       ← 每 2 秒回報狀態
//   walle/pose        ← 動作中每 0.1 秒：7 個位置,左履帶,右履帶,7 個目標（遙控器的數位分身用）
//   sensor/data       感測頭的距離：有東西靠近會好奇、太近嚇一跳、人走了會失落（閒置時才反應）
//   control           課堂主題：收到 b 時打招呼（和網頁「讓 WALL-E 叫一聲」相通）
//
// 接線（GOOUUU ESP32-S3-CAM，鏡頭以外還空著的腳）
//   PCA9685 SDA/SCL      GPIO21 / GPIO47   （PCA9685 的 VCC 接 3.3V，V+ 接舵機 5V）
//   MAX98357 BCLK/LRC/DIN GPIO40 / GPIO41 / GPIO39  （之後 INMP441 共用 40/41，資料腳 GPIO42）
//   IBT-2 左 RPWM/LPWM    GPIO14 / GPIO38
//   IBT-2 右 RPWM/LPWM    GPIO19 / GPIO20  （用了就不能用 OTG 孔；GPIO1 留給電池電壓監測）
//   兩塊 IBT-2 的 R_EN、L_EN、VCC 都接 3.3V
//   注意：用到 GPIO38–40 就不能用 microSD 卡

#include <WiFi.h>
#include <PubSubClient.h>
#include <Wire.h>
#include <Adafruit_PWMServoDriver.h>
#include <ESP_I2S.h>
#include <Preferences.h>
#include "walle_voice.h"

#if __has_include("secrets.h")
#include "secrets.h"
#ifndef TOPIC_PREFIX
#define TOPIC_PREFIX ""   // 用公開伺服器時在 secrets.h 填房間代碼，例如 "eric42/"
#endif
#define TP(x) (String(TOPIC_PREFIX) + x).c_str()
#else
#error "找不到 secrets.h：把 secrets.example.h 複製成 secrets.h 並填入設定"
#endif

// ---------- 腳位 ----------
const int PIN_SDA = 21, PIN_SCL = 47;
const int PIN_BCLK = 40, PIN_LRC = 41, PIN_DOUT = 39;
const int PIN_L_FWD = 14, PIN_L_REV = 38, PIN_R_FWD = 19, PIN_R_REV = 20;   // 19/20 是 OTG 孔的線：燒錄一律用 TTL 孔

// ---------- 舵機 ----------
#include "walle_motion.h"
Axis ax[NS];
Adafruit_PWMServoDriver pca(0x40);

int manualUs[16];   // 序列埠 u 指令手動控制中的通道（0 = 交給動作程式）
// 每個關節可以停用（網頁勾選或序列埠 e 指令），停用的舵機放鬆不出力；設定存在快閃記憶體，重開機還在
bool enabled[NS] = {true, true, true, true, true, true, true};
Preferences prefs;
void setEnabled(const char *mask) {
  for (int i = 0; i < NS && mask[i]; i++) {
    enabled[i] = mask[i] != '0';
    if (!enabled[i]) pca.setPWM(CH[i], 0, 4096);
  }
  char m[NS + 1]; for (int i = 0; i < NS; i++) m[i] = enabled[i] ? '1' : '0'; m[NS] = 0;
  prefs.putString("en", m);
  Serial.printf("啟用的關節：%s（順序 head,neckTop,neckBot,eyeR,eyeL,armL,armR）\n", m);
}
// 網頁校正：每個關節的 0/100 對應脈寬存在快閃記憶體（照通道存），重開機還在
void saveCal() { prefs.putBytes("lo", US_LOW, sizeof US_LOW); prefs.putBytes("hi", US_HIGH, sizeof US_HIGH); }
void loadCal() {
  if (prefs.getBytesLength("lo") == sizeof US_LOW) prefs.getBytes("lo", US_LOW, sizeof US_LOW);
  if (prefs.getBytesLength("hi") == sizeof US_HIGH) prefs.getBytes("hi", US_HIGH, sizeof US_HIGH);
}
void writeServo(int i) {
  int c = CH[i];
  if (manualUs[c] || !enabled[i]) return;
  float us = US_LOW[c] + (US_HIGH[c] - US_LOW[c]) * ax[i].pos / 100.0f;
  pca.writeMicroseconds(c, (uint16_t)us);
}

// ---------- 聲音 ----------
I2SClass i2s;
walle::Voice voice;
volatile int soundRequest = -1;
volatile int volume = 70;   // 0–100，網頁可調，存在板子上

void audioTask(void *) {
  int16_t buf[256];
  for (;;) {
    int req = soundRequest;
    if (req >= 0) { soundRequest = -1; voice.start(req, esp_random()); }
    if (voice.playing()) {
      int n = voice.render(buf, 256);
      int v = volume; for (int k = 0; k < n; k++) buf[k] = (int16_t)((int32_t)buf[k] * v / 100);
      i2s.write((uint8_t *)buf, n * 2);
    } else {
      vTaskDelay(pdMS_TO_TICKS(5));
    }
  }
}
void playSound(const char *name) { int id = walle::findSound(name); if (id >= 0) soundRequest = id; }

const Anim *anim = nullptr; int frameIdx = 0; uint32_t frameEnd = 0;

void applyFrame(const Frame &f) {
  for (int i = 0; i < NS; i++) if (f.p[i] >= 0) ax[i].target = f.p[i];
  if (f.sound) playSound(f.sound);
}
bool startAnim(const char *name) {
  for (auto &a : ANIMS) if (strcmp(a.name, name) == 0) {
    anim = &a; frameIdx = 0; applyFrame(a.f[0]); frameEnd = millis() + a.f[0].ms; return true;
  }
  return false;
}
void stepAnim() {
  if (!anim || (int32_t)(millis() - frameEnd) < 0) return;
  if (++frameIdx >= anim->n) { anim = nullptr; return; }
  applyFrame(anim->f[frameIdx]);
  frameEnd = millis() + anim->f[frameIdx].ms;
}

// ---------- 閒置小動作 ----------
bool idleOn = true; uint32_t lastCmd = 0, nextIdle = 0;
void stepIdle() {
  if (!idleOn || anim || millis() - lastCmd < 5000 || (int32_t)(millis() - nextIdle) < 0) return;
  if (random(2)) ax[0].target = random(30, 71);                 // 頭左右看
  if (random(3) == 0) ax[1].target = random(10, 45);            // 脖子上段
  if (random(2)) {                                              // 兩眼一起動：同向或一高一低
    int e = random(15, 60);
    if (random(2)) { ax[3].target = e; ax[4].target = e; }
    else { ax[3].target = e; ax[4].target = 75 - e; }
  }
  if (random(10) == 0) playSound(random(2) ? "curious" : "wonder");
  nextIdle = millis() + random(1500, 4500);
}

// ---------- 履帶 ----------
float driveTarget[2] = {0, 0}, driveNow[2] = {0, 0};
const float DRIVE_RAMP = 250;            // 每秒最多改變 250%，避免啟動電流太大
const int PWM_FREQ = 20000, PWM_BITS = 8;
uint32_t lastHeartbeat = 0, testUntil = 0;   // testUntil：序列埠 d 指令的測試時間

void writeMotor(int side, float v) {
  int fwd = side ? PIN_R_FWD : PIN_L_FWD, rev = side ? PIN_R_REV : PIN_L_REV;
  int duty = (int)(fabsf(v) * 2.55f);
  ledcWrite(fwd, v > 0 ? duty : 0);
  ledcWrite(rev, v < 0 ? duty : 0);
}
void setDrive(float l, float r) { driveTarget[0] = constrain(l, -100, 100); driveTarget[1] = constrain(r, -100, 100); }
void stepDrive(float dt) {
  if (millis() - lastHeartbeat > 1000 && (long)(millis() - testUntil) > 0) { driveTarget[0] = driveTarget[1] = 0; }   // 斷線保護（序列埠測試時間內除外）
  for (int s = 0; s < 2; s++) {
    float d = driveTarget[s] - driveNow[s], m = DRIVE_RAMP * dt;
    driveNow[s] += constrain(d, -m, m);
    writeMotor(s, driveNow[s]);
  }
}

// ---------- MQTT ----------
WiFiClient net; PubSubClient mqtt(net);
uint32_t lastTry = 0, lastState = 0;

// ---------- 對感測頭有反應：有東西靠近會好奇，太近會嚇一跳（閒置時才反應，互動之間至少隔 6 秒） ----------
float lastDist = -1; uint32_t lastReact = 0;
void reactToSensor(const char *msg) {
  const char *p = strstr(msg, "\"distance\":"); if (!p) return;
  float d = atof(p + 11); if (d <= 0) return;
  bool calm = idleOn && !anim && millis() - lastCmd > 3000 && millis() - lastReact > 6000;
  if (calm && lastDist > 0) {
    if (d < 20 && lastDist >= 20) { startAnim("startled"); lastReact = millis(); }
    else if (d < 60 && lastDist >= 60) { startAnim("curious"); lastReact = millis(); }
    else if (d > 100 && lastDist <= 60 && random(2)) { startAnim(random(2) ? "sad" : "rest"); lastReact = millis(); }   // 人走了
  }
  lastDist = d;
}

void onMessage(char *topic, byte *payload, unsigned int len) {
  char msg[96]; len = min(len, (unsigned)sizeof(msg) - 1); memcpy(msg, payload, len); msg[len] = 0;
  String t = topic; if (t.startsWith(TOPIC_PREFIX)) t = t.substring(strlen(TOPIC_PREFIX));
  if (t == "sensor/data") { reactToSensor(msg); return; }
  if (t == "walle/heartbeat") { lastHeartbeat = millis(); return; }   // 心跳不算操作：否則網頁開著時，閒置小動作和感測反應永遠不會發生
  lastCmd = millis();
  Serial.printf("[%s] %s\n", topic, msg);
  if (t.startsWith("walle/cmd/anim") || t.startsWith("walle/cmd/pose")) {   // 網頁要控制了：序列埠 u 指令抓住的通道自動放開
    bool held = false; for (int c = 0; c < 16; c++) if (manualUs[c]) { manualUs[c] = 0; held = true; }
    if (held) Serial.println("（序列埠手動控制已交回，網頁接手）");
  }
  if (t == "walle/cmd/anim") startAnim(msg);
  else if (t == "walle/cmd/sound") playSound(msg);
  else if (t == "walle/cmd/idle") idleOn = msg[0] == '1';
  else if (t == "walle/cmd/volume") { volume = constrain(atoi(msg), 0, 100); prefs.putUChar("vol", volume); lastState = 0; }
  else if (t == "walle/cmd/enable") { setEnabled(msg); lastState = 0; }
  else if (t == "walle/cmd/raw") {           // "關節,微秒"：校正時直接轉到某個脈寬；微秒 0 = 放鬆；"release" = 全部交回
    if (!strcmp(msg, "release")) { memset(manualUs, 0, sizeof manualUs); return; }
    int i, us; if (sscanf(msg, "%d,%d", &i, &us) == 2 && i >= 0 && i < NS) {
      int c = CH[i]; anim = nullptr;
      if (us <= 0) { manualUs[c] = -1; pca.setPWM(c, 0, 4096); }
      else { manualUs[c] = constrain(us, 500, 2500); pca.writeMicroseconds(c, manualUs[c]); }
    }
  } else if (t == "walle/cmd/cal") {         // "關節,0 的脈寬,100 的脈寬"：存成新的範圍
    int i, lo, hi; if (sscanf(msg, "%d,%d,%d", &i, &lo, &hi) == 3 && i >= 0 && i < NS) {
      int c = CH[i]; US_LOW[c] = constrain(lo, 500, 2500); US_HIGH[c] = constrain(hi, 500, 2500); saveCal(); lastState = 0;
      Serial.printf("校正 %s：0=%d µs，100=%d µs（已存）\n", SERVO_NAME[i], US_LOW[c], US_HIGH[c]);
    }
  }
  else if (t == "walle/cmd/pose") {
    anim = nullptr; char *p = msg;
    for (int i = 0; i < NS && p && *p; i++) {
      int v = atoi(p); if (v >= 0) ax[i].target = constrain(v, 0, 100);
      p = strchr(p, ','); if (p) p++;
    }
  } else if (t == "walle/cmd/drive") {
    lastHeartbeat = millis();
    const int SPD = 60;
    if (!strcmp(msg, "f")) setDrive(SPD, SPD);
    else if (!strcmp(msg, "b")) setDrive(-SPD, -SPD);
    else if (!strcmp(msg, "l")) setDrive(-SPD, SPD);
    else if (!strcmp(msg, "r")) setDrive(SPD, -SPD);
    else if (!strcmp(msg, "s")) setDrive(0, 0);
    else { float l = 0, r = 0; if (sscanf(msg, "%f,%f", &l, &r) == 2) setDrive(l, r); }
  } else if (t == "control" && msg[0] == 'b') startAnim("greet");

}

void keepConnected() {
  if (mqtt.connected() || millis() - lastTry < 5000) return;
  lastTry = millis();
  if (WiFi.status() != WL_CONNECTED) { Serial.printf("Wi-Fi 連線中…（%s，狀態 %d）\n", WIFI_SSID, (int)WiFi.status()); return; }
  static bool shown = false; if (!shown) { shown = true; Serial.printf("Wi-Fi OK，IP %s\n", WiFi.localIP().toString().c_str()); }
  String id = "walle-body-" + String((uint32_t)ESP.getEfuseMac(), HEX);
  String willT = String(TOPIC_PREFIX) + "walle/state";
  if (mqtt.connect(id.c_str(), MQTT_USER[0] ? MQTT_USER : nullptr, MQTT_PASS[0] ? MQTT_PASS : nullptr, willT.c_str(), 0, true, "{\"online\":false}")) {
    mqtt.subscribe(TP("walle/cmd/#")); mqtt.subscribe(TP("walle/heartbeat")); mqtt.subscribe(TP("control")); mqtt.subscribe(TP("sensor/data"));
    Serial.println("MQTT OK");
  } else Serial.printf("MQTT 失敗 rc=%d\n", mqtt.state());
}

// 數位分身用：動作中每 0.1 秒送一次「7 個位置,左右履帶,7 個目標」，靜止時每 1 秒一次
uint32_t lastPose = 0;
void publishPose() {
  bool moving = driveNow[0] || driveNow[1];
  for (int i = 0; i < NS; i++) if (ax[i].vel != 0 || ax[i].pos != ax[i].target) moving = true;
  if (millis() - lastPose < (moving ? 100u : 1000u)) return;
  lastPose = millis();
  char s[160]; int n = 0;
  for (int i = 0; i < NS; i++) n += snprintf(s + n, sizeof s - n, "%d,", (int)roundf(ax[i].pos));
  n += snprintf(s + n, sizeof s - n, "%d,%d", (int)driveNow[0], (int)driveNow[1]);
  for (int i = 0; i < NS; i++) n += snprintf(s + n, sizeof s - n, ",%d", (int)roundf(ax[i].target));
  mqtt.publish(TP("walle/pose"), s);
}

void publishState() {
  char s[400]; int n = snprintf(s, sizeof s, "{\"online\":true,\"cal\":[");
  for (int i = 0; i < NS; i++) n += snprintf(s + n, sizeof s - n, "%s[%d,%d]", i ? "," : "", US_LOW[CH[i]], US_HIGH[CH[i]]);
  n += snprintf(s + n, sizeof s - n, "],\"pose\":[");
  for (int i = 0; i < NS; i++) n += snprintf(s + n, sizeof s - n, "%s%d", i ? "," : "", (int)roundf(ax[i].pos));
  char en[NS + 1]; for (int i = 0; i < NS; i++) en[i] = enabled[i] ? '1' : '0'; en[NS] = 0;
  snprintf(s + n, sizeof s - n, "],\"drive\":[%d,%d],\"anim\":\"%s\",\"idle\":%d,\"vol\":%d,\"en\":\"%s\",\"rssi\":%d}",
           (int)driveNow[0], (int)driveNow[1], anim ? anim->name : "", idleOn, (int)volume, en, WiFi.RSSI());
  mqtt.publish(TP("walle/state"), s, true);
}

// ---------- 序列埠：校正用 ----------
// u <通道> <微秒>   直接把 PCA9685 某個通道轉到某個脈寬，找出安全的兩端
// u <通道> 0        放鬆（不出力）；r 全部交回動作程式
// a <名稱>          播動畫；s <名稱> 播聲音
// e <7 個 0/1>      停用／啟用關節，例如 e 1110011 停用兩眼（順序 head,neckTop,neckBot,eyeR,eyeL,armL,armR）
// d <左> <右> [秒]  履帶測試，-100..100，預設 2 秒、最多 5 秒後自己停；d 0 0 立刻停。不需要 Wi-Fi
void serialCommands() {
  static String line;
  while (Serial.available()) {
    char c = Serial.read();
    if (c != '\n') { if (c != '\r') line += c; continue; }
    int i, us, l, r; float sec = 2; char name[24];
    if (sscanf(line.c_str(), "u %d %d", &i, &us) == 2 && i >= 0 && i < 16) {
      anim = nullptr; idleOn = false;
      if (us <= 0) { manualUs[i] = -1; pca.setPWM(i, 0, 4096); Serial.printf("通道 %d 放鬆\n", i); }
      else { manualUs[i] = constrain(us, 500, 2500); pca.writeMicroseconds(i, manualUs[i]); Serial.printf("通道 %d = %d us\n", i, manualUs[i]); }
    } else if (line.startsWith("e ") && line.length() >= 2 + NS) {
      setEnabled(line.c_str() + 2);
    } else if (line == "r") {
      memset(manualUs, 0, sizeof manualUs); idleOn = true; Serial.println("全部交回動作程式");
    } else if (sscanf(line.c_str(), "d %d %d %f", &l, &r, &sec) >= 2) {
      sec = constrain(sec, 0.f, 5.f); setDrive(l, r); testUntil = millis() + (uint32_t)(sec * 1000);
      Serial.printf("履帶 左 %d 右 %d，%.1f 秒\n", (int)driveTarget[0], (int)driveTarget[1], sec);
    } else if (sscanf(line.c_str(), "a %23s", name) == 1) Serial.println(startAnim(name) ? "OK" : "沒有這個動畫");
    else if (sscanf(line.c_str(), "s %23s", name) == 1) playSound(name);
    line = "";
  }
}

void setup() {
  Serial.begin(115200); delay(500);
  Serial.printf("\nWALL-E 開機（房間 %s，伺服器 %s:%d）\n", TOPIC_PREFIX, MQTT_HOST, MQTT_PORT);
  Wire.begin(PIN_SDA, PIN_SCL); Wire.setTimeOut(50);
  Wire.beginTransmission(0x40);
  Serial.printf("1/4 PCA9685 %s\n", Wire.endTransmission() == 0 ? "有回應" : "沒回應（檢查 SDA=G21、SCL=G47、VCC、GND）");
  pca.begin(); pca.setOscillatorFrequency(27000000); pca.setPWMFreq(50);
  prefs.begin("walle", false); loadCal(); volume = prefs.getUChar("vol", 70);
  { String m = prefs.getString("en", "1111111"); for (int i = 0; i < NS && i < (int)m.length(); i++) enabled[i] = m[i] != '0'; }
  for (int i = 0; i < NS; i++) { ax[i] = {REST[i], 0, REST[i]}; writeServo(i); delay(150); }   // 一顆一顆就位，避免同時啟動

  Serial.println("2/4 舵機就位");
  for (int p : {PIN_L_FWD, PIN_L_REV, PIN_R_FWD, PIN_R_REV}) { ledcAttach(p, PWM_FREQ, PWM_BITS); ledcWrite(p, 0); }

  Serial.println("3/4 履帶腳位設定好");
  i2s.setPins(PIN_BCLK, PIN_LRC, PIN_DOUT);
  if (!i2s.begin(I2S_MODE_STD, walle::SR, I2S_DATA_BIT_WIDTH_16BIT, I2S_SLOT_MODE_MONO)) Serial.println("I2S 啟動失敗");
  xTaskCreatePinnedToCore(audioTask, "audio", 4096, nullptr, 2, nullptr, 0);

  Serial.println("4/4 聲音啟動，開始連 Wi-Fi");
  WiFi.mode(WIFI_STA); WiFi.begin(WIFI_SSID, WIFI_PASSWORD);
  mqtt.setServer(MQTT_HOST, MQTT_PORT); mqtt.setCallback(onMessage); mqtt.setBufferSize(512);
  randomSeed(esp_random());
  startAnim("boot");
}

void loop() {
  static uint32_t last = micros();
  uint32_t now = micros(); float dt = (now - last) / 1e6f;
  if (dt < 0.02f) { keepConnected(); mqtt.loop(); serialCommands(); return; }   // 50 Hz 更新
  last = now;
  stepAnim(); stepIdle();
  for (int i = 0; i < NS; i++) { stepAxis(ax[i], i, dt); writeServo(i); }
  stepDrive(dt);
  if (mqtt.connected()) { publishPose(); if (millis() - lastState > 2000) { lastState = millis(); publishState(); } }
}
