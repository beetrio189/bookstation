import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { Provider } from './entities/provider.entity';
import { User } from './entities/user.entity';
import { UnverifiedUsersCleanupJob } from './unverified-users-cleanup.job';
import { UsersController } from './users.controller';
import { UserReviewsService } from './user-reviews.service';
import { UsersService } from './users.service';

@Module({
  imports: [TypeOrmModule.forFeature([User, Provider])],
  controllers: [UsersController],
  providers: [UsersService, UserReviewsService, UnverifiedUsersCleanupJob],
  exports: [UsersService],
})
export class UsersModule {}
