import {
  Body,
  Controller,
  Get,
  Header,
  HttpCode,
  Logger,
  Post,
  Query,
  UseGuards,
} from '@nestjs/common';
import { ApiExcludeEndpoint, ApiOperation, ApiQuery, ApiTags } from '@nestjs/swagger';
import { SkipThrottle } from '@nestjs/throttler';
import { Public } from '../common/decorators/public.decorator';
import { WebhookSignatureGuard } from './webhook-signature.guard';
import { WebhookService } from './webhook.service';
import type { WebhookPayload } from './webhook.types';

/**
 * Callback URL to configure in Meta:  https://<public-host>/api/webhook
 * Authentication is done by Meta's mechanisms (verify token + HMAC signature),
 * not by our API key, so these routes are @Public().
 */
@ApiTags('webhook')
@Public()
@SkipThrottle()
@Controller('webhook')
export class WebhookController {
  private readonly logger = new Logger(WebhookController.name);

  constructor(private readonly webhook: WebhookService) {}

  @Get()
  @Header('Content-Type', 'text/plain')
  @ApiOperation({ summary: 'Webhook verification handshake called by Meta' })
  @ApiQuery({ name: 'hub.mode', example: 'subscribe' })
  @ApiQuery({ name: 'hub.verify_token' })
  @ApiQuery({ name: 'hub.challenge', example: '1158201444' })
  verify(
    @Query('hub.mode') mode?: string,
    @Query('hub.verify_token') token?: string,
    @Query('hub.challenge') challenge?: string,
  ): string {
    return this.webhook.verifySubscription(mode, token, challenge);
  }

  /**
   * Meta expects a 200 quickly, otherwise it retries the delivery. We
   * acknowledge immediately and process asynchronously; processing is
   * idempotent (deduplicated by wamid) so retries are harmless.
   */
  @Post()
  @HttpCode(200)
  @UseGuards(WebhookSignatureGuard)
  @ApiExcludeEndpoint()
  receive(@Body() payload: WebhookPayload): string {
    void this.webhook
      .process(payload)
      .catch((err: Error) => this.logger.error(`Unhandled webhook error: ${err.message}`));
    return 'EVENT_RECEIVED';
  }
}
