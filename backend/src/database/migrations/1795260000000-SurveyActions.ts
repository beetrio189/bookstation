import { MigrationInterface, QueryRunner } from 'typeorm';

const ACTIONS_WITHOUT_SURVEYS = [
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
];

/** Thêm log biên tập viên quản lý khảo sát: tạo, sửa, xóa, ẩn, hiện lại. */
export class SurveyActions1795260000000 implements MigrationInterface {
  name = 'SurveyActions1795260000000';

  public async up(queryRunner: QueryRunner): Promise<void> {
    for (const action of [
      'survey_creation',
      'survey_update',
      'survey_deletion',
      'survey_hidden',
      'survey_unhidden',
    ]) {
      await queryRunner.query(
        `ALTER TYPE "system_action_type" ADD VALUE '${action}'`,
      );
    }
  }

  // Postgres không xóa được giá trị enum: tạo lại kiểu. Còn dòng log survey_* thì USING báo lỗi, migration dừng.
  public async down(queryRunner: QueryRunner): Promise<void> {
    const values = ACTIONS_WITHOUT_SURVEYS.map((v) => `'${v}'`).join(', ');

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
