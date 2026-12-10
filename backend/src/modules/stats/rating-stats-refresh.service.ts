import { Injectable, Logger } from '@nestjs/common';
import { DataSource } from 'typeorm';

/**
 * Job mỗi 6 tiếng: tính lại phân bố sao theo sách (MV book_rating_stats).
 * CONCURRENTLY: trong lúc refresh vẫn đọc được bản cũ.
 */
@Injectable()
export class RatingStatsRefreshService {
  private readonly logger = new Logger(RatingStatsRefreshService.name);

  constructor(private readonly dataSource: DataSource) {}

  async refresh(): Promise<void> {
    const startedAt = Date.now();

    await this.dataSource.query(
      'REFRESH MATERIALIZED VIEW CONCURRENTLY book_rating_stats',
    );

    this.logger.log(
      `Refresh book_rating_stats trong ${Date.now() - startedAt} ms`,
    );
  }
}
