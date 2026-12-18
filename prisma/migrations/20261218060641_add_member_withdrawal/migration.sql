-- AlterTable
ALTER TABLE `members` ADD COLUMN `status` VARCHAR(20) NOT NULL DEFAULT 'ACTIVE',
    ADD COLUMN `withdrawn_at` DATETIME(3) NULL,
    MODIFY `email` VARCHAR(254) NULL,
    MODIFY `password_hash` VARCHAR(255) NULL,
    MODIFY `nickname` VARCHAR(20) NULL;
