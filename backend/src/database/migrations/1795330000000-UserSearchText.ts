import { MigrationInterface, QueryRunner } from 'typeorm';

/**
 * Tìm độc giả theo tên ở /admin/readers (như /search): users.search_text generated
 * = tên chữ thường, không dấu. Từ khóa 1–2 ký tự: LIKE 'ab%' trên index
 * text_pattern_ops; từ 3 ký tự: trigram `<%` trên index GIN. Cả hai index chỉ cho
 * độc giả (role = 'reader'), các role khác có trang quản lý riêng.
 */
export class UserSearchText1795330000000 implements MigrationInterface {
  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(
      `ALTER TABLE "users" ADD COLUMN "search_text" text NOT NULL GENERATED ALWAYS AS (f_unaccent(lower("name"))) STORED`,
    );
    await queryRunner.query(
      `COMMENT ON COLUMN "users"."search_text" IS 'Tự sinh: tên chữ thường, không dấu; tìm độc giả theo tên'`,
    );
    await queryRunner.query(
      `CREATE INDEX "users_reader_search_text_idx" ON "users" USING GIN ("search_text" gin_trgm_ops) WHERE "role" = 'reader'`,
    );
    await queryRunner.query(
      `CREATE INDEX "users_reader_search_text_pattern_idx" ON "users" ("search_text" text_pattern_ops) WHERE "role" = 'reader'`,
    );
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(
      `DROP INDEX "users_reader_search_text_pattern_idx"`,
    );
    await queryRunner.query(`DROP INDEX "users_reader_search_text_idx"`);
    await queryRunner.query(`ALTER TABLE "users" DROP COLUMN "search_text"`);
  }
}
