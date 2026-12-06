import { MigrationInterface, QueryRunner } from 'typeorm';

const ACTIONS_WITHOUT_PUBLISHER_PAGE = [
  'moderator_creation',
  'moderator_deletion',
  'moderator_password_reset',
  'publisher_creation',
  'publisher_update',
  'publisher_deletion',
  'publisher_locked',
  'publisher_unlocked',
  'publisher_suspended',
  'publisher_unsuspended',
  'publisher_password_reset',
  'editor_creation',
  'editor_update',
  'editor_deletion',
  'editor_password_reset',
  'reader_lock',
  'reader_unlock',
  'book_creation',
  'book_update',
  'book_deletion',
  'book_hidden',
  'book_unhidden',
  'book_review',
  'review_deletion',
  'plan_creation',
  'plan_update',
  'plan_deletion',
  'genre_creation',
  'genre_update',
  'genre_deletion',
  'subscription_grant',
  'subscription_update',
  'subscription_deletion',
  'survey_creation',
  'survey_update',
  'survey_deletion',
  'survey_hidden',
  'survey_unhidden',
];

/**
 * Trang công khai NXB do biên tập viên sửa: banner (mảng public_id Cloudinary, tối đa 5 do
 * BE kiểm tra), màu nền (một màu nhạt trong bảng màu BE cho phép, null = nền mặc định),
 * log publisher_page_update (cả đổi tên). search_text thêm lower cho giống books.
 */
export class PublisherPage1795300000000 implements MigrationInterface {
  name = 'PublisherPage1795300000000';

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(
      `ALTER TABLE "publishers" ADD COLUMN "banners" jsonb NOT NULL DEFAULT '[]'`,
    );
    await queryRunner.query(
      `COMMENT ON COLUMN "publishers"."banners" IS 'Mảng public_id ảnh banner trên Cloudinary, theo thứ tự hiện, tối đa 5'`,
    );
    await queryRunner.query(
      `ALTER TABLE "publishers" ADD COLUMN "theme_color" varchar(20)`,
    );
    await queryRunner.query(
      `COMMENT ON COLUMN "publishers"."theme_color" IS 'Màu nền trang NXB (mã hex trong bảng màu nhạt BE cho phép); null = nền mặc định'`,
    );

    // Postgres 17+ đổi được biểu thức cột generated tại chỗ; index GIN được dựng lại theo
    await queryRunner.query(
      `ALTER TABLE "publishers" ALTER COLUMN "search_text" SET EXPRESSION AS (f_unaccent(lower("publisher_name")))`,
    );
    await queryRunner.query(
      `COMMENT ON COLUMN "publishers"."search_text" IS 'Tự sinh: tên NXB chữ thường, không dấu; dùng GIN trigram'`,
    );

    await queryRunner.query(
      `ALTER TYPE "system_action_type" ADD VALUE 'publisher_page_update'`,
    );
  }

  // Postgres không xóa được giá trị enum: tạo lại kiểu. Còn dòng log publisher_page_update thì USING báo lỗi, migration dừng.
  public async down(queryRunner: QueryRunner): Promise<void> {
    const values = ACTIONS_WITHOUT_PUBLISHER_PAGE.map((v) => `'${v}'`).join(
      ', ',
    );

    await queryRunner.query(
      `ALTER TYPE "system_action_type" RENAME TO "system_action_type_old"`,
    );
    await queryRunner.query(
      `CREATE TYPE "system_action_type" AS ENUM (${values})`,
    );
    await queryRunner.query(
      `ALTER TABLE "system_logs" ALTER COLUMN "action_type" TYPE "system_action_type" USING "action_type"::text::"system_action_type"`,
    );
    await queryRunner.query(`DROP TYPE "system_action_type_old"`);

    await queryRunner.query(
      `ALTER TABLE "publishers" ALTER COLUMN "search_text" SET EXPRESSION AS (f_unaccent("publisher_name"::text))`,
    );
    await queryRunner.query(
      `COMMENT ON COLUMN "publishers"."search_text" IS NULL`,
    );
    await queryRunner.query(
      `ALTER TABLE "publishers" DROP COLUMN "theme_color"`,
    );
    await queryRunner.query(`ALTER TABLE "publishers" DROP COLUMN "banners"`);
  }
}
