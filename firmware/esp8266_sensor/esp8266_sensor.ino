// WALL-E 感測頭：NodeMCU ESP8266
// 沿用課堂主題：
//   發布 sensor/data  {"time","temperature","humidity","distance","alert"}  每 3 秒
//   發布 light        light=1 / light=0（狀態改變時、連上時）
//   訂閱 control      1 開燈、0 關燈、b 蜂鳴器叫一聲
// 距離 < ALERT_CM 時自動嗶一聲並送 alert=1（WALL-E 的警戒）
//
// 接線（GPIO / NodeMCU 標示）：
//   DHT11 DATA   GPIO13 / D7
//   LED (+220Ω)  GPIO12 / D6
//   HC-SR04 TRIG GPIO16 / D0
//   HC-SR04 ECHO GPIO14 / D5  ← ECHO 是 5V，必須分壓：ECHO─2.2k─D5─2.2k─2.2k─GND
//   蜂鳴器       GPIO15 / D8  → 2.2k → 2N3904 基極；集極接蜂鳴器負極，蜂鳴器正極接 5V(VIN)，射極接 GND
//   OLED SDA/SCL GPIO4 / D2、GPIO5 / D1（可不接）

#include <ESP8266WiFi.h>
#include <PubSubClient.h>
#include <DHT.h>
#include <Wire.h>
#include <Adafruit_GFX.h>
#include <Adafruit_SSD1306.h>
#include <time.h>

#if __has_include("secrets.h")
#include "secrets.h"
#ifndef TOPIC_PREFIX
#define TOPIC_PREFIX ""   // 用公開伺服器時在 secrets.h 填房間代碼，例如 "eric42/"
#endif
#else
#error "找不到 secrets.h：把 secrets.example.h 複製成 secrets.h 並填入你的 Wi-Fi 與 MQTT 設定"
#endif

const uint8_t PIN_DHT = 13, PIN_LED = 12, PIN_TRIG = 16, PIN_ECHO = 14, PIN_BUZZ = 15;
const float   ALERT_CM = 20.0;          // 警戒距離
const uint32_t PUBLISH_MS = 3000;       // DHT11 讀取間隔至少 2 秒，3 秒剛好
const String T_SENSOR = String(TOPIC_PREFIX) + "sensor/data", T_LIGHT = String(TOPIC_PREFIX) + "light", T_CONTROL = String(TOPIC_PREFIX) + "control";

DHT dht(PIN_DHT, DHT11);
WiFiClient net;
PubSubClient mqtt(net);
Adafruit_SSD1306 oled(128, 64, &Wire, -1);
bool hasOled = false, ledOn = false, inAlert = false;
float lastT = NAN, lastH = NAN, lastD = NAN;
uint32_t lastPub = 0, lastTry = 0, buzzUntil = 0;

void beep(uint16_t ms) { digitalWrite(PIN_BUZZ, HIGH); buzzUntil = millis() + ms; }

void setLed(bool on) {
  ledOn = on;
  digitalWrite(PIN_LED, on ? HIGH : LOW);
  digitalWrite(LED_BUILTIN, on ? LOW : HIGH);   // 板載 LED 是 active-low
  if (mqtt.connected()) mqtt.publish(T_LIGHT.c_str(), on ? "light=1" : "light=0");
}

void onMessage(char *topic, byte *payload, unsigned int len) {
  String msg; for (unsigned int i = 0; i < len; i++) msg += (char)payload[i];
  msg.trim();
  Serial.printf("[%s] %s\n", topic, msg.c_str());
  if (msg == "1") setLed(true);
  else if (msg == "0") setLed(false);
  else if (msg == "b") beep(300);
}

float readDistanceCm() {
  digitalWrite(PIN_TRIG, LOW);  delayMicroseconds(2);
  digitalWrite(PIN_TRIG, HIGH); delayMicroseconds(10);
  digitalWrite(PIN_TRIG, LOW);
  unsigned long us = pulseIn(PIN_ECHO, HIGH, 30000UL);   // 30 ms ≈ 5 m；超時回傳 0
  if (us == 0) return NAN;
  return us / 58.0f;
}

