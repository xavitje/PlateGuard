import { Catch, HttpException, type ArgumentsHost } from '@nestjs/common';
import { BaseExceptionFilter } from '@nestjs/core';
import { MonitoringService } from './monitoring.service.js';

/**
 * Every API error that is ours (a crash or a 5xx) is counted for the platform dashboard, then
 * answered as Nest always does. 4xx are the caller's mistake and are not counted.
 */
@Catch()
export class ErrorFilter extends BaseExceptionFilter {
  constructor(private readonly monitoring: MonitoringService) {
    super();
  }

  override async catch(exception: unknown, host: ArgumentsHost): Promise<void> {
    const status = exception instanceof HttpException ? exception.getStatus() : 500;
    if (status >= 500 && host.getType() === 'http') {
      const req = host.switchToHttp().getRequest<{ method?: string; route?: { path?: string } }>();
      const err = exception instanceof Error ? exception : new Error(String(exception));
      // The route pattern (/api/locations/:locationId/...), never the address with its ids.
      const area = `${req.method ?? ''} ${req.route?.path ?? '(no route)'}`.slice(0, 200);
      // Awaited: on Vercel the function may freeze as soon as the answer is sent.
      await this.monitoring
        .serverError({
          area,
          message: errorMessage(err),
          detail: err.stack?.split('\n').slice(1, 8).join('\n'),
        })
        .catch(() => undefined);
    }
    super.catch(exception, host);
  }
}

/**
 * A database error's message can quote the data it was given, so those (they carry a code,
 * like Prisma's P2002) are kept as name and code only.
 */
function errorMessage(err: Error): string {
  const code = (err as { code?: unknown }).code;
  return (typeof code === 'string' ? `${err.name} ${code}` : `${err.name}: ${err.message}`).slice(
    0,
    300,
  );
}
