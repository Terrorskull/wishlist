-- Percona Server 5.7: no CHECK constraints (ignored), no CTEs or window functions.
SET NAMES utf8mb4;

CREATE TABLE people (
    id INT UNSIGNED NOT NULL AUTO_INCREMENT,
    name VARCHAR(100) NOT NULL,
    is_owner TINYINT NOT NULL DEFAULT 0,
    PRIMARY KEY (id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE gifts (
    id INT UNSIGNED NOT NULL AUTO_INCREMENT,
    person_id INT UNSIGNED NOT NULL,
    name VARCHAR(200) NOT NULL,
    quantity SMALLINT UNSIGNED NOT NULL DEFAULT 1,
    priority TINYINT NOT NULL DEFAULT 3, -- 5 is highest, 1 is lowest
    url VARCHAR(2000) NULL,
    second_url VARCHAR(2000) NULL,
    price_cents INT UNSIGNED NULL,
    image_url VARCHAR(2000) NULL,
    notes TEXT NULL,
    removed_at DATETIME NULL,
    PRIMARY KEY (id),
    FOREIGN KEY (person_id) REFERENCES people (id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE tags (
    id INT UNSIGNED NOT NULL AUTO_INCREMENT,
    name VARCHAR(30) NOT NULL,
    PRIMARY KEY (id),
    UNIQUE KEY (name)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE gift_tags (
    gift_id INT UNSIGNED NOT NULL,
    tag_id INT UNSIGNED NOT NULL,
    PRIMARY KEY (gift_id, tag_id),
    FOREIGN KEY (gift_id) REFERENCES gifts (id),
    FOREIGN KEY (tag_id) REFERENCES tags (id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE lists (
    id INT UNSIGNED NOT NULL AUTO_INCREMENT,
    title VARCHAR(200) NOT NULL,
    theme VARCHAR(20) NOT NULL DEFAULT 'lights', -- one of LIST_THEMES in api/src/bootstrap.php
    is_public TINYINT(1) NOT NULL DEFAULT 0, -- shown, view only, on the front page
    occasion_date DATE NULL,
    person_id INT UNSIGNED NOT NULL,
    token CHAR(32) NULL,
    archived_at DATETIME NULL,
    PRIMARY KEY (id),
    UNIQUE KEY (token),
    FOREIGN KEY (person_id) REFERENCES people (id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE list_gifts (
    list_id INT UNSIGNED NOT NULL,
    gift_id INT UNSIGNED NOT NULL,
    position INT NOT NULL DEFAULT 0,
    PRIMARY KEY (list_id, gift_id),
    FOREIGN KEY (list_id) REFERENCES lists (id),
    FOREIGN KEY (gift_id) REFERENCES gifts (id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- Deliberately independent of list_gifts: a record survives a gift being taken off a list.
CREATE TABLE purchases (
    list_id INT UNSIGNED NOT NULL,
    gift_id INT UNSIGNED NOT NULL,
    quantity SMALLINT UNSIGNED NOT NULL,
    PRIMARY KEY (list_id, gift_id),
    FOREIGN KEY (list_id) REFERENCES lists (id),
    FOREIGN KEY (gift_id) REFERENCES gifts (id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE login_attempts (
    id INT UNSIGNED NOT NULL AUTO_INCREMENT,
    ip VARCHAR(45) NOT NULL,
    attempted_at DATETIME NOT NULL,
    PRIMARY KEY (id),
    KEY (ip, attempted_at)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

INSERT INTO people (name, is_owner) VALUES ('Me', 1);
