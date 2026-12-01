import { Global, Module } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { AppConfig } from '../config/configuration';
import { WhatsAppCloudApiClient } from './whatsapp-cloud-api.client';

/**
 * Provides a single, configured WhatsAppCloudApiClient to the whole app.
 */
@Global()
@Module({
  providers: [
    {
      provide: WhatsAppCloudApiClient,
      inject: [ConfigService],
      useFactory: (config: ConfigService<AppConfig, true>) => {
        const meta = config.get('meta', { infer: true });
        const wa = config.get('whatsapp', { infer: true });
        return new WhatsAppCloudApiClient({
          graphApiVersion: meta.graphApiVersion,
          appId: meta.appId,
          appSecret: meta.appSecret,
          accessToken: wa.accessToken,
          phoneNumberId: wa.phoneNumberId,
          businessAccountId: wa.businessAccountId,
        });
      },
    },
  ],
  exports: [WhatsAppCloudApiClient],
})
export class WhatsAppModule {}
