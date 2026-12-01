import { Controller, Get } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { ApiOperation, ApiSecurity, ApiTags } from '@nestjs/swagger';
import { SkipThrottle } from '@nestjs/throttler';
import { Public } from '../common/decorators/public.decorator';
import { AppConfig } from '../config/configuration';
import { PrismaService } from '../prisma/prisma.service';
import { runSetupChecks } from '../whatsapp/setup-checks';
import { WhatsAppCloudApiClient } from '../whatsapp/whatsapp-cloud-api.client';

@ApiTags('health')
@Controller('health')
export class HealthController {
  constructor(
    private readonly prisma: PrismaService,
    private readonly whatsapp: WhatsAppCloudApiClient,
    private readonly config: ConfigService<AppConfig, true>,
  ) {}

  @Get()
  @Public()
  @SkipThrottle()
  @ApiOperation({ summary: 'Liveness + database connectivity (public)' })
  async health() {
    const database = await this.prisma.isHealthy();
    return {
      status: database ? 'ok' : 'degraded',
      uptimeSeconds: Math.round(process.uptime()),
      database: database ? 'up' : 'down',
      timestamp: new Date().toISOString(),
    };
  }

  @Get('whatsapp')
  @ApiSecurity('api-key')
  @ApiOperation({
    summary: 'Verify the WhatsApp Cloud API setup against the live Graph API',
    description:
      'Checks the access token (validity, expiry, scopes), phone number, WABA, approved templates and the webhook subscription.',
  })
  async whatsappSetup() {
    const meta = this.config.get('meta', { infer: true });
    const wa = this.config.get('whatsapp', { infer: true });
    const report = await runSetupChecks(this.whatsapp, {
      appId: meta.appId,
      canDebugToken: !!meta.appId,
    });
    return {
      ...report,
      config: {
        markInboundAsRead: wa.markInboundAsRead,
        autoReplyEnabled: wa.autoReplyEnabled,
        webhookPath: '/api/webhook',
      },
    };
  }
}
