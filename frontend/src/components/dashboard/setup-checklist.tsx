'use client';

import { useCallback, useEffect, useState } from 'react';
import { api, ApiError } from '@/lib/api';
import { cx, formatDateTime } from '@/lib/format';
import type { CheckStatus, HealthResponse, SetupReport } from '@/lib/types';
import { Badge, Button, Card, JsonView } from '../ui';

const ICONS: Record<CheckStatus, { symbol: string; className: string }> = {
  pass: { symbol: '✓', className: 'bg-green-100 text-green-700' },
  warn: { symbol: '!', className: 'bg-amber-100 text-amber-700' },
  fail: { symbol: '✕', className: 'bg-red-100 text-red-700' },
  skip: { symbol: '–', className: 'bg-gray-100 text-gray-500' },
};

function CheckRow({ status, label, detail }: { status: CheckStatus; label: string; detail: string }) {
  const icon = ICONS[status];
  return (
    <li className="flex gap-3 py-3">
      <span
        className={cx('mt-0.5 flex h-5 w-5 shrink-0 items-center justify-center rounded-full text-xs font-bold', icon.className)}
        aria-label={status}
      >
        {icon.symbol}
      </span>
      <div className="min-w-0">
        <p className="text-sm font-medium text-ink">{label}</p>
        <p className="mt-0.5 break-words text-sm text-muted">{detail}</p>
      </div>
    </li>
  );
}

export function SetupChecklist() {
  const [health, setHealth] = useState<HealthResponse | null>(null);
  const [report, setReport] = useState<SetupReport | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const [showRaw, setShowRaw] = useState(false);

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const [h, r] = await Promise.all([api.health(), api.whatsappSetup()]);
      setHealth(h);
      setReport(r);
    } catch (err) {
      setError(err instanceof ApiError || err instanceof Error ? err.message : String(err));
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  const phone = report?.checks.find((c) => c.id === 'phone_number')?.data as
    | { display_phone_number?: string; verified_name?: string }
    | undefined;

  return (
    <Card
      title="WABA setup verification"
      description="Live checks against graph.facebook.com using the backend's credentials."
      actions={
        <Button variant="secondary" onClick={load} disabled={loading}>
          {loading ? 'Checking…' : 'Re-run checks'}
        </Button>
      }
    >
      {error && (
        <div className="mb-4 rounded-lg border border-red-200 bg-red-50 p-3 text-sm text-red-700">{error}</div>
      )}

      {report && (
        <>
          <div className="mb-4 grid gap-3 sm:grid-cols-2">
            <Stat label="Business phone" value={phone?.display_phone_number ?? '—'} sub={phone?.verified_name} />
            <Stat
              label="Overall"
              value={
                <Badge tone={report.ok ? 'green' : 'red'}>{report.ok ? 'Ready to message' : 'Action needed'}</Badge>
              }
              sub={`Graph API ${report.graphApiVersion}`}
            />
            <Stat label="Phone number ID" value={<code className="font-mono text-xs">{report.phoneNumberId}</code>} />
            <Stat label="WABA ID" value={<code className="font-mono text-xs">{report.businessAccountId}</code>} />
          </div>

          <ul className="divide-y divide-line border-y border-line">
            <CheckRow
              status={health?.status === 'ok' ? 'pass' : 'fail'}
              label="Backend & database"
              detail={
                health
                  ? `NestJS up ${health.uptimeSeconds}s · PostgreSQL ${health.database}`
                  : 'Backend not reachable'
              }
            />
            {report.checks.map((check) => (
              <CheckRow key={check.id} status={check.status} label={check.label} detail={check.detail} />
            ))}
          </ul>

          <div className="mt-4 flex flex-wrap items-center gap-2 text-xs text-muted">
            <span>Auto mark-as-read: {report.config.markInboundAsRead ? 'on' : 'off'}</span>
            <span aria-hidden>·</span>
            <span>Auto-reply: {report.config.autoReplyEnabled ? 'on' : 'off'}</span>
            <span aria-hidden>·</span>
            <span>
              Webhook path: <code className="font-mono">{report.config.webhookPath}</code>
            </span>
            <span aria-hidden>·</span>
            <span>Checked {formatDateTime(report.checkedAt)}</span>
            <button className="ml-auto font-medium text-brand hover:underline" onClick={() => setShowRaw((v) => !v)}>
              {showRaw ? 'Hide raw' : 'Show raw response'}
            </button>
          </div>
          {showRaw && <JsonView value={report} className="mt-3 max-h-96" />}
        </>
      )}

      {!report && loading && <p className="text-sm text-muted">Running checks…</p>}
    </Card>
  );
}

function Stat({ label, value, sub }: { label: string; value: React.ReactNode; sub?: string }) {
  return (
    <div className="rounded-lg border border-line bg-canvas/60 px-3.5 py-3">
      <p className="text-xs font-medium uppercase tracking-wide text-faint">{label}</p>
      <div className="mt-1 text-sm font-semibold text-ink">{value}</div>
      {sub && <p className="mt-0.5 truncate text-xs text-muted">{sub}</p>}
    </div>
  );
}
