<?php
// 所有設定從環境變數來（docker-compose.yml / .env），預設值和課堂一樣
require __DIR__ . '/vendor/autoload.php';

use PhpMqtt\Client\MqttClient;
use PhpMqtt\Client\ConnectionSettings;

const TOPIC_SENSOR  = 'sensor/data';   // ESP8266 → 伺服器：溫度、濕度、距離
const TOPIC_LIGHT   = 'light';         // ESP8266 → 伺服器：LED 狀態 light=1 / light=0
const TOPIC_CONTROL = 'control';       // 網頁 → ESP8266：1 開燈、0 關燈、b 蜂鳴器叫一聲

function env(string $k, string $d): string { $v = getenv($k); return $v === false || $v === '' ? $d : $v; }

function db(): PDO {
    static $pdo = null;
    if ($pdo) return $pdo;
    $dsn = 'mysql:host=' . env('DB_HOST', '127.0.0.1') . ';dbname=' . env('DB_NAME', 'iot') . ';charset=utf8mb4';
    $pdo = new PDO($dsn, env('DB_USER', 'iot'), env('DB_PASS', 'iotpass'), [PDO::ATTR_ERRMODE => PDO::ERRMODE_EXCEPTION]);
    return $pdo;
}

function mqtt(string $idPrefix): MqttClient {
    $c = new MqttClient(env('MQTT_HOST', '127.0.0.1'), (int) env('MQTT_PORT', '1883'), $idPrefix . bin2hex(random_bytes(4)));
    $s = (new ConnectionSettings)
        ->setUsername(env('MQTT_USER', 'john'))
        ->setPassword(env('MQTT_PASS', '123'))
        ->setKeepAliveInterval(60);
    $c->connect($s);
    return $c;
}
