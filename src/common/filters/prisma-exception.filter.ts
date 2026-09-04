import { ArgumentsHost, Catch, ExceptionFilter } from '@nestjs/common';
import { Prisma } from '@prisma/client';
import { AppException } from '../exceptions/app.exception';

@Catch(Prisma.PrismaClientKnownRequestError)
export class PrismaExceptionFilter implements ExceptionFilter {
  catch(exception: Prisma.PrismaClientKnownRequestError, _host: ArgumentsHost): void {
    switch (exception.code) {
      case 'P2002':
        throw new AppException(
          'DUPLICATE',
          'A record with the same unique value already exists',
          409,
          { target: exception.meta?.target },
        );
      case 'P2025':
        throw new AppException('NOT_FOUND', 'Record not found', 404);
      case 'P2003':
        throw new AppException(
          'INVALID_REFERENCE',
          'A referenced record does not exist or is invalid',
          400,
          { field: exception.meta?.field_name },
        );
      default:
        throw new AppException('DATABASE_ERROR', 'Database operation failed', 500, {
          code: exception.code,
          message: exception.message,
        });
    }
  }
}
