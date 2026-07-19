import { useState } from 'react';
import { Search, User, ChevronRight, X, ExternalLink, Ban, CheckCircle, RefreshCw } from 'lucide-react';
import { Sheet, SheetContent, SheetHeader, SheetTitle } from '@/components/ui/sheet';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Skeleton } from '@/components/ui/skeleton';
import { toast } from 'sonner';
import { useAdminUsers, useAdminUserDetail, type AdminUser, adminFetch } from '@/lib/adminFetch';
import { useQueryClient } from '@tanstack/react-query';

const PLAN_TABS = ['all', 'free', 'pro', 'elite'] as const;

function planBadge(code: string | null) {
  if (code === 'elite') return 'bg-amber-500/15 text-amber-400 border-amber-500/20';
  if (code === 'pro') return 'bg-purple-500/15 text-purple-400 border-purple-500/20';
  return 'bg-white/5 text-white/30 border-white/10';
}

function fmt$(cents: number) {
  return `$${(cents / 100).toFixed(2)}`;
}

function fmtDate(iso: string | null) {
  if (!iso) return '—';
  return new Date(iso).toLocaleDateString('en-US', { year: 'numeric', month: 'short', day: 'numeric' });
}

// ── User detail panel ─────────────────────────────────────────────────────────
function UserDetailPanel({ userId, onClose }: { userId: number; onClose: () => void }) {
  const { data, isLoading } = useAdminUserDetail(userId);
  const qc = useQueryClient();

  async function suspend() {
    const reason = prompt('Reason for suspension?');
    if (reason === null) return;
    await adminFetch(`/songbwoy/admin/users/${userId}/suspend`, {
      method: 'POST',
      body: JSON.stringify({ reason }),
    });
    toast.success('Account suspended (demo — not persisted)');
    qc.invalidateQueries({ queryKey: ['admin', 'users'] });
  }

  async function activate() {
    await adminFetch(`/songbwoy/admin/users/${userId}/activate`, { method: 'POST', body: '{}' });
    toast.success('Account activated');
    qc.invalidateQueries({ queryKey: ['admin', 'users'] });
  }

  if (isLoading) {
    return (
      <div className="p-6 space-y-4">
        {Array.from({ length: 6 }).map((_, i) => (
          <Skeleton key={i} className="h-8 bg-white/5 rounded-lg" />
        ))}
      </div>
    );
  }

  if (!data) return null;

  const { artist, subscription, releases, payouts, teamMembers, royaltyBalanceCents } = data;

  return (
    <div className="flex flex-col h-full">
      <SheetHeader className="px-6 pt-6 pb-4 border-b border-white/[0.06]">
        <div className="flex items-center gap-3">
          <div className="w-10 h-10 rounded-full bg-purple-500/20 flex items-center justify-center">
            <User className="w-5 h-5 text-purple-400" />
          </div>
          <div>
            <SheetTitle className="text-white text-base">{artist.artistName}</SheetTitle>
            <div className="text-white/40 text-xs">{artist.clerkUserId}</div>
          </div>
        </div>
      </SheetHeader>

      <div className="flex-1 overflow-y-auto px-6 py-5 space-y-6">
        {/* Subscription */}
        <section>
          <h3 className="text-xs font-semibold text-white/40 uppercase tracking-wider mb-3">Subscription</h3>
          {subscription ? (
            <div className="p-3 rounded-lg bg-white/[0.03] border border-white/[0.06] space-y-2 text-sm">
              <div className="flex justify-between">
                <span className="text-white/50">Plan</span>
                <span className={`font-medium px-2 py-0.5 rounded-full text-xs border ${planBadge(subscription.planCode)}`}>
                  {subscription.planName ?? '—'}
                </span>
              </div>
              <div className="flex justify-between">
                <span className="text-white/50">Status</span>
                <span className="text-white/80">{subscription.status}</span>
              </div>
              <div className="flex justify-between">
                <span className="text-white/50">Billing</span>
                <span className="text-white/80">{subscription.billingCycle}</span>
              </div>
              <div className="flex justify-between">
                <span className="text-white/50">Renews</span>
                <span className="text-white/80">{fmtDate(subscription.currentPeriodEnd)}</span>
              </div>
            </div>
          ) : (
            <div className="text-white/30 text-sm">No active subscription</div>
          )}
        </section>

        {/* Financial */}
        <section>
          <h3 className="text-xs font-semibold text-white/40 uppercase tracking-wider mb-3">Financials</h3>
          <div className="grid grid-cols-2 gap-3">
            <div className="p-3 rounded-lg bg-white/[0.03] border border-white/[0.06]">
              <div className="text-white/40 text-xs mb-1">Royalty Balance</div>
              <div className="text-white font-semibold text-base">{fmt$(royaltyBalanceCents)}</div>
            </div>
            <div className="p-3 rounded-lg bg-white/[0.03] border border-white/[0.06]">
              <div className="text-white/40 text-xs mb-1">Payouts</div>
              <div className="text-white font-semibold text-base">{payouts.length}</div>
            </div>
          </div>
        </section>

        {/* Releases */}
        <section>
          <h3 className="text-xs font-semibold text-white/40 uppercase tracking-wider mb-3">
            Releases ({releases.length})
          </h3>
          {releases.length === 0 ? (
            <div className="text-white/30 text-sm">No releases</div>
          ) : (
            <div className="space-y-2">
              {releases.slice(0, 6).map((r) => (
                <div
                  key={r.id}
                  className="flex items-center justify-between p-2.5 rounded-lg bg-white/[0.03] border border-white/[0.05]"
                >
                  <div>
                    <div className="text-sm text-white/80">{r.title}</div>
                    <div className="text-xs text-white/30">{fmtDate(r.createdAt)}</div>
                  </div>
                  <StatusBadge status={r.status} />
                </div>
              ))}
              {releases.length > 6 && (
                <div className="text-center text-white/30 text-xs py-1">
                  +{releases.length - 6} more releases
                </div>
              )}
            </div>
          )}
        </section>

        {/* Team */}
        {teamMembers.length > 0 && (
          <section>
            <h3 className="text-xs font-semibold text-white/40 uppercase tracking-wider mb-3">
              Team ({teamMembers.length})
            </h3>
            <div className="space-y-2">
              {teamMembers.map((m) => (
                <div key={m.id} className="flex items-center justify-between text-sm p-2.5 rounded-lg bg-white/[0.03] border border-white/[0.05]">
                  <div>
                    <div className="text-white/80">{m.name}</div>
                    <div className="text-white/30 text-xs">{m.email}</div>
                  </div>
                  <span className="text-xs text-white/40">{m.role}</span>
                </div>
              ))}
            </div>
          </section>
        )}
      </div>

      {/* Actions */}
      <div className="px-6 py-4 border-t border-white/[0.06] space-y-2">
        <div className="text-xs text-white/30 mb-2">Account Actions</div>
        <div className="flex gap-2">
          <Button
            size="sm"
            variant="outline"
            className="flex-1 border-red-500/20 text-red-400 hover:bg-red-500/10 hover:border-red-500/40 text-xs"
            onClick={suspend}
          >
            <Ban className="w-3 h-3 mr-1.5" />
            Suspend
          </Button>
          <Button
            size="sm"
            variant="outline"
            className="flex-1 border-emerald-500/20 text-emerald-400 hover:bg-emerald-500/10 hover:border-emerald-500/40 text-xs"
            onClick={activate}
          >
            <CheckCircle className="w-3 h-3 mr-1.5" />
            Activate
          </Button>
        </div>
        <Button
          size="sm"
          variant="outline"
          className="w-full border-white/10 text-white/50 hover:text-white/80 text-xs"
          onClick={() => toast.info('Password reset sent (demo)')}
        >
          <RefreshCw className="w-3 h-3 mr-1.5" />
          Send Password Reset
        </Button>
      </div>
    </div>
  );
}

