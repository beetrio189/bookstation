import { Param, ParseUUIDPipe } from '@nestjs/common';
import { AppException } from '../utils/errors/app.exception';
import { ERRORS } from '../utils/errors/errors';

export const IdParam = (name = 'id') =>
  Param(
    name,
    new ParseUUIDPipe({
      exceptionFactory: () => new AppException(ERRORS.NOT_FOUND),
    }),
  );
