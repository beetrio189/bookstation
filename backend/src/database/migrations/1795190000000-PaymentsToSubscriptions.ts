import { MigrationInterface, QueryRunner } from 'typeorm';

/**
 * Bỏ thanh toán online: NXB chuyển khoản ngoài hệ thống, KDV cấp gói thủ công. Mỗi
 * dòng giờ là một lần cấp gói (luôn có hiệu lực), nên:
 * - xóa đơn chưa thành công, bỏ status / order_code / credit_used / credit_returned /
 *   signature và enum payment_status;
 * - period_starts_at, period_ends_at thành NOT NULL;
 * - đổi tên bảng payments → subscriptions, kèm tên index và ràng buộc.
 */
export class PaymentsToSubscriptions1795190000000 implements MigrationInterface {
  name = 'PaymentsToSubscriptions1795190000000';

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(
      `DELETE FROM "payments" WHERE "status" <> 'success'`,
    );
    await queryRunner.query(`DROP INDEX "payments_pending_created_at_idx"`);
    await queryRunner.query(
      `DROP INDEX "payments_publisher_id_status_period_ends_at_idx"`,
    );
    await queryRunner.query(`
      ALTER TABLE "payments"
        DROP CONSTRAINT "payments_success_period_check",
        DROP COLUMN "status",
        DROP COLUMN "order_code",
        DROP COLUMN "credit_used",
        DROP COLUMN "credit_returned",
        DROP COLUMN "signature",
        ALTER COLUMN "period_starts_at" SET NOT NULL,
        ALTER COLUMN "period_ends_at" SET NOT NULL`);
    await queryRunner.query(`DROP TYPE "payment_status"`);

    await queryRunner.query(`ALTER TABLE "payments" RENAME TO "subscriptions"`);
    await this.renamePrefix(
      queryRunner,
      'subscriptions',
      'payments_',
      'subscriptions_',
    );

    // Tra gói hiện tại của NXB
    await queryRunner.query(
      `CREATE INDEX "subscriptions_publisher_id_period_ends_at_idx"
       ON "subscriptions" ("publisher_id", "period_ends_at")`,
    );
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(
      `DROP INDEX "subscriptions_publisher_id_period_ends_at_idx"`,
    );
    await this.renamePrefix(
      queryRunner,
      'subscriptions',
      'subscriptions_',
      'payments_',
    );
    await queryRunner.query(`ALTER TABLE "subscriptions" RENAME TO "payments"`);

    await queryRunner.query(
      `CREATE TYPE "payment_status" AS ENUM ('pending', 'success', 'failed')`,
    );
    // Dòng cũ đều là cấp gói thành công; order_code sinh tạm từ id cho đủ NOT NULL UNIQUE
    await queryRunner.query(`
      ALTER TABLE "payments"
        ALTER COLUMN "period_starts_at" DROP NOT NULL,
        ALTER COLUMN "period_ends_at" DROP NOT NULL,
        ADD "status" "payment_status" NOT NULL DEFAULT 'success',
        ADD "order_code" varchar(10),
        ADD "credit_used" integer NOT NULL DEFAULT 0,
        ADD "credit_returned" integer NOT NULL DEFAULT 0,
        ADD "signature" char(64)`);
    await queryRunner.query(`
      UPDATE "payments"
      SET "order_code" = 'MG' || upper(substr(md5("id"::text), 1, 8))`);
    await queryRunner.query(`
      ALTER TABLE "payments"
        ALTER COLUMN "status" SET DEFAULT 'pending',
        ALTER COLUMN "order_code" SET NOT NULL,
        ADD CONSTRAINT "payments_order_code_key" UNIQUE ("order_code"),
        ADD CONSTRAINT "payments_success_period_check" CHECK (
          "status" <> 'success'
          OR ("period_starts_at" IS NOT NULL AND "period_ends_at" IS NOT NULL))`);
    await queryRunner.query(
      `CREATE INDEX "payments_publisher_id_status_period_ends_at_idx"
       ON "payments" ("publisher_id", "status", "period_ends_at")`,
    );
    await queryRunner.query(
      `CREATE INDEX "payments_pending_created_at_idx"
       ON "payments" ("created_at") WHERE "status" = 'pending'`,
    );
  }

  /** Đổi tiền tố tên mọi ràng buộc (kể cả NOT NULL có tên của PG18) và index của bảng */
  private async renamePrefix(
    queryRunner: QueryRunner,
    table: string,
    from: string,
    to: string,
  ): Promise<void> {
    await queryRunner.query(`
      DO $$
      DECLARE r record;
      BEGIN
        FOR r IN
          SELECT conname AS name FROM pg_constraint
          WHERE conrelid = '"${table}"'::regclass AND conname LIKE '${from}%'
        LOOP
          EXECUTE format('ALTER TABLE %I RENAME CONSTRAINT %I TO %I',
            '${table}', r.name, '${to}' || substr(r.name, ${from.length + 1}));
        END LOOP;
        FOR r IN
          SELECT indexname AS name FROM pg_indexes
          WHERE tablename = '${table}' AND indexname LIKE '${from}%'
        LOOP
          EXECUTE format('ALTER INDEX %I RENAME TO %I',
            r.name, '${to}' || substr(r.name, ${from.length + 1}));
        END LOOP;
      END $$`);
  }
}
