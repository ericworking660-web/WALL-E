# WALL-E × 智慧互聯網

讓自己組的 WALL-E 機器人「活起來」：一個網站——**他**（自己看、自己聽、自己決定做什麼）、**手動**（感測、開車、擺姿勢、錄製表演）、**接線**（照著接實物）、**安裝**（零件放進機身哪裡）。架構沿用智慧互聯網課的「ESP8266 → MQTT → PHP → MySQL → 網頁」。

## 0. 最快：直接打開網站

不用安裝任何東西，打開這個 repo 的 GitHub Pages 網址就能用（網址在 repo 的 Settings → Pages 最上面；第一次要先照下方「發布到 GitHub Pages」開啟）。

一打開是**模擬模式**：瀏覽器裡假裝有感測頭和 WALL-E，每頁都能操作、聽得到聲音。按左上角「連線」可以換：

| 連線方式 | 需要 | 適合 |
|---|---|---|
| 模擬 | 什麼都不用 | 先看看、展示流程 |
| 公開測試伺服器 | 板子能上網；網頁和 `secrets.h` 填同一個房間代碼 | 接真的板子，但不想開電腦當伺服器 |
| 自己的伺服器 | 電腦跑 Docker（第 1 節） | 交作業：PHP＋MySQL 存歷史資料 |

公開測試伺服器（broker.emqx.io）誰都能連，只靠房間代碼分開，**別放隱私資料**；房間代碼取個別人猜不到的。板子這樣設（`secrets.h`）：

```cpp
#define MQTT_HOST    "broker.emqx.io"
#define MQTT_PORT    1883
#define MQTT_USER    ""
#define MQTT_PASS    ""
#define TOPIC_PREFIX "eric42/"     // 房間代碼＋斜線，網頁上填 eric42
```

### 發布到 GitHub Pages

1. 把這個專案 push 到 GitHub（`main` 分支）。
2. repo 的 **Settings → Pages → Source** 選 **GitHub Actions**。
3. 等 Actions 的「Pages」跑完，Settings → Pages 最上面會出現網址。之後每次 push 自動更新。

網站就是 `web/` 資料夾，全部是靜態檔；本機想直接開：`cd web; py -m http.server 8000`，再開 http://localhost:8000 。

```
ESP8266 ──sensor/data, light──▶ Mosquitto ──▶ save_mqtt_to_db.php ──▶ MySQL
   ▲                                                                     │
   └──────────── control ◀── publish_light.php ◀──── 網頁（狀態頁）◀─────┘
```

| 主題 | 方向 | 內容 |
|---|---|---|
| `sensor/data` | 板子 → 伺服器 | `{"time","temperature","humidity","distance","alert"}`，每 3 秒 |
| `light` | 板子 → 伺服器 | `light=1` / `light=0` |
| `control` | 網頁 → 板子 | `1` 開燈、`0` 關燈、`b` 蜂鳴器叫一聲 |

用公開伺服器時，所有主題前面都會加上房間代碼（例如 `eric42/sensor/data`）。

## 1. 啟動伺服器（不需要任何硬體）

