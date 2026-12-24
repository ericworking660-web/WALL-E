// 複製這個檔案成 secrets.h，填入你自己的值。secrets.h 不會上傳到 GitHub。
#pragma once
#define WIFI_SSID     "你的WiFi名稱"
#define WIFI_PASSWORD "你的WiFi密碼"
#define MQTT_HOST     "192.168.1.100"   // 跑 docker compose 那台電腦的 IP（PowerShell：ipconfig）
#define MQTT_PORT     1883
#define MQTT_USER     "john"            // 和 .env 的 MQTT_USER 一樣
#define MQTT_PASS     "123"             // 和 .env 的 MQTT_PASS 一樣

// ---- 不想開電腦當伺服器？改用公開測試伺服器（和 GitHub Pages 網頁搭配）----
// 把上面三行換成下面這樣，房間代碼自己取，網頁上填一樣的：
// #define MQTT_HOST    "broker.emqx.io"
// #define MQTT_USER    ""
// #define MQTT_PASS    ""
// #define TOPIC_PREFIX "eric42/"     // 房間代碼＋斜線；公開伺服器誰都能連，別放隱私資料
