import { IsIn } from 'class-validator';
import { TrainingSampleLabel } from '../../../utils/enums/training-sample-label.enum';
import { RequiredNoteDto } from './required-note.dto';

export const REVIEW_DELETION_LABELS = [
  TrainingSampleLabel.OFFENSIVE,
  TrainingSampleLabel.HATE,
  'other',
] as const;

export class DeleteReviewDto extends RequiredNoteDto {
  @IsIn(REVIEW_DELETION_LABELS, { message: 'Phân loại không hợp lệ' })
  label: (typeof REVIEW_DELETION_LABELS)[number];
}
