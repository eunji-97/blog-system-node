-- AlterTable
ALTER TABLE `comments` ADD COLUMN `parent_id` INTEGER NULL;

-- CreateIndex
CREATE INDEX `idx_comments_post_parent_created_at_id` ON `comments`(`post_id`, `parent_id`, `created_at`, `id`);

-- CreateIndex
CREATE INDEX `idx_comments_parent_created_at_id` ON `comments`(`parent_id`, `created_at`, `id`);
