import { Injectable } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { EntityManager, Repository } from 'typeorm';
import { IdentityProvider } from '../../utils/enums/identity-provider.enum';
import { RoleCode } from '../../utils/enums/role-code.enum';
import { UserStatus } from '../../utils/enums/user-status.enum';
import { AppException } from '../../utils/errors/app.exception';
import { ERRORS } from '../../utils/errors/errors';
import { RefreshToken } from '../auth/entities/refresh-token.entity';
import { Provider } from './entities/provider.entity';
import { User } from './entities/user.entity';

export type ChangeLocalPasswordResult =
  | { status: 'changed'; email: string }
  | { status: 'password-changed-meanwhile' }
  | { status: 'locked' };

export type ResetLocalPasswordResult =
  | { status: 'reset'; email: string }
  | { status: 'no-local-login' }
  | { status: 'locked' };

export interface ReaderProfile {
  id: string;
  name: string;
  avatarPublicId: string | null;
  bio: string | null;
  reviewCount: number;
  createdAt: Date;
}

@Injectable()
export class UsersService {
  constructor(
    @InjectRepository(User)
    private readonly usersRepository: Repository<User>,
    @InjectRepository(Provider)
    private readonly providersRepository: Repository<Provider>,
  ) {}

  findById(id: string): Promise<User | null> {
    return this.usersRepository.findOneBy({ id });
  }

  async findStatus(id: string): Promise<UserStatus | null> {
    const user = await this.usersRepository.findOne({
      select: { id: true, status: true },
      where: { id },
    });

    return user?.status ?? null;
  }

  async getProfile(userId: string) {
    const user = await this.usersRepository.findOne({
      where: { id: userId },
      relations: { providers: true },
    });

    if (!user) {
      throw new AppException(ERRORS.UNAUTHENTICATED);
    }

    return {
      id: user.id,
      name: user.name,
      notificationEmail: user.notificationEmail,
      avatarPublicId: user.avatarPublicId,
      bio: user.bio,
      role: user.role,
      providers: [...new Set(user.providers.map(({ provider }) => provider))],
    };
  }

  /**
   * Trang cá nhân độc giả (công khai). Chỉ độc giả đã xác nhận ít nhất một cách đăng nhập,
   * kể cả tài khoản bị khóa; còn lại 404. reviewCount đếm hết, cả đánh giá trên sách ẩn.
   */
  async findReader(id: string): Promise<ReaderProfile> {
    const reader = await this.usersRepository
      .createQueryBuilder('user')
      .select('user.id', 'id')
      .addSelect('user.name', 'name')
      .addSelect('user.avatar_public_id', 'avatarPublicId')
      .addSelect('user.bio', 'bio')
      .addSelect(
        '(SELECT COUNT(*) FROM book_reviews r WHERE r.user_id = user.id)::int',
        'reviewCount',
      )
      .addSelect('user.created_at', 'createdAt')
      .where('user.id = :id', { id })
      .andWhere('user.role = :role', { role: RoleCode.READER })
      .andWhere(
        'EXISTS (SELECT 1 FROM providers p WHERE p.user_id = user.id AND p.verified)',
      )
      .getRawOne<ReaderProfile>();

    if (!reader) {
      throw new AppException(ERRORS.NOT_FOUND);
    }

    return reader;
  }

  async findProviderTypes(userId: string): Promise<IdentityProvider[]> {
    const providers = await this.providersRepository.find({
      select: { provider: true },
      where: { userId },
    });

    return [...new Set(providers.map(({ provider }) => provider))];
  }

  findLocalProvider(email: string): Promise<Provider | null> {
    return this.providersRepository.findOne({
      where: { provider: IdentityProvider.LOCAL, providerKey: email },
      relations: { user: true },
    });
  }

