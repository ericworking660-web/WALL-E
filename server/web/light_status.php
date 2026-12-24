<?php
// 回傳最新的燈號狀態與感測資料（JSON），給 index.php 每 2 秒讀一次
require __DIR__ . '/config.php';
header('Content-Type: application/json; charset=utf-8');

$n = max(10, min(500, (int) ($_GET['n'] ?? 60)));
$pdo = db();
$light = $pdo->query('SELECT status, created_at FROM light_status ORDER BY id DESC LIMIT 1')->fetch(PDO::FETCH_ASSOC) ?: null;
$rows = $pdo->query("SELECT temperature, humidity, distance, alert, created_at FROM sensor_data ORDER BY id DESC LIMIT $n")->fetchAll(PDO::FETCH_ASSOC);
$alerts = $pdo->query('SELECT distance, created_at FROM sensor_data WHERE alert = 1 ORDER BY id DESC LIMIT 8')->fetchAll(PDO::FETCH_ASSOC);
$env = $pdo->query('SELECT temperature, humidity, created_at FROM sensor_data WHERE temperature IS NOT NULL ORDER BY id DESC LIMIT 1')->fetch(PDO::FETCH_ASSOC) ?: null;

echo json_encode([
    'light'  => $light,
    'env'    => $env,
    'series' => array_reverse($rows),
    'alerts' => $alerts,
    'now'    => date('Y-m-d H:i:s'),
], JSON_UNESCAPED_UNICODE);