// 非阻塞重連：連不上也不會卡住感測與蜂鳴器
void keepConnected() {
  if (mqtt.connected()) return;
  if (millis() - lastTry < 5000) return;
  lastTry = millis();
  if (WiFi.status() != WL_CONNECTED) { Serial.println("Wi-Fi 尚未連上"); return; }
  String id = "ESP8266Client-" + String(ESP.getChipId(), HEX);
  Serial.print("連線 MQTT… ");
  if (mqtt.connect(id.c_str(), MQTT_USER[0] ? MQTT_USER : nullptr, MQTT_PASS[0] ? MQTT_PASS : nullptr)) {
    Serial.println("OK");
    mqtt.subscribe(T_CONTROL.c_str(), 1);
    mqtt.publish(T_LIGHT.c_str(), ledOn ? "light=1" : "light=0");
  } else {
    Serial.printf("失敗 rc=%d（-2 連不到主機：檢查 MQTT_HOST；5 帳密錯誤）\n", mqtt.state());
  }
}

void addNum(String &s, const char *key, float v) {
  s += ",\""; s += key; s += "\":";
  if (isnan(v)) s += "null"; else s += String(v, 1);   // 讀不到送 null，不送 0
}

void publishSensor() {
  float h = dht.readHumidity(), t = dht.readTemperature(), d = readDistanceCm();
  lastT = t; lastH = h; lastD = d;
  bool alert = !isnan(d) && d < ALERT_CM;
  if (alert && !inAlert) beep(200);              // 剛進入警戒時嗶一聲
  inAlert = alert;

  String s = "{\"time\":";
  time_t now = time(nullptr);
  if (now > 1700000000) {                         // NTP 對時成功才送時間
    char buf[25]; strftime(buf, sizeof buf, "%Y-%m-%dT%H:%M:%S", localtime(&now));
    s += "\""; s += buf; s += "\"";
  } else s += "null";
  addNum(s, "temperature", t);
  addNum(s, "humidity", h);
  addNum(s, "distance", d);
  s += ",\"alert\":"; s += alert ? "1" : "0"; s += "}";

  Serial.println(s);
  if (mqtt.connected()) mqtt.publish(T_SENSOR.c_str(), s.c_str());
}

void drawOled() {
  if (!hasOled) return;
  oled.clearDisplay(); oled.setTextColor(SSD1306_WHITE);
  oled.setTextSize(1); oled.setCursor(0, 0);
  oled.print(mqtt.connected() ? "MQTT OK" : (WiFi.status() == WL_CONNECTED ? "MQTT ..." : "WiFi ..."));
  oled.setCursor(80, 0); oled.print(ledOn ? "LED ON" : "LED off");
  oled.setTextSize(3); oled.setCursor(0, 16);
  if (isnan(lastD)) oled.print("--"); else oled.print(lastD, 0);
  oled.setTextSize(1); oled.print(" cm"); if (inAlert) oled.print(" !");
  oled.setCursor(0, 52);
  if (isnan(lastT)) oled.print("DHT11 --"); else oled.printf("%.1fC  %.0f%%", lastT, lastH);
  oled.display();
}

void setup() {
  Serial.begin(115200);
  pinMode(PIN_LED, OUTPUT); pinMode(LED_BUILTIN, OUTPUT);
  pinMode(PIN_TRIG, OUTPUT); pinMode(PIN_ECHO, INPUT);
  pinMode(PIN_BUZZ, OUTPUT); digitalWrite(PIN_BUZZ, LOW);
  setLed(false);
  dht.begin();
  hasOled = oled.begin(SSD1306_SWITCHCAPVCC, 0x3C);
  Serial.println(hasOled ? "\nOLED OK" : "\n沒有 OLED（不影響其他功能）");

  WiFi.mode(WIFI_STA);
  WiFi.begin(WIFI_SSID, WIFI_PASSWORD);           // 背景連線，不卡在這裡
  configTime(8 * 3600, 0, "pool.ntp.org", "time.google.com");   // 台灣時間 UTC+8
  mqtt.setServer(MQTT_HOST, MQTT_PORT);
  mqtt.setCallback(onMessage);
}

void loop() {
  keepConnected();
  mqtt.loop();
  if (buzzUntil && (int32_t)(millis() - buzzUntil) >= 0) { digitalWrite(PIN_BUZZ, LOW); buzzUntil = 0; }
  if (millis() - lastPub >= PUBLISH_MS) {
    lastPub = millis();
    publishSensor();
    drawOled();
  }
}
