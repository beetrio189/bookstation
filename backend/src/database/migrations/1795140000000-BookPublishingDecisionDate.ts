import { MigrationInterface, QueryRunner } from 'typeorm';

/**
 * Thay năm xuất bản bằng ngày quyết định xuất bản (in ở trang cuối sách, bắt buộc):
 * "Sách mới" xếp theo ngày này thay vì ngày NXB đưa sách lên web. Hai index: hàng
 * "Sách mới" toàn trang và hàng "Sách mới từ NXB …" (N sách mới nhất của một NXB). Bảng books phải
 * rỗng trước khi chạy (dữ liệu sách cũ đã xóa tay) vì cột mới NOT NULL không có mặc định.
 */
export class BookPublishingDecisionDate1795140000000 implements MigrationInterface {
  name = 'BookPublishingDecisionDate1795140000000';

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`ALTER TABLE "books" DROP COLUMN "published_year"`);
    await queryRunner.query(
      `ALTER TABLE "books" ADD "publishing_decision_date" date NOT NULL`,
    );
    await queryRunner.query(
      `CREATE INDEX "books_publishing_decision_date_idx" ON "books" ("publishing_decision_date" DESC, "id" DESC)`,
    );
    await queryRunner.query(
      `CREATE INDEX "books_publisher_id_publishing_decision_date_idx" ON "books" ("publisher_id", "publishing_decision_date" DESC, "id" DESC)`,
    );
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(
      `DROP INDEX "books_publisher_id_publishing_decision_date_idx"`,
    );
    await queryRunner.query(`DROP INDEX "books_publishing_decision_date_idx"`);
    await queryRunner.query(
      `ALTER TABLE "books" DROP COLUMN "publishing_decision_date"`,
    );
    await queryRunner.query(
      `ALTER TABLE "books" ADD "published_year" smallint`,
    );
  }
}
