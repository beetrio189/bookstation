import { MigrationInterface, QueryRunner } from 'typeorm';

/**
 * Bỏ jsonb khảo sát (đếm kết quả phải đọc nguyên phiếu, chậm khi nhiều phiếu):
 * - survey_questions: mỗi câu hỏi 1 dòng, thay surveys.survey_content.
 * - survey_answers: mỗi câu trả lời 1 dòng (chữ đã chọn hoặc tự luận). Không có
 *   bảng phiếu riêng: user_id, is_anonymous chép lặp trên mọi dòng của 1 người.
 * Dữ liệu khảo sát cũ dạng jsonb không chuyển sang (chưa có khảo sát thật).
 */
export class SurveyQuestions1795270000000 implements MigrationInterface {
  name = 'SurveyQuestions1795270000000';

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(
      `CREATE TYPE "survey_question_type" AS ENUM ('multiple_choice', 'paragraph')`,
    );
    await queryRunner.query(`
      CREATE TABLE "survey_questions" (
        "id" uuid PRIMARY KEY DEFAULT (uuidv7()),
        "survey_id" uuid NOT NULL REFERENCES "surveys" ("id") ON DELETE CASCADE DEFERRABLE INITIALLY IMMEDIATE,
        "position" int NOT NULL,
        "question" varchar(500) NOT NULL,
        "question_type" survey_question_type NOT NULL,
        "options" text[],
        "created_at" timestamptz NOT NULL DEFAULT (now()),
        "updated_at" timestamptz NOT NULL DEFAULT (now())
      )`);
    await queryRunner.query(
      `CREATE INDEX "survey_questions_survey_id_position_idx" ON "survey_questions" ("survey_id", "position")`,
    );
    await queryRunner.query(
      `COMMENT ON TABLE "survey_questions" IS 'Câu hỏi của khảo sát, sửa được cả khi khảo sát đang chạy'`,
    );
    await queryRunner.query(
      `COMMENT ON COLUMN "survey_questions"."position" IS 'Thứ tự câu trong đề, từ 0'`,
    );
    await queryRunner.query(
      `COMMENT ON COLUMN "survey_questions"."options" IS 'Các lựa chọn (chữ) của câu multiple_choice; paragraph thì NULL'`,
    );
    await queryRunner.query(
      `ALTER TABLE "surveys" DROP COLUMN "survey_content"`,
    );

    await queryRunner.query(`DROP TABLE "survey_answers"`);
    await queryRunner.query(`
      CREATE TABLE "survey_answers" (
        "id" uuid PRIMARY KEY DEFAULT (uuidv7()),
        "question_id" uuid NOT NULL REFERENCES "survey_questions" ("id") ON DELETE CASCADE DEFERRABLE INITIALLY IMMEDIATE,
        "user_id" uuid NOT NULL REFERENCES "users" ("id") DEFERRABLE INITIALLY IMMEDIATE,
        "is_anonymous" bool NOT NULL DEFAULT false,
        "answer" text NOT NULL,
        "created_at" timestamptz NOT NULL DEFAULT (now()),
        "updated_at" timestamptz NOT NULL DEFAULT (now())
      )`);
    await queryRunner.query(
      `CREATE UNIQUE INDEX "survey_answers_question_id_user_id_idx" ON "survey_answers" ("question_id", "user_id")`,
    );
    await queryRunner.query(
      `CREATE INDEX "survey_answers_question_id_id_idx" ON "survey_answers" ("question_id", "id")`,
    );
    await queryRunner.query(
      `COMMENT ON TABLE "survey_answers" IS 'Mỗi dòng là câu trả lời của 1 người cho 1 câu hỏi'`,
    );
    await queryRunner.query(
      `COMMENT ON COLUMN "survey_answers"."is_anonymous" IS 'true: NXB không thấy người trả lời. Chép lặp trên mọi dòng của 1 người'`,
    );
    await queryRunner.query(
      `COMMENT ON COLUMN "survey_answers"."answer" IS 'Chữ của lựa chọn đã chọn, hoặc câu trả lời tự luận'`,
    );
    await queryRunner.query(
      `COMMENT ON COLUMN "survey_answers"."created_at" IS 'MIN của các dòng cùng người = lúc gửi phiếu'`,
    );
  }

  // Về bản jsonb; câu hỏi và câu trả lời hiện có bị mất
  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`DROP TABLE "survey_answers"`);
    await queryRunner.query(`
      CREATE TABLE "survey_answers" (
        "id" uuid PRIMARY KEY DEFAULT (uuidv7()),
        "user_id" uuid NOT NULL REFERENCES "users" ("id") DEFERRABLE INITIALLY IMMEDIATE,
        "survey_id" uuid NOT NULL REFERENCES "surveys" ("id") ON DELETE CASCADE DEFERRABLE INITIALLY IMMEDIATE,
        "survey_answer_content" jsonb NOT NULL,
        "created_at" timestamptz NOT NULL DEFAULT (now()),
        "updated_at" timestamptz NOT NULL DEFAULT (now())
      )`);
    await queryRunner.query(
      `CREATE UNIQUE INDEX "survey_answers_user_id_survey_id_idx" ON "survey_answers" ("user_id", "survey_id")`,
    );
    await queryRunner.query(
      `COMMENT ON TABLE "survey_answers" IS 'Phiếu bầu của người dùng.'`,
    );
    await queryRunner.query(
      `ALTER TABLE "surveys" ADD COLUMN "survey_content" jsonb NOT NULL DEFAULT '[]'`,
    );
    await queryRunner.query(
      `ALTER TABLE "surveys" ALTER COLUMN "survey_content" DROP DEFAULT`,
    );
    await queryRunner.query(`DROP TABLE "survey_questions"`);
    await queryRunner.query(`DROP TYPE "survey_question_type"`);
  }
}
