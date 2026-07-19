import { useState } from 'react';
import { Send, Search, Loader2, Package, AlertCircle } from 'lucide-react';
import { Sheet, SheetContent, SheetHeader, SheetTitle } from '@/components/ui/sheet';
import { Button } from '@/components/ui/button';
import { Skeleton } from '@/components/ui/skeleton';
import { toast } from 'sonner';
import { useAdminFugaQueue, useAdminReleaseDetail, useAdminUpdateFuga, type AdminFugaEntry } from '@/lib/adminFetch';

const FUGA_STATUS_TABS = [
  { id: 'all', label: 'All' },
  { id: 'pending', label: 'Pending' },
  { id: 'submitted', label: 'Submitted' },
  { id: 'processing', label: 'Processing' },
  { id: 'delivered', label: 'Delivered' },
  { id: 'failed', label: 'Failed' },
] as const;

const FUGA_STATUS_STYLE: Record<string, string> = {
  pending: 'bg-white/5 text-white/40',
  submitted: 'bg-blue-500/15 text-blue-400',
  processing: 'bg-amber-500/15 text-amber-400',
  delivered: 'bg-emerald-500/15 text-emerald-400',
  failed: 'bg-red-500/15 text-red-400',
};

function fmtDate(iso: string | null) {
  if (!iso) return '—';
  return new Date(iso).toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' });
}

