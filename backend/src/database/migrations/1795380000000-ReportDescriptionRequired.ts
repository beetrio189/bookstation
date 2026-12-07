import { MigrationInterface, QueryRunner } from 'typeorm';

// Khiếu nại (D.11): lý do bắt buộc, chặn luôn ở DB (API đã bắt 1–1000 ký tự)
export class ReportDescriptionRequired1795380000000 implements MigrationInterface {
  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(
      `ALTER TABLE "violation_reports" ALTER COLUMN "description" SET NOT NULL`,
    );
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(
      `ALTER TABLE "violation_reports" ALTER COLUMN "description" DROP NOT NULL`,
    );
  }
}
