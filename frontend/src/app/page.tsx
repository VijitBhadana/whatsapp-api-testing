import { ActivityFeed } from '@/components/dashboard/activity-feed';
import { SendMessageForm } from '@/components/dashboard/send-message-form';
import { SetupChecklist } from '@/components/dashboard/setup-checklist';
import { PageHeader } from '@/components/page-header';

export default function DashboardPage() {
  return (
    <>
      <PageHeader
        title="Setup & Send"
        description="Verify the WhatsApp Business Account configuration against the live Graph API, send a test message, and watch delivery confirmations arrive through the webhook."
      />
      <div className="grid gap-6 p-8 xl:grid-cols-[minmax(0,1fr)_minmax(0,1fr)]">
        <div className="space-y-6">
          <SetupChecklist />
        </div>
        <div className="space-y-6">
          <SendMessageForm />
          <ActivityFeed />
        </div>
      </div>
    </>
  );
}
