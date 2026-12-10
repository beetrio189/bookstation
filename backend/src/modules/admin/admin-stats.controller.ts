import { Controller, Get, Header, Query } from '@nestjs/common';
import { Roles } from '../../decorators/roles.decorator';
import { RoleCode } from '../../utils/enums/role-code.enum';
import { StatsRangeQuery } from '../stats/dto/stats-range.query';
import { AdminStatsService } from './admin-stats.service';

@Roles(RoleCode.ADMIN)
@Controller('admin/stats')
export class AdminStatsController {
  constructor(private readonly adminStatsService: AdminStatsService) {}

  @Get('overview')
  @Header('Cache-Control', 'no-store')
  overview() {
    return this.adminStatsService.overview();
  }

  @Get('timeline')
  @Header('Cache-Control', 'no-store')
  timeline(@Query() params: StatsRangeQuery) {
    return this.adminStatsService.timeline(params);
  }
}
