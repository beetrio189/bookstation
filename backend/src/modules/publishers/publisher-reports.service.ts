import { Injectable, Logger } from '@nestjs/common';
import { DataSource } from 'typeorm';
import { BookStatus } from '../../utils/enums/book-status.enum';
import { ReportStatus } from '../../utils/enums/report-status.enum';
import { ReportTargetType } from '../../utils/enums/report-target-type.enum';
import { SystemActionType } from '../../utils/enums/system-action-type.enum';
import { AppException } from '../../utils/errors/app.exception';
import { ERRORS } from '../../utils/errors/errors';
import { writeSystemLog } from '../admin/write-system-log';
import { Book } from '../books/entities/book.entity';
import { MailQueueService } from '../mail/mail-queue.service';
import { ReportsPageQuery } from '../reports/dto/reports-page.query';
import { ViolationReport } from '../reports/entities/violation-report.entity';
import { SystemLog } from '../system-logs/entities/system-log.entity';
import { User } from '../users/entities/user.entity';
import { findPublisherId } from './find-publisher-id';

export interface PublisherReportListItem {
  id: string;
  targetId: string;
  targetName: string;
  bookStatus: BookStatus;
  reporterId: string | null;
  reporterName: string;
  description: string;
  status: ReportStatus;
  createdAt: Date;
}

export interface PublisherReportPage {
  items: PublisherReportListItem[];
  page: number;
  limit: number;
  total: number;
  totalPages: number;
}

export interface PublisherReportDetail extends PublisherReportListItem {
  closedBy?: string;
  closeNote?: string;
  closedAt?: Date;
}

/**
 * Khiếu nại sách ở khu NXB: CHỈ biên tập viên, chỉ sách của NXB mình. JOIN books theo
 * target_id: sách đã bị xóa thì khiếu nại không hiện nữa (dòng vẫn còn trong DB).
 * targetName là tên sách lúc báo cáo.
 */
@Injectable()
export class PublisherReportsService {
  private readonly logger = new Logger(PublisherReportsService.name);

  constructor(
    private readonly dataSource: DataSource,
    private readonly mailQueueService: MailQueueService,
  ) {}

  /** Mới nhất lên đầu, offset + tổng; from, to là ngày theo giờ Việt Nam */
  async list(
    userId: string,
    params: ReportsPageQuery,
  ): Promise<PublisherReportPage> {
    const publisherId = await findPublisherId(
      this.dataSource.manager,
      userId,
      false,
    );

    const query = this.dataSource.manager
      .createQueryBuilder(ViolationReport, 'report')
      .innerJoin(Book, 'book', 'book.id = report.target_id')
      .select('report.id', 'id')
      .addSelect('report.target_id', 'targetId')
      .addSelect('report.target_name', 'targetName')
      .addSelect('book.status', 'bookStatus')
      .addSelect('report.reporter_id', 'reporterId')
      .addSelect('report.reporter_name', 'reporterName')
      .addSelect('report.description', 'description')
      .addSelect('report.status', 'status')
      .addSelect('report.created_at', 'createdAt')
      .where('report.target_type = :type', { type: ReportTargetType.BOOKS })
      .andWhere('book.publisher_id = :publisherId', { publisherId });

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
      .getRawMany<PublisherReportListItem>();

    return {
      items,
      page: params.page,
      limit: params.limit,
      total,
      totalPages: Math.ceil(total / params.limit),
    };
  }

  /**
   * Không có, không phải sách của NXB mình hoặc sách đã bị xóa → 404. Đã đóng thì kèm
   * người xử lý từ log: còn tài khoản thì tên hiện tại, không thì tên trong log.
   */
  async findOne(userId: string, id: string): Promise<PublisherReportDetail> {
    const publisherId = await findPublisherId(
      this.dataSource.manager,
      userId,
      false,
    );

    const report = await this.dataSource.manager
      .createQueryBuilder(ViolationReport, 'report')
      .innerJoin(Book, 'book', 'book.id = report.target_id')
      .select('report.id', 'id')
      .addSelect('report.target_id', 'targetId')
      .addSelect('report.target_name', 'targetName')
      .addSelect('book.status', 'bookStatus')
      .addSelect('report.reporter_id', 'reporterId')
      .addSelect('report.reporter_name', 'reporterName')
      .addSelect('report.description', 'description')
      .addSelect('report.status', 'status')
      .addSelect('report.created_at', 'createdAt')
      .where('report.id = :id', { id })
      .andWhere('report.target_type = :type', { type: ReportTargetType.BOOKS })
      .andWhere('book.publisher_id = :publisherId', { publisherId })
      .getRawOne<PublisherReportListItem>();

    if (!report) {
      throw new AppException(ERRORS.NOT_FOUND);
    }

    if (report.status === ReportStatus.PENDING) {
      return report;
    }

    const closing = await this.dataSource.manager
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
      .getRawOne<{ closedBy: string; closeNote: string; closedAt: Date }>();

    return { ...report, ...closing };
  }

  /**
   * Chỉ khóa dòng khiếu nại (không khóa sách): hai biên tập viên cùng đóng thì người
   * sau 409. Mail báo người gửi (nếu còn tài khoản và email đã xác minh), không kèm
   * ghi chú.
   */
  async resolve(
    userId: string,
    id: string,
    note: string,
  ): Promise<Record<string, never>> {
    const publisherId = await findPublisherId(
      this.dataSource.manager,
      userId,
      false,
    );

    const { report, reporter } = await this.dataSource.transaction(
      async (manager) => {
        const report = await manager
          .createQueryBuilder(ViolationReport, 'report')
          .innerJoin(Book, 'book', 'book.id = report.target_id')
          .select('report.reporter_id', 'reporterId')
          .addSelect('report.target_name', 'targetName')
          .addSelect('report.status', 'status')
          .where('report.id = :id', { id })
          .andWhere('report.target_type = :type', {
            type: ReportTargetType.BOOKS,
          })
          .andWhere('book.publisher_id = :publisherId', { publisherId })
          .setLock('pessimistic_write', undefined, ['report'])
          .getRawOne<{
            reporterId: string | null;
            targetName: string;
            status: ReportStatus;
          }>();

        if (!report) {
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

        await writeSystemLog(manager, userId, {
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
          ReportTargetType.BOOKS,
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
    userId: string,
    id: string,
    note: string,
  ): Promise<Record<string, never>> {
    const publisherId = await findPublisherId(
      this.dataSource.manager,
      userId,
      false,
    );

    const { report, reporter } = await this.dataSource.transaction(
      async (manager) => {
        const report = await manager
          .createQueryBuilder(ViolationReport, 'report')
          .innerJoin(Book, 'book', 'book.id = report.target_id')
          .select('report.reporter_id', 'reporterId')
          .addSelect('report.target_name', 'targetName')
          .addSelect('report.status', 'status')
          .where('report.id = :id', { id })
          .andWhere('report.target_type = :type', {
            type: ReportTargetType.BOOKS,
          })
          .andWhere('book.publisher_id = :publisherId', { publisherId })
          .setLock('pessimistic_write', undefined, ['report'])
          .getRawOne<{
            reporterId: string | null;
            targetName: string;
            status: ReportStatus;
          }>();

        if (!report) {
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

        await writeSystemLog(manager, userId, {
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
          ReportTargetType.BOOKS,
          report.targetName,
        );
      } catch (error) {
        this.logger.error(error);
      }
    }

    return {};
  }
}
