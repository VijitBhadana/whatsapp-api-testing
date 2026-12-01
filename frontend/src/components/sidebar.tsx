'use client';

import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { cx } from '@/lib/format';
import { useLiveConnection } from './live-events-provider';

const NAV = [
  { href: '/', label: 'Setup & Send', icon: 'M4 6h16M4 12h16M4 18h10' },
  { href: '/inbox', label: 'Inbox', icon: 'M4 5h16v11H8l-4 4V5z' },
  { href: '/webhooks', label: 'Webhook log', icon: 'M5 12h4l2-6 3 12 2-6h3' },
];

export function Sidebar() {
  const pathname = usePathname();
  const connected = useLiveConnection();

  return (
    <aside className="flex w-60 shrink-0 flex-col border-r border-white/10 bg-sidebar text-white">
      <div className="flex items-center gap-2.5 px-5 py-5">
        <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-brand">
          <svg viewBox="0 0 24 24" className="h-5 w-5" fill="white" aria-hidden>
            <path d="M12 2a10 10 0 00-8.6 15.1L2 22l5-1.3A10 10 0 1012 2zm0 18.2a8.2 8.2 0 01-4.2-1.1l-.3-.2-3 .8.8-2.9-.2-.3A8.2 8.2 0 1112 20.2z" />
          </svg>
        </div>
        <div>
          <p className="text-sm font-semibold leading-tight">WhatsApp Cloud API</p>
          <p className="text-xs text-white/60">Integration console</p>
        </div>
      </div>

      <nav className="flex-1 space-y-1 px-3">
        {NAV.map((item) => {
          const active = item.href === '/' ? pathname === '/' : pathname.startsWith(item.href);
          return (
            <Link
              key={item.href}
              href={item.href}
              className={cx(
                'flex items-center gap-3 rounded-lg px-3 py-2 text-sm transition-colors',
                active ? 'bg-white/12 font-medium text-white' : 'text-white/70 hover:bg-white/6 hover:text-white',
              )}
            >
              <svg viewBox="0 0 24 24" className="h-4 w-4" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden>
                <path d={item.icon} />
              </svg>
              {item.label}
            </Link>
          );
        })}
      </nav>

      <div className="border-t border-white/10 px-5 py-4 text-xs text-white/60">
        <div className="flex items-center gap-2">
          <span className={cx('h-2 w-2 rounded-full', connected ? 'bg-brand' : 'bg-white/30')} />
          {connected ? 'Live updates connected' : 'Live updates offline'}
        </div>
        <p className="mt-2 leading-relaxed">Meta Graph API · official WhatsApp Business Platform</p>
      </div>
    </aside>
  );
}
