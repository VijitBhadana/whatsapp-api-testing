import { Controller, DefaultValuePipe, Get, ParseIntPipe, Query } from '@nestjs/common';
import { ApiOperation, ApiQuery, ApiSecurity, ApiTags } from '@nestjs/swagger';
import { MessagesRepository } from '../messages/messages.repository';

/** Read-only access to the raw webhook audit log (protected by API key). */
@ApiTags('webhook')
@ApiSecurity('api-key')
@Controller('webhook-events')
export class WebhookEventsController {
  constructor(private readonly repo: MessagesRepository) {}

  @Get()
  @ApiOperation({ summary: 'Most recent raw webhook deliveries (signature-verified)' })
  @ApiQuery({ name: 'limit', required: false, example: 50 })
  list(@Query('limit', new DefaultValuePipe(50), ParseIntPipe) limit: number) {
    return this.repo.listWebhookEvents(Math.min(Math.max(limit, 1), 200));
  }
}
