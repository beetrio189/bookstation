import {
  Column,
  CreateDateColumn,
  Entity,
  PrimaryGeneratedColumn,
  UpdateDateColumn,
} from 'typeorm';

export enum SurveyQuestionType {
  MULTIPLE_CHOICE = 'multiple_choice',
  PARAGRAPH = 'paragraph',
}

@Entity('survey_questions')
export class SurveyQuestion {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ name: 'survey_id', type: 'uuid' })
  surveyId: string;

  // Thứ tự câu trong đề, từ 0
  @Column({ type: 'int' })
  position: number;

  @Column({ type: 'varchar', length: 500 })
  question: string;

  @Column({
    name: 'question_type',
    type: 'enum',
    enum: SurveyQuestionType,
    enumName: 'survey_question_type',
  })
  questionType: SurveyQuestionType;

  // Chỉ câu chọn; câu tự luận là NULL
  @Column({ type: 'text', array: true, nullable: true })
  options: string[] | null;

  @CreateDateColumn({ name: 'created_at', type: 'timestamptz' })
  createdAt: Date;

  @UpdateDateColumn({ name: 'updated_at', type: 'timestamptz' })
  updatedAt: Date;
}
