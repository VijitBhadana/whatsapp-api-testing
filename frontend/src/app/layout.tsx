import type { Metadata } from 'next';
import { LiveEventsProvider } from '@/components/live-events-provider';
import { Sidebar } from '@/components/sidebar';
import './globals.css';

export const metadata: Metadata = {
  title: 'WhatsApp Cloud API Console',
  description: "Setup verification, messaging and webhooks for Meta's WhatsApp Business Platform",
  robots: { index: false, follow: false },
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en">
      <body>
        <LiveEventsProvider>
          <div className="flex h-screen overflow-hidden">
            <Sidebar />
            <main className="flex-1 overflow-y-auto">{children}</main>
          </div>
        </LiveEventsProvider>
      </body>
    </html>
  );
}
