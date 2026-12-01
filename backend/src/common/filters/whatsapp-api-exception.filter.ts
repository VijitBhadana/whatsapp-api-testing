import { ArgumentsHost, Catch, ExceptionFilter, HttpStatus, Logger } from '@nestjs/common';
import type { Response } from 'express';
import { WhatsAppApiError } from '../../whatsapp/whatsapp-api.error';

/**
 * Converts errors from the Graph API into a clean, consistent HTTP response
 * that keeps Meta's error code, details and fbtrace_id (useful for support)
 * and adds a human readable hint.
 *
 * Meta 401/403 (bad token / permissions) are mapped to 502 so the frontend
 * does not confuse them with *our* API-key authentication failures.
 */
@Catch(WhatsAppApiError)
export class WhatsAppApiExceptionFilter implements ExceptionFilter {
  private readonly logger = new Logger('WhatsAppApi');

  catch(exception: WhatsAppApiError, host: ArgumentsHost): void {
    const response = host.switchToHttp().getResponse<Response>();

    let status: number;
    if (exception.httpStatus === 401 || exception.httpStatus === 403)
      status = HttpStatus.BAD_GATEWAY;
    else if (exception.httpStatus >= 400 && exception.httpStatus < 500)
      status = exception.httpStatus;
    else if (exception.httpStatus === 503) status = HttpStatus.SERVICE_UNAVAILABLE;
    else status = HttpStatus.BAD_GATEWAY;

    this.logger.warn(
      `Graph API error ${exception.httpStatus} code=${exception.code ?? '-'} ` +
        `fbtrace_id=${exception.fbtraceId ?? '-'}: ${exception.message}`,
    );

    response.status(status).json({
      statusCode: status,
      error: 'WhatsAppApiError',
      message: exception.message,
      whatsapp: exception.toJSON(),
    });
  }
}
