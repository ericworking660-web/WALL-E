<?php
// 老師情境圖：Subscribe(sensor/data) → mysql(sensor_data)；Subscribe(light) → mysql(light_status)
// 在 Docker 裡由 subscriber 服務一直執行；斷線會自動重連
require __DIR__ . '/config.php';

function num($v): ?float { return is_numeric($v) ? (float) $v : null; }

while (true) {
    try {
        $mqtt = mqtt('php-saver-');
        echo "[" . date('H:i:s') . "] connected, subscribing\n";

        $mqtt->subscribe(TOPIC_SENSOR, function ($topic, $msg) {
            $d = json_decode($msg, true);
            if (!is_array($d)) { echo "skip (not JSON): $msg\n"; return; }
            $t = num($d['temperature'] ?? null);
            $h = num($d['humidity'] ?? null);
            // DHT11 讀失敗時有些程式會送 0.0：溫溼度同時為 0 視為沒讀到
            if ($t === 0.0 && $h === 0.0) { $t = $h = null; }
            db()->prepare('INSERT INTO sensor_data (device_time, temperature, humidity, distance, alert) VALUES (?,?,?,?,?)')
                ->execute([$d['time'] ?? null, $t, $h, num($d['distance'] ?? null), empty($d['alert']) ? 0 : 1]);
            echo "[" . date('H:i:s') . "] sensor $msg\n";
        }, 1);

        $mqtt->subscribe(TOPIC_LIGHT, function ($topic, $msg) {
            // 接受 "light=1"、"light=0"，也接受 "1"、"0"
            $v = trim(str_contains($msg, '=') ? explode('=', $msg, 2)[1] : $msg);
            if ($v !== '0' && $v !== '1') { echo "skip light: $msg\n"; return; }
            db()->prepare('INSERT INTO light_status (status) VALUES (?)')->execute([(int) $v]);
            echo "[" . date('H:i:s') . "] light $v\n";
        }, 1);

        $mqtt->loop(true);
    } catch (Throwable $e) {
        echo "[" . date('H:i:s') . "] error: " . $e->getMessage() . " — retry in 3 s\n";
        sleep(3);
    }
}
