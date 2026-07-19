import { useState, useEffect } from 'react';
import { useLocation } from 'wouter';
import { Search, Music2, ChevronRight, CheckCircle, XCircle, AlertTriangle, Disc } from 'lucide-react';
import { Sheet, SheetContent, SheetHeader, SheetTitle } from '@/components/ui/sheet';
import { Button } from '@/components/ui/button';
import { Skeleton } from '@/components/ui/skeleton';
import { toast } from 'sonner';
import { useAdminReleases, useAdminReleaseDetail, adminFetch } from '@/lib/adminFetch';
import { useQueryClient } from '@tanstack/react-query';

const STATUS_TABS = [
  { id: 'all', label: 'All' },
  { id: 'submitted', label: 'Pending Review' },
  { id: 'live', label: 'Live' },
  { id: 'needs_correction', label: 'Needs Correction' },
  { id: 'rejected', label: 'Rejected' },
  { id: 'draft', label: 'Draft' },
  { id: 'scheduled', label: 'Scheduled' },
] as const;

const STATUS_STYLE: Record<string, string> = {
  live: 'bg-emerald-500/15 text-emerald-400',
  submitted: 'bg-amber-500/15 text-amber-400',
  draft: 'bg-white/5 text-white/30',
  scheduled: 'bg-purple-500/15 text-purple-400',
  rejected: 'bg-red-500/15 text-red-400',
  needs_correction: 'bg-orange-500/15 text-orange-400',
  archived: 'bg-white/5 text-white/20',
};

function fmtDate(iso: string | null) {
  if (!iso) return '—';
  return new Date(iso).toLocaleDateString('en-US', { year: 'numeric', month: 'short', day: 'numeric' });
}

