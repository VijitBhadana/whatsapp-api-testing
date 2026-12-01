import { CanActivate, ExecutionContext, Injectable, UnauthorizedException } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { Reflector } from '@nestjs/core';
import type { Request } from 'express';
import { AppConfig } from '../../config/configuration';
import { IS_PUBLIC_KEY } from '../decorators/public.decorator';
import { safeEqual } from '../utils/crypto.util';

export const API_KEY_HEADER = 'x-api-key';

/**
 * Global guard: every route needs a valid `x-api-key` unless decorated with
 * @Public(). This stops anyone who discovers the public tunnel URL from using
 * the backend to send WhatsApp messages on our behalf.
 */
@Injectable()
export class ApiKeyGuard implements CanActivate {
  constructor(
    private readonly reflector: Reflector,
    private readonly config: ConfigService<AppConfig, true>,
  ) {}

  canActivate(context: ExecutionContext): boolean {
    const isPublic = this.reflector.getAllAndOverride<boolean>(IS_PUBLIC_KEY, [
      context.getHandler(),
      context.getClass(),
    ]);
    if (isPublic) return true;

    const request = context.switchToHttp().getRequest<Request>();
    const provided = request.header(API_KEY_HEADER);
    const expected = this.config.get('app.apiKey', { infer: true });

    if (!provided || !safeEqual(provided, expected)) {
      throw new UnauthorizedException('Missing or invalid API key');
    }
    return true;
  }
}
