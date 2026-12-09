FROM php:7.4-apache
RUN docker-php-ext-install pdo_mysql && mkdir -p /data && chown www-data /data
COPY . /var/www/html/
