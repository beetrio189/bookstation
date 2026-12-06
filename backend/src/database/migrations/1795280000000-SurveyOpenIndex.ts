import { MigrationInterface, QueryRunner } from 'typeorm';

/**
 * GET /surveys (khảo sát đang mở, sắp hết hạn trước): thay index (starts_at, ends_at) bằng
 * (ends_at, id) chỉ cho khảo sát không bị ẩn, đọc theo thứ tự index từ ends_at > now().
 */
export class SurveyOpenIndex1795280000000 implements MigrationInterface {
  name = 'SurveyOpenIndex1795280000000';

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(
      `CREATE INDEX "surveys_active_ends_at_id_idx" ON "surveys" ("ends_at", "id") WHERE "survey_status" = 'active'`,
    );
    await queryRunner.query(`DROP INDEX "surveys_starts_at_ends_at_idx"`);
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(
      `CREATE INDEX "surveys_starts_at_ends_at_idx" ON "surveys" ("starts_at", "ends_at")`,
    );
    await queryRunner.query(`DROP INDEX "surveys_active_ends_at_id_idx"`);
  }
}
