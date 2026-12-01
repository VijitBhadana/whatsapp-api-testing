import { PageHeader } from '@/components/page-header';
import { WebhookLog } from '@/components/webhooks/webhook-log';

export default function WebhooksPage() {
  return (
    <>
      <PageHeader
        title="Webhook log"
        description="Every delivery Meta made to POST /api/webhook that passed X-Hub-Signature-256 verification, exactly as received. New deliveries appear live."
      />
      <div className="p-8">
        <WebhookLog />
      </div>
    </>
  );
}
