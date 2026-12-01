import {
  CanActivate,
  ExecutionContext,
  ForbiddenException,
  Injectable,
  Logger,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import type { RawBodyRequest } from '@nestjs/common';
import type { Request } from 'express';
import { AppConfig } from '../config/configuration';
import { isValidWebhookSignature } from '../common/utils/crypto.util';

export const SIGNATURE_HEADER = 'x-hub-signature-256';

/**
 * Rejects any webhook POST whose X-Hub-Signature-256 does not match the
 * HMAC-SHA256 of the raw body signed with our App Secret. Without this,
 * anybody who knows the public URL could inject fake messages/statuses.
 */
@Injectable()
export class WebhookSignatureGuard implements CanActivate {
  private readonly logger = new Logger(WebhookSignatureGuard.name);

  constructor(private readonly config: ConfigService<AppConfig, true>) {}

  canActivate(context: ExecutionContext): boolean {
    const req = context.switchToHttp().getRequest<RawBodyRequest<Request>>();
    const signature = req.header(SIGNATURE_HEADER);
    const appSecret = this.config.get('meta.appSecret', { infer: true });

    if (!isValidWebhookSignature(req.rawBody, signature, appSecret)) {
      this.logger.warn(
        `Rejected webhook with ${signature ? 'invalid' : 'missing'} signature from ${req.ip}`,
      );
      throw new ForbiddenException('Invalid webhook signature');
    }
    return true;
  }
}
