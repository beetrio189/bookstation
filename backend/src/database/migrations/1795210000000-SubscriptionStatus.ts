import { MigrationInterface, QueryRunner } from 'typeorm';

/** Thêm subscriptions.status; dòng cũ lấy status theo kỳ so với now(). */
export class SubscriptionStatus1795210000000 implements MigrationInterface {
  name = 'SubscriptionStatus1795210000000';

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(
      `CREATE TYPE "subscription_status" AS ENUM ('scheduled', 'active', 'ended', 'cancelled')`,
    );
    await queryRunner.query(
      `ALTER TABLE "subscriptions" ADD "status" "subscription_status"`,
    );
    await queryRunner.query(`
      UPDATE "subscriptions"
      SET "status" = CASE
        WHEN "period_ends_at" <= now() THEN 'ended'
        WHEN "period_starts_at" > now() THEN 'scheduled'
        ELSE 'active'
      END::"subscription_status"`);
    await queryRunner.query(
      `ALTER TABLE "subscriptions" ALTER COLUMN "status" SET NOT NULL`,
    );
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`ALTER TABLE "subscriptions" DROP COLUMN "status"`);
    await queryRunner.query(`DROP TYPE "subscription_status"`);
  }
}
