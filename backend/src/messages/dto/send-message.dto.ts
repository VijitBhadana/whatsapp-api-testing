import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import {
  ArrayMaxSize,
  IsArray,
  IsBoolean,
  IsNotEmpty,
  IsOptional,
  IsString,
  IsUrl,
  Matches,
  MaxLength,
} from 'class-validator';
import { PHONE_NUMBER_REGEX } from '../../common/utils/phone.util';

const PHONE_MESSAGE =
  'to must be a phone number in international format, e.g. 919876543210 or +91 98765 43210';

export class SendTextMessageDto {
  @ApiProperty({ example: '919876543210', description: 'Recipient in international format' })
  @Matches(PHONE_NUMBER_REGEX, { message: PHONE_MESSAGE })
  to: string;

  @ApiProperty({ example: 'Hello from the WhatsApp Cloud API 👋', maxLength: 4096 })
  @IsString()
  @IsNotEmpty()
  @MaxLength(4096)
  body: string;

  @ApiPropertyOptional({ description: 'Render a link preview for the first URL in body' })
  @IsOptional()
  @IsBoolean()
  previewUrl?: boolean;

  @ApiPropertyOptional({ description: 'wamid of a message to reply to (quoted reply)' })
  @IsOptional()
  @IsString()
  @MaxLength(256)
  replyToMessageId?: string;
}

export class SendTemplateMessageDto {
  @ApiProperty({ example: '919876543210' })
  @Matches(PHONE_NUMBER_REGEX, { message: PHONE_MESSAGE })
  to: string;

  @ApiPropertyOptional({
    example: 'hello_world',
    default: 'hello_world',
    description: 'Approved template name. hello_world is pre-approved on every new WABA.',
  })
  @IsOptional()
  @IsString()
  @Matches(/^[a-z0-9_]+$/, { message: 'templateName must be lowercase letters, digits and _' })
  @MaxLength(512)
  templateName: string = 'hello_world';

  @ApiPropertyOptional({ example: 'en_US', default: 'en_US' })
  @IsOptional()
  @IsString()
  @Matches(/^[a-z]{2,3}(_[A-Z]{2})?$/, { message: 'languageCode must look like en_US or en' })
  languageCode: string = 'en_US';

  @ApiPropertyOptional({
    type: [String],
    example: ['Vijit'],
    description: 'Values for {{1}}, {{2}}… in the template body (omit for hello_world)',
  })
  @IsOptional()
  @IsArray()
  @ArrayMaxSize(20)
  @IsString({ each: true })
  @MaxLength(1024, { each: true })
  bodyParameters?: string[];
}

export class SendImageMessageDto {
  @ApiProperty({ example: '919876543210' })
  @Matches(PHONE_NUMBER_REGEX, { message: PHONE_MESSAGE })
  to: string;

  @ApiProperty({ example: 'https://upload.wikimedia.org/wikipedia/commons/6/6b/WhatsApp.svg.png' })
  @IsUrl({ protocols: ['https'], require_protocol: true })
  imageUrl: string;

  @ApiPropertyOptional({ example: 'Sent via the Cloud API', maxLength: 1024 })
  @IsOptional()
  @IsString()
  @MaxLength(1024)
  caption?: string;
}
