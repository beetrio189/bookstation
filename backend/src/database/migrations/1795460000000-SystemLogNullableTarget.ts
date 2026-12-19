import { MigrationInterface, QueryRunner } from 'typeorm';

const NIL_UUID = '00000000-0000-0000-0000-000000000000';

// Hành động không có đối tượng cụ thể (setting_update) ghi target_id = NULL thay vì Nil UUID
export class SystemLogNullableTarget1795460000000 implements MigrationInterface {
  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(
      `ALTER TABLE "system_logs" ALTER COLUMN "target_id" DROP NOT NULL`,
    );
    await queryRunner.query(
      `UPDATE "system_logs" SET "target_id" = NULL WHERE "target_id" = $1`,
      [NIL_UUID],
    );
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(
      `UPDATE "system_logs" SET "target_id" = $1 WHERE "target_id" IS NULL`,
      [NIL_UUID],
    );
    await queryRunner.query(
      `ALTER TABLE "system_logs" ALTER COLUMN "target_id" SET NOT NULL`,
    );
  }
}
