import { useState } from 'react';
import { motion } from 'framer-motion';
import { Plus, Music, MoreVertical, Trash2, Send, Edit, X, Check } from 'lucide-react';
import {
  useListSongbwoyReleases,
  useCreateSongbwoyRelease,
  useDeleteSongbwoyRelease,
  useSubmitSongbwoyRelease,
  getListSongbwoyReleasesQueryKey,
} from '@workspace/api-client-react';
import { useQueryClient } from '@tanstack/react-query';
import { Skeleton } from '@/components/ui/skeleton';
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogFooter } from '@/components/ui/dialog';
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu';
import { toast } from 'sonner';
import { cn } from '@/lib/utils';

const STATUS_TABS = ['All', 'Draft', 'Scheduled', 'Live', 'Archived'] as const;
type StatusTab = typeof STATUS_TABS[number];

const STATUS_COLORS: Record<string, string> = {
  draft: 'bg-gray-500/20 text-gray-400',
  scheduled: 'bg-amber-500/20 text-amber-400',
  live: 'bg-green-500/20 text-green-400',
  archived: 'bg-red-500/20 text-red-400',
};

const DSPS = [
  'Spotify', 'Apple Music', 'Tidal', 'Deezer',
  'YouTube Music', 'Amazon Music', 'Pandora', 'TikTok Music',
];

const GENRES = ['Pop', 'Hip-Hop', 'R&B', 'Rock', 'Electronic', 'Jazz', 'Classical', 'Country', 'Reggae', 'Afrobeats', 'Other'];
const MOODS = ['Happy', 'Sad', 'Energetic', 'Chill', 'Romantic', 'Dark', 'Motivational', 'Party'];
const LANGUAGES = ['English', 'Spanish', 'French', 'Portuguese', 'German', 'Japanese', 'Korean', 'Other'];

const STEPS = ['Track Details', 'Audio & Artwork', 'Metadata', 'Distribution'];

function emptyForm() {
  return {
    title: '', version: '', language: 'English', genre: 'Pop', mood: 'Happy',
    explicit: false, featuredArtists: '',
    audioUrl: '', artworkUrl: '',
    isrc: '', upc: '', writers: '', producers: '', publisher: '', copyright: '', composer: '', lyrics: '',
    dsps: [] as string[], releaseDate: '',
  };
}

