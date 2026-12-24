# Part artwork sources

| File | Source | License |
|---|---|---|
| uno.svg | fritzing/fritzing-parts `svg/core/breadboard/arduino_Uno_Rev3_breadboard.svg`, fzp `core/arduino_Uno_Rev3(fix).fzp` | CC BY-SA 3.0 (Fritzing) |
| servo.svg | fritzing/fritzing-parts `svg/core/breadboard/Dagu_DGServo_9g_Top_view_breadboard.svg` | CC BY-SA 3.0 (Fritzing) |
| pca.svg | adafruit/Fritzing-Library `parts/Adafruit 16-Channel 12-bit PWM Servo Driver - I2C.fzpz` | CC BY-SA (Adafruit) |

parts.json is generated from the fzp files: connector id → printed name, and on-board buses
(pins that are the same net on the PCB). Pin centres are read at runtime from each SVG's
`connectorNNpin` element, so they are true scale (SVG width/height are in inches).
The 5V supply (PY-1205-40W) is a hand-drawn stand-in, not real artwork.
| bts.svg | Fritzing forum "IBT2 H-Bridge part" BTS7960.fzpz (forum.fritzing.org/t/ibt2-h-bridge-part/6582). Its connectors are named pin1–pin12; names here are assigned from the header silkscreen (pin1 RPWM … pin8 GND) and the user's board (terminals M−, M+, B+, B−, B− next to the capacitor) | CC BY-SA (Fritzing forum) |
| motor.svg | fritzing/fritzing-parts `dc_motor_leg.svg` | CC BY-SA 3.0 |
| minibb.svg | fritzing/fritzing-parts `miniBreadboard.svg` (170 points) | CC BY-SA 3.0 |

Model choices: IBT-2 logic GND (pin 8) is bussed to B− (on-board link; verify with a meter).
PCA9685 V+ terminal is bussed to the V+ rail (through the reverse-protection MOSFET on the real board).

## 新架構加入的零件

| File | Source | License |
|---|---|---|
| esp32s3cam.svg | 依 GOOUUU ESP32-S3-CAM 賣場尺寸圖（62.6 × 28.3 mm、腳距 2.54 mm）手繪；腳位中心疊圖驗證 | 同本專案 |
| nodemcu.svg | fritzing-parts `Amica_NodeMCU_DEVKIT_1.0` | CC BY-SA 3.0 |
| hcsr04.svg | fritzing-parts `hc-sr04_bf8299a_002` | CC BY-SA 3.0 |
| speaker.svg | fritzing-parts `loudspeaker` | CC BY-SA 3.0 |
| led.svg、resistor.svg、cap.svg、npn.svg、buzzer.svg、fuse.svg | fritzing-parts core（LED 5mm、resistor、electrolytic medium、NPN TO92 EBC、SparkFun buzzer 12mm、fuse） | CC BY-SA 3.0 |
| max98357.svg | adafruit/Fritzing-Library `Adafruit MAX98357A` | CC BY-SA |

電池、PY-1205、mini560、分電端子是程式裡手畫的示意圖。
| inmp441.svg | 手繪示意（常見 6 腳 INMP441 模組）；腳位順序以實物絲印為準 | 同本專案 |
