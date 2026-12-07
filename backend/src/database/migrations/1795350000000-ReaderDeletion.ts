import { MigrationInterface, QueryRunner } from 'typeorm';

const ACTIONS_WITHOUT_READER_DELETION = [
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
];

/**
 * Admin xóa độc giả (DELETE /admin/readers/:id): log reader_deletion. Khiếu nại người
 * đó đã gửi vẫn giữ, reporter_id thành null (FE hiện người gửi không bấm được).
 */
export class ReaderDeletion1795350000000 implements MigrationInterface {
  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(
      `ALTER TYPE "system_action_type" ADD VALUE 'reader_deletion'`,
    );

    await queryRunner.query(
      `ALTER TABLE "violation_reports" ALTER COLUMN "reporter_id" DROP NOT NULL`,
    );
    await queryRunner.query(
      `ALTER TABLE "violation_reports" DROP CONSTRAINT "violation_reports_reporter_id_fkey"`,
    );
    await queryRunner.query(
      `ALTER TABLE "violation_reports" ADD CONSTRAINT "violation_reports_reporter_id_fkey" FOREIGN KEY ("reporter_id") REFERENCES "users"("id") ON DELETE SET NULL DEFERRABLE`,
    );
  }

  // Còn khiếu nại reporter_id null thì SET NOT NULL báo lỗi; còn log reader_deletion thì USING báo lỗi
  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(
      `ALTER TABLE "violation_reports" DROP CONSTRAINT "violation_reports_reporter_id_fkey"`,
    );
    await queryRunner.query(
      `ALTER TABLE "violation_reports" ADD CONSTRAINT "violation_reports_reporter_id_fkey" FOREIGN KEY ("reporter_id") REFERENCES "users"("id") DEFERRABLE`,
    );
    await queryRunner.query(
      `ALTER TABLE "violation_reports" ALTER COLUMN "reporter_id" SET NOT NULL`,
    );

    const values = ACTIONS_WITHOUT_READER_DELETION.map((v) => `'${v}'`).join(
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
  }
}
