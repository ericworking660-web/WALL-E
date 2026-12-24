# 建置環境在專案根目錄（docker-compose.yml 的 build.context: .）
FROM php:8.3-apache
RUN apt-get update && apt-get install -y --no-install-recommends unzip && rm -rf /var/lib/apt/lists/*
RUN docker-php-ext-install pdo_mysql && echo "date.timezone=Asia/Taipei" > /usr/local/etc/php/conf.d/tz.ini
COPY --from=composer:2 /usr/bin/composer /usr/bin/composer
WORKDIR /var/www/html
COPY server/web/composer.json server/web/composer.lock ./
RUN composer install --no-dev --no-interaction --no-progress
COPY server/web/ ./
COPY web/ ./
