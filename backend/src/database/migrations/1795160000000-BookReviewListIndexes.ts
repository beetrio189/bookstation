import { MigrationInterface, QueryRunner } from 'typeorm';

/**
 * Danh sách đánh giá của sách (GET /books/:bookId/reviews) chỉ lấy đánh giá có lời
 * bình, xếp theo id (uuidv7), có thể lọc theo số sao. Index một phần WHERE comment
 * IS NOT NULL để không phải lướt qua các đánh giá chỉ có sao:
 * - (book_id, id): tất cả số sao
 * - (book_id, rating, id): lọc 1 số sao
 * Giữ index (book_id) cho xóa sách (CASCADE) và tính lại điểm theo sách.
 */
export class BookReviewListIndexes1795160000000 implements MigrationInterface {
  name = 'BookReviewListIndexes1795160000000';

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(
      `CREATE INDEX "book_reviews_book_id_id_commented_idx" ON "book_reviews" ("book_id", "id") WHERE "comment" IS NOT NULL`,
    );
    await queryRunner.query(
      `CREATE INDEX "book_reviews_book_id_rating_id_commented_idx" ON "book_reviews" ("book_id", "rating", "id") WHERE "comment" IS NOT NULL`,
    );
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(
      `DROP INDEX "book_reviews_book_id_rating_id_commented_idx"`,
    );
    await queryRunner.query(
      `DROP INDEX "book_reviews_book_id_id_commented_idx"`,
    );
  }
}
