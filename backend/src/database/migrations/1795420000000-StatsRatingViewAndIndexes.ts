import { MigrationInterface, QueryRunner } from 'typeorm';

/**
 * Thống kê:
 * - MV book_rating_stats: phân bố 1–5 sao theo sách (overview NXB, thống kê 1 sách),
 *   job REFRESH CONCURRENTLY mỗi 6 tiếng nên cần unique index (book_id).
 * - book_reviews: (book_id) thay bằng (book_id, created_at) cho đánh giá mới theo ngày
 *   của 1 sách; mọi chỗ dùng index cũ (FK CASCADE khi xóa sách) dùng được index mới.
 * - users (role, created_at): độc giả đăng ký mới theo ngày.
 */
export class StatsRatingViewAndIndexes1795420000000 implements MigrationInterface {
  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(
      `CREATE MATERIALIZED VIEW "book_rating_stats" AS
       SELECT "book_id",
              COUNT(*) FILTER (WHERE "rating" = 1)::int AS "r1",
              COUNT(*) FILTER (WHERE "rating" = 2)::int AS "r2",
              COUNT(*) FILTER (WHERE "rating" = 3)::int AS "r3",
              COUNT(*) FILTER (WHERE "rating" = 4)::int AS "r4",
              COUNT(*) FILTER (WHERE "rating" = 5)::int AS "r5"
       FROM "book_reviews"
       GROUP BY "book_id"`,
    );
    await queryRunner.query(
      `CREATE UNIQUE INDEX "book_rating_stats_book_id_idx" ON "book_rating_stats" ("book_id")`,
    );

    await queryRunner.query(
      `CREATE INDEX "book_reviews_book_id_created_at_idx" ON "book_reviews" ("book_id", "created_at")`,
    );
    await queryRunner.query(`DROP INDEX "book_reviews_book_id_idx"`);

    await queryRunner.query(
      `CREATE INDEX "users_role_created_at_idx" ON "users" ("role", "created_at")`,
    );
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`DROP INDEX "users_role_created_at_idx"`);

    await queryRunner.query(
      `CREATE INDEX "book_reviews_book_id_idx" ON "book_reviews" ("book_id")`,
    );
    await queryRunner.query(`DROP INDEX "book_reviews_book_id_created_at_idx"`);

    await queryRunner.query(`DROP MATERIALIZED VIEW "book_rating_stats"`);
  }
}
