-- CreateTable
CREATE TABLE `clients` (
    `id` INTEGER UNSIGNED NOT NULL AUTO_INCREMENT,
    `name` VARCHAR(191) NOT NULL,
    `phone` VARCHAR(50) NULL,
    `email` VARCHAR(191) NULL,
    `status` ENUM('active', 'suspended') NOT NULL DEFAULT 'active',
    `notes` TEXT NULL,
    `created_at` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    `updated_at` DATETIME(3) NOT NULL,

    INDEX `idx_clients_status`(`status`),
    INDEX `idx_clients_name`(`name`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `packages` (
    `id` INTEGER UNSIGNED NOT NULL AUTO_INCREMENT,
    `client_id` INTEGER UNSIGNED NOT NULL,
    `name` VARCHAR(191) NOT NULL,
    `lan_enabled` BOOLEAN NOT NULL DEFAULT true,
    `max_lan_devices` INTEGER UNSIGNED NOT NULL DEFAULT 0,
    `wan_enabled` BOOLEAN NOT NULL DEFAULT false,
    `check_interval_minutes` INTEGER UNSIGNED NOT NULL DEFAULT 60,
    `is_active` BOOLEAN NOT NULL DEFAULT true,
    `created_at` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    `updated_at` DATETIME(3) NOT NULL,

    INDEX `idx_packages_client_id`(`client_id`),
    INDEX `idx_packages_is_active`(`is_active`),
    UNIQUE INDEX `uq_packages_id_client`(`id`, `client_id`),
    UNIQUE INDEX `uq_packages_client_name`(`client_id`, `name`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `subscriptions` (
    `id` INTEGER UNSIGNED NOT NULL AUTO_INCREMENT,
    `client_id` INTEGER UNSIGNED NOT NULL,
    `package_id` INTEGER UNSIGNED NOT NULL,
    `domain` VARCHAR(255) NOT NULL,
    `activation_code` VARCHAR(128) NOT NULL,
    `device_id` VARCHAR(191) NULL,
    `binding_status` ENUM('unbound', 'bound', 'mismatch') NOT NULL DEFAULT 'unbound',
    `status` ENUM('active', 'expired', 'suspended') NOT NULL DEFAULT 'active',
    `starts_at` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    `expires_at` DATETIME(3) NOT NULL,
    `last_verified_at` DATETIME(3) NULL,
    `created_at` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    `updated_at` DATETIME(3) NOT NULL,

    UNIQUE INDEX `uq_subscriptions_domain`(`domain`),
    UNIQUE INDEX `uq_subscriptions_activation_code`(`activation_code`),
    UNIQUE INDEX `uq_subscriptions_device_id`(`device_id`),
    INDEX `idx_subscriptions_client_id`(`client_id`),
    INDEX `idx_subscriptions_package_client`(`package_id`, `client_id`),
    INDEX `idx_subscriptions_status_expires_at`(`status`, `expires_at`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `remote_commands` (
    `id` INTEGER UNSIGNED NOT NULL AUTO_INCREMENT,
    `subscription_id` INTEGER UNSIGNED NOT NULL,
    `command_type` ENUM('kill_switch', 'sync_package') NOT NULL,
    `status` ENUM('pending', 'delivered', 'executed', 'failed') NOT NULL DEFAULT 'pending',
    `payload` JSON NULL,
    `error_message` TEXT NULL,
    `sent_at` DATETIME(3) NULL,
    `delivered_at` DATETIME(3) NULL,
    `executed_at` DATETIME(3) NULL,
    `created_at` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    `updated_at` DATETIME(3) NOT NULL,

    INDEX `idx_remote_commands_sub_status`(`subscription_id`, `status`),
    INDEX `idx_remote_commands_created_at`(`created_at`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `subscription_logs` (
    `id` BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
    `subscription_id` INTEGER UNSIGNED NULL,
    `client_id` INTEGER UNSIGNED NULL,
    `package_id` INTEGER UNSIGNED NULL,
    `remote_command_id` INTEGER UNSIGNED NULL,
    `event_type` VARCHAR(100) NOT NULL,
    `status` ENUM('success', 'rejected', 'failed') NOT NULL,
    `message` TEXT NULL,
    `metadata` JSON NULL,
    `created_at` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),

    INDEX `idx_logs_subscription_created`(`subscription_id`, `created_at`),
    INDEX `idx_logs_client_created`(`client_id`, `created_at`),
    INDEX `idx_logs_package_created`(`package_id`, `created_at`),
    INDEX `idx_logs_command_id`(`remote_command_id`),
    INDEX `idx_logs_event_type_created`(`event_type`, `created_at`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- AddForeignKey
ALTER TABLE `packages` ADD CONSTRAINT `packages_client_id_fkey` FOREIGN KEY (`client_id`) REFERENCES `clients`(`id`) ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `subscriptions` ADD CONSTRAINT `subscriptions_client_id_fkey` FOREIGN KEY (`client_id`) REFERENCES `clients`(`id`) ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `subscriptions` ADD CONSTRAINT `subscriptions_package_id_client_id_fkey` FOREIGN KEY (`package_id`, `client_id`) REFERENCES `packages`(`id`, `client_id`) ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `remote_commands` ADD CONSTRAINT `remote_commands_subscription_id_fkey` FOREIGN KEY (`subscription_id`) REFERENCES `subscriptions`(`id`) ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `subscription_logs` ADD CONSTRAINT `subscription_logs_subscription_id_fkey` FOREIGN KEY (`subscription_id`) REFERENCES `subscriptions`(`id`) ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `subscription_logs` ADD CONSTRAINT `subscription_logs_client_id_fkey` FOREIGN KEY (`client_id`) REFERENCES `clients`(`id`) ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `subscription_logs` ADD CONSTRAINT `subscription_logs_package_id_fkey` FOREIGN KEY (`package_id`) REFERENCES `packages`(`id`) ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `subscription_logs` ADD CONSTRAINT `subscription_logs_remote_command_id_fkey` FOREIGN KEY (`remote_command_id`) REFERENCES `remote_commands`(`id`) ON DELETE SET NULL ON UPDATE CASCADE;
