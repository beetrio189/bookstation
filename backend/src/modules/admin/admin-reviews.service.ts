import { Injectable, Logger } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { SystemActionType } from '../../utils/enums/system-action-type.enum';
import { AppException } from '../../utils/errors/app.exception';
import { ERRORS } from '../../utils/errors/errors';
import { applyRatingChange } from '../books/book-reviews.service';
import { BookReview } from '../books/entities/book-review.entity';
import { Book } from '../books/entities/book.entity';
import { MailQueueService } from '../mail/mail-queue.service';
import { TrainingSample } from '../training-samples/entities/training-sample.entity';
import { User } from '../users/entities/user.entity';
import { DeleteReviewDto } from './dto/delete-review.dto';
import { writeSystemLog } from './write-system-log';

@Injectable()
export class AdminReviewsService {
  private readonly logger = new Logger(AdminReviewsService.name);

  constructor(
    @InjectRepository(BookReview)
    private readonly reviewsRepository: Repository<BookReview>,
    private readonly mailQueueService: MailQueueService,
  ) {}

  /**
   * KDV xóa hẳn một đánh giá (cả sao lẫn lời bình), kể cả trên sách ẩn hay của NXB bị
   * đình chỉ. Khóa đánh giá trước rồi mới trừ điểm sách / NXB (cùng thứ tự với độc giả
   * tự xóa). Độc giả vẫn viết lại được đánh giá cho sách đó. Báo người viết qua mail
   * nếu email đã xác minh (lý do = note, không nhắc nhãn).
   * Nhãn OFFENSIVE/HATE: chép lời bình vào training_samples cùng transaction và ghi
   * nhãn vào đầu note của log ("[HATE] …"); đánh giá chỉ có sao thì 400. other: như cũ.
   */
  async remove(
    actorId: string,
    id: string,
    dto: DeleteReviewDto,
  ): Promise<Record<string, never>> {
    const review = await this.reviewsRepository.manager.transaction(
      async (manager) => {
        const review = await manager
          .createQueryBuilder(BookReview, 'review')
          .innerJoin(User, 'user', 'user.id = review.user_id')
          .innerJoin(Book, 'book', 'book.id = review.book_id')
          .select('review.id', 'id')
          .addSelect('review.book_id', 'bookId')
          .addSelect('review.rating', 'rating')
          .addSelect('review.comment', 'comment')
          .addSelect('user.id', 'userId')
          .addSelect('user.name', 'userName')
          .addSelect('user.notification_email', 'notificationEmail')
          .addSelect(
            'user.notification_email_verified',
            'notificationEmailVerified',
          )
          .addSelect('book.title', 'bookTitle')
          .where('review.id = :id', { id })
          .setLock('pessimistic_write', undefined, ['review'])
          .getRawOne<{
            id: string;
            bookId: string;
            rating: number;
            comment: string | null;
            userId: string;
            userName: string;
            notificationEmail: string;
            notificationEmailVerified: boolean;
            bookTitle: string;
          }>();

        if (!review) {
          throw new AppException(ERRORS.NOT_FOUND);
        }

        if (dto.label !== 'other') {
          if (!review.comment) {
            throw new AppException(ERRORS.REVIEW_NO_COMMENT);
          }

          await manager.insert(TrainingSample, {
            content: review.comment,
            label: dto.label,
          });
        }

        await manager.delete(BookReview, { id });
        await applyRatingChange(manager, review.bookId, -review.rating, -1);

        await writeSystemLog(manager, actorId, {
          actionType: SystemActionType.REVIEW_DELETION,
          targetId: id,
          targetName: `${review.userName} tại ${review.bookTitle}`,
          note:
            dto.label === 'other'
              ? dto.note
              : `[${dto.label.toUpperCase()}] ${dto.note}`,
        });

        return review;
      },
    );

    if (review.notificationEmailVerified) {
      try {
        await this.mailQueueService.enqueueReviewDeletedEmail({
          userId: review.userId,
          email: review.notificationEmail,
          bookTitle: review.bookTitle,
          reason: dto.note,
        });
      } catch (error) {
        this.logger.error(error);
      }
    }

    return {};
  }
}
