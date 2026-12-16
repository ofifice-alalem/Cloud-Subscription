-- CreateTable
CREATE TABLE `activation_requests` (
    `id` INTEGER UNSIGNED NOT NULL AUTO_INCREMENT,
    `device_id` VARCHAR(191) NOT NULL,
    `phone` VARCHAR(50) NOT NULL,
    `client_name` VARCHAR(191) NULL,
    `domain` VARCHAR(255) NULL,
    `pairing_code` VARCHAR(64) NULL,
    `expires_at` DATETIME(3) NULL,
    `status` ENUM('pending', 'code_issued', 'completed', 'expired', 'rejected') NOT NULL DEFAULT 'pending',
    `lan_enabled` BOOLEAN NOT NULL DEFAULT true,
    `max_lan_devices` INTEGER UNSIGNED NOT NULL DEFAULT 1,
    `wan_enabled` BOOLEAN NOT NULL DEFAULT true,
    `check_interval_minutes` INTEGER UNSIGNED NOT NULL DEFAULT 15,
    `subscription_expires_at` DATETIME(3) NULL,
    `client_id` INTEGER UNSIGNED NULL,
    `subscription_id` INTEGER UNSIGNED NULL,
    `created_at` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    `updated_at` DATETIME(3) NOT NULL,

    INDEX `idx_activation_requests_status_created`(`status`, `created_at`),
    INDEX `idx_activation_requests_device`(`device_id`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;
