import { MigrationInterface, QueryRunner } from 'typeorm';

// Các giá trị sau khi đổi tên log khóa tài khoản, chưa có log đình chỉ
const ACTIONS_WITHOUT_SUSPEND = [
  'moderator_creation',
  'moderator_deletion',
  'moderator_password_reset',
  'publisher_creation',
  'publisher_update',
  'publisher_deletion',
  'publisher_locked',
  'publisher_unlocked',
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

/**
 * Log khóa / mở khóa tài khoản NXB đổi tên thành publisher_locked / publisher_unlocked
 * (dòng cũ theo tên mới); publisher_suspended / publisher_unsuspended thành log đình chỉ.
 */
export class PublisherSuspendActions1795230000000 implements MigrationInterface {
  name = 'PublisherSuspendActions1795230000000';

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(
      `ALTER TYPE "system_action_type" RENAME VALUE 'publisher_suspended' TO 'publisher_locked'`,
    );
    await queryRunner.query(
      `ALTER TYPE "system_action_type" RENAME VALUE 'publisher_unsuspended' TO 'publisher_unlocked'`,
    );
    await queryRunner.query(
      `ALTER TYPE "system_action_type" ADD VALUE 'publisher_suspended' AFTER 'publisher_unlocked'`,
    );
    await queryRunner.query(
      `ALTER TYPE "system_action_type" ADD VALUE 'publisher_unsuspended' AFTER 'publisher_suspended'`,
    );
  }

  // Postgres không xóa được giá trị enum: tạo lại kiểu. Còn dòng log đình chỉ thì USING báo lỗi, migration dừng.
  public async down(queryRunner: QueryRunner): Promise<void> {
    const values = ACTIONS_WITHOUT_SUSPEND.map((v) => `'${v}'`).join(', ');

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
      `ALTER TYPE "system_action_type" RENAME VALUE 'publisher_locked' TO 'publisher_suspended'`,
    );
    await queryRunner.query(
      `ALTER TYPE "system_action_type" RENAME VALUE 'publisher_unlocked' TO 'publisher_unsuspended'`,
    );
  }
}
