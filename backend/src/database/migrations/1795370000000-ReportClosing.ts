import { MigrationInterface, QueryRunner } from 'typeorm';

const ACTIONS_WITHOUT_REPORT_CLOSING = [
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
];

/**
 * Khiếu nại (D.11): đóng khiếu nại (resolved / dismissed) ghi log report_resolution /
 * report_dismissal, xem log là biết ai xử lý (không có cột người xử lý).
 *
 * Index cho danh sách khiếu nại: lọc target_type (+ status), mới nhất lên đầu.
 */
export class ReportClosing1795370000000 implements MigrationInterface {
  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(
      `ALTER TYPE "system_action_type" ADD VALUE 'report_resolution'`,
    );
    await queryRunner.query(
      `ALTER TYPE "system_action_type" ADD VALUE 'report_dismissal'`,
    );

    await queryRunner.query(
      `CREATE INDEX "violation_reports_type_status_created_idx" ON "violation_reports" ("target_type", "status", "created_at" DESC, "id" DESC)`,
    );
  }

  // Còn log report_resolution / report_dismissal thì USING báo lỗi
  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(
      `DROP INDEX "violation_reports_type_status_created_idx"`,
    );

    const values = ACTIONS_WITHOUT_REPORT_CLOSING.map((v) => `'${v}'`).join(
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