function FugaDetailPanel({ release, onClose }: { release: AdminFugaEntry; onClose: () => void }) {
  const { data } = useAdminReleaseDetail(release.id);
  const update = useAdminUpdateFuga(release.id);

  const [fugaProductId, setFugaProductId] = useState(release.fugaProductId ?? '');
  const [fugaStatus, setFugaStatus] = useState(release.fugaStatus);
  const [assignedOperator, setAssignedOperator] = useState(release.assignedOperator ?? '');
  const [notes, setNotes] = useState('');

  async function save() {
    try {
      await update.mutateAsync({ fugaProductId, fugaStatus, assignedOperator, deliveryNotes: notes });
      toast.success('FUGA record updated');
      onClose();
    } catch {
      toast.error('Failed to update FUGA record');
    }
  }

  const splits = data?.splits ?? [];

  return (
    <div className="flex flex-col h-full">
      <SheetHeader className="px-6 pt-6 pb-4 border-b border-white/[0.06]">
        <div className="flex items-center gap-3">
          <div className="w-10 h-10 rounded-lg bg-blue-500/10 flex items-center justify-center flex-shrink-0">
            <Package className="w-5 h-5 text-blue-400" />
          </div>
          <div className="flex-1 min-w-0">
            <SheetTitle className="text-white text-base truncate">{release.title}</SheetTitle>
            <div className="text-white/40 text-xs mt-0.5">{release.artistName ?? '—'}</div>
          </div>
          <span className={`text-xs font-medium px-2 py-0.5 rounded-full ${FUGA_STATUS_STYLE[release.fugaStatus] ?? 'bg-white/5 text-white/30'}`}>
            {release.fugaStatus}
          </span>
        </div>
      </SheetHeader>

      <div className="flex-1 overflow-y-auto px-6 py-5 space-y-5">
        {/* Release summary */}
        <section>
          <h3 className="text-xs font-semibold text-white/40 uppercase tracking-wider mb-3">Release Info</h3>
          <div className="space-y-2">
            {[
              { label: 'Release Status', value: release.status },
              { label: 'UPC', value: release.upc ?? '—' },
              { label: 'ISRC', value: release.isrc ?? '—' },
              { label: 'Release Date', value: fmtDate(release.scheduledAt) },
              { label: 'Submission Date', value: fmtDate(release.submissionDate) },
            ].map(({ label, value }) => (
              <div key={label} className="flex justify-between text-sm">
                <span className="text-white/40">{label}</span>
                <span className="text-white/70">{value}</span>
              </div>
            ))}
          </div>
        </section>

        {/* FUGA fields */}
        <section>
          <h3 className="text-xs font-semibold text-white/40 uppercase tracking-wider mb-3">FUGA Details</h3>
          <div className="space-y-3">
            <div>
              <label className="text-xs text-white/40 mb-1 block">FUGA Product ID</label>
              <input
                type="text"
                value={fugaProductId}
                onChange={(e) => setFugaProductId(e.target.value)}
                placeholder="e.g. FUGA-12345678"
                className="w-full px-3 py-2 bg-white/[0.04] border border-white/[0.08] rounded-lg text-white/80 text-sm placeholder:text-white/20 focus:outline-none focus:border-blue-500/40"
              />
            </div>

            <div>
              <label className="text-xs text-white/40 mb-1 block">FUGA Status</label>
              <select
                value={fugaStatus}
                onChange={(e) => setFugaStatus(e.target.value)}
                className="w-full px-3 py-2 bg-white/[0.04] border border-white/[0.08] rounded-lg text-white/80 text-sm focus:outline-none focus:border-blue-500/40"
              >
                {['pending', 'submitted', 'processing', 'delivered', 'failed'].map((s) => (
                  <option key={s} value={s} className="bg-[#0D0D1A]">{s.charAt(0).toUpperCase() + s.slice(1)}</option>
                ))}
              </select>
            </div>

            <div>
              <label className="text-xs text-white/40 mb-1 block">Assigned Operator</label>
              <input
                type="text"
                value={assignedOperator}
                onChange={(e) => setAssignedOperator(e.target.value)}
                placeholder="Operator name"
                className="w-full px-3 py-2 bg-white/[0.04] border border-white/[0.08] rounded-lg text-white/80 text-sm placeholder:text-white/20 focus:outline-none focus:border-blue-500/40"
              />
            </div>

            <div>
              <label className="text-xs text-white/40 mb-1 block">Notes</label>
              <textarea
                value={notes}
                onChange={(e) => setNotes(e.target.value)}
                placeholder="Delivery notes or issues…"
                rows={3}
                className="w-full px-3 py-2 bg-white/[0.04] border border-white/[0.08] rounded-lg text-white/80 text-sm placeholder:text-white/20 focus:outline-none focus:border-blue-500/40 resize-none"
              />
            </div>
          </div>
        </section>

        {/* DSP delivery status placeholders */}
        <section>
          <h3 className="text-xs font-semibold text-white/40 uppercase tracking-wider mb-3">DSP Delivery Status</h3>
          <div className="space-y-1.5">
            {['Spotify', 'Apple Music', 'YouTube Music', 'Amazon Music', 'Tidal'].map((dsp) => (
              <div key={dsp} className="flex items-center justify-between px-3 py-2 rounded-lg bg-white/[0.03] border border-white/[0.04] text-sm">
                <span className="text-white/60">{dsp}</span>
                <span className={`text-xs px-2 py-0.5 rounded-full ${
                  fugaStatus === 'delivered' ? 'bg-emerald-500/15 text-emerald-400' :
                  fugaStatus === 'submitted' ? 'bg-blue-500/15 text-blue-400' :
                  'bg-white/5 text-white/30'
                }`}>
                  {fugaStatus === 'delivered' ? 'Live' : fugaStatus === 'submitted' ? 'Processing' : 'Pending'}
                </span>
              </div>
            ))}
          </div>
        </section>
      </div>

      <div className="px-6 py-4 border-t border-white/[0.06]">
        <Button
          className="w-full bg-blue-600 hover:bg-blue-500 text-white text-sm"
          onClick={save}
          disabled={update.isPending}
        >
          {update.isPending ? <Loader2 className="w-4 h-4 mr-2 animate-spin" /> : <Send className="w-4 h-4 mr-2" />}
          Save FUGA Record
        </Button>
      </div>
    </div>
  );
}

