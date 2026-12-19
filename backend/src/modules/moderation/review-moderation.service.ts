import { Injectable } from '@nestjs/common';
import { DataSource } from 'typeorm';
import { env } from '../../config';
import { ReportTargetType } from '../../utils/enums/report-target-type.enum';
import { BookReview } from '../books/entities/book-review.entity';
import { Book } from '../books/entities/book.entity';
import { ViolationReport } from '../reports/entities/violation-report.entity';
import { User } from '../users/entities/user.entity';

type ModerationLabel = 'CLEAN' | 'OFFENSIVE' | 'HATE';

@Injectable()
export class ReviewModerationService {
  constructor(private readonly dataSource: DataSource) {}

  /**
   * Chấm lời bình HIỆN TẠI của đánh giá (đã xóa hoặc không còn lời bình thì thôi), kể cả
   * sách ẩn / NXB đình chỉ. OFFENSIVE/HATE → thêm một khiếu nại mới như độc giả gửi
   * (reporter_id null, tên "Hệ thống moderation"), kể cả khi đã có khiếu nại đang chờ;
   * không mail, không tính giới hạn mỗi ngày. Container moderation lỗi thì ném để thử lại.
   */
  async checkReview(reviewId: string): Promise<void> {
    const review = await this.dataSource.manager
      .createQueryBuilder(BookReview, 'review')
      .innerJoin(User, 'author', 'author.id = review.user_id')
      .innerJoin(Book, 'book', 'book.id = review.book_id')
      .select('review.comment', 'comment')
      .addSelect('author.name', 'authorName')
      .addSelect('book.title', 'bookTitle')
      .where('review.id = :reviewId', { reviewId })
      .getRawOne<{
        comment: string | null;
        authorName: string;
        bookTitle: string;
      }>();

    if (!review?.comment) {
      return;
    }

    const response = await fetch(`${env.moderationUrl}/classify`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ text: review.comment }),
      signal: AbortSignal.timeout(60_000),
    });

    if (!response.ok) {
      throw new Error(`moderation trả ${response.status}`);
    }

    const { label } = (await response.json()) as { label: ModerationLabel };

    if (label !== 'OFFENSIVE' && label !== 'HATE') {
      return;
    }

    await this.dataSource.manager.insert(ViolationReport, {
      reporterId: null,
      reporterName: 'Hệ thống moderation',
      targetType: ReportTargetType.BOOK_REVIEWS,
      targetId: reviewId,
      targetName: `${review.authorName} tại ${review.bookTitle}`,
      description: `Model gắn nhãn ${label}`,
    });
  }
}
