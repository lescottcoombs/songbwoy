import { useState } from 'react';
import { Shield, ChevronLeft, ChevronRight } from 'lucide-react';
import { Skeleton } from '@/components/ui/skeleton';
import { useAdminAuditLog, type AdminAuditEntry } from '@/lib/adminFetch';

const ROLE_OPTIONS = ['all', 'super', 'release', 'finance', 'support', 'content', 'analyst'];

const ACTION_CATEGORIES = [
  { id: '', label: 'All Actions' },
  { id: 'release.', label: 'Releases' },
  { id: 'user.', label: 'Users' },
  { id: 'fuga.', label: 'FUGA' },
  { id: 'settings.', label: 'Settings' },
  { id: 'notification_template.', label: 'Templates' },
];

const ACTION_STYLE: Record<string, string> = {
  'release.approve': 'text-emerald-400',
  'release.reject': 'text-red-400',
  'release.request_correction': 'text-orange-400',
  'user.suspend': 'text-red-400',
  'user.activate': 'text-emerald-400',
  'fuga.update': 'text-blue-400',
  'settings.update': 'text-purple-400',
  'notification_template.update': 'text-amber-400',
};

function fmtTime(iso: string | null) {
  if (!iso) return '—';
  const d = new Date(iso);
  return d.toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' }) +
    ' ' + d.toLocaleTimeString('en-US', { hour: '2-digit', minute: '2-digit', second: '2-digit' });
}

function AuditRow({ log }: { log: AdminAuditEntry }) {
  const [expanded, setExpanded] = useState(false);

  return (
    <>
      <tr
        className="border-b border-white/[0.04] hover:bg-white/[0.02] cursor-pointer transition-colors"
        onClick={() => setExpanded(!expanded)}
      >
        <td className="px-5 py-3 text-xs text-white/30 font-mono whitespace-nowrap">{fmtTime(log.createdAt)}</td>
        <td className="px-4 py-3">
          <span className="text-xs px-2 py-0.5 rounded-full bg-amber-500/10 text-amber-400 font-medium">
            {log.adminRole}
          </span>
        </td>
        <td className="px-4 py-3">
          <span className={`text-sm font-medium ${ACTION_STYLE[log.action] ?? 'text-white/60'}`}>
            {log.action}
          </span>
        </td>
        <td className="px-4 py-3 text-sm text-white/50">
          {log.entityLabel ? (
            <span>
              <span className="text-white/25 text-xs mr-1">{log.entityType}</span>
              {log.entityLabel}
            </span>
          ) : '—'}
        </td>
        <td className="px-4 py-3 text-sm text-white/40 max-w-[200px] truncate">{log.reason ?? '—'}</td>
        <td className="px-3 py-3 text-white/20">
          <ChevronRight className={`w-3.5 h-3.5 transition-transform ${expanded ? 'rotate-90' : ''}`} />
        </td>
      </tr>
      {expanded && (
        <tr className="border-b border-white/[0.04] bg-white/[0.01]">
          <td colSpan={6} className="px-5 py-3">
            <div className="grid grid-cols-2 gap-4 text-xs">
              {log.previousValue && (
                <div>
                  <div className="text-white/30 mb-1 font-medium">Previous Value</div>
                  <pre className="text-white/50 bg-white/[0.03] rounded px-2 py-1.5 overflow-x-auto text-[11px]">
                    {JSON.stringify(JSON.parse(log.previousValue), null, 2)}
                  </pre>
                </div>
              )}
              {log.newValue && (
                <div>
                  <div className="text-white/30 mb-1 font-medium">New Value</div>
                  <pre className="text-white/50 bg-white/[0.03] rounded px-2 py-1.5 overflow-x-auto text-[11px]">
                    {JSON.stringify(JSON.parse(log.newValue), null, 2)}
                  </pre>
                </div>
              )}
              {!log.previousValue && !log.newValue && (
                <div className="col-span-2 text-white/20">No additional details</div>
              )}
            </div>
          </td>
        </tr>
      )}
    </>
  );
}

