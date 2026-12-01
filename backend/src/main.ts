import { Logger, ValidationPipe } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { NestFactory } from '@nestjs/core';
import { NestExpressApplication } from '@nestjs/platform-express';
import { DocumentBuilder, SwaggerModule } from '@nestjs/swagger';
import helmet from 'helmet';
import { AppModule } from './app.module';
import { API_KEY_HEADER } from './common/guards/api-key.guard';
import { AppConfig } from './config/configuration';

async function bootstrap() {
  const app = await NestFactory.create<NestExpressApplication>(AppModule, {
    // Keep the exact bytes of the request body: required to verify Meta's
    // X-Hub-Signature-256 HMAC on webhook deliveries.
    rawBody: true,
  });
  const config = app.get(ConfigService<AppConfig, true>);
  const appConfig = config.get('app', { infer: true });
  const logger = new Logger('Bootstrap');

  // Behind a tunnel / reverse proxy (cloudflared, ngrok, Render…) — trust X-Forwarded-*.
  app.set('trust proxy', 1);
  app.use(
    helmet({
      contentSecurityPolicy: {
        directives: {
          defaultSrc: ["'self'"],
          styleSrc: ["'self'", "'unsafe-inline'"],
          scriptSrc: ["'self'", "'unsafe-inline'"],
          imgSrc: ["'self'", 'data:', 'https:'],
        },
      },
    }),
  );
  app.enableCors({
    origin: appConfig.corsOrigins,
    methods: ['GET', 'POST'],
    allowedHeaders: ['Content-Type', API_KEY_HEADER],
  });
  app.setGlobalPrefix('api');
  app.useGlobalPipes(
    new ValidationPipe({ whitelist: true, forbidNonWhitelisted: true, transform: true }),
  );
  app.enableShutdownHooks();

  const swaggerConfig = new DocumentBuilder()
    .setTitle('WhatsApp Cloud API Integration')
    .setDescription(
      "Backend for Meta's official WhatsApp Business Platform (Cloud API): send messages, " +
        'receive webhooks and track delivery status. Click "Authorize" and paste your API_KEY.',
    )
    .setVersion('1.0.0')
    .addApiKey({ type: 'apiKey', name: API_KEY_HEADER, in: 'header' }, 'api-key')
    .build();
  SwaggerModule.setup('docs', app, SwaggerModule.createDocument(app, swaggerConfig), {
    swaggerOptions: { persistAuthorization: true },
  });

  await app.listen(appConfig.port);
  const url = `http://localhost:${appConfig.port}`;
  logger.log(`API ready on ${url}/api`);
  logger.log(`Swagger UI on ${url}/docs`);
  logger.log(`Webhook callback path: /api/webhook (expose it publicly via a tunnel)`);
}

void bootstrap();
