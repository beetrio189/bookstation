import { MigrationInterface, QueryRunner } from 'typeorm';

const ACTIONS_WITHOUT_BANNED_WORDS = [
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
  'publisher_page_update',
  'reader_deletion',
  'report_resolution',
  'report_dismissal',
];

/**
 * Từ ngữ cấm do KDV quản lý (tải lên bằng Excel): lời bình đánh giá có từ trong bảng
 * này thì bị từ chối khi gửi.
 */
export class BannedWords1795430000000 implements MigrationInterface {
  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(
      `CREATE TABLE "banned_words" (
        "id" uuid NOT NULL DEFAULT uuidv7(),
        "word" character varying(50) NOT NULL,
        "created_at" timestamptz NOT NULL DEFAULT now(),
        CONSTRAINT "banned_words_pkey" PRIMARY KEY ("id"),
        CONSTRAINT "banned_words_word_key" UNIQUE ("word")
      )`,
    );
    await queryRunner.query(
      `COMMENT ON COLUMN "banned_words"."word" IS 'Đã làm sạch: chữ thường, NFC, không dấu câu'`,
    );
    await queryRunner.query(
      `ALTER TYPE "system_action_type" ADD VALUE 'banned_word_creation'`,
    );
    await queryRunner.query(
      `ALTER TYPE "system_action_type" ADD VALUE 'banned_word_deletion'`,
    );
  }

  // Còn log banned_word_* thì USING báo lỗi
  public async down(queryRunner: QueryRunner): Promise<void> {
    const values = ACTIONS_WITHOUT_BANNED_WORDS.map((v) => `'${v}'`).join(', ');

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
    await queryRunner.query(`DROP TABLE "banned_words"`);
  }
}
