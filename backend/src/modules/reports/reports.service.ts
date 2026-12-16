import { Injectable, Logger } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { EntityManager, MoreThan, Repository } from 'typeorm';
import { BookStatus } from '../../utils/enums/book-status.enum';
import { PublisherStatus } from '../../utils/enums/publisher-status.enum';
import { ReportTargetType } from '../../utils/enums/report-target-type.enum';
import { RoleCode } from '../../utils/enums/role-code.enum';
import { AppException } from '../../utils/errors/app.exception';
import { ERRORS } from '../../utils/errors/errors';
import { BookReview } from '../books/entities/book-review.entity';
import { Book } from '../books/entities/book.entity';
import { MailQueueService } from '../mail/mail-queue.service';
import { Publisher } from '../publishers/entities/publisher.entity';
import { SettingsService } from '../settings/settings.service';
import { User } from '../users/entities/user.entity';
import { CreateReportDto } from './dto/create-report.dto';
import { ViolationReport } from './entities/violation-report.entity';

const DAY_MS = 24 * 60 * 60 * 1000;

@Injectable()
export class ReportsService {
  private readonly logger = new Logger(ReportsService.name);

  constructor(
    @InjectRepository(ViolationReport)
    private readonly reportsRepository: Repository<ViolationReport>,
    private readonly mailQueueService: MailQueueService,
    private readonly settingsService: SettingsService,
  ) {}

  private get manager(): EntityManager {
    return this.reportsRepository.manager;
  }

  /**
   * Độc giả gửi khiếu nại. Cho gửi trùng (nhắc người xử lý), tối đa 20 khiếu nại trong
   * 24 giờ trượt (đếm thẳng trong bảng). Đích phải còn và độc giả đang thấy được: sách
   * không ẩn và NXB không bị đình chỉ (cả với đánh giá), NXB không bị đình chỉ; độc giả
   * hay NXB bị khóa tài khoản vẫn báo cáo được. Lưu tên người gửi và tên đích lúc gửi.
   */
  async create(
    userId: string,
    dto: CreateReportDto,
  ): Promise<Record<string, never>> {
    const sent = await this.manager.count(ViolationReport, {
      where: {
        reporterId: userId,
        createdAt: MoreThan(new Date(Date.now() - DAY_MS)),
      },
    });

    if (sent >= (await this.settingsService.get('dailyReportLimit'))) {
      throw new AppException(ERRORS.REPORT_DAILY_LIMIT);
    }

    const reporter = await this.manager.findOneOrFail(User, {
      select: {
        id: true,
        name: true,
        notificationEmail: true,
        notificationEmailVerified: true,
      },
      where: { id: userId },
    });

    // Tên đích lúc gửi; đích không có hoặc độc giả không thấy được → 404
    let targetName: string;

    switch (dto.targetType) {
      case ReportTargetType.BOOKS: {
        const book = await this.manager
          .createQueryBuilder(Book, 'book')
          .innerJoin(Publisher, 'publisher', 'publisher.id = book.publisher_id')
          .select('book.title', 'title')
          .where('book.id = :id', { id: dto.targetId })
          .andWhere('book.status = :bookStatus', {
            bookStatus: BookStatus.ACTIVE,
          })
          .andWhere('publisher.status = :publisherStatus', {
            publisherStatus: PublisherStatus.ACTIVE,
          })
          .getRawOne<{ title: string }>();

        if (!book) {
          throw new AppException(ERRORS.NOT_FOUND);
        }

        targetName = book.title;
        break;
      }
      case ReportTargetType.BOOK_REVIEWS: {
        const review = await this.manager
          .createQueryBuilder(BookReview, 'review')
          .innerJoin(User, 'author', 'author.id = review.user_id')
          .innerJoin(Book, 'book', 'book.id = review.book_id')
          .innerJoin(Publisher, 'publisher', 'publisher.id = book.publisher_id')
          .select('review.user_id', 'authorId')
          .addSelect('author.name', 'authorName')
          .addSelect('book.title', 'bookTitle')
          .where('review.id = :id', { id: dto.targetId })
          .andWhere('book.status = :bookStatus', {
            bookStatus: BookStatus.ACTIVE,
          })
          .andWhere('publisher.status = :publisherStatus', {
            publisherStatus: PublisherStatus.ACTIVE,
          })
          .getRawOne<{
            authorId: string;
            authorName: string;
            bookTitle: string;
          }>();

        if (!review) {
          throw new AppException(ERRORS.NOT_FOUND);
        }

        if (review.authorId === userId) {
          throw new AppException(ERRORS.REPORT_SELF);
        }

        targetName = `${review.authorName} tại ${review.bookTitle}`;
        break;
      }
      case ReportTargetType.USERS: {
        if (dto.targetId === userId) {
          throw new AppException(ERRORS.REPORT_SELF);
        }

        const reader = await this.manager.findOne(User, {
          select: { name: true },
          where: { id: dto.targetId, role: RoleCode.READER },
        });

        if (!reader) {
          throw new AppException(ERRORS.NOT_FOUND);
        }

        targetName = reader.name;
        break;
      }
      case ReportTargetType.PUBLISHERS: {
        const publisher = await this.manager.findOne(Publisher, {
          select: { publisherName: true },
          where: { id: dto.targetId, status: PublisherStatus.ACTIVE },
        });

        if (!publisher) {
          throw new AppException(ERRORS.NOT_FOUND);
        }

        targetName = publisher.publisherName;
        break;
      }
    }

    await this.manager.insert(ViolationReport, {
      reporterId: userId,
      reporterName: reporter.name,
      targetType: dto.targetType,
      targetId: dto.targetId,
      targetName,
      description: dto.description,
    });

    if (reporter.notificationEmailVerified) {
      try {
        await this.mailQueueService.enqueueReportReceivedEmail({
          userId,
          email: reporter.notificationEmail,
          targetType: dto.targetType,
          targetName,
          description: dto.description,
        });
      } catch (error) {
        this.logger.error(error);
      }
    }

    return {};
  }
}
