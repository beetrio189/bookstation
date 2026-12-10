import { CanActivate, ExecutionContext, Injectable } from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import { JwtService } from '@nestjs/jwt';
import { Request } from 'express';
import { IS_PUBLIC_KEY } from '../decorators/public.decorator';
import { UsersService } from '../modules/users/users.service';
import { UserStatus } from '../utils/enums/user-status.enum';
import { AppException } from '../utils/errors/app.exception';
import { ERRORS } from '../utils/errors/errors';
import { AuthUser } from '../utils/types/auth-user';
import { JwtPayload } from '../utils/types/jwt-payload';

const extractBearerToken = (request: Request): string | undefined => {
  const [type, token] = request.headers.authorization?.split(' ') ?? [];
  return type === 'Bearer' && token ? token : undefined;
};

@Injectable()
export class JwtAuthGuard implements CanActivate {
  constructor(
    private readonly reflector: Reflector,
    private readonly jwtService: JwtService,
    private readonly usersService: UsersService,
  ) {}

  async canActivate(context: ExecutionContext): Promise<boolean> {
    const isPublic = this.reflector.getAllAndOverride<boolean>(IS_PUBLIC_KEY, [
      context.getHandler(),
      context.getClass(),
    ]);

    const request = context
      .switchToHttp()
      .getRequest<Request & { user?: AuthUser }>();
    const token = extractBearerToken(request);

    if (isPublic) {
      if (token) {
        try {
          const payload = await this.jwtService.verifyAsync<JwtPayload>(token);
          const status = await this.usersService.findStatus(payload.sub);

          if (status && status !== UserStatus.LOCKED) {
            request.user = { id: payload.sub, role: payload.role };
          }
        } catch {

        }
      }

      return true;
    }

    if (!token) {
      throw new AppException(ERRORS.UNAUTHENTICATED);
    }

    let payload: JwtPayload;

    try {
      payload = await this.jwtService.verifyAsync<JwtPayload>(token);
    } catch {
      throw new AppException(ERRORS.UNAUTHENTICATED);
    }

    const status = await this.usersService.findStatus(payload.sub);

    if (!status) {
      throw new AppException(ERRORS.UNAUTHENTICATED);
    }

    if (status === UserStatus.LOCKED) {
      throw new AppException(ERRORS.ACCOUNT_LOCKED);
    }

    request.user = { id: payload.sub, role: payload.role };

    return true;
  }
}
