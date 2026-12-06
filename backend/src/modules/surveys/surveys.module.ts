import { Module } from '@nestjs/common';
import { MySurveysController } from './my-surveys.controller';
import { MySurveysService } from './my-surveys.service';
import { SurveysController } from './surveys.controller';
import { SurveysService } from './surveys.service';

@Module({
  controllers: [SurveysController, MySurveysController],
  providers: [SurveysService, MySurveysService],
})
export class SurveysModule {}
