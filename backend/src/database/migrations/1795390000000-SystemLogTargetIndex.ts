import { MigrationInterface, QueryRunner } from 'typeorm';

// Chi tiết khiếu nại đọc log đóng khiếu nại theo target_id (= id khiếu nại)
export class SystemLogTargetIndex1795390000000 implements MigrationInterface {
  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(
      `CREATE INDEX "system_logs_target_id_idx" ON "system_logs" ("target_id")`,
    );
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`DROP INDEX "system_logs_target_id_idx"`);
  }
}
