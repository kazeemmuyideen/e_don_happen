import {
  ArgumentsHost,
  Catch,
  ExceptionFilter,
  HttpException,
  HttpStatus,
  Injectable,
  Logger,
} from '@nestjs/common';
import type { Request, Response } from 'express';
import { normalizePath } from './request-metrics.middleware.js';
import {
  getRequestId,
  getRequestStartedAt,
} from './request-context.middleware.js';
import { redact } from './logging/redact.js';
import { getAuthenticatedUserId } from './logging/request-meta.js';

@Catch()
@Injectable()
export class HttpExceptionFilter implements ExceptionFilter {
  private readonly logger = new Logger(HttpExceptionFilter.name);

  catch(exception: unknown, host: ArgumentsHost) {
    const ctx = host.switchToHttp();
    const response = ctx.getResponse<Response>();
    const request = ctx.getRequest<Request>();

    const statusCode =
      exception instanceof HttpException
        ? exception.getStatus()
        : HttpStatus.INTERNAL_SERVER_ERROR;
    const exceptionResponse =
      exception instanceof HttpException
        ? exception.getResponse()
        : { statusCode, message: 'Internal server error' };
    const responseBody =
      typeof exceptionResponse === 'string'
        ? { statusCode, message: exceptionResponse }
        : exceptionResponse;

    const error =
      exception instanceof Error ? exception : new Error(String(exception));
    const startedAt = getRequestStartedAt(request) ?? Date.now();
    const payload = redact({
      event: 'http.error',
      requestId: getRequestId(request),
      method: String(request.method || 'GET').toUpperCase(),
      path: normalizePath(request),
      statusCode,
      durationMs: Math.max(0, Date.now() - startedAt),
      error: {
        name: error.name,
        message: error.message,
        stack: error.stack,
      },
      userId: getAuthenticatedUserId(request),
    });
    const line = JSON.stringify(payload);

    if (statusCode >= 500) this.logger.error(line);
    else this.logger.warn(line);

    response.status(statusCode).json(responseBody);
  }
}
