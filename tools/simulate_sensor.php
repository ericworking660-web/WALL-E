<?php
// 沒有硬體也能測：模擬 ESP8266 每 3 秒發布一次 sensor/data，並回應 control 改 light
// 執行：docker compose run --rm subscriber php /tools/simulate_sensor.php
require '/var/www/html/config.php';
$m = mqtt('simulator-'); $led = 0; $i = 0;
$m->subscribe(TOPIC_CONTROL, function ($t, $msg) use (&$led, $m) {
    if ($msg === '1' || $msg === '0') { $led = (int) $msg; $m->publish(TOPIC_LIGHT, "light=$led", 1); }
    if ($msg === 'b') echo "嗶！\n";
}, 1);
while (true) {
    $dist = round(60 + 45 * sin($i / 5) + mt_rand(-30, 30) / 10, 1);
    $msg = json_encode(['time' => date('Y-m-d\TH:i:s'), 'temperature' => 25.0 + mt_rand(0, 20) / 10,
        'humidity' => 60.0 + mt_rand(0, 50) / 10, 'distance' => $dist, 'alert' => $dist < 20 ? 1 : 0]);
    $m->publish(TOPIC_SENSOR, $msg, 1); echo "$msg\n"; $i++;
    $end = microtime(true) + 3; while (microtime(true) < $end) $m->loopOnce(microtime(true), true);
}
