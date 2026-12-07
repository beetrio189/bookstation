import { MigrationInterface, QueryRunner } from 'typeorm';

// Khiếu nại sách của một NXB (/publisher/reports): đi từ sách của NXB sang khiếu nại theo target_id
export class ReportTargetIndex1795400000000 implements MigrationInterface {
  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(
      `CREATE INDEX "violation_reports_type_target_idx" ON "violation_reports" ("target_type", "target_id")`,
    );
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`DROP INDEX "violation_reports_type_target_idx"`);
  }
}
