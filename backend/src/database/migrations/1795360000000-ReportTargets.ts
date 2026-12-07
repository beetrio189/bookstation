import { MigrationInterface, QueryRunner } from 'typeorm';

/**
 * Khiếu nại (D.11): thêm 2 loại báo cáo
 * - users: chỉ báo cáo độc giả, target_id = users.id, chỉ admin xử lý
 * - publishers: target_id = publishers.id, admin (khóa/xóa) + KDV (đình chỉ) xử lý
 *
 * Thêm reporter_name + target_name: chép tên lúc gửi, để vẫn đọc được khi người gửi
 * hoặc đích đã bị xóa (target_id không có FK, reporter_id SET NULL).
 */
export class ReportTargets1795360000000 implements MigrationInterface {
  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(
      `ALTER TYPE "report_target_type" ADD VALUE 'users'`,
    );
    await queryRunner.query(
      `ALTER TYPE "report_target_type" ADD VALUE 'publishers'`,
    );

    await queryRunner.query(
      `ALTER TABLE "violation_reports" ADD COLUMN "reporter_name" text NOT NULL`,
    );
    await queryRunner.query(
      `ALTER TABLE "violation_reports" ADD COLUMN "target_name" text NOT NULL`,
    );
    await queryRunner.query(
      `COMMENT ON COLUMN "violation_reports"."reporter_name" IS 'Tên người gửi lúc gửi khiếu nại'`,
    );
    await queryRunner.query(
      `COMMENT ON COLUMN "violation_reports"."target_name" IS 'Tên đích lúc gửi khiếu nại, nội dung tùy target_type'`,
    );
  }

  // Còn khiếu nại users/publishers thì USING báo lỗi
  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(
      `ALTER TABLE "violation_reports" DROP COLUMN "target_name"`,
    );
    await queryRunner.query(
      `ALTER TABLE "violation_reports" DROP COLUMN "reporter_name"`,
    );

    await queryRunner.query(
      `ALTER TYPE "report_target_type" RENAME TO "report_target_type_old"`,
    );
    await queryRunner.query(
      `CREATE TYPE "report_target_type" AS ENUM ('books', 'book_reviews')`,
    );
    await queryRunner.query(
      `ALTER TABLE "violation_reports" ALTER COLUMN "target_type" TYPE "report_target_type" USING "target_type"::text::"report_target_type"`,
    );
    await queryRunner.query(`DROP TYPE "report_target_type_old"`);
  }
}
