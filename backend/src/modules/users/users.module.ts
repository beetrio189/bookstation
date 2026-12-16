import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { CoverQueueModule } from '../cover/cover-queue.module';
import { SettingsModule } from '../settings/settings.module';
import { Provider } from './entities/provider.entity';
import { User } from './entities/user.entity';
import { UnverifiedUsersCleanupJob } from './unverified-users-cleanup.job';
import { UsersController } from './users.controller';
import { UserProfileService } from './user-profile.service';
import { UserReviewsService } from './user-reviews.service';
import { UsersService } from './users.service';

@Module({
  imports: [
    TypeOrmModule.forFeature([User, Provider]),
    CoverQueueModule,
    SettingsModule,
  ],
  controllers: [UsersController],
  providers: [
    UsersService,
    UserReviewsService,
    UserProfileService,
    UnverifiedUsersCleanupJob,
  ],
  exports: [UsersService],
})
export class UsersModule {}
