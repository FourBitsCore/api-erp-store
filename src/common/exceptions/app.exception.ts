import { HttpException } from '@nestjs/common';

export class AppException extends HttpException {
  readonly code: string;
  readonly details?: unknown;

  constructor(code: string, message: string, status: number, details?: unknown) {
    super(message, status);
    this.code = code;
    this.details = details;
  }
}
