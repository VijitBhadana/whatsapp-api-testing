import { Controller, Get, Param, Query } from '@nestjs/common';
import { ApiOperation, ApiSecurity, ApiTags } from '@nestjs/swagger';
import { ListMessagesQuery } from './dto/list-messages.query';
import { MessagesService } from './messages.service';

@ApiTags('conversations')
@ApiSecurity('api-key')
@Controller('conversations')
export class ConversationsController {
  constructor(private readonly messages: MessagesService) {}

  @Get()
  @ApiOperation({ summary: 'List contacts with their last message and 24h window state' })
  list() {
    return this.messages.listConversations();
  }

  @Get(':waId/messages')
  @ApiOperation({ summary: 'Messages exchanged with one WhatsApp user (chronological)' })
  listMessages(@Param('waId') waId: string, @Query() query: ListMessagesQuery) {
    return this.messages.listMessages(waId, query.limit, query.before);
  }
}