// ── Release detail panel ──────────────────────────────────────────────────────
function ReleaseDetailPanel({ releaseId, onClose }: { releaseId: number; onClose: () => void }) {
  const { data, isLoading, refetch } = useAdminReleaseDetail(releaseId);
  const qc = useQueryClient();
  const [isrc, setIsrc] = useState('');
  const [upc, setUpc] = useState('');

  useEffect(() => {
    if (data) {
      setIsrc(data.release.isrc ?? '');
      setUpc(data.release.upc ?? '');
    }
  }, [data]);

  async function approve() {
    await adminFetch(`/songbwoy/admin/releases/${releaseId}/approve`, {
      method: 'POST',
      body: JSON.stringify({ isrc: isrc || undefined, upc: upc || undefined }),
    });
    toast.success('Release approved and set to live');
    qc.invalidateQueries({ queryKey: ['admin', 'releases'] });
    qc.invalidateQueries({ queryKey: ['admin', 'releases', releaseId] });
    refetch();
  }

  async function reject() {
    const reason = prompt('Reason for rejection? (will be sent to artist)');
    if (reason === null) return;
    await adminFetch(`/songbwoy/admin/releases/${releaseId}/reject`, {
      method: 'POST',
      body: JSON.stringify({ reason }),
    });
    toast.error('Release rejected');
    qc.invalidateQueries({ queryKey: ['admin', 'releases'] });
    qc.invalidateQueries({ queryKey: ['admin', 'releases', releaseId] });
    refetch();
  }

  async function requestCorrection() {
    const reason = prompt('What needs to be corrected?');
    if (reason === null) return;
    await adminFetch(`/songbwoy/admin/releases/${releaseId}/request-correction`, {
      method: 'POST',
      body: JSON.stringify({ reason }),
    });
    toast.warning('Correction requested');
    qc.invalidateQueries({ queryKey: ['admin', 'releases'] });
    qc.invalidateQueries({ queryKey: ['admin', 'releases', releaseId] });
    refetch();
  }

  if (isLoading) {
    return (
      <div className="p-6 space-y-4">
        {Array.from({ length: 8 }).map((_, i) => (
          <Skeleton key={i} className="h-8 bg-white/5 rounded-lg" />
        ))}
      </div>
    );
  }

  if (!data) return null;

  const { release, artist, splits } = data;
  const canAct = !['live', 'archived'].includes(release.status);

  return (
    <div className="flex flex-col h-full">
      <SheetHeader className="px-6 pt-6 pb-4 border-b border-white/[0.06]">
        <div className="flex items-center gap-3">
          <div className="w-10 h-10 rounded-lg bg-white/5 flex items-center justify-center flex-shrink-0">
            <Disc className="w-5 h-5 text-white/40" />
          </div>
          <div className="flex-1 min-w-0">
            <SheetTitle className="text-white text-base truncate">{release.title}</SheetTitle>
            <div className="text-white/40 text-xs mt-0.5">{artist?.artistName ?? '—'}</div>
          </div>
          <span className={`text-xs font-medium px-2 py-0.5 rounded-full flex-shrink-0 ${STATUS_STYLE[release.status] ?? 'bg-white/5 text-white/30'}`}>
            {release.status.replace('_', ' ')}
          </span>
        </div>
      </SheetHeader>

      <div className="flex-1 overflow-y-auto px-6 py-5 space-y-5">
        {/* Metadata */}
        <section>
          <h3 className="text-xs font-semibold text-white/40 uppercase tracking-wider mb-3">Metadata</h3>
          <div className="space-y-2">
            {[
              { label: 'Genre', value: release.genre },
              { label: 'Language', value: release.language },
              { label: 'Mood', value: release.mood },
              { label: 'Explicit', value: release.explicit ? 'Yes' : 'No' },
              { label: 'Submitted', value: fmtDate(release.createdAt) },
              { label: 'Scheduled', value: fmtDate(release.scheduledAt) },
            ].map(({ label, value }) => (
              <div key={label} className="flex justify-between text-sm">
                <span className="text-white/40">{label}</span>
                <span className="text-white/70">{value ?? '—'}</span>
              </div>
            ))}
          </div>
        </section>

        {/* Credits */}
        {(release.writers || release.producers || release.copyright) && (
          <section>
            <h3 className="text-xs font-semibold text-white/40 uppercase tracking-wider mb-3">Credits</h3>
            <div className="space-y-2">
              {[
                { label: 'Writers', value: release.writers },
                { label: 'Producers', value: release.producers },
                { label: 'Publisher', value: release.publisher },
                { label: 'Copyright', value: release.copyright },
              ].filter(({ value }) => value).map(({ label, value }) => (
                <div key={label} className="flex justify-between text-sm">
                  <span className="text-white/40">{label}</span>
                  <span className="text-white/70 text-right max-w-[200px] truncate">{value}</span>
                </div>
              ))}
            </div>
          </section>
        )}

        {/* DSPs */}
        {release.dsps && (
          <section>
            <h3 className="text-xs font-semibold text-white/40 uppercase tracking-wider mb-3">DSPs</h3>
            <div className="flex flex-wrap gap-1.5">
              {release.dsps.split(',').map((dsp) => (
                <span key={dsp.trim()} className="text-xs px-2 py-0.5 rounded-full bg-white/5 text-white/50 border border-white/10">
                  {dsp.trim()}
                </span>
              ))}
            </div>
          </section>
        )}

        {/* ISRC / UPC (editable for release admins) */}
        <section>
          <h3 className="text-xs font-semibold text-white/40 uppercase tracking-wider mb-3">
            Distribution IDs
          </h3>
          <div className="space-y-3">
            <div>
              <label className="text-xs text-white/40 mb-1 block">ISRC</label>
              <input
                type="text"
                value={isrc}
                onChange={(e) => setIsrc(e.target.value)}
                placeholder="e.g. USRC12345678"
                className="w-full px-3 py-2 bg-white/[0.04] border border-white/[0.08] rounded-lg text-white/80 text-sm placeholder:text-white/20 focus:outline-none focus:border-amber-500/40"
              />
            </div>
            <div>
              <label className="text-xs text-white/40 mb-1 block">UPC</label>
              <input
                type="text"
                value={upc}
                onChange={(e) => setUpc(e.target.value)}
                placeholder="e.g. 123456789012"
                className="w-full px-3 py-2 bg-white/[0.04] border border-white/[0.08] rounded-lg text-white/80 text-sm placeholder:text-white/20 focus:outline-none focus:border-amber-500/40"
              />
            </div>
          </div>
        </section>

        {/* Splits */}
        {splits.length > 0 && (
          <section>
            <h3 className="text-xs font-semibold text-white/40 uppercase tracking-wider mb-3">
              Revenue Splits ({splits.length})
            </h3>
            <div className="space-y-2">
              {splits.map((s) => (
                <div key={s.id} className="flex items-center justify-between p-2.5 rounded-lg bg-white/[0.03] border border-white/[0.05] text-sm">
                  <div>
                    <div className="text-white/70">{s.name}</div>
                    <div className="text-white/30 text-xs">{s.role}</div>
                  </div>
                  <span className="text-white/60 font-medium">{s.percentage}%</span>
                </div>
              ))}
            </div>
          </section>
        )}

        {/* Release Score */}
        {release.releaseScore !== null && release.releaseScore !== undefined && (
          <section>
            <h3 className="text-xs font-semibold text-white/40 uppercase tracking-wider mb-2">AI Release Score</h3>
            <div className="flex items-center gap-3">
              <div className="flex-1 h-2 bg-white/10 rounded-full overflow-hidden">
                <div
                  className="h-full bg-gradient-to-r from-amber-500 to-amber-400 rounded-full"
                  style={{ width: `${release.releaseScore}%` }}
                />
              </div>
              <span className="text-white/70 text-sm font-semibold">{release.releaseScore}/100</span>
            </div>
          </section>
        )}
      </div>

      {/* Action buttons */}
      {canAct && (
        <div className="px-6 py-4 border-t border-white/[0.06] space-y-2">
          <div className="text-xs text-white/30 mb-2">Release Decision</div>
          <Button
            className="w-full bg-emerald-500 hover:bg-emerald-400 text-white text-sm"
            onClick={approve}
          >
            <CheckCircle className="w-4 h-4 mr-2" />
            Approve &amp; Set Live
          </Button>
          <div className="grid grid-cols-2 gap-2">
            <Button
              variant="outline"
              size="sm"
              className="border-orange-500/20 text-orange-400 hover:bg-orange-500/10 text-xs"
              onClick={requestCorrection}
            >
              <AlertTriangle className="w-3 h-3 mr-1.5" />
              Request Correction
            </Button>
            <Button
              variant="outline"
              size="sm"
              className="border-red-500/20 text-red-400 hover:bg-red-500/10 text-xs"
              onClick={reject}
            >
              <XCircle className="w-3 h-3 mr-1.5" />
              Reject
            </Button>
          </div>
        </div>
      )}

      {!canAct && (
        <div className="px-6 py-3 border-t border-white/[0.06]">
          <div className="text-xs text-white/30 text-center">
            This release is {release.status} — no further action available
          </div>
        </div>
      )}
    </div>
  );
}

