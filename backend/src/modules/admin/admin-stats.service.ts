import { Injectable } from '@nestjs/common';
import { DataSource } from 'typeorm';
import { PublisherStatus } from '../../utils/enums/publisher-status.enum';
import { RoleCode } from '../../utils/enums/role-code.enum';
import { UserStatus } from '../../utils/enums/user-status.enum';
import { AppException } from '../../utils/errors/app.exception';
import { ERRORS } from '../../utils/errors/errors';
import { Publisher } from '../publishers/entities/publisher.entity';
import { StatsRangeQuery } from '../stats/dto/stats-range.query';
import { StatsBucket, StatsUnit, statsUnit } from '../stats/stats-unit';
import { User } from '../users/entities/user.entity';

// Ngày bắt đầu hệ thống: cận dưới của from, cũng là mốc "all time"
export const STATS_START_DATE = '2026-01-01';

type CountedRole = Exclude<RoleCode, RoleCode.PUBLISHER>;

export interface AdminStatsOverview {
  users: Record<CountedRole, { active: number; locked: number }>;
  publishers: { active: number; locked: number; suspended: number };
}

export interface AdminStatsTimeline {
  unit: StatsUnit;
  buckets: (StatsBucket & { newReaders: number })[];
}

const UNIT_STEPS: Record<StatsUnit, string> = {
  day: '1 day',
  week: '1 week',
  month: '1 month',
  year: '1 year',
};

/**
 * Thống kê hệ thống (/admin/stats), chỉ admin.
 */
@Injectable()
export class AdminStatsService {
  constructor(private readonly dataSource: DataSource) {}

  /**
   * Người dùng theo vai trò (trừ NXB: đã có ở publishers) và trạng thái; khóa NXB khóa
   * luôn biên tập viên nên editor.locked = biên tập viên của các NXB đang bị khóa.
   * NXB chia 3 nhóm không trùng: bị khóa (kể cả đang đình chỉ), đình chỉ nhưng không
   * khóa, còn lại.
   */
  async overview(): Promise<AdminStatsOverview> {
    const rows = await this.dataSource.manager
      .createQueryBuilder(User, 'u')
      .select('u.role', 'role')
      .addSelect('u.status', 'status')
      .addSelect('COUNT(*)::int', 'count')
      .where('u.role <> :publisher', { publisher: RoleCode.PUBLISHER })
      .groupBy('u.role')
      .addGroupBy('u.status')
      .getRawMany<{ role: CountedRole; status: UserStatus; count: number }>();

    const users: AdminStatsOverview['users'] = {
      [RoleCode.READER]: { active: 0, locked: 0 },
      [RoleCode.EDITOR]: { active: 0, locked: 0 },
      [RoleCode.MODERATOR]: { active: 0, locked: 0 },
      [RoleCode.SALES]: { active: 0, locked: 0 },
      [RoleCode.ADMIN]: { active: 0, locked: 0 },
    };

    for (const row of rows) {
      users[row.role][row.status] = row.count;
    }

    const publishers = await this.dataSource.manager
      .createQueryBuilder(Publisher, 'p')
      .innerJoin(User, 'u', 'u.id = p.user_id')
      .select('COUNT(*) FILTER (WHERE u.status = :locked)::int', 'locked')
      .addSelect(
        'COUNT(*) FILTER (WHERE u.status <> :locked AND p.status = :suspended)::int',
        'suspended',
      )
      .addSelect(
        'COUNT(*) FILTER (WHERE u.status <> :locked AND p.status <> :suspended)::int',
        'active',
      )
      .setParameters({
        locked: UserStatus.LOCKED,
        suspended: PublisherStatus.SUSPENDED,
      })
      .getRawOne<AdminStatsOverview['publishers']>();

    return {
      users,
      publishers: publishers ?? { active: 0, locked: 0, suspended: 0 },
    };
  }

  /**
   * Độc giả đăng ký mới theo cột (kể cả chưa xác thực email). Đếm từ bảng users hiện
   * có: tài khoản đã xóa không còn trong số liệu. from không được trước 01/01/2026.
   */
  async timeline(params: StatsRangeQuery): Promise<AdminStatsTimeline> {
    if (params.from < STATS_START_DATE) {
      throw new AppException(ERRORS.VALIDATION_ERROR);
    }

    const unit = statsUnit(params.from, params.to);
    const buckets = await this.dataSource.query<AdminStatsTimeline['buckets']>(
      `WITH buckets AS (
         SELECT GREATEST(g::date, $1::date) AS start_date,
                LEAST((g + $4::interval - INTERVAL '1 day')::date, $2::date) AS end_date
         FROM generate_series(date_trunc($3, $1::timestamp), $2::timestamp, $4::interval) AS g
       )
       SELECT b.start_date::text AS "start",
              b.end_date::text AS "end",
              (SELECT COUNT(*)::int
               FROM users u
               WHERE u.role = 'reader'
                 AND u.created_at >= b.start_date::timestamp AT TIME ZONE 'Asia/Ho_Chi_Minh'
                 AND u.created_at < (b.end_date + 1)::timestamp AT TIME ZONE 'Asia/Ho_Chi_Minh') AS "newReaders"
       FROM buckets b
       ORDER BY b.start_date`,
      [params.from, params.to, unit, UNIT_STEPS[unit]],
    );

    return { unit, buckets };
  }
}