  findLocalProviderForLogin(email: string): Promise<Provider | null> {
    return this.providersRepository
      .createQueryBuilder('provider')
      .addSelect('provider.passwordHash')
      .innerJoinAndSelect('provider.user', 'user')
      .where('provider.provider = :provider', {
        provider: IdentityProvider.LOCAL,
      })
      .andWhere('provider.providerKey = :email', { email })
      .getOne();
  }

  findLocalProviderWithPassword(userId: string): Promise<Provider | null> {
    return this.providersRepository
      .createQueryBuilder('provider')
      .addSelect('provider.passwordHash')
      .where('provider.provider = :provider', {
        provider: IdentityProvider.LOCAL,
      })
      .andWhere('provider.userId = :userId', { userId })
      .getOne();
  }

  createReader(data: {
    email: string;
    passwordHash: string;
    name: string;
  }): Promise<User> {
    return this.usersRepository.manager.transaction(async (manager) => {
      const user = await manager.save(
        manager.create(User, {
          role: RoleCode.READER,
          name: data.name,
          notificationEmail: data.email,
          notificationEmailVerified: false,
        }),
      );

      await manager.insert(Provider, {
        userId: user.id,
        provider: IdentityProvider.LOCAL,
        providerKey: data.email,
        passwordHash: data.passwordHash,
        verified: false,
      });

      return user;
    });
  }

  findGoogleProvider(sub: string): Promise<Provider | null> {
    return this.providersRepository.findOne({
      where: { provider: IdentityProvider.GOOGLE, providerKey: sub },
      relations: { user: true },
    });
  }

  createGoogleReader(data: {
    sub: string;
    email: string;
    name: string;
  }): Promise<User> {
    return this.usersRepository.manager.transaction(async (manager) => {
      const user = await manager.save(
        manager.create(User, {
          role: RoleCode.READER,
          name: data.name,
          notificationEmail: data.email,
          notificationEmailVerified: true,
        }),
      );

      await manager.insert(Provider, {
        userId: user.id,
        provider: IdentityProvider.GOOGLE,
        providerKey: data.sub,
        verified: true,
      });

      return user;
    });
  }

  /**
   * Đánh dấu email đăng nhập local đã xác minh. Nếu email nhận thông báo của
   * user chưa xác minh thì lấy luôn email vừa xác minh làm email nhận thông báo.
   * Trả về false khi user không còn provider local (ví dụ đã bị job xóa).
   */
  markLocalVerified(userId: string): Promise<boolean> {
    return this.usersRepository.manager.transaction(async (manager) => {
      const provider = await this.lockLocalProvider(manager, userId);

      if (!provider) {
        return false;
      }

      await this.markProviderVerified(manager, provider, {});

      return true;
    });
  }

  /**
   * Đặt mật khẩu mới qua link quên mật khẩu, trong một transaction:
   * - Tài khoản bị khóa thì không đổi gì.
   * - Bấm được link trong email cũng chứng minh sở hữu email như link xác
   *   thực, nên xác thực luôn tài khoản.
   * - Xóa mọi refresh token: đổi được mật khẩu thì chắc chắn phiên cũ đã mất.
   */
  resetLocalPassword(
    userId: string,
    passwordHash: string,
  ): Promise<ResetLocalPasswordResult> {
    return this.usersRepository.manager.transaction(async (manager) => {
      const provider = await this.lockLocalProvider(manager, userId);

      if (!provider) {
        return { status: 'no-local-login' };
      }

      // Khóa cả dòng user: admin khóa tài khoản cùng lúc thì một bên phải chờ bên kia
      const user = await manager.findOne(User, {
        where: { id: userId },
        lock: { mode: 'pessimistic_write' },
      });

      if (user?.status === UserStatus.LOCKED) {
        return { status: 'locked' };
      }

      await this.markProviderVerified(manager, provider, { passwordHash });
      await manager.delete(RefreshToken, { userId });

      return { status: 'reset', email: provider.providerKey };
    });
  }

