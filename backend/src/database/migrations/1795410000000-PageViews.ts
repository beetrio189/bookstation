import { MigrationInterface, QueryRunner } from 'typeorm';

/**
 * Thống kê: lượt xem trang NXB và trang sách theo ngày (giờ VN).
 * target_id không có FK; xóa sách/NXB thì service xóa luôn các dòng của nó.
 * PK (target_type, target_id, date) đủ cho truy vấn theo 1 đích và theo NXB (join books).
 */
export class PageViews1795410000000 implements MigrationInterface {
  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(
      `CREATE TYPE "page_view_target_type" AS ENUM ('publishers', 'books')`,
    );
    await queryRunner.query(
      `CREATE TABLE "page_views" (
        "target_type" "page_view_target_type" NOT NULL,
        "target_id" uuid NOT NULL,
        "date" date NOT NULL,
        "views" integer NOT NULL,
        CONSTRAINT "page_views_pkey" PRIMARY KEY ("target_type", "target_id", "date")
      )`,
    );
    await queryRunner.query(
      `COMMENT ON COLUMN "page_views"."target_id" IS 'publishers.id hoặc books.id tùy target_type, không FK'`,
    );
    await queryRunner.query(
      `COMMENT ON COLUMN "page_views"."date" IS 'Ngày theo giờ Việt Nam'`,
    );
    await queryRunner.query(
      `COMMENT ON COLUMN "page_views"."views" IS 'Số người xem trong ngày (lọc trùng theo user/IP)'`,
    );
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`DROP TABLE "page_views"`);
    await queryRunner.query(`DROP TYPE "page_view_target_type"`);
  }
}
