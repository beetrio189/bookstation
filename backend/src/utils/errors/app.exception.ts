import { HttpException } from '@nestjs/common';
import { ErrorDefinition } from './errors';

export class AppException extends HttpException {
  readonly code: number;

  /** cause: lỗi gốc, chỉ để log / job đọc, không trả về FE */
  constructor(
    definition: ErrorDefinition,
    message = definition.message,
    cause?: unknown,
  ) {
    super({ code: definition.code, message }, definition.status, { cause });
    this.code = definition.code;
    this.message = message;
  }
}
