import { Injectable, Logger } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { EntityManager, In, Repository } from 'typeorm';
import { isUniqueViolation } from '../../utils/database-errors';
import { IdentityProvider } from '../../utils/enums/identity-provider.enum';
import { RoleCode } from '../../utils/enums/role-code.enum';
import { SystemActionType } from '../../utils/enums/system-action-type.enum';
import { UserStatus } from '../../utils/enums/user-status.enum';
import { AppException } from '../../utils/errors/app.exception';
import { ERRORS } from '../../utils/errors/errors';
import { RefreshToken } from '../auth/entities/refresh-token.entity';
import { MailQueueService } from '../mail/mail-queue.service';
import { Provider } from '../users/entities/provider.entity';
import { User } from '../users/entities/user.entity';
import {
  CreateStaffDto,
  STAFF_ROLES,
  type StaffRole,
} from './dto/create-staff.dto';
import { writeSystemLog } from './write-system-log';

export interface StaffView {
  id: string;
  email: string;
  name: string;
  role: RoleCode;
  status: UserStatus;
  createdAt: Date;
}

export interface StaffListItem {
  id: string;
  email: string;
  name: string;
  role: RoleCode;
  hasPassword?: boolean;
}

export interface StaffDetail {
  id: string;
  email: string;
  name: string;
  avatarPublicId: string | null;
  bio: string | null;
  role: RoleCode;
  hasPassword: boolean;
  createdAt: Date;
  updatedAt: Date;
}

const BACK_OFFICE_ROLES = [RoleCode.ADMIN, ...STAFF_ROLES];

const LOG_TYPES: Record<
  StaffRole,
  {
    creation: SystemActionType;
    deletion: SystemActionType;
    reset: SystemActionType;
  }
> = {
  [RoleCode.MODERATOR]: {
    creation: SystemActionType.MODERATOR_CREATION,
    deletion: SystemActionType.MODERATOR_DELETION,
    reset: SystemActionType.MODERATOR_PASSWORD_RESET,
  },
  [RoleCode.SALES]: {
    creation: SystemActionType.SALES_CREATION,
    deletion: SystemActionType.SALES_DELETION,
    reset: SystemActionType.SALES_PASSWORD_RESET,
  },
};

@Injectable()
export class AdminStaffService {
  private readonly logger = new Logger(AdminStaffService.name);

  constructor(
    @InjectRepository(User)
    private readonly usersRepository: Repository<User>,
    private readonly mailQueueService: MailQueueService,
  ) {}

  /**
   * Tạo tài khoản KDV hoặc nhân viên kinh doanh chưa có mật khẩu (user + đăng nhập local + log) trong một
   * transaction, rồi đẩy job để worker sinh mật khẩu và gửi email.
   */
  async create(actorId: string, dto: CreateStaffDto): Promise<StaffView> {
    let user: User;

    try {
      user = await this.usersRepository.manager.transaction(async (manager) => {
        if (
          await manager.existsBy(Provider, {
            provider: IdentityProvider.LOCAL,
            providerKey: dto.email,
          })
        ) {
          throw new AppException(ERRORS.EMAIL_ALREADY_EXISTS);
        }

        const created = await manager.save(
          manager.create(User, {
            role: dto.role,
            name: dto.name,
            notificationEmail: dto.email,
            notificationEmailVerified: true,
          }),
        );

        await manager.insert(Provider, {
          userId: created.id,
          provider: IdentityProvider.LOCAL,
          providerKey: dto.email,
          verified: true,
          passwordHash: null,
        });

        await writeSystemLog(manager, actorId, {
          actionType: LOG_TYPES[dto.role].creation,
          targetId: created.id,
          targetName: created.name,
          note: dto.note,
        });

        return created;
      });
    } catch (error) {
      if (isUniqueViolation(error)) {
        throw new AppException(ERRORS.EMAIL_ALREADY_EXISTS);
      }

      throw error;
    }

    await this.enqueueCredentialsEmail(user.id, dto.email, dto.role);

    return {
      id: user.id,
      email: dto.email,
      name: user.name,
      role: user.role,
      status: user.status,
      createdAt: user.createdAt,
    };
  }

