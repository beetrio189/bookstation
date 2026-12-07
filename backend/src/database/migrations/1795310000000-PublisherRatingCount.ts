import { MigrationInterface, QueryRunner } from 'typeorm';

export class PublisherRatingCount1795310000000 implements MigrationInterface {
  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(
      `ALTER TABLE "publishers" ADD "rating_count" integer NOT NULL DEFAULT 0`,
    );
    await queryRunner.query(
      `COMMENT ON COLUMN "publishers"."rating_count" IS 'Tổng lượt đánh giá trên mọi sách của NXB (kể cả sách bị ẩn); cộng/trừ cùng transaction với books.rating_count, trừ khi xóa sách'`,
    );
    await queryRunner.query(
      `UPDATE "publishers" p
       SET "rating_count" = b.total
       FROM (
         SELECT "publisher_id", sum("rating_count")::int AS total
         FROM "books"
         GROUP BY "publisher_id"
       ) b
       WHERE b."publisher_id" = p."id"`,
    );
    await queryRunner.query(
      `CREATE INDEX "publishers_active_rating_count_id_idx" ON "publishers" ("rating_count" DESC, "id" DESC) WHERE "status" = 'active'`,
    );
    await queryRunner.query(
      `CREATE INDEX "books_publisher_id_rating_score_idx" ON "books" ("publisher_id", "rating_score" DESC, "rating_count" DESC, "id" DESC)`,
    );
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`DROP INDEX "books_publisher_id_rating_score_idx"`);
    await queryRunner.query(
      `DROP INDEX "publishers_active_rating_count_id_idx"`,
    );
    await queryRunner.query(
      `ALTER TABLE "publishers" DROP COLUMN "rating_count"`,
    );
  }
}
