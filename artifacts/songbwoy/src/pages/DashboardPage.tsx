import { motion } from 'framer-motion';
import {
  Activity,
  Users,
  DollarSign,
  Wallet,
  ListMusic,
  Disc3,
  TrendingUp,
  TrendingDown,
  Minus,
  Bell,
  Music,
} from 'lucide-react';
import {
  AreaChart,
  Area,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  ResponsiveContainer,
} from 'recharts';
import { useGetSongbwoyDashboard, useListSongbwoyNotifications } from '@workspace/api-client-react';
import { Skeleton } from '@/components/ui/skeleton';
import { cn } from '@/lib/utils';

const fadeUp = {
  hidden: { opacity: 0, y: 20 },
  visible: (i: number) => ({
    opacity: 1,
    y: 0,
    transition: { delay: i * 0.05, duration: 0.4, ease: [0.25, 0.1, 0.25, 1] as any },
  }),
} as any;

function StatCard({
  label,
  value,
  icon: Icon,
  change,
  index,
}: {
  label: string;
  value: string;
  icon: any;
  change?: number;
  index: number;
}) {
  const isUp = (change ?? 0) > 0;
  const isDown = (change ?? 0) < 0;

  return (
    <motion.div
      custom={index}
      variants={fadeUp}
      initial="hidden"
      animate="visible"
      className="bg-[#12121E] rounded-xl border border-white/10 hover:border-purple-500/40 transition-colors p-5"
    >
      <div className="flex items-start justify-between mb-3">
        <div className="p-2 bg-purple-600/15 rounded-lg">
          <Icon className="w-5 h-5 text-purple-400" />
        </div>
        {change !== undefined && (
          <span
            className={cn(
              'text-xs font-semibold px-2 py-0.5 rounded-full',
              isUp && 'bg-green-500/15 text-green-400',
              isDown && 'bg-red-500/15 text-red-400',
              !isUp && !isDown && 'bg-gray-500/15 text-gray-400'
            )}
          >
            {isUp ? '+' : ''}{change?.toFixed(1)}%
          </span>
        )}
      </div>
      <div className="text-2xl font-bold text-white mb-1">{value}</div>
      <div className="text-sm text-gray-400">{label}</div>
    </motion.div>
  );
}

function formatNum(n: number | undefined | null): string {
  if (n == null) return '0';
  if (n >= 1_000_000) return (n / 1_000_000).toFixed(1) + 'M';
  if (n >= 1_000) return (n / 1_000).toFixed(1) + 'K';
  return String(n);
}

