import { MigrationInterface, QueryRunner } from 'typeorm';

/**
 * Tìm theo tiền tố khi từ khóa chỉ 1–2 ký tự (trigram cần ≥ 3): LIKE 'd%' trên
 * search_text (đã chữ thường, không dấu), sắp ORDER BY search_text USING ~<~ để đọc
 * thẳng vài dòng đầu trên index (đo 2,5 triệu sách: 0,05 ms; index thường 756 ms).
 */
export class SearchPrefixIndex1795320000000 implements MigrationInterface {
  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(
      `CREATE INDEX "books_search_text_pattern_idx" ON "books" ("search_text" text_pattern_ops) WHERE "status" = 'active'`,
    );
    await queryRunner.query(
      `CREATE INDEX "publishers_search_text_pattern_idx" ON "publishers" ("search_text" text_pattern_ops) WHERE "status" = 'active'`,
    );
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(
      `DROP INDEX "publishers_search_text_pattern_idx"`,
    );
    await queryRunner.query(`DROP INDEX "books_search_text_pattern_idx"`);
  }
}
