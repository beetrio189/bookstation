import { Injectable, Logger } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { EntityManager, Repository } from 'typeorm';
import { BookStatus } from '../../utils/enums/book-status.enum';
import { PublisherStatus } from '../../utils/enums/publisher-status.enum';
import { ReportStatus } from '../../utils/enums/report-status.enum';
import { ReportTargetType } from '../../utils/enums/report-target-type.enum';
import { RoleCode } from '../../utils/enums/role-code.enum';
import { SystemActionType } from '../../utils/enums/system-action-type.enum';
import { UserStatus } from '../../utils/enums/user-status.enum';
import { AppException } from '../../utils/errors/app.exception';
import { ERRORS } from '../../utils/errors/errors';
import type { AuthUser } from '../../utils/types/auth-user';
import { BookReview } from '../books/entities/book-review.entity';
import { Book } from '../books/entities/book.entity';
import { MailQueueService } from '../mail/mail-queue.service';
import { Publisher } from '../publishers/entities/publisher.entity';
import { ViolationReport } from '../reports/entities/violation-report.entity';
import { SystemLog } from '../system-logs/entities/system-log.entity';
import { User } from '../users/entities/user.entity';
import { AdminReportsQuery } from './dto/admin-reports.query';
import { writeSystemLog } from './write-system-log';

const REPORT_TYPES_BY_ROLE: Partial<Record<RoleCode, ReportTargetType[]>> = {
  [RoleCode.ADMIN]: [ReportTargetType.USERS, ReportTargetType.PUBLISHERS],
  [RoleCode.MODERATOR]: [
    ReportTargetType.BOOK_REVIEWS,
    ReportTargetType.PUBLISHERS,
  ],
};

export interface AdminReportListItem {
  id: string;
  targetType: ReportTargetType;
  targetId: string;
  targetName: string;
  reporterId: string | null;
  reporterName: string;
  description: string;
  status: ReportStatus;
  createdAt: Date;
}

export interface AdminReportPage {
  items: AdminReportListItem[];
  page: number;
  limit: number;
  total: number;
  totalPages: number;
}

export type AdminReportTarget =
  | { exists: false }
  | { exists: true; status: UserStatus }
  | {
      exists: true;
      status: UserStatus;
      publisherStatus: PublisherStatus;
    }
  | {
      exists: true;
      rating: number;
      comment: string | null;
      authorId: string;
      authorName: string;
      bookTitle: string;
      bookSlug: string;
      bookHidden: boolean;
    };

const MISSING: AdminReportTarget = { exists: false };

export interface ReportClosing {
  closedBy: string;
  closeNote: string;
  closedAt: Date;
}

export interface AdminReportDetail
  extends AdminReportListItem, Partial<ReportClosing> {
  target: AdminReportTarget;
}

/**
 * Khiếu nại ở khu admin (không có khiếu nại sách: chỉ biên tập viên ở /publisher/reports).
 * Mỗi vai trò chỉ thấy các loại của mình. Đóng khiếu nại làm thủ công sau khi xử lý ở
 * trang đích; log report_resolution / report_dismissal là nơi lưu người xử lý.
 */
@Injectable()
export class AdminReportsService {
  private readonly logger = new Logger(AdminReportsService.name);

  constructor(
    @InjectRepository(ViolationReport)
    private readonly reportsRepository: Repository<ViolationReport>,
    private readonly mailQueueService: MailQueueService,
  ) {}

  private get manager(): EntityManager {
    return this.reportsRepository.manager;
  }

