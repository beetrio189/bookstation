import { MigrationInterface, QueryRunner } from 'typeorm';

/**
 * Xóa độc giả (DELETE /admin/readers/:id): đánh giá và câu trả lời khảo sát tự xóa theo
 * user. Service phải trừ sao khỏi sách / NXB TRƯỚC khi xóa user (xóa xong thì mất số sao).
 */
export class ReaderDataCascade1795340000000 implements MigrationInterface {
  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(
      `ALTER TABLE "book_reviews" DROP CONSTRAINT "book_reviews_user_id_fkey"`,
    );
    await queryRunner.query(
      `ALTER TABLE "book_reviews" ADD CONSTRAINT "book_reviews_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE CASCADE DEFERRABLE`,
    );
    await queryRunner.query(
      `ALTER TABLE "survey_answers" DROP CONSTRAINT "survey_answers_user_id_fkey"`,
    );
    await queryRunner.query(
      `ALTER TABLE "survey_answers" ADD CONSTRAINT "survey_answers_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE CASCADE DEFERRABLE`,
    );
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(
      `ALTER TABLE "survey_answers" DROP CONSTRAINT "survey_answers_user_id_fkey"`,
    );
    await queryRunner.query(
      `ALTER TABLE "survey_answers" ADD CONSTRAINT "survey_answers_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "users"("id") DEFERRABLE`,
    );
    await queryRunner.query(
      `ALTER TABLE "book_reviews" DROP CONSTRAINT "book_reviews_user_id_fkey"`,
    );
    await queryRunner.query(
      `ALTER TABLE "book_reviews" ADD CONSTRAINT "book_reviews_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "users"("id") DEFERRABLE`,
    );
  }
}
