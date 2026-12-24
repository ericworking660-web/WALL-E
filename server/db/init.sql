-- 對應老師情境圖的兩張表：sensor_data、light_status
CREATE TABLE IF NOT EXISTS sensor_data (
  id          BIGINT AUTO_INCREMENT PRIMARY KEY,
  device_time VARCHAR(25)  NULL,           -- ESP8266 送來的 time（沒對時就是空的）
  temperature DECIMAL(5,1) NULL,           -- DHT11 讀不到時存 NULL，不存 0
  humidity    DECIMAL(5,1) NULL,
  distance    DECIMAL(6,1) NULL,           -- cm
  alert       TINYINT      NOT NULL DEFAULT 0,  -- WALL-E 加的：距離 < 門檻
  created_at  TIMESTAMP    NOT NULL DEFAULT CURRENT_TIMESTAMP,
  INDEX (created_at)
);
CREATE TABLE IF NOT EXISTS light_status (
  id         BIGINT AUTO_INCREMENT PRIMARY KEY,
  status     TINYINT   NOT NULL,           -- 1 開、0 關
  created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  INDEX (created_at)
);
