-- CreateTable
CREATE TABLE `refresh_tokens` (
    `id` INTEGER NOT NULL AUTO_INCREMENT,
    `member_id` INTEGER NOT NULL,
    `token_hash` VARCHAR(64) NOT NULL,
    `token_family` VARCHAR(36) NOT NULL,
    `issued_at` DATETIME(3) NOT NULL,
    `expires_at` DATETIME(3) NOT NULL,
    `revoked` BOOLEAN NOT NULL DEFAULT false,

    UNIQUE INDEX `uk_refresh_tokens_token_hash`(`token_hash`),
    INDEX `idx_refresh_tokens_token_family`(`token_family`),
    INDEX `idx_refresh_tokens_member_id`(`member_id`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;
