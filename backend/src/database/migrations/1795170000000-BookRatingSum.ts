import { MigrationInterface, QueryRunner } from 'typeorm';

/**
 * books.rating_sum = tổng số sao mọi đánh giá của sách. Viết/sửa/xóa đánh giá cộng trừ
 * thẳng vào đây rồi tính rating_avg = round(rating_sum / rating_count, 2), không đếm lại
 * cả bảng đánh giá và không suy ngược từ rating_avg đã làm tròn (sai số dồn dần).
 */
export class BookRatingSum1795170000000 implements MigrationInterface {
  name = 'BookRatingSum1795170000000';

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(
      `ALTER TABLE "books" ADD "rating_sum" integer NOT NULL DEFAULT 0`,
    );
    await queryRunner.query(`
      UPDATE "books" b SET "rating_sum" = r."sum"
      FROM (SELECT "book_id", sum("rating") AS "sum" FROM "book_reviews" GROUP BY "book_id") r
      WHERE b."id" = r."book_id"`);
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`ALTER TABLE "books" DROP COLUMN "rating_sum"`);
  }
}
