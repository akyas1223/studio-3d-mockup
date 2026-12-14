CREATE DATABASE IF NOT EXISTS studio_3d_mockup
  CHARACTER SET utf8mb4
  COLLATE utf8mb4_unicode_ci;

USE studio_3d_mockup;

CREATE TABLE IF NOT EXISTS users (
  id INT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  name VARCHAR(100) NOT NULL,
  email VARCHAR(150) NOT NULL UNIQUE,
  password_hash VARCHAR(255) NOT NULL,
  created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
) ENGINE=InnoDB;

CREATE TABLE IF NOT EXISTS projects (
  id VARCHAR(80) PRIMARY KEY,
  user_id INT UNSIGNED NOT NULL,
  origin ENUM('manual', 'poster') NOT NULL DEFAULT 'manual',
  catalog_id VARCHAR(80) DEFAULT NULL,
  file_name VARCHAR(160) NOT NULL,
  model_settings_json JSON NOT NULL,
  scene_preset VARCHAR(32) NOT NULL DEFAULT 'custom',
  ai_prompt TEXT NOT NULL,
  catalog_text_json JSON NOT NULL,
  export_config_json JSON NOT NULL,
  thumbnail MEDIUMTEXT NULL,
  saved_at DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  INDEX idx_projects_user_saved (user_id, saved_at),
  CONSTRAINT fk_projects_user
    FOREIGN KEY (user_id) REFERENCES users(id)
    ON DELETE CASCADE
) ENGINE=InnoDB;