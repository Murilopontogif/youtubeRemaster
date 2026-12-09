-- Execute com uma conta administradora do MySQL.
-- Troque a senha de exemplo antes de executar.
CREATE DATABASE IF NOT EXISTS youtube_remaster CHARACTER SET utf8mb4;
CREATE USER IF NOT EXISTS 'remaster'@'localhost' IDENTIFIED BY 'TROQUE_ESTA_SENHA';
GRANT SELECT, INSERT, UPDATE, DELETE, CREATE, REFERENCES
ON youtube_remaster.* TO 'remaster'@'localhost';
