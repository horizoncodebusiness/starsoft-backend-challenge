import {
  ExceptionFilter,
  Catch,
  ArgumentsHost,
  HttpException,
  HttpStatus,
  Logger,
} from '@nestjs/common';
import { Request, Response } from 'express';

@Catch()
export class HttpExceptionFilter implements ExceptionFilter {
  private readonly logger = new Logger(HttpExceptionFilter.name);

  catch(exception: unknown, host: ArgumentsHost) {
    const ctx = host.switchToHttp();
    const response = ctx.getResponse<Response>();
    const request = ctx.getRequest<Request>();

    const status =
      exception instanceof HttpException
        ? exception.getStatus()
        : HttpStatus.INTERNAL_SERVER_ERROR;

    const message =
      exception instanceof HttpException
        ? exception.getResponse()
        : exception instanceof Error
          ? exception.message
          : 'Internal server error';

    const errorResponse = {
      statusCode: status,
      timestamp: new Date().toISOString(),
      path: request.url,
      method: request.method,
      message: typeof message === 'string' ? message : (message as { message: string }).message,
    };

    if (status >= 500) {
      const errorMessage =
        exception instanceof Error ? exception.message : String(exception);
      const errorCode = (exception as { code?: string })?.code;
      
      if (
        (errorCode === '42P01' || errorMessage.includes('does not exist')) &&
        errorMessage.includes('relation')
      ) {
        this.logger.debug(
          `${request.method} ${request.url} - Database tables not yet created, waiting for TypeORM synchronization`,
        );
        errorResponse.message =
          'Banco de dados está inicializando, tente novamente em instantes';
      } else {
        this.logger.error(
          `${request.method} ${request.url} - ${status}: ${errorMessage}`,
          exception instanceof Error ? exception.stack : undefined,
        );
      }
    } else if (status >= 400) {
      const logContext = {
        method: request.method,
        path: request.url,
        statusCode: status,
        message: errorResponse.message,
        userId: (request as Request & { user?: { id?: string } }).user?.id,
      };
      
      if (status === 409) {
        this.logger.warn(
          `Conflict | ${logContext.method} ${logContext.path} | ${logContext.statusCode} | ${logContext.message}`,
        );
      } else {
        this.logger.warn(
          `Client error | ${logContext.method} ${logContext.path} | ${logContext.statusCode} | ${logContext.message}`,
        );
      }
    }

    response.status(status).json(errorResponse);
  }
}
