import { CallHandler, ExecutionContext, Injectable, NestInterceptor } from '@nestjs/common';
import { Observable } from 'rxjs';
import { map } from 'rxjs/operators';

@Injectable()
export class TransformInterceptor<T> implements NestInterceptor<T, unknown> {
  intercept(_context: ExecutionContext, next: CallHandler<T>): Observable<unknown> {
    return next.handle().pipe(
      map((data) => {
        if (
          data &&
          typeof data === 'object' &&
          !Array.isArray(data) &&
          'data' in data &&
          'meta' in data &&
          !('success' in data)
        ) {
          const page = data as { data: unknown; meta: unknown };
          return { success: true, data: page.data, meta: page.meta };
        }
        return { success: true, data };
      }),
    );
  }
}