export default function ReleasesPage() {
  const [activeTab, setActiveTab] = useState<StatusTab>('All');
  const [dialogOpen, setDialogOpen] = useState(false);
  const [step, setStep] = useState(0);
  const [form, setForm] = useState(emptyForm());

  const qc = useQueryClient();
  const status = activeTab === 'All' ? undefined : activeTab.toLowerCase();
  const { data, isLoading } = useListSongbwoyReleases(status ? { status: status as any } : undefined);
  const releases: any[] = Array.isArray(data) ? data : [];

  const createMut = useCreateSongbwoyRelease();
  const deleteMut = useDeleteSongbwoyRelease();
  const submitMut = useSubmitSongbwoyRelease();

  function invalidate() {
    qc.invalidateQueries({ queryKey: getListSongbwoyReleasesQueryKey() });
  }

  function openDialog() {
    setForm(emptyForm());
    setStep(0);
    setDialogOpen(true);
  }

  function toggleDsp(dsp: string) {
    setForm((f) => ({
      ...f,
      dsps: f.dsps.includes(dsp) ? f.dsps.filter((d) => d !== dsp) : [...f.dsps, dsp],
    }));
  }

  async function handleSubmit() {
    try {
      await createMut.mutateAsync({ data: {
        title: form.title,
        version: form.version || undefined,
        language: form.language,
        genre: form.genre,
        mood: form.mood,
        explicit: form.explicit,
        featuredArtists: form.featuredArtists || undefined,
        audioUrl: form.audioUrl || undefined,
        artworkUrl: form.artworkUrl || undefined,
        isrc: form.isrc || undefined,
        upc: form.upc || undefined,
        writers: form.writers || undefined,
        producers: form.producers || undefined,
        publisher: form.publisher || undefined,
        copyright: form.copyright || undefined,
        composer: form.composer || undefined,
        lyrics: form.lyrics || undefined,
        dsps: form.dsps,
        releaseDate: form.releaseDate || undefined,
      } } as any);
      toast.success('Release created!');
      setDialogOpen(false);
      invalidate();
    } catch {
      toast.error('Failed to create release');
    }
  }

  async function handleDelete(id: string) {
    try {
      await deleteMut.mutateAsync({ id: Number(id) } as any);
      toast.success('Release deleted');
      invalidate();
    } catch {
      toast.error('Failed to delete release');
    }
  }

  async function handleSubmitToDistribution(id: string) {
    try {
      await submitMut.mutateAsync({ id: Number(id) } as any);
      toast.success('Submitted to distribution!');
      invalidate();
    } catch {
      toast.error('Failed to submit release');
    }
  }

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-2xl font-bold text-white">Releases</h1>
          <p className="text-gray-400 text-sm mt-1">Manage and distribute your music.</p>
        </div>
        <button
          onClick={openDialog}
          className="flex items-center gap-2 bg-purple-600 hover:bg-purple-700 text-white px-4 py-2 rounded-lg text-sm font-medium transition-colors"
        >
          <Plus className="w-4 h-4" /> New Release
        </button>
      </div>

      {/* Tabs */}
      <div className="flex gap-1 bg-white/5 rounded-lg p-1 w-fit">
        {STATUS_TABS.map((tab) => (
          <button
            key={tab}
            onClick={() => setActiveTab(tab)}
            className={cn(
              'px-4 py-1.5 rounded-md text-sm font-medium transition-colors',
              activeTab === tab ? 'bg-purple-600 text-white' : 'text-gray-400 hover:text-white'
            )}
          >
            {tab}
          </button>
        ))}
      </div>

      {/* Grid */}
      {isLoading ? (
        <div className="grid grid-cols-2 md:grid-cols-3 lg:grid-cols-4 gap-4">
          {Array.from({ length: 8 }).map((_, i) => (
            <Skeleton key={i} className="h-56 rounded-xl bg-white/5" />
          ))}
        </div>
      ) : releases.length === 0 ? (
        <div className="flex flex-col items-center justify-center py-20 text-center">
          <Music className="w-12 h-12 text-gray-600 mb-3" />
          <p className="text-gray-400 text-sm">No releases found.</p>
          <button onClick={openDialog} className="mt-3 text-purple-400 text-sm hover:underline">
            Create your first release
          </button>
        </div>
      ) : (
        <div className="grid grid-cols-2 md:grid-cols-3 lg:grid-cols-4 gap-4">
          {releases.map((release: any, i: number) => {
            const statusKey = (release.status ?? 'draft').toLowerCase();
            return (
              <motion.div
                key={release.id}
                initial={{ opacity: 0, y: 16 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ delay: i * 0.04, duration: 0.35 }}
                className="bg-[#12121E] border border-white/10 hover:border-purple-500/40 rounded-xl overflow-hidden transition-colors group"
              >
                {/* Artwork */}
                <div className="relative">
                  {release.artworkUrl ? (
                    <img
                      src={release.artworkUrl}
                      alt={release.title}
                      className="w-full aspect-square object-cover"
                    />
                  ) : (
                    <div className="w-full aspect-square bg-gradient-to-br from-purple-900 to-indigo-900 flex items-center justify-center">
                      <Music className="w-10 h-10 text-white/30" />
                    </div>
                  )}
                  {/* 3-dot menu */}
                  <DropdownMenu>
                    <DropdownMenuTrigger asChild>
                      <button className="absolute top-2 right-2 p-1.5 bg-black/60 rounded-lg opacity-0 group-hover:opacity-100 transition-opacity">
                        <MoreVertical className="w-3.5 h-3.5 text-white" />
                      </button>
                    </DropdownMenuTrigger>
                    <DropdownMenuContent className="bg-[#12121E] border-white/10 text-white" align="end">
                      <DropdownMenuItem className="hover:bg-white/5 cursor-pointer gap-2">
                        <Edit className="w-3.5 h-3.5" /> Edit
                      </DropdownMenuItem>
                      <DropdownMenuItem
                        className="hover:bg-white/5 cursor-pointer gap-2"
                        onClick={() => handleSubmitToDistribution(release.id)}
                      >
                        <Send className="w-3.5 h-3.5" /> Submit to Distribution
                      </DropdownMenuItem>
                      <DropdownMenuItem
                        className="hover:bg-red-500/10 text-red-400 cursor-pointer gap-2"
                        onClick={() => handleDelete(release.id)}
                      >
                        <Trash2 className="w-3.5 h-3.5" /> Delete
                      </DropdownMenuItem>
                    </DropdownMenuContent>
                  </DropdownMenu>
                </div>

                <div className="p-3">
                  <p className="text-white text-sm font-medium truncate">{release.title}</p>
                  <div className="flex items-center gap-2 mt-2">
                    <span className={cn('text-xs px-2 py-0.5 rounded-full font-medium', STATUS_COLORS[statusKey] ?? STATUS_COLORS.draft)}>
                      {release.status ?? 'Draft'}
                    </span>
                  </div>
                  <p className="text-gray-600 text-xs mt-1">
                    on {release.dsps?.length ?? 0} platforms
                  </p>
                </div>
              </motion.div>
            );
          })}
        </div>
      )}

      {/* New Release Dialog */}
      <Dialog open={dialogOpen} onOpenChange={setDialogOpen}>
        <DialogContent className="bg-[#12121E] border-white/10 text-white max-w-xl max-h-[90vh] overflow-y-auto">
          <DialogHeader>
            <DialogTitle className="text-white">New Release</DialogTitle>
          </DialogHeader>

          {/* Step Indicator */}
          <div className="flex items-center gap-0 mb-6">
            {STEPS.map((s, i) => (
              <div key={s} className="flex items-center flex-1">
                <div
                  className={cn(
                    'w-7 h-7 rounded-full flex items-center justify-center text-xs font-bold border-2 transition-colors shrink-0',
                    i < step
                      ? 'bg-purple-600 border-purple-600 text-white'
                      : i === step
                      ? 'border-purple-500 text-purple-400'
                      : 'border-white/20 text-gray-600'
                  )}
                >
                  {i < step ? <Check className="w-3.5 h-3.5" /> : i + 1}
                </div>
                {i < STEPS.length - 1 && (
                  <div className={cn('flex-1 h-0.5 mx-1', i < step ? 'bg-purple-600' : 'bg-white/10')} />
                )}
              </div>
            ))}
          </div>
          <p className="text-xs text-gray-400 mb-4 -mt-4">{STEPS[step]}</p>

          {/* Step 1 */}
          {step === 0 && (
            <div className="space-y-4">
              <div>
                <label className="text-xs text-gray-400 mb-1 block">Title *</label>
                <input
                  value={form.title}
                  onChange={(e) => setForm((f) => ({ ...f, title: e.target.value }))}
                  className="w-full bg-white/5 border border-white/10 rounded-lg px-3 py-2 text-sm text-white focus:outline-none focus:border-purple-500"
                  placeholder="Track title"
                />
              </div>
              <div>
                <label className="text-xs text-gray-400 mb-1 block">Version</label>
                <input
                  value={form.version}
                  onChange={(e) => setForm((f) => ({ ...f, version: e.target.value }))}
                  className="w-full bg-white/5 border border-white/10 rounded-lg px-3 py-2 text-sm text-white focus:outline-none focus:border-purple-500"
                  placeholder="e.g. Remix, Acoustic"
                />
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="text-xs text-gray-400 mb-1 block">Language</label>
                  <select
                    value={form.language}
                    onChange={(e) => setForm((f) => ({ ...f, language: e.target.value }))}
                    className="w-full bg-white/5 border border-white/10 rounded-lg px-3 py-2 text-sm text-white focus:outline-none focus:border-purple-500"
                  >
                    {LANGUAGES.map((l) => <option key={l} value={l}>{l}</option>)}
                  </select>
                </div>
                <div>
                  <label className="text-xs text-gray-400 mb-1 block">Genre</label>
                  <select
                    value={form.genre}
                    onChange={(e) => setForm((f) => ({ ...f, genre: e.target.value }))}
                    className="w-full bg-white/5 border border-white/10 rounded-lg px-3 py-2 text-sm text-white focus:outline-none focus:border-purple-500"
                  >
                    {GENRES.map((g) => <option key={g} value={g}>{g}</option>)}
                  </select>
                </div>
              </div>
              <div>
                <label className="text-xs text-gray-400 mb-1 block">Mood</label>
                <select
                  value={form.mood}
                  onChange={(e) => setForm((f) => ({ ...f, mood: e.target.value }))}
                  className="w-full bg-white/5 border border-white/10 rounded-lg px-3 py-2 text-sm text-white focus:outline-none focus:border-purple-500"
                >
                  {MOODS.map((m) => <option key={m} value={m}>{m}</option>)}
                </select>
              </div>
              <div className="flex items-center gap-3">
                <input
                  type="checkbox"
                  id="explicit"
                  checked={form.explicit}
                  onChange={(e) => setForm((f) => ({ ...f, explicit: e.target.checked }))}
                  className="accent-purple-600"
                />
                <label htmlFor="explicit" className="text-sm text-gray-300">Explicit content</label>
              </div>
              <div>
                <label className="text-xs text-gray-400 mb-1 block">Featured Artists</label>
                <input
                  value={form.featuredArtists}
                  onChange={(e) => setForm((f) => ({ ...f, featuredArtists: e.target.value }))}
                  className="w-full bg-white/5 border border-white/10 rounded-lg px-3 py-2 text-sm text-white focus:outline-none focus:border-purple-500"
                  placeholder="Comma-separated artist names"
                />
              </div>
            </div>
          )}

          {/* Step 2 */}
          {step === 1 && (
            <div className="space-y-4">
              <div>
                <label className="text-xs text-gray-400 mb-1 block">Audio URL</label>
                <input
                  value={form.audioUrl}
                  onChange={(e) => setForm((f) => ({ ...f, audioUrl: e.target.value }))}
                  className="w-full bg-white/5 border border-white/10 rounded-lg px-3 py-2 text-sm text-white focus:outline-none focus:border-purple-500"
                  placeholder="https://..."
                />
              </div>
              <div>
                <label className="text-xs text-gray-400 mb-1 block">Artwork URL</label>
                <input
                  value={form.artworkUrl}
                  onChange={(e) => setForm((f) => ({ ...f, artworkUrl: e.target.value }))}
                  className="w-full bg-white/5 border border-white/10 rounded-lg px-3 py-2 text-sm text-white focus:outline-none focus:border-purple-500"
                  placeholder="https://..."
                />
              </div>
              {form.artworkUrl && (
                <div className="mt-2">
                  <p className="text-xs text-gray-400 mb-2">Artwork Preview</p>
                  <img
                    src={form.artworkUrl}
                    alt="Artwork preview"
                    className="w-32 h-32 rounded-lg object-cover border border-white/10"
                    onError={(e) => { (e.target as HTMLImageElement).style.display = 'none'; }}
                  />
                </div>
              )}
            </div>
          )}

          {/* Step 3 */}
          {step === 2 && (
            <div className="space-y-4">
              <div className="grid grid-cols-2 gap-3">
                {[
                  ['ISRC', 'isrc'], ['UPC', 'upc'],
                  ['Writers', 'writers'], ['Producers', 'producers'],
                  ['Publisher', 'publisher'], ['Copyright', 'copyright'],
                  ['Composer', 'composer'],
                ].map(([label, key]) => (
                  <div key={key}>
                    <label className="text-xs text-gray-400 mb-1 block">{label}</label>
                    <input
                      value={(form as any)[key]}
                      onChange={(e) => setForm((f) => ({ ...f, [key]: e.target.value }))}
                      className="w-full bg-white/5 border border-white/10 rounded-lg px-3 py-2 text-sm text-white focus:outline-none focus:border-purple-500"
                    />
                  </div>
                ))}
              </div>
              <div>
                <label className="text-xs text-gray-400 mb-1 block">Lyrics</label>
                <textarea
                  value={form.lyrics}
                  onChange={(e) => setForm((f) => ({ ...f, lyrics: e.target.value }))}
                  rows={5}
                  className="w-full bg-white/5 border border-white/10 rounded-lg px-3 py-2 text-sm text-white focus:outline-none focus:border-purple-500 resize-none"
                  placeholder="Paste your lyrics here..."
                />
              </div>
            </div>
          )}

          {/* Step 4 */}
          {step === 3 && (
            <div className="space-y-4">
              <div>
                <label className="text-xs text-gray-400 mb-2 block">Select Platforms</label>
                <div className="grid grid-cols-2 gap-2">
                  {DSPS.map((dsp) => {
                    const selected = form.dsps.includes(dsp);
                    return (
                      <button
                        key={dsp}
                        type="button"
                        onClick={() => toggleDsp(dsp)}
                        className={cn(
                          'flex items-center gap-2 px-3 py-2 rounded-lg text-sm border transition-colors text-left',
                          selected
                            ? 'bg-purple-600/20 border-purple-500 text-purple-300'
                            : 'bg-white/5 border-white/10 text-gray-400 hover:border-white/20'
                        )}
                      >
                        {selected && <Check className="w-3 h-3 text-purple-400 shrink-0" />}
                        {dsp}
                      </button>
                    );
                  })}
                </div>
              </div>
              <div>
                <label className="text-xs text-gray-400 mb-1 block">Release Date</label>
                <input
                  type="date"
                  value={form.releaseDate}
                  onChange={(e) => setForm((f) => ({ ...f, releaseDate: e.target.value }))}
                  className="w-full bg-white/5 border border-white/10 rounded-lg px-3 py-2 text-sm text-white focus:outline-none focus:border-purple-500"
                />
              </div>
            </div>
          )}

          <DialogFooter className="mt-6 flex gap-3">
            {step > 0 && (
              <button
                onClick={() => setStep((s) => s - 1)}
                className="flex-1 py-2 rounded-lg border border-white/10 text-gray-300 hover:bg-white/5 text-sm transition-colors"
              >
                Back
              </button>
            )}
            {step < STEPS.length - 1 ? (
              <button
                onClick={() => {
                  if (step === 0 && !form.title.trim()) {
                    toast.error('Title is required');
                    return;
                  }
                  setStep((s) => s + 1);
                }}
                className="flex-1 py-2 rounded-lg bg-purple-600 hover:bg-purple-700 text-white text-sm font-medium transition-colors"
              >
                Next
              </button>
            ) : (
              <button
                onClick={handleSubmit}
                disabled={createMut.isPending}
                className="flex-1 py-2 rounded-lg bg-purple-600 hover:bg-purple-700 text-white text-sm font-medium transition-colors disabled:opacity-50"
              >
                {createMut.isPending ? 'Creating...' : 'Create Release'}
              </button>
            )}
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}
