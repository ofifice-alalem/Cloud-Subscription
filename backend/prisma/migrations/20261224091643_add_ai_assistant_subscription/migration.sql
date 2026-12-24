-- AlterTable
ALTER TABLE `activation_requests` ADD COLUMN `ai_assistant_enabled` BOOLEAN NOT NULL DEFAULT false,
    ADD COLUMN `ai_assistant_expires_at` DATETIME(3) NULL;

-- AlterTable
ALTER TABLE `packages` ADD COLUMN `ai_assistant_enabled` BOOLEAN NOT NULL DEFAULT false,
    ADD COLUMN `ai_assistant_expires_at` DATETIME(3) NULL;