需要：[Docker Desktop](https://www.docker.com/products/docker-desktop/)。在專案資料夾開 PowerShell：

```powershell
Copy-Item .env.example .env          # 帳號密碼要改就改 .env
docker compose up -d --build
```

打開 http://localhost:8080 （和 GitHub Pages 是同一個網站，左上角會顯示「自己的伺服器」）。還沒有資料，接著跑模擬器（另開一個 PowerShell）：

```powershell
docker compose run --rm subscriber php /tools/simulate_sensor.php
```

網頁每 2 秒更新；按「開燈」，模擬器會回報 `light=1`。按 Ctrl+C 停止模擬器。

| 指令 | 用途 |
|---|---|
| `docker compose logs -f subscriber` | 看寫進資料庫的訊息 |
| `docker compose down` | 停止（資料保留） |
| `docker compose down -v` | 停止並清空資料庫 |

## 2. 接上真的感測器（NodeMCU ESP8266）

零件：NodeMCU ESP8266、DHT11、HC-SR04、5V 有源蜂鳴器、2N3904、2.2kΩ 電阻 ×4、LED＋220Ω、（選用）0.96 吋 I2C OLED。

| 零件 | 腳位 | GPIO | 注意 |
|---|---|---|---|
| DHT11 DATA | D7 | 13 | |
| LED（串 220Ω） | D6 | 12 | |
| HC-SR04 TRIG | D0 | 16 | VCC 接 VIN（5V） |
| HC-SR04 ECHO | D5 | 14 | **ECHO 輸出 5V，必須分壓**：ECHO─2.2k─D5，D5─2.2k─2.2k─GND |
| 蜂鳴器 | D8 | 15 | D8─2.2k─2N3904 基極；集極接蜂鳴器 −，蜂鳴器 + 接 VIN；射極接 GND |
| OLED SDA / SCL | D2 / D1 | 4 / 5 | 不接也能跑 |

上傳程式（二選一）：

- **Arduino IDE**：開 `firmware/esp8266_sensor/esp8266_sensor.ino`。開發板選 NodeMCU 1.0；程式庫安裝 PubSubClient、DHT sensor library、Adafruit SSD1306。
- **PlatformIO**：`cd firmware/esp8266_sensor; pio run -t upload; pio device monitor`

上傳前把 `secrets.example.h` 複製成 `secrets.h`，填 Wi-Fi 和 MQTT 設定。`MQTT_HOST` 是跑 Docker 那台電腦的 IP（PowerShell 輸入 `ipconfig` 查 IPv4）。板子和電腦要在同一個網路。

序列埠（115200）看到 `連線 MQTT… OK` 就成功，網頁會出現真實資料。

| 序列埠訊息 | 原因 |
|---|---|
| `rc=-2` | 連不到主機：IP 錯、不同網路，或 Windows 防火牆擋 1883 |
| `rc=5` | 帳號密碼和 `.env` 不一致 |
| 溫溼度 `null` | DHT11 沒讀到：檢查 D7 接線 |
| 距離 `null` | 超音波沒回波：檢查 TRIG/ECHO 與分壓 |

## 3. WALL-E 身體（ESP32-S3）

`firmware/walle_body/`：7 顆舵機（加減速）、關鍵影格動畫、閒置小動作、兩條履帶（斷線 1 秒停車），以及**即時合成的原創聲音**（不含電影錄音）。動作和聲音寫在同一張動畫表裡，所以會同步。

先在電腦上聽聲音、看動作（不需要硬體）：

```powershell
cd tools/sound_preview
g++ -O2 -I../../firmware/walle_body render.cpp -o render.exe;  ./render.exe .     # 每個聲音一個 WAV
g++ -O2 -I../../firmware/walle_body timeline.cpp -o timeline.exe; ./timeline.exe .  # 整段動畫的舵機位置 CSV＋混音 WAV
```

（Windows 需要 g++，例如安裝 MSYS2；或直接到 GitHub Actions 的 sound-previews 下載 WAV。）

| 主題 | 內容 |
|---|---|
| `walle/cmd/anim` | `boot` `greet` `curious` `happy` `sad` `startled` `no` `rest` |
| `walle/cmd/sound` | `curious` `wonder` `happy` `sad` `startled` `greet` `no` `servo` `tracks` `boot` `alert` |
| `walle/cmd/pose` | 7 個 0–100 數字：head,neckTop,neckBot,eyeR,eyeL,armL,armR（-1 不動） |
| `walle/cmd/drive` | `左,右`（-100..100）或 `f` `b` `l` `r` `s` |
| `walle/heartbeat` | 遙控端每 0.3 秒送一次；超過 1 秒沒收到就停車 |
| `walle/state` | WALL-E 每 2 秒回報姿勢、履帶速度 |
| `control` | 收到 `b`（網頁「讓 WALL-E 叫一聲」）就打招呼 |

| 零件 | ESP32-S3 腳位 |
|---|---|
| PCA9685 SDA / SCL | 21 / 47（PCA9685 VCC 接 3.3V，V+ 接舵機 5V） |
| MAX98357 BCLK / LRC / DIN | 40 / 41 / 39 |
| IBT-2 左 RPWM / LPWM | 14 / 38 |
| IBT-2 右 RPWM / LPWM | 19 / 20（燒錄一律插 TTL 孔） |
| 兩塊 IBT-2 的 R_EN、L_EN、VCC | 3.3V |

舵機兩端的安全範圍要先校正：序列埠輸入 `u 0 1500` 把第 0 顆轉到 1500 µs，找出每顆不會頂到的兩端，填進 `walle_motion.h` 的 `US_LOW`、`US_HIGH`。

## 4. 接線台（照著接實物）

網站的「接線」頁。真實比例的零件圖，分六區：電源 → 大腦 → 舵機 → 左履帶 → 右履帶 → 聲音（擴大機、喇叭、INMP441 麥克風）。每區有步驟；接線台也會出聲（和 ESP32 同一套合成器）：每區接好時、檢查結果、聲音區的試聽。接線步驟會檢查：

- 短路、正負接反、電容接反
- 12V 接到 12V 以外的地方、5V 接到 ESP32 的 3.3V 腳或麥克風
- 電池或舵機的大電流線插麵包板或排針
- 驅動板 pin 8 多拉一條 GND（接地迴路）

ESP32-S3-CAM 零件圖依賣場尺寸圖繪製，40 支腳位已疊圖驗證；兩排腳中心距 25.4 mm 是量圖得到的，實物請用卡尺確認。

## 5. 機身內部安裝圖（3D）

網站的「安裝」頁。機身只畫成透明盒子當參考，裡面放真實比例的零件和每一條線：

- 一步一步：電源 → 履帶 → 大腦 → 舵機 → 聲音，每步自動轉到合適的視角
- 每條線的估計長度和線材（例如頭部 4 條舵機線約 330 mm，要接 30 cm 延長線）
- 機身內部尺寸、前蓋方窗與格柵、頂板脖子開孔、脖子機構與手臂支架的禁區，都是從原設計零件檔量出
- 干涉檢查：零件重疊或間隙小於 2 mm 會列出來

擺放位置、零件尺寸、線的走法都在 `web/install/layout.js`，用實物量過後改這個檔案即可。

## 6. 遙控器與數位分身

網站的「手動」頁。用自己的伺服器時，手機連同一個 Wi-Fi，把 localhost 換成電腦 IP；用公開伺服器時手機直接開 GitHub Pages 網址就行。

- **實機模式**：搖桿開車、拖動滑桿擺姿勢、按鈕播動畫和聲音。紅點是 WALL-E 回報的實際位置（`walle/pose`，動作中每 0.1 秒），灰線是目標。
- **模擬模式**：不接機器人，瀏覽器直接跑和 ESP32 **同一套**動作引擎與聲音合成（`walle_engine.js`，CI 會逐點比對兩邊輸出）。
- 「電腦也出聲」：實機模式下電腦同步播放聲音。
- 鍵盤：W A S D／方向鍵移動，空白鍵停車；切走視窗自動停車。

### 他（首頁）

按一次「叫醒他」（瀏覽器規定鏡頭、麥克風和聲音要有人按過才能用），之後不用下指令：

- `web/assets/soul.js` 是內心：熟悉度、害怕、無聊、想睡，還有習慣。同一件事的反應會隨著這些改變；熟悉度和上次見面的時間存在瀏覽器。
- 感官：鏡頭（哪裡在動、多亮）、麥克風（巨響、有人說話）、感測頭（距離）。都在瀏覽器裡計算，不會上傳。Chrome 的語音辨識例外，聲音會經過 Google。
- 給他想像力：貼上自己的 Gemini 金鑰（只存在瀏覽器，**不要 commit**）。他會偶爾看一眼四周，自己決定做什麼；這時候才會送出一張畫面。
- 拒絕鏡頭也能玩：按著畫面左右揮，一樣能教他揮手。
- 很多人入鏡時只認最近的一個；開始的 3 秒會先記住環境有多吵。
- 離線時畫面會失去光。「工具」裡可以一鍵關掉聲音和震動。
- 自己起意時不會動履帶；只有你說「過來」這類話才會，一次最多 4 秒。

### 學揮手

在首頁直接發生，不用切換：他一開始不會揮手。對著鏡頭揮，他右手即時跟著動；放下手後他照著做一次，並記住那條曲線（`web/assets/learn.js`，存在瀏覽器）。離開一陣子再回來，他會用學到的揮手打招呼。

- 人體姿勢辨識用 MediaPipe（瀏覽器內計算，畫面不上傳；第一次要下載模型）。
- 右手走 `walle/cmd/raw`，跳過動作引擎的慢速加減速；範圍一律夾在校正過的兩端之內。韌體沒有回報 `cal` 時改用 `pose`，會比較慢。

### 表演（動作譜）

「手動」頁上方的紙捲：每一列是一個關節，往右是時間。

- **錄新的**：按下後開車、擺姿勢或按動作，一動就開始錄。**疊錄**：邊播邊加，只蓋掉你碰到的那一列（從碰到的那一刻起）。
- 直接改：拖圓點改時間和位置、雙擊空白加點、拖聲音改時機、Ctrl+Z 復原。點左邊的名稱可以讓那一列不播。
- 黑線是用韌體同一套加減速算出來的預測，紅線是 WALL-E 透過 `walle/pose` 回報的位置（舵機指令位置，不是感測器量到的角度）。
- **分享**：整段譜壓縮在網址 `#p=` 後面，不經過伺服器。譜存在瀏覽器的 localStorage。
- 接真機時「履帶」預設不重播（避免從桌上衝下去），點「履帶」兩個字打開。

沒有實機也想測遙控鏈路？跑一個假 WALL-E（行為和韌體相同）：

```powershell
cd tools/fake_walle
npm install
node fake_walle.mjs mqtt://localhost:1883 john 123
```

## 專案結構

```
web/                      整個網站（GitHub Pages 發布這個資料夾；Docker 也提供同一份）
  index.html              他（首頁）；assets/soul.js 是內心，assets/mind.js 是理解語言和 AI
  manual.html             手動：即時狀態（距離、溫濕度、燈）＋遙控（搖桿、動作、關節）＋感測紀錄
  bench/                  接線台（parts/ 零件圖與來源）
  install/                機身內部安裝圖（layout.js 是擺放資料；vendor/ 是 three.js，MIT）
  assets/                 共用外觀 ui.css、外框 shell.js、連線 bus.js、瀏覽器內模擬 sim.js、動作譜 roll.js
  walle_engine.js         瀏覽器版動作引擎與聲音合成；walle_data.json 由 C++ 匯出
docker-compose.yml        一鍵啟動 mqtt、db、web、subscriber
server/mosquitto/         broker 設定（帳號密碼來自 .env）
server/db/init.sql        sensor_data、light_status 兩張表
server/web/               PHP：save_mqtt_to_db.php、publish_light.php、light_status.php
firmware/esp8266_sensor/  NodeMCU 感測頭程式
firmware/walle_body/      ESP32-S3 身體：walle_motion.h（動作）、walle_voice.h（聲音）
tools/                    模擬板子、假 WALL-E、聲音預覽與比對
```

## 進度

- [x] 伺服器、資料庫、網頁、模擬器
- [x] ESP8266 感測頭程式（已編譯；尚未在實體板上驗證）
- [x] WALL-E 身體程式：動作、聲音、閒置、履帶、斷線停車（已編譯；尚未在實機驗證）
- [x] 遙控器網頁＋數位分身（實機／模擬）
- [x] 接線台（新架構：ESP32-S3、分電端子、兩個降壓模組、聲音）
- [x] 接線台：麥克風、聲音
- [x] 機身內部安裝圖（3D 參考盒）
- [x] 整合成一個網站；GitHub Pages 零安裝（模擬／公開伺服器／自己的伺服器）
- [ ] 接線台：感測頭（ESP8266＋分壓電阻＋電晶體）、電池電壓監測
- [ ] 麥克風：聽到聲音會轉頭（AI 對話為選配）

## 舊版

早期用 Arduino UNO 的版本（含 3D 數位分身、外觀組裝預覽）在 [codinguniversefromEric/Wall-E](https://github.com/codinguniversefromEric/Wall-E)。本專案改用 ESP32-S3＋MQTT，接線以本專案為準。
