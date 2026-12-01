import { Body, Controller, Get, HttpCode, Param, ParseUUIDPipe, Post } from '@nestjs/common';
import { ApiOperation, ApiResponse, ApiSecurity, ApiTags } from '@nestjs/swagger';
import { Throttle } from '@nestjs/throttler';
import {
  SendImageMessageDto,
  SendTemplateMessageDto,
  SendTextMessageDto,
} from './dto/send-message.dto';
import { MessagesService } from './messages.service';

@ApiTags('messages')
@ApiSecurity('api-key')
@Controller('messages')
export class MessagesController {
  constructor(private readonly messages: MessagesService) {}

  @Post('template')
  @HttpCode(201)
  @Throttle({ default: { limit: 20, ttl: 60_000 } })
  @ApiOperation({
    summary: 'Send an approved template message (business-initiated)',
    description:
      'Templates are the only way to start a conversation, or to message a user more than 24h after their last reply. `hello_world` (en_US) is pre-approved.',
  })
  @ApiResponse({ status: 201, description: 'Accepted by the Cloud API (returns wamid)' })
  sendTemplate(@Body() dto: SendTemplateMessageDto) {
    return this.messages.sendTemplate(dto);
  }

  @Post('text')
  @HttpCode(201)
  @Throttle({ default: { limit: 20, ttl: 60_000 } })
  @ApiOperation({
    summary: 'Send a free-form text message',
    description:
      'Only allowed inside the 24h customer service window (Meta error 131047 otherwise).',
  })
  sendText(@Body() dto: SendTextMessageDto) {
    return this.messages.sendText(dto);
  }

  @Post('image')
  @HttpCode(201)
  @Throttle({ default: { limit: 20, ttl: 60_000 } })
  @ApiOperation({ summary: 'Send an image by public HTTPS URL (24h window applies)' })
  sendImage(@Body() dto: SendImageMessageDto) {
    return this.messages.sendImage(dto);
  }

  @Get(':id')
  @ApiOperation({ summary: 'Get one message with its raw payload and full status history' })
  getMessage(@Param('id', new ParseUUIDPipe()) id: string) {
    return this.messages.getMessage(id);
  }
}
