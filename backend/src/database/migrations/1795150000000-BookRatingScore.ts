import { MigrationInterface, QueryRunner } from 'typeorm';

/**
 * Chuẩn bị "Đánh giá cao nhất" (trung bình Bayes):
 * - rating_avg, rating_count, rating_score mặc định 0, NOT NULL (sách chưa có đánh giá
 *   = 0, keyset không phải xử lý NULL).
 * - rating_score = (C·m + rating_avg·rating_count) / (C + rating_count), job hằng tuần
 *   tính lại; index (rating_score DESC, rating_count DESC, id DESC) cho top-rated + keyset.
 * - settings: thông số hệ thống dạng key-value (value jsonb); rating_m, rating_c là m và C
 *   (m làm tròn 1 chữ số thập phân trong 1–5, C nguyên ≥ 1), giá trị đầu m = 3, C = 5.
 */
export class BookRatingScore1795150000000 implements MigrationInterface {
  name = 'BookRatingScore1795150000000';

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(
      `UPDATE "books" SET "rating_avg" = 0 WHERE "rating_avg" IS NULL`,
    );
    await queryRunner.query(
      `ALTER TABLE "books" ALTER COLUMN "rating_avg" SET DEFAULT 0, ALTER COLUMN "rating_avg" SET NOT NULL`,
    );
    await queryRunner.query(
      `ALTER TABLE "books" ADD "rating_score" numeric(3,2) NOT NULL DEFAULT 0`,
    );
    await queryRunner.query(
      `CREATE INDEX "books_rating_score_idx" ON "books" ("rating_score" DESC, "rating_count" DESC, "id" DESC)`,
    );

    await queryRunner.query(`
      CREATE TABLE "settings" (
        "key" text PRIMARY KEY,
        "value" jsonb NOT NULL,
        "updated_at" timestamptz NOT NULL DEFAULT now(),
        CONSTRAINT "settings_rating_m_check" CHECK ("key" <> 'rating_m' OR (
          jsonb_typeof("value") = 'number' AND ("value")::numeric BETWEEN 1 AND 5
        )),
        CONSTRAINT "settings_rating_c_check" CHECK ("key" <> 'rating_c' OR (
          jsonb_typeof("value") = 'number'
          AND ("value")::numeric = trunc(("value")::numeric)
          AND ("value")::numeric >= 1
        ))
      )`);
    await queryRunner.query(
      `INSERT INTO "settings" ("key", "value") VALUES ('rating_m', '3.0'), ('rating_c', '5')`,
    );
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`DROP TABLE "settings"`);
    await queryRunner.query(`DROP INDEX "books_rating_score_idx"`);
    await queryRunner.query(`ALTER TABLE "books" DROP COLUMN "rating_score"`);
    await queryRunner.query(
      `ALTER TABLE "books" ALTER COLUMN "rating_avg" DROP NOT NULL, ALTER COLUMN "rating_avg" DROP DEFAULT`,
    );
    await queryRunner.query(
      `UPDATE "books" SET "rating_avg" = NULL WHERE "rating_count" = 0`,
    );
  }
}
