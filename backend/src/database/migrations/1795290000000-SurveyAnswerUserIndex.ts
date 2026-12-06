import { MigrationInterface, QueryRunner } from 'typeorm';

/**
 * GET /users/me/surveys (khảo sát độc giả đã trả lời): lọc survey_answers theo user_id.
 * Unique (question_id, user_id) không dùng được vì user_id đứng sau.
 */
export class SurveyAnswerUserIndex1795290000000 implements MigrationInterface {
  name = 'SurveyAnswerUserIndex1795290000000';

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(
      `CREATE INDEX "survey_answers_user_id_idx" ON "survey_answers" ("user_id")`,
    );
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`DROP INDEX "survey_answers_user_id_idx"`);
  }
}
