import { MigrationInterface, QueryRunner } from 'typeorm';

/** Thêm publishers.status và books.status; dòng cũ là 'active'. */
export class PublisherBookStatus1795220000000 implements MigrationInterface {
  name = 'PublisherBookStatus1795220000000';

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(
      `CREATE TYPE "publisher_status" AS ENUM ('active', 'suspended')`,
    );
    await queryRunner.query(
      `ALTER TABLE "publishers" ADD "status" "publisher_status" NOT NULL DEFAULT 'active'`,
    );
    await queryRunner.query(
      `CREATE TYPE "book_status" AS ENUM ('active', 'hidden')`,
    );
    await queryRunner.query(
      `ALTER TABLE "books" ADD "status" "book_status" NOT NULL DEFAULT 'active'`,
    );
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`ALTER TABLE "books" DROP COLUMN "status"`);
    await queryRunner.query(`DROP TYPE "book_status"`);
    await queryRunner.query(`ALTER TABLE "publishers" DROP COLUMN "status"`);
    await queryRunner.query(`DROP TYPE "publisher_status"`);
  }
}
