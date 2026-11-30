import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { MailQueueModule } from '../mail/mail-queue.module';
import { Plan } from './entities/plan.entity';
import { SubscriptionSepayIpnController } from './subscription-sepay-ipn.controller';
import { SubscriptionSepayIpnService } from './subscription-sepay-ipn.service';
import { SubscriptionsController } from './subscriptions.controller';
import { SubscriptionsService } from './subscriptions.service';

@Module({
  imports: [TypeOrmModule.forFeature([Plan]), MailQueueModule],
  controllers: [SubscriptionsController, SubscriptionSepayIpnController],
  providers: [SubscriptionsService, SubscriptionSepayIpnService],
})
export class SubscriptionsModule {}
