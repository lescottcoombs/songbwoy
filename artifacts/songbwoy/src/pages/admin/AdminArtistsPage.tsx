import { useState } from 'react';
import { Search, Mic2, ExternalLink } from 'lucide-react';
import { Skeleton } from '@/components/ui/skeleton';
import { useAdminArtists } from '@/lib/adminFetch';

function planBadge(code: string | null) {
  if (code === 'elite') return 'bg-amber-500/15 text-amber-400';
  if (code === 'pro') return 'bg-purple-500/15 text-purple-400';
  return 'bg-white/5 text-white/30';
}

function fmt$(cents: number) {
  return `$${(cents / 100).toFixed(2)}`;
}

function fmtStreams(n: number) {
  if (n >= 1_000_000) return `${(n / 1_000_000).toFixed(1)}M`;
  if (n >= 1_000) return `${(n / 1_000).toFixed(1)}K`;
  return n.toLocaleString();
}

export default function AdminArtistsPage() {
  const [search, setSearch] = useState('');
  const { data: artists, isLoading } = useAdminArtists();

  const filtered = artists?.filter((a) =>
    !search || a.artistName.toLowerCase().includes(search.toLowerCase())
  ) ?? [];

  return (
    <div className="p-8">
      <div className="mb-6">
        <h1 className="text-2xl font-bold text-white">Artists</h1>
        <p className="text-white/40 text-sm mt-1">All artist profiles registered on the platform</p>
      </div>

      {/* Search */}
      <div className="relative max-w-sm mb-6">
        <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-white/30" />
        <input
          type="text"
          placeholder="Search artists…"
          value={search}
          onChange={(e) => setSearch(e.target.value)}
          className="w-full pl-9 pr-4 py-2 bg-white/[0.04] border border-white/[0.08] rounded-lg text-white text-sm placeholder:text-white/30 focus:outline-none focus:border-amber-500/50"
        />
      </div>

      {/* Grid */}
      {isLoading ? (
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
          {Array.from({ length: 6 }).map((_, i) => (
            <Skeleton key={i} className="h-44 rounded-xl bg-white/5" />
          ))}
        </div>
      ) : filtered.length === 0 ? (
        <div className="flex flex-col items-center justify-center py-24 text-white/20">
          <Mic2 className="w-10 h-10 mb-3 opacity-40" />
          <div className="text-sm">No artists found</div>
        </div>
      ) : (
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
          {filtered.map((artist) => (
            <div
              key={artist.id}
              className="p-5 rounded-xl bg-white/[0.03] border border-white/[0.06] hover:border-white/[0.12] hover:bg-white/[0.05] transition-all"
            >
              {/* Header */}
              <div className="flex items-center gap-3 mb-4">
                <div className="w-10 h-10 rounded-full bg-purple-500/20 flex items-center justify-center flex-shrink-0">
                  {artist.avatarUrl ? (
                    <img src={artist.avatarUrl} alt={artist.artistName} className="w-full h-full rounded-full object-cover" />
                  ) : (
                    <span className="text-purple-400 font-semibold">
                      {artist.artistName[0].toUpperCase()}
                    </span>
                  )}
                </div>
                <div className="flex-1 min-w-0">
                  <div className="text-sm font-semibold text-white/90 truncate">{artist.artistName}</div>
                  <span className={`text-[10px] font-medium px-1.5 py-0.5 rounded-full ${planBadge(artist.planCode)}`}>
                    {artist.planName ?? 'Free'}
                  </span>
                </div>
              </div>

              {/* Stats */}
              <div className="grid grid-cols-3 gap-3 mb-4">
                <div className="text-center">
                  <div className="text-base font-bold text-white">{artist.releaseCount}</div>
                  <div className="text-[10px] text-white/30">Releases</div>
                </div>
                <div className="text-center border-x border-white/[0.06]">
                  <div className="text-base font-bold text-white">{fmtStreams(artist.lifetimeStreams)}</div>
                  <div className="text-[10px] text-white/30">Streams</div>
                </div>
                <div className="text-center">
                  <div className="text-base font-bold text-white">{fmt$(artist.lifetimeRoyaltiesCents)}</div>
                  <div className="text-[10px] text-white/30">Royalties</div>
                </div>
              </div>

              {/* DSP links */}
              <div className="flex gap-2">
                {artist.spotifyUrl && (
                  <a
                    href={artist.spotifyUrl}
                    target="_blank"
                    rel="noreferrer"
                    className="flex items-center gap-1 text-[10px] text-white/30 hover:text-white/60 transition-colors"
                    onClick={(e) => e.stopPropagation()}
                  >
                    <ExternalLink className="w-3 h-3" />
                    Spotify
                  </a>
                )}
                {artist.appleUrl && (
                  <a
                    href={artist.appleUrl}
                    target="_blank"
                    rel="noreferrer"
                    className="flex items-center gap-1 text-[10px] text-white/30 hover:text-white/60 transition-colors"
                    onClick={(e) => e.stopPropagation()}
                  >
                    <ExternalLink className="w-3 h-3" />
                    Apple
                  </a>
                )}
                {artist.instagramUrl && (
                  <a
                    href={artist.instagramUrl}
                    target="_blank"
                    rel="noreferrer"
                    className="flex items-center gap-1 text-[10px] text-white/30 hover:text-white/60 transition-colors"
                    onClick={(e) => e.stopPropagation()}
                  >
                    <ExternalLink className="w-3 h-3" />
                    Instagram
                  </a>
                )}
                {!artist.spotifyUrl && !artist.appleUrl && !artist.instagramUrl && (
                  <span className="text-[10px] text-white/20">No DSP links</span>
                )}
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