  /**
   * Đổi mật khẩu khi đã đăng nhập. Mật khẩu hiện tại đã được kiểm tra ở ngoài
   * (bcrypt chậm, không giữ khóa lúc so). Trong transaction chỉ so lại hash:
   * khác hash lúc kiểm tra tức là có người vừa đổi/đặt lại mật khẩu.
   */
  changeLocalPassword(
    userId: string,
    checkedPasswordHash: string,
    newPasswordHash: string,
  ): Promise<ChangeLocalPasswordResult> {
    return this.usersRepository.manager.transaction(async (manager) => {
      const provider = await manager.findOne(Provider, {
        select: { id: true, providerKey: true, passwordHash: true },
        where: { userId, provider: IdentityProvider.LOCAL },
        lock: { mode: 'pessimistic_write' },
      });

      if (provider?.passwordHash !== checkedPasswordHash) {
        return { status: 'password-changed-meanwhile' };
      }

      const user = await manager.findOne(User, {
        where: { id: userId },
        lock: { mode: 'pessimistic_write' },
      });

      if (user?.status === UserStatus.LOCKED) {
        return { status: 'locked' };
      }

      await manager.update(
        Provider,
        { id: provider.id },
        { passwordHash: newPasswordHash },
      );
      await manager.delete(RefreshToken, { userId });

      return { status: 'changed', email: provider.providerKey };
    });
  }

  private lockLocalProvider(
    manager: EntityManager,
    userId: string,
  ): Promise<Provider | null> {
    return manager.findOne(Provider, {
      where: { userId, provider: IdentityProvider.LOCAL },
      lock: { mode: 'pessimistic_write' },
    });
  }

  private async markProviderVerified(
    manager: EntityManager,
    provider: Provider,
    changes: Partial<Pick<Provider, 'passwordHash'>>,
  ): Promise<void> {
    await manager.update(
      Provider,
      { id: provider.id },
      { ...changes, verified: true },
    );
    await manager.update(
      User,
      { id: provider.userId, notificationEmailVerified: false },
      {
        notificationEmail: provider.providerKey,
        notificationEmailVerified: true,
      },
    );
  }

  /**
   * Ghi mật khẩu do hệ thống sinh vào đăng nhập local (tài khoản KDV/NXB vừa tạo).
   * Trả false nếu user hoặc đăng nhập local không còn (đã bị xóa trước khi gửi mail).
   */
  async setLocalPasswordHash(
    userId: string,
    passwordHash: string,
  ): Promise<boolean> {
    const { affected } = await this.providersRepository.update(
      { userId, provider: IdentityProvider.LOCAL },
      { passwordHash },
    );

    return (affected ?? 0) > 0;
  }

  /**
   * Xóa mật khẩu do hệ thống sinh khi mail chứa nó gửi thất bại hẳn, để
   * hasPassword = false. Chỉ xóa nếu DB vẫn giữ đúng hash đó: job khác đã đặt
   * mật khẩu mới (và gửi được) thì giữ nguyên.
   */
  async clearLocalPasswordHash(
    userId: string,
    passwordHash: string,
  ): Promise<void> {
    await this.providersRepository.update(
      { userId, provider: IdentityProvider.LOCAL, passwordHash },
      { passwordHash: null },
    );
  }

  async deleteUnverifiedLocalUsers(createdBefore: Date): Promise<number> {
    const [rows] = (await this.usersRepository.query(
      `
        WITH deleted_providers AS (
          DELETE FROM "providers" p
          WHERE p."verified" = false
            AND p."created_at" < $1
            AND NOT EXISTS (
              SELECT 1 FROM "providers" o
              WHERE o."user_id" = p."user_id" AND o."id" <> p."id"
            )
          RETURNING p."user_id"
        )
        DELETE FROM "users" u
        USING deleted_providers d
        WHERE u."id" = d."user_id"
        RETURNING u."id"
      `,
      [createdBefore],
    )) as [unknown[], number];

    return rows.length;
  }
}
