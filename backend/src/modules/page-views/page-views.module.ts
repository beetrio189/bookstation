import { Module } from '@nestjs/common';
import { PageViewsService } from './page-views.service';

@Module({
  providers: [PageViewsService],
  exports: [PageViewsService],
})
export class PageViewsModule {}
