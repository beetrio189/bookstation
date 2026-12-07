import { BullModule } from '@nestjs/bullmq';
import { Module } from '@nestjs/common';
import { APP_FILTER, APP_GUARD, APP_INTERCEPTOR } from '@nestjs/core';
import { JwtModule } from '@nestjs/jwt';
import { ScheduleModule } from '@nestjs/schedule';
import { minutes, ThrottlerGuard, ThrottlerModule } from '@nestjs/throttler';
import { ThrottlerStorageRedisService } from '@nest-lab/throttler-storage-redis';
import Redis from 'ioredis';
import { TypeOrmModule } from '@nestjs/typeorm';
import { env } from '../config';
import { AllExceptionsFilter } from '../filters/all-exceptions.filter';
import { JwtAuthGuard } from '../guards/jwt-auth.guard';
import { RolesGuard } from '../guards/roles.guard';
import { ResponseInterceptor } from '../interceptors/response.interceptor';
import { BULLMQ_ROOT_OPTIONS } from '../libs/bullmq.config';
import dataSource from '../libs/typeorm.config';
import { AdminModule } from './admin/admin.module';
import { GenresModule } from './genres/genres.module';
import { BooksModule } from './books/books.module';
import { ReportsModule } from './reports/reports.module';
import { AuthModule } from './auth/auth.module';
import { HealthCheckModule } from './health-check/health-check.module';
import { PublishersModule } from './publishers/publishers.module';
import { REDIS_CLIENT, RedisModule } from './redis/redis.module';
import { SearchModule } from './search/search.module';
import { SubscriptionsModule } from './subscriptions/subscriptions.module';
import { SurveysModule } from './surveys/surveys.module';
import { UsersModule } from './users/users.module';

@Module({
  imports: [
    TypeOrmModule.forRoot({
      ...dataSource.options,
      autoLoadEntities: true,
      migrationsRun: true,
    }),
    JwtModule.register({
      global: true,
      secret: env.jwtSecret,
      signOptions: { expiresIn: '15m' },
    }),
    ScheduleModule.forRoot(),
    BullModule.forRoot(BULLMQ_ROOT_OPTIONS),
    ThrottlerModule.forRootAsync({
      inject: [REDIS_CLIENT],
      useFactory: (redis: Redis) => ({
        throttlers: [{ ttl: minutes(1), limit: 100 }],
        storage: new ThrottlerStorageRedisService(redis),
      }),
    }),
    RedisModule,
    HealthCheckModule,
    UsersModule,
    AuthModule,
    AdminModule,
    SubscriptionsModule,
    PublishersModule,
    SearchModule,
    GenresModule,
    BooksModule,
    ReportsModule,
    SurveysModule,
  ],
  providers: [
    { provide: APP_FILTER, useClass: AllExceptionsFilter },
    { provide: APP_INTERCEPTOR, useClass: ResponseInterceptor },
    { provide: APP_GUARD, useClass: ThrottlerGuard },
    { provide: APP_GUARD, useClass: JwtAuthGuard },
    { provide: APP_GUARD, useClass: RolesGuard },
  ],
})
export class AppModule {}
