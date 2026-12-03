import { MigrationInterface, QueryRunner } from 'typeorm';

/**
 * Bỏ credit của NXB: thanh toán làm ngoài hệ thống, nâng gói thì nhân viên tự tính
 * phần tiền thừa của gói cũ rồi gửi hóa đơn.
 */
export class DropPublisherCreditBalance1795180000000 implements MigrationInterface {
  name = 'DropPublisherCreditBalance1795180000000';

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(
      `ALTER TABLE "publishers" DROP COLUMN "credit_balance"`,
    );
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(
      `ALTER TABLE "publishers" ADD "credit_balance" integer NOT NULL DEFAULT 0`,
    );
  }
}
