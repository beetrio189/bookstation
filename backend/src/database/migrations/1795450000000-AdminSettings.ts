import { MigrationInterface, QueryRunner } from 'typeorm';

const ACTIONS_WITHOUT_SETTING_UPDATE = [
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
  'banned_word_creation',
  'banned_word_deletion',
  'sales_creation',
  'sales_deletion',
  'sales_password_reset',
];

// Giá trị mặc định = giá trị trước đây viết cứng trong code
const DEFAULT_SETTINGS: [string, unknown][] = [
  ['plan_duration_months', [6, 12, 24]],
  ['subscription_expiry_reminder_days', [30, 14, 7]],
  ['daily_report_limit', 20],
  ['featured_publisher_cache_minutes', 60],
  ['password_reset_daily_limit', 3],
  ['unverified_account_ttl_days', 7],
];

/**
 * Config hệ thống do admin, KDV, nhân viên kinh doanh tự chỉnh (bảng settings có sẵn),
 * mỗi lần lưu ghi 1 dòng log setting_update.
 */
export class AdminSettings1795450000000 implements MigrationInterface {
  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(
      `ALTER TYPE "system_action_type" ADD VALUE 'setting_update'`,
    );

    for (const [key, value] of DEFAULT_SETTINGS) {
      await queryRunner.query(
        `INSERT INTO "settings" ("key", "value") VALUES ($1, $2::jsonb) ON CONFLICT ("key") DO NOTHING`,
        [key, JSON.stringify(value)],
      );
    }
  }

  // Còn log setting_update thì USING báo lỗi
  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`DELETE FROM "settings" WHERE "key" = ANY($1)`, [
      DEFAULT_SETTINGS.map(([key]) => key),
    ]);

    const values = ACTIONS_WITHOUT_SETTING_UPDATE.map((v) => `'${v}'`).join(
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