  /** Mới nhất lên đầu, offset + tổng; from, to là ngày theo giờ Việt Nam. type ngoài quyền → 403 */
  async list(
    user: AuthUser,
    params: AdminReportsQuery,
  ): Promise<AdminReportPage> {
    const types = REPORT_TYPES_BY_ROLE[user.role] ?? [];

    if (params.type && !types.includes(params.type)) {
      throw new AppException(ERRORS.FORBIDDEN);
    }

    const query = this.manager
      .createQueryBuilder(ViolationReport, 'report')
      .select('report.id', 'id')
      .addSelect('report.target_type', 'targetType')
      .addSelect('report.target_id', 'targetId')
      .addSelect('report.target_name', 'targetName')
      .addSelect('report.reporter_id', 'reporterId')
      .addSelect('report.reporter_name', 'reporterName')
      .addSelect('report.description', 'description')
      .addSelect('report.status', 'status')
      .addSelect('report.created_at', 'createdAt')
      .where('report.target_type IN (:...types)', {
        types: params.type ? [params.type] : types,
      });

    if (params.status) {
      query.andWhere('report.status = :status', { status: params.status });
    }

    if (params.from) {
      query.andWhere(
        `report.created_at >= (CAST(:from AS date)::timestamp AT TIME ZONE 'Asia/Ho_Chi_Minh')`,
        { from: params.from },
      );
    }

    if (params.to) {
      query.andWhere(
        `report.created_at < ((CAST(:to AS date) + 1)::timestamp AT TIME ZONE 'Asia/Ho_Chi_Minh')`,
        { to: params.to },
      );
    }

    const total = await query.clone().getCount();
    const items = await query
      .orderBy('report.created_at', 'DESC')
      .addOrderBy('report.id', 'DESC')
      .offset((params.page - 1) * params.limit)
      .limit(params.limit)
      .getRawMany<AdminReportListItem>();

    return {
      items,
      page: params.page,
      limit: params.limit,
      total,
      totalPages: Math.ceil(total / params.limit),
    };
  }

  /**
   * Chi tiết + tình trạng hiện tại của đích (đánh giá: cả nội dung để KDV đọc ngay).
   * Không có hoặc ngoài quyền → 404. Đã đóng thì kèm người xử lý lấy từ log: còn tài
   * khoản thì tên hiện tại, không thì tên trong log.
   */
  async findOne(user: AuthUser, id: string): Promise<AdminReportDetail> {
    const report = await this.manager.findOne(ViolationReport, {
      where: { id },
    });

    if (
      !report ||
      !(REPORT_TYPES_BY_ROLE[user.role] ?? []).includes(report.targetType)
    ) {
      throw new AppException(ERRORS.NOT_FOUND);
    }

    let target: AdminReportTarget;

    switch (report.targetType) {
      case ReportTargetType.USERS: {
        const reader = await this.manager.findOne(User, {
          select: { status: true },
          where: { id: report.targetId, role: RoleCode.READER },
        });

        target = reader ? { exists: true, status: reader.status } : MISSING;
        break;
      }
      case ReportTargetType.PUBLISHERS: {
        const publisher = await this.manager
          .createQueryBuilder(Publisher, 'publisher')
          .innerJoin(User, 'owner', 'owner.id = publisher.user_id')
          .select('owner.status', 'status')
          .addSelect('publisher.status', 'publisherStatus')
          .where('publisher.id = :id', { id: report.targetId })
          .getRawOne<{
            status: UserStatus;
            publisherStatus: PublisherStatus;
          }>();

        target = publisher ? { exists: true, ...publisher } : MISSING;
        break;
      }
      case ReportTargetType.BOOK_REVIEWS: {
        const review = await this.manager
          .createQueryBuilder(BookReview, 'review')
          .innerJoin(User, 'author', 'author.id = review.user_id')
          .innerJoin(Book, 'book', 'book.id = review.book_id')
          .innerJoin(Publisher, 'publisher', 'publisher.id = book.publisher_id')
          .select('review.rating', 'rating')
          .addSelect('review.comment', 'comment')
          .addSelect('author.id', 'authorId')
          .addSelect('author.name', 'authorName')
          .addSelect('book.title', 'bookTitle')
          .addSelect('book.slug', 'bookSlug')
          .addSelect(
            '(book.status <> :activeBook OR publisher.status <> :activePublisher)',
            'bookHidden',
          )
          .where('review.id = :id', { id: report.targetId })
          .setParameters({
            activeBook: BookStatus.ACTIVE,
            activePublisher: PublisherStatus.ACTIVE,
          })
          .getRawOne<{
            rating: number;
            comment: string | null;
            authorId: string;
            authorName: string;
            bookTitle: string;
            bookSlug: string;
            bookHidden: boolean;
          }>();

        target = review ? { exists: true, ...review } : MISSING;
        break;
      }
      default:
        target = MISSING;
    }

    const closing =
      report.status === ReportStatus.PENDING
        ? undefined
        : await this.manager
            .createQueryBuilder(SystemLog, 'log')
            .leftJoin(User, 'actor', 'actor.id = log.actor_id')
            .select('COALESCE(actor.name, log.actor_name)', 'closedBy')
            .addSelect('log.note', 'closeNote')
            .addSelect('log.created_at', 'closedAt')
            .where('log.target_id = :id', { id })
            .andWhere('log.action_type IN (:...actions)', {
              actions: [
                SystemActionType.REPORT_RESOLUTION,
                SystemActionType.REPORT_DISMISSAL,
              ],
            })
            .orderBy('log.created_at', 'DESC')
            .limit(1)
            .getRawOne<ReportClosing>();

    return {
      id: report.id,
      targetType: report.targetType,
      targetId: report.targetId,
      targetName: report.targetName,
      reporterId: report.reporterId,
      reporterName: report.reporterName,
      description: report.description,
      status: report.status,
      createdAt: report.createdAt,
      target,
      ...closing,
    };
  }