export default function AdminFugaPage() {
  const [activeTab, setActiveTab] = useState<string>('all');
  const [search, setSearch] = useState('');
  const [selectedRelease, setSelectedRelease] = useState<AdminFugaEntry | null>(null);

  const { data: queue, isLoading } = useAdminFugaQueue(activeTab);

  const filtered = search
    ? queue?.filter((r) => r.title.toLowerCase().includes(search.toLowerCase()) || (r.artistName ?? '').toLowerCase().includes(search.toLowerCase()))
    : queue;

  return (
    <div className="p-8">
      <div className="mb-6">
        <h1 className="text-2xl font-bold text-white">FUGA Delivery</h1>
        <p className="text-white/40 text-sm mt-1">Track and manage releases through FUGA to DSPs</p>
      </div>

      {/* Tabs */}
      <div className="flex items-center gap-1 bg-white/[0.03] border border-white/[0.06] rounded-lg p-1 w-fit mb-5">
        {FUGA_STATUS_TABS.map((tab) => (
          <button
            key={tab.id}
            onClick={() => setActiveTab(tab.id)}
            className={`px-3 py-1.5 rounded-md text-xs font-medium transition-all whitespace-nowrap ${
              activeTab === tab.id ? 'bg-blue-500/20 text-blue-400' : 'text-white/40 hover:text-white/70'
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
          className="w-full pl-9 pr-4 py-2 bg-white/[0.04] border border-white/[0.08] rounded-lg text-white text-sm placeholder:text-white/30 focus:outline-none focus:border-blue-500/50"
        />
      </div>

      {/* Table */}
      <div className="rounded-xl border border-white/[0.06] overflow-hidden">
        <table className="w-full">
          <thead>
            <tr className="bg-white/[0.03] border-b border-white/[0.06]">
              <th className="text-left text-xs font-medium text-white/30 px-5 py-3">Release</th>
              <th className="text-left text-xs font-medium text-white/30 px-4 py-3">Artist</th>
              <th className="text-left text-xs font-medium text-white/30 px-4 py-3">UPC</th>
              <th className="text-left text-xs font-medium text-white/30 px-4 py-3">FUGA ID</th>
              <th className="text-left text-xs font-medium text-white/30 px-4 py-3">Release Date</th>
              <th className="text-left text-xs font-medium text-white/30 px-4 py-3">FUGA Status</th>
            </tr>
          </thead>
          <tbody>
            {isLoading && Array.from({ length: 4 }).map((_, i) => (
              <tr key={i} className="border-b border-white/[0.04]">
                {Array.from({ length: 6 }).map((_, j) => (
                  <td key={j} className="px-5 py-3"><Skeleton className="h-5 w-24 bg-white/5 rounded" /></td>
                ))}
              </tr>
            ))}
            {!isLoading && filtered?.length === 0 && (
              <tr>
                <td colSpan={6} className="text-center py-16 text-white/20 text-sm">
                  <Package className="w-8 h-8 mx-auto mb-3 opacity-40" />
                  No releases in this queue
                </td>
              </tr>
            )}
            {!isLoading && filtered?.map((rel) => (
              <tr
                key={rel.id}
                className="border-b border-white/[0.04] hover:bg-white/[0.03] cursor-pointer transition-colors"
                onClick={() => setSelectedRelease(rel)}
              >
                <td className="px-5 py-3 text-sm text-white/80 font-medium">{rel.title}</td>
                <td className="px-4 py-3 text-sm text-white/50">{rel.artistName ?? '—'}</td>
                <td className="px-4 py-3 text-sm text-white/40 font-mono">{rel.upc ?? '—'}</td>
                <td className="px-4 py-3 text-sm text-white/40 font-mono">{rel.fugaProductId ?? '—'}</td>
                <td className="px-4 py-3 text-sm text-white/40">{fmtDate(rel.scheduledAt)}</td>
                <td className="px-4 py-3">
                  <span className={`text-xs font-medium px-2 py-0.5 rounded-full ${FUGA_STATUS_STYLE[rel.fugaStatus] ?? 'bg-white/5 text-white/30'}`}>
                    {rel.fugaStatus}
                  </span>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      <Sheet open={selectedRelease !== null} onOpenChange={(open) => !open && setSelectedRelease(null)}>
        <SheetContent className="w-[440px] sm:max-w-[440px] bg-[#0D0D1A] border-white/[0.08] p-0">
          {selectedRelease && (
            <FugaDetailPanel release={selectedRelease} onClose={() => setSelectedRelease(null)} />
          )}
        </SheetContent>
      </Sheet>
    </div>
  );
}