export default function AdminAuditPage() {
  const [page, setPage] = useState(1);
  const [role, setRole] = useState('all');
  const [actionFilter, setActionFilter] = useState('');

  const { data, isLoading } = useAdminAuditLog(page, role, actionFilter);

  return (
    <div className="p-8">
      <div className="mb-6">
        <h1 className="text-2xl font-bold text-white">Audit Log</h1>
        <p className="text-white/40 text-sm mt-1">
          Immutable record of all administrator actions — {data?.total ?? 0} events
        </p>
      </div>

      {/* Filters */}
      <div className="flex flex-wrap gap-3 mb-6">
        <select
          value={role}
          onChange={(e) => { setRole(e.target.value); setPage(1); }}
          className="px-3 py-2 bg-white/[0.04] border border-white/[0.08] rounded-lg text-white/70 text-sm focus:outline-none focus:border-amber-500/40"
        >
          {ROLE_OPTIONS.map((r) => (
            <option key={r} value={r} className="bg-[#0D0D1A]">
              {r === 'all' ? 'All Roles' : r.charAt(0).toUpperCase() + r.slice(1) + ' Admin'}
            </option>
          ))}
        </select>

        <select
          value={actionFilter}
          onChange={(e) => { setActionFilter(e.target.value); setPage(1); }}
          className="px-3 py-2 bg-white/[0.04] border border-white/[0.08] rounded-lg text-white/70 text-sm focus:outline-none focus:border-amber-500/40"
        >
          {ACTION_CATEGORIES.map((a) => (
            <option key={a.id} value={a.id} className="bg-[#0D0D1A]">{a.label}</option>
          ))}
        </select>
      </div>

      {/* Table */}
      <div className="rounded-xl border border-white/[0.06] overflow-hidden">
        <table className="w-full">
          <thead>
            <tr className="bg-white/[0.03] border-b border-white/[0.06]">
              <th className="text-left text-xs font-medium text-white/30 px-5 py-3">Timestamp</th>
              <th className="text-left text-xs font-medium text-white/30 px-4 py-3">Role</th>
              <th className="text-left text-xs font-medium text-white/30 px-4 py-3">Action</th>
              <th className="text-left text-xs font-medium text-white/30 px-4 py-3">Entity</th>
              <th className="text-left text-xs font-medium text-white/30 px-4 py-3">Reason</th>
              <th className="w-8" />
            </tr>
          </thead>
          <tbody>
            {isLoading && Array.from({ length: 8 }).map((_, i) => (
              <tr key={i} className="border-b border-white/[0.04]">
                {Array.from({ length: 5 }).map((_, j) => (
                  <td key={j} className="px-4 py-3"><Skeleton className="h-4 w-28 bg-white/5 rounded" /></td>
                ))}
                <td />
              </tr>
            ))}
            {!isLoading && data?.logs.length === 0 && (
              <tr>
                <td colSpan={6} className="text-center py-20 text-white/20 text-sm">
                  <Shield className="w-10 h-10 mx-auto mb-3 opacity-30" />
                  No audit events recorded yet
                  <div className="text-xs mt-1 text-white/10">Events appear here as admins take actions</div>
                </td>
              </tr>
            )}
            {!isLoading && data?.logs.map((log) => (
              <AuditRow key={log.id} log={log} />
            ))}
          </tbody>
        </table>
      </div>

      {/* Pagination */}
      {data && data.pages > 1 && (
        <div className="flex items-center justify-between mt-4">
          <div className="text-xs text-white/30">
            Page {data.page} of {data.pages} ({data.total} total events)
          </div>
          <div className="flex gap-2">
            <button
              onClick={() => setPage((p) => Math.max(1, p - 1))}
              disabled={page === 1}
              className="p-1.5 rounded-lg bg-white/[0.04] border border-white/[0.08] text-white/50 hover:text-white/80 disabled:opacity-30 disabled:cursor-not-allowed transition-all"
            >
              <ChevronLeft className="w-4 h-4" />
            </button>
            <button
              onClick={() => setPage((p) => Math.min(data.pages, p + 1))}
              disabled={page === data.pages}
              className="p-1.5 rounded-lg bg-white/[0.04] border border-white/[0.08] text-white/50 hover:text-white/80 disabled:opacity-30 disabled:cursor-not-allowed transition-all"
            >
              <ChevronRight className="w-4 h-4" />
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
