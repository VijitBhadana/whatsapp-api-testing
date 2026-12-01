import { Module } from '@nestjs/common';
import { MessagesModule } from '../messages/messages.module';
import { WebhookEventsController } from './webhook-events.controller';
import { WebhookSignatureGuard } from './webhook-signature.guard';
import { WebhookController } from './webhook.controller';
import { WebhookService } from './webhook.service';

@Module({
  imports: [MessagesModule],
  controllers: [WebhookController, WebhookEventsController],
  providers: [WebhookService, WebhookSignatureGuard],
})
export class WebhookModule {}
