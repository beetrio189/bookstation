import { MigrationInterface, QueryRunner } from 'typeorm';

// Ảnh đại diện lưu trên Cloudinary như ảnh bìa: DB chỉ giữ public_id. Link ảnh Google cũ bị bỏ (hiện ảnh mặc định).
export class UserAvatarPublicId1795250000000 implements MigrationInterface {
  name = 'UserAvatarPublicId1795250000000';

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(
      `ALTER TABLE "users" RENAME COLUMN "avatar_url" TO "avatar_public_id"`,
    );
    await queryRunner.query(
      `UPDATE "users" SET "avatar_public_id" = NULL WHERE "avatar_public_id" IS NOT NULL`,
    );
    await queryRunner.query(
      `COMMENT ON COLUMN "users"."avatar_public_id" IS 'public_id ảnh trên Cloudinary'`,
    );
  }

  // Link ảnh Google đã bỏ không khôi phục được
  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(
      `ALTER TABLE "users" RENAME COLUMN "avatar_public_id" TO "avatar_url"`,
    );
    await queryRunner.query(
      `COMMENT ON COLUMN "users"."avatar_url" IS 'URL ảnh trên Cloudinary'`,
    );
  }
}
