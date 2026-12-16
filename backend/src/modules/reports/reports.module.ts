import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { MailQueueModule } from '../mail/mail-queue.module';
import { SettingsModule } from '../settings/settings.module';
import { ViolationReport } from './entities/violation-report.entity';
import { ReportsController } from './reports.controller';
import { ReportsService } from './reports.service';

// Độc giả gửi khiếu nại (POST /reports); xử lý ở /admin/reports và /publisher/reports
@Module({
  imports: [
    TypeOrmModule.forFeature([ViolationReport]),
    MailQueueModule,
    SettingsModule,
  ],
  controllers: [ReportsController],
  providers: [ReportsService],
})
export class ReportsModule {}
