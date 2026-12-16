import { MigrationInterface, QueryRunner } from 'typeorm';

const ROLES_WITHOUT_SALES = [
  'reader',
  'publisher',
  'editor',
  'admin',
  'moderator',
];

const ACTIONS_WITHOUT_SALES = [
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
];

/**
 * Role nhân viên kinh doanh: quản lý gói hội viên và cấp gói (trước là KDV). Admin tạo,
 * xóa, đặt lại mật khẩu tài khoản này như KDV, mỗi việc một loại log riêng.
 */
export class SalesRole1795440000000 implements MigrationInterface {
  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`ALTER TYPE "role" ADD VALUE 'sales'`);
    await queryRunner.query(
      `ALTER TYPE "system_action_type" ADD VALUE 'sales_creation'`,
    );
    await queryRunner.query(
      `ALTER TYPE "system_action_type" ADD VALUE 'sales_deletion'`,
    );
    await queryRunner.query(
      `ALTER TYPE "system_action_type" ADD VALUE 'sales_password_reset'`,
    );
  }

  // Còn tài khoản sales hoặc log sales_* thì USING báo lỗi. Hai index một phần có
  // WHERE role = 'reader' chặn việc đổi kiểu cột nên xóa trước, tạo lại sau.
  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`DROP INDEX "users_reader_search_text_idx"`);
    await queryRunner.query(
      `DROP INDEX "users_reader_search_text_pattern_idx"`,
    );
    await this.recreateEnum(
      queryRunner,
      'system_action_type',
      ACTIONS_WITHOUT_SALES,
      [['system_logs', 'action_type']],
    );
    await this.recreateEnum(queryRunner, 'role', ROLES_WITHOUT_SALES, [
      ['users', 'role'],
    ]);
    await queryRunner.query(
      `CREATE INDEX "users_reader_search_text_idx" ON "users" USING GIN ("search_text" gin_trgm_ops) WHERE "role" = 'reader'`,
    );
    await queryRunner.query(
      `CREATE INDEX "users_reader_search_text_pattern_idx" ON "users" ("search_text" text_pattern_ops) WHERE "role" = 'reader'`,
    );
  }

  private async recreateEnum(
    queryRunner: QueryRunner,
    type: string,
    values: string[],
    columns: [string, string][],
  ): Promise<void> {
    await queryRunner.query(`ALTER TYPE "${type}" RENAME TO "${type}_old"`);
    await queryRunner.query(
      `CREATE TYPE "${type}" AS ENUM (${values.map((v) => `'${v}'`).join(', ')})`,
    );
    for (const [table, column] of columns) {
      await queryRunner.query(
        `ALTER TABLE "${table}" ALTER COLUMN "${column}" TYPE "${type}" USING "${column}"::text::"${type}"`,
      );
    }
    await queryRunner.query(`DROP TYPE "${type}_old"`);
  }
}
