import { MigrationInterface, QueryRunner } from 'typeorm';

/**
 * Lời bình KDV xóa kèm nhãn OFFENSIVE/HATE: nguồn dữ liệu dạy lại model lọc lời bình.
 * Không FK (độc giả xóa tài khoản thì vẫn giữ), không lưu id đánh giá.
 */
export class TrainingSamples1795470000000 implements MigrationInterface {
  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(
      `CREATE TYPE "training_sample_label" AS ENUM ('offensive', 'hate')`,
    );
    await queryRunner.query(
      `CREATE TABLE "training_samples" (
        "id" uuid NOT NULL DEFAULT uuidv7(),
        "content" text NOT NULL,
        "label" "training_sample_label" NOT NULL,
        "created_at" timestamptz NOT NULL DEFAULT now(),
        CONSTRAINT "training_samples_pkey" PRIMARY KEY ("id")
      )`,
    );
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`DROP TABLE "training_samples"`);
    await queryRunner.query(`DROP TYPE "training_sample_label"`);
  }
}