export default function DashboardPage() {
  const { data, isLoading } = useGetSongbwoyDashboard();
  const { data: notifData } = useListSongbwoyNotifications();

  const dashboard = data as any;
  const notifications: any[] = Array.isArray(notifData) ? notifData : [];

  const stats = [
    {
      label: 'Total Streams',
      value: formatNum(dashboard?.totalStreams),
      icon: Activity,
      change: dashboard?.streamsChange,
    },
    {
      label: 'Monthly Listeners',
      value: formatNum(dashboard?.monthlyListeners),
      icon: Users,
      change: dashboard?.listenersChange,
    },
    {
      label: 'Est. Royalties',
      value: `$${formatNum(dashboard?.estimatedRoyalties)}`,
      icon: DollarSign,
      change: dashboard?.royaltiesChange,
    },
    {
      label: 'Available Balance',
      value: `$${formatNum(dashboard?.availableBalance)}`,
      icon: Wallet,
      change: undefined,
    },
    {
      label: 'Playlist Adds',
      value: formatNum(dashboard?.playlistAdds),
      icon: ListMusic,
      change: dashboard?.playlistChange,
    },
    {
      label: 'Active Releases',
      value: formatNum(dashboard?.activeReleases),
      icon: Disc3,
      change: undefined,
    },
  ];

  const streamData: any[] = dashboard?.streamHistory ?? [];
  const topTracks: any[] = dashboard?.topTracks ?? [];

  return (
    <div className="space-y-8">
      {/* Header */}
      <motion.div
        initial={{ opacity: 0, y: -10 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.4 }}
      >
        <h1 className="text-2xl font-bold text-white">Dashboard</h1>
        <p className="text-gray-400 text-sm mt-1">Welcome back — here's how your music is performing.</p>
      </motion.div>

      {/* Stat Cards */}
      {isLoading ? (
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
          {Array.from({ length: 6 }).map((_, i) => (
            <Skeleton key={i} className="h-32 rounded-xl bg-white/5" />
          ))}
        </div>
      ) : (
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
          {stats.map((s, i) => (
            <StatCard key={s.label} {...s} index={i} />
          ))}
        </div>
      )}

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        {/* Streams Chart */}
        <motion.div
          className="lg:col-span-2 bg-[#12121E] rounded-xl border border-white/10 p-5"
          initial={{ opacity: 0, y: 20 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ delay: 0.3, duration: 0.4 }}
        >
          <h2 className="text-base font-semibold text-white mb-4">Streams — Last 30 Days</h2>
          {isLoading ? (
            <Skeleton className="h-64 w-full bg-white/5 rounded-lg" />
          ) : (
            <ResponsiveContainer width="100%" height={240}>
              <AreaChart data={streamData} margin={{ top: 5, right: 10, bottom: 0, left: 0 }}>
                <defs>
                  <linearGradient id="streamGrad" x1="0" y1="0" x2="0" y2="1">
                    <stop offset="5%" stopColor="#7C3AED" stopOpacity={0.4} />
                    <stop offset="95%" stopColor="#7C3AED" stopOpacity={0} />
                  </linearGradient>
                </defs>
                <CartesianGrid strokeDasharray="3 3" stroke="rgba(255,255,255,0.05)" />
                <XAxis
                  dataKey="date"
                  tick={{ fill: '#6B7280', fontSize: 11 }}
                  axisLine={false}
                  tickLine={false}
                />
                <YAxis
                  tick={{ fill: '#6B7280', fontSize: 11 }}
                  axisLine={false}
                  tickLine={false}
                  tickFormatter={(v) => formatNum(v)}
                />
                <Tooltip
                  contentStyle={{
                    background: '#12121E',
                    border: '1px solid rgba(255,255,255,0.1)',
                    borderRadius: '8px',
                    color: 'white',
                  }}
                />
                <Area
                  type="monotone"
                  dataKey="streams"
                  stroke="#6366F1"
                  strokeWidth={2}
                  fill="url(#streamGrad)"
                />
              </AreaChart>
            </ResponsiveContainer>
          )}
        </motion.div>

        {/* Notifications */}
        <motion.div
          className="bg-[#12121E] rounded-xl border border-white/10 p-5 overflow-hidden"
          initial={{ opacity: 0, y: 20 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ delay: 0.35, duration: 0.4 }}
        >
          <h2 className="text-base font-semibold text-white mb-4 flex items-center gap-2">
            <Bell className="w-4 h-4 text-purple-400" />
            Notifications
          </h2>
          <div className="space-y-3 overflow-y-auto max-h-56">
            {notifications.length === 0 && (
              <p className="text-gray-500 text-sm">No notifications yet.</p>
            )}
            {notifications.map((n: any) => (
              <div
                key={n.id}
                className={cn(
                  'flex items-start gap-3 p-3 rounded-lg',
                  n.isRead ? 'bg-white/3' : 'bg-purple-600/10'
                )}
              >
                <Bell className={cn('w-4 h-4 mt-0.5 shrink-0', n.isRead ? 'text-gray-500' : 'text-purple-400')} />
                <div>
                  <p className={cn('text-sm', n.isRead ? 'text-gray-400' : 'text-white')}>{n.message}</p>
                  <p className="text-xs text-gray-600 mt-0.5">
                    {n.createdAt ? new Date(n.createdAt).toLocaleDateString() : ''}
                  </p>
                </div>
              </div>
            ))}
          </div>
        </motion.div>
      </div>

      {/* Top Tracks */}
      <motion.div
        className="bg-[#12121E] rounded-xl border border-white/10 p-5"
        initial={{ opacity: 0, y: 20 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ delay: 0.4, duration: 0.4 }}
      >
        <h2 className="text-base font-semibold text-white mb-4">Top Tracks</h2>
        {isLoading ? (
          <div className="space-y-3">
            {Array.from({ length: 5 }).map((_, i) => (
              <Skeleton key={i} className="h-12 w-full bg-white/5 rounded-lg" />
            ))}
          </div>
        ) : topTracks.length === 0 ? (
          <p className="text-gray-500 text-sm">No track data available.</p>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full">
              <thead>
                <tr className="text-xs text-gray-500 uppercase tracking-wider border-b border-white/5">
                  <th className="pb-3 text-left w-8">#</th>
                  <th className="pb-3 text-left">Track</th>
                  <th className="pb-3 text-right">Streams</th>
                  <th className="pb-3 text-right">Revenue</th>
                  <th className="pb-3 text-right">Trend</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-white/5">
                {topTracks.map((track: any, i: number) => {
                  const trend = track.trend ?? 0;
                  return (
                    <tr key={track.id ?? i} className="hover:bg-white/3 transition-colors">
                      <td className="py-3 text-gray-500 text-sm">{i + 1}</td>
                      <td className="py-3">
                        <div className="flex items-center gap-3">
                          {track.artworkUrl ? (
                            <img
                              src={track.artworkUrl}
                              alt={track.title}
                              className="w-10 h-10 rounded-md object-cover"
                            />
                          ) : (
                            <div className="w-10 h-10 rounded-md bg-gradient-to-br from-purple-700 to-indigo-700 flex items-center justify-center">
                              <Music className="w-4 h-4 text-white/60" />
                            </div>
                          )}
                          <div>
                            <p className="text-white text-sm font-medium">{track.title ?? 'Unknown'}</p>
                            <p className="text-gray-500 text-xs">{track.artist ?? ''}</p>
                          </div>
                        </div>
                      </td>
                      <td className="py-3 text-right text-sm text-gray-300">
                        <div className="flex items-center justify-end gap-1">
                          <Music className="w-3 h-3 text-purple-400" />
                          {formatNum(track.streams)}
                        </div>
                      </td>
                      <td className="py-3 text-right text-sm text-gray-300">
                        ${formatNum(track.revenue)}
                      </td>
                      <td className="py-3 text-right">
                        {trend > 0 ? (
                          <TrendingUp className="w-4 h-4 text-green-400 inline" />
                        ) : trend < 0 ? (
                          <TrendingDown className="w-4 h-4 text-red-400 inline" />
                        ) : (
                          <Minus className="w-4 h-4 text-gray-500 inline" />
                        )}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </motion.div>
    </div>
  );
}
