<?php
// 瀏覽器連 MQTT（WebSocket）用的設定，讀自 .env。只適合區網展示。
header('Content-Type: application/json; charset=utf-8');
$e = fn($k, $d) => (($v = getenv($k)) === false || $v === '') ? $d : $v;
echo json_encode(['port' => (int) $e('MQTT_WS_PORT', '9001'), 'user' => $e('MQTT_USER', 'john'), 'pass' => $e('MQTT_PASS', '123')]);
