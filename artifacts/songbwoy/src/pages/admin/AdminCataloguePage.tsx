import { useState } from 'react';
import { Search, Library, Music2 } from 'lucide-react';
import { Skeleton } from '@/components/ui/skeleton';
import { useAdminCatalogue, type AdminCatalogueEntry } from '@/lib/adminFetch';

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
  return new Date(iso).toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' });
}

export default function AdminCataloguePage() {
  const [search, setSearch] = useState('');
  const [debouncedSearch, setDebouncedSearch] = useState('');

  // Simple debounce via state — fire query only when user pauses
  function handleSearch(val: string) {
    setSearch(val);
    clearTimeout((window as unknown as { _catTimeout?: number })._catTimeout);
    (window as unknown as { _catTimeout?: number })._catTimeout = window.setTimeout(() => setDebouncedSearch(val), 350);
  }

  const { data: entries, isLoading } = useAdminCatalogue(debouncedSearch);

  return (
    <div className="p-8">
      <div className="mb-6">
        <h1 className="text-2xl font-bold text-white">Catalogue</h1>
        <p className="text-white/40 text-sm mt-1">Search all releases by title, artist, ISRC, or UPC</p>
      </div>

      {/* Search */}
      <div className="relative max-w-lg mb-6">
        <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-white/30" />
        <input
          type="text"
          placeholder="Search by title, artist name, ISRC, UPC, or FUGA ID…"
          value={search}
          onChange={(e) => handleSearch(e.target.value)}
          className="w-full pl-9 pr-4 py-2.5 bg-white/[0.04] border border-white/[0.08] rounded-lg text-white text-sm placeholder:text-white/30 focus:outline-none focus:border-amber-500/50"
        />
      </div>

      {/* Empty state */}
      {!isLoading && !debouncedSearch && (
        <div className="flex flex-col items-center justify-center py-32 text-white/20">
          <Library className="w-12 h-12 mb-4 opacity-40" />
          <div className="text-sm">Type to search the master catalogue</div>
          <div className="text-xs mt-1 text-white/10">Search across title, artist, ISRC, UPC</div>
        </div>
      )}

      {/* Results */}
      {(debouncedSearch || isLoading) && (
        <div className="rounded-xl border border-white/[0.06] overflow-hidden">
          <table className="w-full">
            <thead>
              <tr className="bg-white/[0.03] border-b border-white/[0.06]">
                <th className="text-left text-xs font-medium text-white/30 px-5 py-3">Release</th>
                <th className="text-left text-xs font-medium text-white/30 px-4 py-3">Artist</th>
                <th className="text-left text-xs font-medium text-white/30 px-4 py-3">Genre</th>
                <th className="text-left text-xs font-medium text-white/30 px-4 py-3">ISRC</th>
                <th className="text-left text-xs font-medium text-white/30 px-4 py-3">UPC</th>
                <th className="text-left text-xs font-medium text-white/30 px-4 py-3">FUGA ID</th>
                <th className="text-left text-xs font-medium text-white/30 px-4 py-3">Status</th>
                <th className="text-left text-xs font-medium text-white/30 px-4 py-3">Date</th>
              </tr>
            </thead>
            <tbody>
              {isLoading && Array.from({ length: 5 }).map((_, i) => (
                <tr key={i} className="border-b border-white/[0.04]">
                  {Array.from({ length: 8 }).map((_, j) => (
                    <td key={j} className="px-4 py-3"><Skeleton className="h-4 w-24 bg-white/5 rounded" /></td>
                  ))}
                </tr>
              ))}
              {!isLoading && entries?.length === 0 && (
                <tr>
                  <td colSpan={8} className="text-center py-16 text-white/20 text-sm">
                    <Music2 className="w-8 h-8 mx-auto mb-3 opacity-40" />
                    No releases matched "{debouncedSearch}"
                  </td>
                </tr>
              )}
              {!isLoading && entries?.map((entry) => (
                <tr key={entry.id} className="border-b border-white/[0.04] hover:bg-white/[0.02] transition-colors">
                  <td className="px-5 py-3">
                    <div className="flex items-center gap-2.5">
                      <div className="w-7 h-7 rounded bg-white/5 flex items-center justify-center flex-shrink-0">
                        <Music2 className="w-3.5 h-3.5 text-white/20" />
                      </div>
                      <div>
                        <div className="text-sm text-white/80 font-medium">{entry.title}</div>
                        {entry.explicit && <span className="text-[10px] text-red-400/60">EXPLICIT</span>}
                      </div>
                    </div>
                  </td>
                  <td className="px-4 py-3 text-sm text-white/50">{entry.artistName ?? '—'}</td>
                  <td className="px-4 py-3 text-sm text-white/40">{entry.genre ?? '—'}</td>
                  <td className="px-4 py-3 text-xs text-white/40 font-mono">{entry.isrc ?? '—'}</td>
                  <td className="px-4 py-3 text-xs text-white/40 font-mono">{entry.upc ?? '—'}</td>
                  <td className="px-4 py-3 text-xs text-white/40 font-mono">{entry.fugaProductId ?? '—'}</td>
                  <td className="px-4 py-3">
                    <span className={`text-xs font-medium px-2 py-0.5 rounded-full ${STATUS_STYLE[entry.status] ?? 'bg-white/5 text-white/30'}`}>
                      {entry.status.replace('_', ' ')}
                    </span>
                  </td>
                  <td className="px-4 py-3 text-xs text-white/30">{fmtDate(entry.createdAt)}</td>
                </tr>
              ))}
            </tbody>
          </table>
          {!isLoading && entries && entries.length > 0 && (
            <div className="px-5 py-3 border-t border-white/[0.04] text-xs text-white/20">
              {entries.length} result{entries.length !== 1 ? 's' : ''}
            </div>
          )}
        </div>
      )}
    </div>
  );
}
