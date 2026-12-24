#!/bin/sh
# 依 .env 的帳號密碼產生 Mosquitto 密碼檔，再啟動 broker
set -e
mosquitto_passwd -b -c /mosquitto/config/passwd "$MQTT_USER" "$MQTT_PASS"
chmod 0700 /mosquitto/config/passwd
chown mosquitto:mosquitto /mosquitto/config/passwd 2>/dev/null || true
exec mosquitto -c /mosquitto/config/mosquitto.conf
