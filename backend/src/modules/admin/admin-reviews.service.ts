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
import { User } from '../users/entities/user.entity';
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
   * nếu email đã xác minh.
   */
  async remove(
    actorId: string,
    id: string,
    note: string,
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
            userId: string;
            userName: string;
            notificationEmail: string;
            notificationEmailVerified: boolean;
            bookTitle: string;
          }>();

        if (!review) {
          throw new AppException(ERRORS.NOT_FOUND);
        }

        await manager.delete(BookReview, { id });
        await applyRatingChange(manager, review.bookId, -review.rating, -1);

        await writeSystemLog(manager, actorId, {
          actionType: SystemActionType.REVIEW_DELETION,
          targetId: id,
          targetName: `${review.userName} tại ${review.bookTitle}`,
          note,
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
          reason: note,
        });
      } catch (error) {
        this.logger.error(error);
      }
    }

    return {};
  }
}
