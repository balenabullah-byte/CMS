ALTER TABLE users ADD COLUMN IF NOT EXISTS system_identity VARCHAR(40) NULL UNIQUE,
    ADD CONSTRAINT IF NOT EXISTS chk_system_disabled CHECK (system_identity IS NULL OR is_active=0);

ALTER TABLE maintenance_requests
    MODIFY reporting_source ENUM('manual','qr','scheduled') NULL,
    ADD COLUMN IF NOT EXISTS maintenance_type ENUM('corrective','preventive') NULL;

CREATE TABLE IF NOT EXISTS preventive_maintenance_plans (
    id BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
    asset_id BIGINT UNSIGNED NOT NULL,
    category_id SMALLINT UNSIGNED NOT NULL,
    title VARCHAR(150) NOT NULL,
    description TEXT NULL,
    instructions TEXT NOT NULL,
    priority ENUM('low','normal','high') NOT NULL,
    recurrence_unit ENUM('once','day','week','month','year') NOT NULL,
    recurrence_interval SMALLINT UNSIGNED NOT NULL CHECK (recurrence_interval > 0),
    anchor_date DATE NOT NULL,
    next_date DATE NULL,
    status ENUM('active','paused','archived','finished') NOT NULL DEFAULT 'active',
    checklist JSON NOT NULL,
    created_by_id BIGINT UNSIGNED NOT NULL,
    updated_by_id BIGINT UNSIGNED NOT NULL,
    created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    updated_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
    archived_at DATETIME NULL,
    KEY idx_pm_due (status,next_date,id),
    FOREIGN KEY (asset_id) REFERENCES assets(id),
    FOREIGN KEY (category_id) REFERENCES maintenance_categories(id),
    FOREIGN KEY (created_by_id) REFERENCES users(id),
    FOREIGN KEY (updated_by_id) REFERENCES users(id)
) ENGINE=InnoDB;

CREATE TABLE IF NOT EXISTS preventive_maintenance_occurrences (
    id BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
    plan_id BIGINT UNSIGNED NOT NULL,
    scheduled_date DATE NOT NULL,
    request_id BIGINT UNSIGNED NULL UNIQUE,
    corrective_request_id BIGINT UNSIGNED NULL UNIQUE,
    disposition ENUM('generated','skipped') NOT NULL,
    checklist JSON NOT NULL,
    instructions TEXT NOT NULL,
    created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    UNIQUE KEY uq_pm_occurrence (plan_id,scheduled_date),
    KEY idx_pm_agenda (scheduled_date,id),
    FOREIGN KEY (plan_id) REFERENCES preventive_maintenance_plans(id),
    FOREIGN KEY (request_id) REFERENCES maintenance_requests(id),
    FOREIGN KEY (corrective_request_id) REFERENCES maintenance_requests(id)
) ENGINE=InnoDB;

CREATE TABLE IF NOT EXISTS preventive_maintenance_checklist_results (
    assignment_id BIGINT UNSIGNED NOT NULL,
    item_index SMALLINT UNSIGNED NOT NULL,
    outcome ENUM('passed','failed','not_applicable','not_inspected') NOT NULL,
    observation TEXT NULL,
    updated_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
    PRIMARY KEY (assignment_id,item_index),
    FOREIGN KEY (assignment_id) REFERENCES work_assignments(id)
) ENGINE=InnoDB;
