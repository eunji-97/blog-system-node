-- DropForeignKey
ALTER TABLE `comments` DROP FOREIGN KEY `fk_comments_author_id`;

-- DropForeignKey
ALTER TABLE `comments` DROP FOREIGN KEY `fk_comments_post_id`;

-- DropForeignKey
ALTER TABLE `posts` DROP FOREIGN KEY `fk_posts_author_id`;