// ── Main page ─────────────────────────────────────────────────────────────────
export default function AdminReleasesPage() {
  const [location] = useLocation();
  const urlStatus = new URLSearchParams(location.split('?')[1] ?? '').get('status') ?? 'all';

  const [activeTab, setActiveTab] = useState(urlStatus);
  const [search, setSearch] = useState('');
  const [selectedId, setSelectedId] = useState<number | null>(null);

  const { data: releases, isLoading } = useAdminReleases(activeTab, search);

  return (
    <div className="p-8">
      <div className="mb-6">
        <h1 className="text-2xl font-bold text-white">Releases</h1>
        <p className="text-white/40 text-sm mt-1">Review, approve, and manage all music releases</p>
      </div>

      {/* Status tabs */}
      <div className="flex items-center gap-1 bg-white/[0.03] border border-white/[0.06] rounded-lg p-1 w-fit mb-5">
        {STATUS_TABS.map((tab) => (
          <button
            key={tab.id}
            onClick={() => setActiveTab(tab.id)}
            className={`px-3 py-1.5 rounded-md text-xs font-medium transition-all whitespace-nowrap ${
              activeTab === tab.id
                ? 'bg-amber-500/20 text-amber-400'
                : 'text-white/40 hover:text-white/70'
            }`}
          >
            {tab.label}
          </button>
        ))}
      </div>

      {/* Search */}
      <div className="relative max-w-sm mb-6">
        <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-white/30" />
        <input
          type="text"
          placeholder="Search releases…"
          value={search}
          onChange={(e) => setSearch(e.target.value)}
          className="w-full pl-9 pr-4 py-2 bg-white/[0.04] border border-white/[0.08] rounded-lg text-white text-sm placeholder:text-white/30 focus:outline-none focus:border-amber-500/50"
        />
      </div>

      {/* Table */}
      <div className="rounded-xl border border-white/[0.06] overflow-hidden">
        <table className="w-full">
          <thead>
            <tr className="bg-white/[0.03] border-b border-white/[0.06]">
              <th className="text-left text-xs font-medium text-white/30 px-5 py-3">Release</th>
              <th className="text-left text-xs font-medium text-white/30 px-4 py-3">Artist</th>
              <th className="text-left text-xs font-medium text-white/30 px-4 py-3">Genre</th>
              <th className="text-left text-xs font-medium text-white/30 px-4 py-3">Status</th>
              <th className="text-left text-xs font-medium text-white/30 px-4 py-3">Submitted</th>
              <th className="w-8" />
            </tr>
          </thead>
          <tbody>
            {isLoading &&
              Array.from({ length: 6 }).map((_, i) => (
                <tr key={i} className="border-b border-white/[0.04]">
                  <td className="px-5 py-3"><Skeleton className="h-5 w-40 bg-white/5 rounded" /></td>
                  <td className="px-4 py-3"><Skeleton className="h-5 w-28 bg-white/5 rounded" /></td>
                  <td className="px-4 py-3"><Skeleton className="h-5 w-20 bg-white/5 rounded" /></td>
                  <td className="px-4 py-3"><Skeleton className="h-5 w-20 bg-white/5 rounded" /></td>
                  <td className="px-4 py-3"><Skeleton className="h-5 w-24 bg-white/5 rounded" /></td>
                  <td />
                </tr>
              ))}
            {!isLoading && releases?.length === 0 && (
              <tr>
                <td colSpan={6} className="text-center py-16 text-white/20 text-sm">
                  <Music2 className="w-8 h-8 mx-auto mb-3 opacity-40" />
                  No releases found
                </td>
              </tr>
            )}
            {!isLoading &&
              releases?.map((rel) => (
                <tr
                  key={rel.id}
                  className="border-b border-white/[0.04] hover:bg-white/[0.03] cursor-pointer transition-colors"
                  onClick={() => setSelectedId(rel.id)}
                >
                  <td className="px-5 py-3">
                    <div className="flex items-center gap-3">
                      <div className="w-8 h-8 rounded-md bg-white/5 flex items-center justify-center flex-shrink-0">
                        <Music2 className="w-4 h-4 text-white/25" />
                      </div>
                      <div>
                        <div className="text-sm text-white/80 font-medium">{rel.title}</div>
                        {rel.explicit && <span className="text-[10px] text-red-400/70">EXPLICIT</span>}
                      </div>
                    </div>
                  </td>
                  <td className="px-4 py-3 text-sm text-white/60">{rel.artistName ?? '—'}</td>
                  <td className="px-4 py-3 text-sm text-white/40">{rel.genre ?? '—'}</td>
                  <td className="px-4 py-3">
                    <span className={`text-xs font-medium px-2 py-0.5 rounded-full ${STATUS_STYLE[rel.status] ?? 'bg-white/5 text-white/30'}`}>
                      {rel.status.replace('_', ' ')}
                    </span>
                  </td>
                  <td className="px-4 py-3 text-sm text-white/40">{fmtDate(rel.createdAt)}</td>
                  <td className="px-3 py-3">
                    <ChevronRight className="w-4 h-4 text-white/20" />
                  </td>
                </tr>
              ))}
          </tbody>
        </table>
      </div>

      {/* Release detail sheet */}
      <Sheet open={selectedId !== null} onOpenChange={(open) => !open && setSelectedId(null)}>
        <SheetContent className="w-[440px] sm:max-w-[440px] bg-[#0D0D1A] border-white/[0.08] p-0">
          {selectedId !== null && (
            <ReleaseDetailPanel releaseId={selectedId} onClose={() => setSelectedId(null)} />
          )}
        </SheetContent>
      </Sheet>
    </div>
  );
}