// ── Status badge ──────────────────────────────────────────────────────────────
function StatusBadge({ status }: { status: string }) {
  const map: Record<string, string> = {
    live: 'bg-emerald-500/15 text-emerald-400',
    submitted: 'bg-amber-500/15 text-amber-400',
    draft: 'bg-white/5 text-white/30',
    scheduled: 'bg-purple-500/15 text-purple-400',
    rejected: 'bg-red-500/15 text-red-400',
    needs_correction: 'bg-orange-500/15 text-orange-400',
    archived: 'bg-white/5 text-white/20',
  };
  return (
    <span className={`text-[10px] font-medium px-2 py-0.5 rounded-full ${map[status] ?? 'bg-white/5 text-white/30'}`}>
      {status.replace('_', ' ')}
    </span>
  );
}

// ── Main page ─────────────────────────────────────────────────────────────────
export default function AdminUsersPage() {
  const [search, setSearch] = useState('');
  const [plan, setPlan] = useState<string>('all');
  const [selectedId, setSelectedId] = useState<number | null>(null);

  const { data: users, isLoading } = useAdminUsers(search, plan);

  return (
    <div className="p-8">
      {/* Header */}
      <div className="mb-6">
        <h1 className="text-2xl font-bold text-white">Users</h1>
        <p className="text-white/40 text-sm mt-1">All registered artists on the platform</p>
      </div>

      {/* Filters */}
      <div className="flex items-center gap-3 mb-6">
        <div className="relative flex-1 max-w-sm">
          <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-white/30" />
          <input
            type="text"
            placeholder="Search artists…"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            className="w-full pl-9 pr-4 py-2 bg-white/[0.04] border border-white/[0.08] rounded-lg text-white text-sm placeholder:text-white/30 focus:outline-none focus:border-amber-500/50 focus:bg-white/[0.06]"
          />
        </div>

        {/* Plan filter */}
        <div className="flex gap-1 bg-white/[0.03] border border-white/[0.06] rounded-lg p-1">
          {PLAN_TABS.map((t) => (
            <button
              key={t}
              onClick={() => setPlan(t)}
              className={`px-3 py-1.5 rounded-md text-xs font-medium transition-all capitalize ${
                plan === t
                  ? 'bg-amber-500/20 text-amber-400'
                  : 'text-white/40 hover:text-white/70'
              }`}
            >
              {t}
            </button>
          ))}
        </div>
      </div>

      {/* Table */}
      <div className="rounded-xl border border-white/[0.06] overflow-hidden">
        <table className="w-full">
          <thead>
            <tr className="bg-white/[0.03] border-b border-white/[0.06]">
              <th className="text-left text-xs font-medium text-white/30 px-5 py-3">Artist</th>
              <th className="text-left text-xs font-medium text-white/30 px-4 py-3">Plan</th>
              <th className="text-left text-xs font-medium text-white/30 px-4 py-3">Releases</th>
              <th className="text-left text-xs font-medium text-white/30 px-4 py-3">Balance</th>
              <th className="text-left text-xs font-medium text-white/30 px-4 py-3">Joined</th>
              <th className="w-8" />
            </tr>
          </thead>
          <tbody>
            {isLoading &&
              Array.from({ length: 6 }).map((_, i) => (
                <tr key={i} className="border-b border-white/[0.04]">
                  <td className="px-5 py-3"><Skeleton className="h-5 w-32 bg-white/5 rounded" /></td>
                  <td className="px-4 py-3"><Skeleton className="h-5 w-16 bg-white/5 rounded" /></td>
                  <td className="px-4 py-3"><Skeleton className="h-5 w-8 bg-white/5 rounded" /></td>
                  <td className="px-4 py-3"><Skeleton className="h-5 w-20 bg-white/5 rounded" /></td>
                  <td className="px-4 py-3"><Skeleton className="h-5 w-24 bg-white/5 rounded" /></td>
                  <td />
                </tr>
              ))}
            {!isLoading && users?.length === 0 && (
              <tr>
                <td colSpan={6} className="text-center py-16 text-white/20 text-sm">
                  No users found
                </td>
              </tr>
            )}
            {!isLoading &&
              users?.map((user) => (
                <tr
                  key={user.id}
                  className="border-b border-white/[0.04] hover:bg-white/[0.03] cursor-pointer transition-colors"
                  onClick={() => setSelectedId(user.id)}
                >
                  <td className="px-5 py-3">
                    <div className="flex items-center gap-3">
                      <div className="w-7 h-7 rounded-full bg-purple-500/20 flex items-center justify-center flex-shrink-0">
                        <span className="text-purple-400 text-xs font-semibold">
                          {(user.artistName ?? '?')[0].toUpperCase()}
                        </span>
                      </div>
                      <div>
                        <div className="text-sm text-white/80 font-medium">{user.artistName}</div>
                        <div className="text-xs text-white/25">{user.clerkUserId}</div>
                      </div>
                    </div>
                  </td>
                  <td className="px-4 py-3">
                    <span className={`text-xs font-medium px-2 py-0.5 rounded-full border ${planBadge(user.planCode)}`}>
                      {user.planName ?? 'Free'}
                    </span>
                  </td>
                  <td className="px-4 py-3 text-sm text-white/60">{user.releaseCount}</td>
                  <td className="px-4 py-3 text-sm text-white/60">{fmt$(user.royaltyBalanceCents)}</td>
                  <td className="px-4 py-3 text-sm text-white/40">{fmtDate(user.createdAt)}</td>
                  <td className="px-3 py-3">
                    <ChevronRight className="w-4 h-4 text-white/20" />
                  </td>
                </tr>
              ))}
          </tbody>
        </table>
      </div>

      {/* User detail sheet */}
      <Sheet open={selectedId !== null} onOpenChange={(open) => !open && setSelectedId(null)}>
        <SheetContent className="w-[420px] sm:max-w-[420px] bg-[#0D0D1A] border-white/[0.08] p-0">
          {selectedId !== null && (
            <UserDetailPanel userId={selectedId} onClose={() => setSelectedId(null)} />
          )}
        </SheetContent>
      </Sheet>
    </div>
  );
}
