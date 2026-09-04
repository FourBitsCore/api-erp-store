import { ArgumentsHost, Catch, ExceptionFilter, HttpException } from '@nestjs/common';
import { Response } from 'express';
import { AppException } from '../exceptions/app.exception';

const STATUS_CODES: Record<number, string> = {
  400: 'BAD_REQUEST',
  401: 'UNAUTHORIZED',
  403: 'FORBIDDEN',
  404: 'NOT_FOUND',
  409: 'CONFLICT',
  422: 'UNPROCESSABLE_ENTITY',
  429: 'RATE_LIMITED',
  500: 'INTERNAL_ERROR',
};

@Catch(HttpException)
export class HttpExceptionFilter implements ExceptionFilter {
  catch(exception: HttpException, host: ArgumentsHost): void {
    const response = host.switchToHttp().getResponse<Response>();
    const status = exception.getStatus();
    let code = STATUS_CODES[status] ?? 'ERROR';
    let message: string = exception.message;
    let details: unknown;

    if (exception instanceof AppException) {
      code = exception.code;
      details = exception.details;
    } else {
      const body = exception.getResponse() as { message?: string | string[] } | string;
      if (typeof body === 'object' && Array.isArray(body.message)) {
        code = 'VALIDATION_FAILED';
        message = 'Validation failed';
        details = body.message;
      } else if (typeof body === 'object' && typeof body.message === 'string') {
        message = body.message;
      }
    }

    response.status(status).json({
      success: false,
      error: { code, message, details },
    });
  }
}
