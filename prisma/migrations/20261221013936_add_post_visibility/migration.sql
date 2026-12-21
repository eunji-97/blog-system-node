-- AlterTable
ALTER TABLE `posts` ADD COLUMN `visibility` VARCHAR(20) NOT NULL DEFAULT 'PUBLIC';

-- CreateIndex
CREATE INDEX `idx_posts_visibility_created_at_id` ON `posts`(`visibility`, `created_at`, `id`);

-- CreateIndex
CREATE INDEX `idx_posts_author_visibility_created_at_id` ON `posts`(`author_id`, `visibility`, `created_at`, `id`);
