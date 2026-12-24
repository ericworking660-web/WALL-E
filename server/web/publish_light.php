<?php
// 老師情境圖：Publish(control)。網頁按鈕呼叫：publish_light.php?cmd=1 / 0 / b
require __DIR__ . '/config.php';
header('Content-Type: application/json; charset=utf-8');

$cmd = $_REQUEST['cmd'] ?? '';
if (!in_array($cmd, ['1', '0', 'b'], true)) {
    http_response_code(400);
    echo json_encode(['ok' => false, 'error' => 'cmd 要是 1（開燈）、0（關燈）或 b（蜂鳴器）']);
    exit;
}
try {
    $m = mqtt('php-pub-');
    $m->publish(TOPIC_CONTROL, $cmd, 1, false);   // 不設 retain：裝置重連時不會收到舊指令
    $m->disconnect();
    echo json_encode(['ok' => true, 'cmd' => $cmd]);
} catch (Throwable $e) {
    http_response_code(502);
    echo json_encode(['ok' => false, 'error' => 'MQTT 連不上：' . $e->getMessage()]);
}