  async list(viewerRole: RoleCode): Promise<{ items: StaffListItem[] }> {
    const rows = await this.usersRepository
      .createQueryBuilder('user')
      .leftJoin(
        Provider,
        'provider',
        'provider.user_id = user.id AND provider.provider = :local',
        { local: IdentityProvider.LOCAL },
      )
      .select('user.id', 'id')
      .addSelect('provider.provider_key', 'email')
      .addSelect('user.name', 'name')
      .addSelect('user.role', 'role')
      .addSelect('provider.password_hash IS NOT NULL', 'hasPassword')
      .where('user.role IN (:...roles)', { roles: BACK_OFFICE_ROLES })
      .orderBy('user.created_at', 'DESC')
      .getRawMany<StaffListItem>();

    const isAdmin = viewerRole === RoleCode.ADMIN;

    return {
      items: rows.map(({ hasPassword, ...item }) =>
        isAdmin ? { ...item, hasPassword } : item,
      ),
    };
  }

  async findOne(id: string): Promise<StaffDetail> {
    const account = await this.findAccount(
      this.usersRepository.manager,
      id,
      BACK_OFFICE_ROLES,
    );

    if (!account) {
      throw new AppException(ERRORS.NOT_FOUND);
    }

    return account;
  }

  async remove(
    actorId: string,
    id: string,
    note: string,
  ): Promise<Record<string, never>> {
    const staff = await this.usersRepository.manager.transaction(
      async (manager) => {
        const staff = await manager.findOne(User, {
          select: { id: true, name: true, role: true, notificationEmail: true },
          where: { id, role: In([...STAFF_ROLES]) },
          lock: { mode: 'pessimistic_write' },
        });

        if (!staff) {
          throw new AppException(ERRORS.NOT_FOUND);
        }

        await manager.delete(User, { id });

        await writeSystemLog(manager, actorId, {
          actionType: LOG_TYPES[staff.role as StaffRole].deletion,
          targetId: id,
          targetName: staff.name,
          note,
        });

        return staff;
      },
    );

    try {
      await this.mailQueueService.enqueueAccountDeletedEmail(
        id,
        staff.notificationEmail,
        staff.role as StaffRole,
      );
    } catch (error) {
      this.logger.error(error);
    }

    return {};
  }

  /**
   * Mật khẩu cũ hết hiệu lực ngay, mọi thiết bị bị đăng xuất; worker sinh mật
   * khẩu mới và gửi mail. Đẩy job lỗi thì báo 503 để admin bấm lại.
   */
  async resetPassword(
    actorId: string,
    id: string,
    note: string,
  ): Promise<Record<string, never>> {
    const staff = await this.usersRepository.manager.transaction(
      async (manager) => {
        const staff = await this.findAccount(
          manager,
          id,
          [...STAFF_ROLES],
          true,
        );

        if (!staff) {
          throw new AppException(ERRORS.NOT_FOUND);
        }

        await manager.update(
          Provider,
          { userId: id, provider: IdentityProvider.LOCAL },
          { passwordHash: null },
        );
        await manager.delete(RefreshToken, { userId: id });

        await writeSystemLog(manager, actorId, {
          actionType: LOG_TYPES[staff.role as StaffRole].reset,
          targetId: id,
          targetName: staff.name,
          note,
        });

        return staff;
      },
    );

    try {
      await this.mailQueueService.enqueueAccountPasswordResetEmail(
        id,
        staff.email,
        staff.role as StaffRole,
      );
    } catch (error) {
      this.logger.error(error);
      throw new AppException(ERRORS.SERVICE_UNAVAILABLE);
    }

    return {};
  }

  private async findAccount(
    manager: EntityManager,
    id: string,
    roles: RoleCode[],
    lock = false,
  ): Promise<StaffDetail | undefined> {
    const query = manager
      .createQueryBuilder(User, 'user')
      .innerJoin(
        Provider,
        'provider',
        'provider.user_id = user.id AND provider.provider = :local',
        { local: IdentityProvider.LOCAL },
      )
      .select('user.id', 'id')
      .addSelect('provider.provider_key', 'email')
      .addSelect('user.name', 'name')
      .addSelect('user.role', 'role')
      .addSelect('user.avatar_public_id', 'avatarPublicId')
      .addSelect('user.bio', 'bio')
      .addSelect('provider.password_hash IS NOT NULL', 'hasPassword')
      .addSelect('user.created_at', 'createdAt')
      .addSelect('user.updated_at', 'updatedAt')
      .where('user.id = :id AND user.role IN (:...roles)', { id, roles });

    if (lock) {
      query.setLock('pessimistic_write');
    }

    return query.getRawOne<StaffDetail>();
  }

  private async enqueueCredentialsEmail(
    userId: string,
    email: string,
    role: StaffRole,
  ): Promise<void> {
    try {
      await this.mailQueueService.enqueueAccountCredentialsEmail(
        userId,
        email,
        role,
      );
    } catch (error) {
      this.logger.error(error);
    }
  }
}
