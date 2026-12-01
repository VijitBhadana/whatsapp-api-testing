import { plainToInstance, Transform } from 'class-transformer';
import {
  IsBoolean,
  IsEnum,
  IsInt,
  IsNotEmpty,
  IsOptional,
  IsString,
  Matches,
  Max,
  Min,
  MinLength,
  validateSync,
} from 'class-validator';

export enum NodeEnv {
  Development = 'development',
  Production = 'production',
  Test = 'test',
}

const toBoolean = ({ value }: { value: unknown }) =>
  typeof value === 'string' ? ['true', '1', 'yes'].includes(value.toLowerCase()) : value;

/**
 * Every environment variable the backend reads. The app refuses to start if a
 * required value is missing or malformed, so misconfiguration fails fast
 * instead of surfacing later as a confusing Graph API error.
 */
export class EnvironmentVariables {
  @IsEnum(NodeEnv)
  NODE_ENV: NodeEnv = NodeEnv.Development;

  @Transform(({ value }) => Number(value))
  @IsInt()
  @Min(1)
  @Max(65535)
  PORT: number = 4000;

  @IsString()
  CORS_ORIGINS: string = 'http://localhost:3000';

  @IsString()
  @MinLength(16, { message: 'API_KEY must be at least 16 characters long' })
  API_KEY: string;

  @IsString()
  @IsNotEmpty()
  DATABASE_URL: string;

  @IsString()
  @Matches(/^v\d+\.\d+$/, { message: 'META_GRAPH_API_VERSION must look like v24.0' })
  META_GRAPH_API_VERSION: string = 'v24.0';

  @IsOptional()
  @IsString()
  META_APP_ID?: string;

  @IsString()
  @IsNotEmpty({ message: 'META_APP_SECRET is required to verify webhook signatures' })
  META_APP_SECRET: string;

  @IsString()
  @IsNotEmpty()
  WHATSAPP_ACCESS_TOKEN: string;

  @Matches(/^\d+$/, { message: 'WHATSAPP_PHONE_NUMBER_ID must be the numeric Phone number ID' })
  WHATSAPP_PHONE_NUMBER_ID: string;

  @Matches(/^\d+$/, { message: 'WHATSAPP_BUSINESS_ACCOUNT_ID must be the numeric WABA ID' })
  WHATSAPP_BUSINESS_ACCOUNT_ID: string;

  @IsString()
  @MinLength(8, { message: 'WHATSAPP_WEBHOOK_VERIFY_TOKEN must be at least 8 characters' })
  WHATSAPP_WEBHOOK_VERIFY_TOKEN: string;

  @Transform(toBoolean)
  @IsBoolean()
  WHATSAPP_MARK_INBOUND_AS_READ: boolean = true;

  @Transform(toBoolean)
  @IsBoolean()
  WHATSAPP_AUTO_REPLY_ENABLED: boolean = false;
}

export function validateEnv(config: Record<string, unknown>): EnvironmentVariables {
  const validated = plainToInstance(EnvironmentVariables, config, {
    enableImplicitConversion: false,
    exposeDefaultValues: true,
  });
  const errors = validateSync(validated, { skipMissingProperties: false });
  if (errors.length > 0) {
    const details = errors
      .map((e) => `  - ${e.property}: ${Object.values(e.constraints ?? {}).join(', ')}`)
      .join('\n');
    throw new Error(`Invalid environment configuration:\n${details}\nSee backend/.env.example`);
  }
  return validated;
}