  /**
   * Khóa dòng khiếu nại: admin và KDV cùng đóng một khiếu nại NXB thì người sau 409.
   * Mail báo người gửi (nếu còn tài khoản và email đã xác minh), không kèm ghi chú.
   */
  async resolve(
    user: AuthUser,
    id: string,
    note: string,
  ): Promise<Record<string, never>> {
    const { report, reporter } = await this.manager.transaction(
      async (manager) => {
        const report = await manager.findOne(ViolationReport, {
          where: { id },
          lock: { mode: 'pessimistic_write' },
        });

        if (
          !report ||
          !(REPORT_TYPES_BY_ROLE[user.role] ?? []).includes(report.targetType)
        ) {
          throw new AppException(ERRORS.NOT_FOUND);
        }

        if (report.status !== ReportStatus.PENDING) {
          throw new AppException(ERRORS.REPORT_ALREADY_CLOSED);
        }

        await manager.update(
          ViolationReport,
          { id },
          { status: ReportStatus.RESOLVED },
        );

        await writeSystemLog(manager, user.id, {
          actionType: SystemActionType.REPORT_RESOLUTION,
          targetId: id,
          targetName: report.targetName,
          note,
        });

        const reporter = report.reporterId
          ? await manager.findOne(User, {
              select: {
                id: true,
                notificationEmail: true,
                notificationEmailVerified: true,
              },
              where: { id: report.reporterId },
            })
          : null;

        return { report, reporter };
      },
    );

    if (reporter?.notificationEmailVerified) {
      try {
        await this.mailQueueService.enqueueReportResolvedEmail(
          reporter.id,
          reporter.notificationEmail,
          report.targetType,
          report.targetName,
        );
      } catch (error) {
        this.logger.error(error);
      }
    }

    return {};
  }

  /** Như resolve, chỉ khác trạng thái, log và mail */
  async dismiss(
    user: AuthUser,
    id: string,
    note: string,
  ): Promise<Record<string, never>> {
    const { report, reporter } = await this.manager.transaction(
      async (manager) => {
        const report = await manager.findOne(ViolationReport, {
          where: { id },
          lock: { mode: 'pessimistic_write' },
        });

        if (
          !report ||
          !(REPORT_TYPES_BY_ROLE[user.role] ?? []).includes(report.targetType)
        ) {
          throw new AppException(ERRORS.NOT_FOUND);
        }

        if (report.status !== ReportStatus.PENDING) {
          throw new AppException(ERRORS.REPORT_ALREADY_CLOSED);
        }

        await manager.update(
          ViolationReport,
          { id },
          { status: ReportStatus.DISMISSED },
        );

        await writeSystemLog(manager, user.id, {
          actionType: SystemActionType.REPORT_DISMISSAL,
          targetId: id,
          targetName: report.targetName,
          note,
        });

        const reporter = report.reporterId
          ? await manager.findOne(User, {
              select: {
                id: true,
                notificationEmail: true,
                notificationEmailVerified: true,
              },
              where: { id: report.reporterId },
            })
          : null;

        return { report, reporter };
      },
    );

    if (reporter?.notificationEmailVerified) {
      try {
        await this.mailQueueService.enqueueReportDismissedEmail(
          reporter.id,
          reporter.notificationEmail,
          report.targetType,
          report.targetName,
        );
      } catch (error) {
        this.logger.error(error);
      }
    }

    return {};
  }
}
