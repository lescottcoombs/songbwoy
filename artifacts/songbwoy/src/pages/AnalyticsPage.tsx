import { useState } from 'react';
import { motion } from 'framer-motion';
import {
  ComposedChart,
  Area,
  Line,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  ResponsiveContainer,
  BarChart,
  Bar,
  Cell,
} from 'recharts';
import { useGetSongbwoyStreams } from '@workspace/api-client-react';
import { Skeleton } from '@/components/ui/skeleton';
import { cn } from '@/lib/utils';

const PERIODS = ['7D', '30D', '90D', '12M'] as const;
type Period = typeof PERIODS[number];

function formatNum(n: number | undefined | null): string {
  if (n == null) return '0';
  if (n >= 1_000_000) return (n / 1_000_000).toFixed(1) + 'M';
  if (n >= 1_000) return (n / 1_000).toFixed(1) + 'K';
  return String(n);
}

const PURPLE_SHADES = [
  '#7C3AED', '#6D28D9', '#5B21B6', '#4C1D95', '#8B5CF6',
  '#9333EA', '#A855F7', '#C084FC',
];

export default function AnalyticsPage() {
  const [period, setPeriod] = useState<Period>('30D');

  const { data, isLoading } = useGetSongbwoyStreams({ params: { query: { period } } } as any);
  const analytics = data as any;

  const totalStreams = analytics?.totalStreams ?? 0;
  const streamHistory: any[] = analytics?.streamHistory ?? [];
  const platformBreakdown: any[] = analytics?.platformBreakdown ?? [];
  const countryBreakdown: any[] = analytics?.countryBreakdown ?? [];

  const maxPlatformStreams = Math.max(...platformBreakdown.map((p: any) => p.streams ?? 0), 1);

  return (
    <div className="space-y-6">
      <motion.div initial={{ opacity: 0, y: -10 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: 0.4 }}>
        <h1 className="text-2xl font-bold text-white">Analytics</h1>
        <p className="text-gray-400 text-sm mt-1">Deep dive into your streaming performance.</p>
      </motion.div>

      {/* Period Tabs */}
      <div className="flex gap-1 bg-white/5 rounded-lg p-1 w-fit">
        {PERIODS.map((p) => (
          <button
            key={p}
            onClick={() => setPeriod(p)}
            className={cn(
              'px-4 py-1.5 rounded-md text-sm font-medium transition-colors',
              period === p ? 'bg-purple-600 text-white' : 'text-gray-400 hover:text-white'
            )}
          >
            {p}
          </button>
        ))}
      </div>

      {/* Hero Stat */}
      <motion.div
        className="bg-[#12121E] rounded-xl border border-white/10 p-8 text-center"
        initial={{ opacity: 0, scale: 0.97 }}
        animate={{ opacity: 1, scale: 1 }}
        transition={{ duration: 0.4 }}
      >
        {isLoading ? (
          <Skeleton className="h-16 w-48 mx-auto bg-white/5 rounded-lg" />
        ) : (
          <>
            <div className="text-6xl font-black text-white tracking-tight">
              {formatNum(totalStreams)}
            </div>
            <div className="text-gray-400 mt-2 text-sm">
              Streams in the last {period}
            </div>
          </>
        )}
      </motion.div>

      {/* Composed Chart */}
      <motion.div
        className="bg-[#12121E] rounded-xl border border-white/10 p-5"
        initial={{ opacity: 0, y: 20 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ delay: 0.15, duration: 0.4 }}
      >
        <h2 className="text-base font-semibold text-white mb-4">Streams & Revenue</h2>
        {isLoading ? (
          <Skeleton className="h-64 w-full bg-white/5 rounded-lg" />
        ) : (
          <ResponsiveContainer width="100%" height={256}>
            <ComposedChart data={streamHistory} margin={{ top: 5, right: 20, bottom: 0, left: 0 }}>
              <defs>
                <linearGradient id="streamFill" x1="0" y1="0" x2="0" y2="1">
                  <stop offset="5%" stopColor="#7C3AED" stopOpacity={0.5} />
                  <stop offset="95%" stopColor="#7C3AED" stopOpacity={0} />
                </linearGradient>
              </defs>
              <CartesianGrid strokeDasharray="3 3" stroke="rgba(255,255,255,0.05)" />
              <XAxis dataKey="date" tick={{ fill: '#6B7280', fontSize: 11 }} axisLine={false} tickLine={false} />
              <YAxis yAxisId="left" tick={{ fill: '#6B7280', fontSize: 11 }} axisLine={false} tickLine={false} tickFormatter={formatNum} />
              <YAxis yAxisId="right" orientation="right" tick={{ fill: '#6B7280', fontSize: 11 }} axisLine={false} tickLine={false} tickFormatter={(v) => `$${formatNum(v)}`} />
              <Tooltip
                contentStyle={{ background: '#12121E', border: '1px solid rgba(255,255,255,0.1)', borderRadius: '8px', color: 'white' }}
              />
              <Area yAxisId="left" type="monotone" dataKey="streams" stroke="#6366F1" strokeWidth={2} fill="url(#streamFill)" name="Streams" />
              <Line yAxisId="right" type="monotone" dataKey="revenue" stroke="#F59E0B" strokeWidth={2} dot={false} name="Revenue ($)" />
            </ComposedChart>
          </ResponsiveContainer>
        )}
      </motion.div>

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        {/* Platform Breakdown */}
        <motion.div
          className="bg-[#12121E] rounded-xl border border-white/10 p-5"
          initial={{ opacity: 0, y: 20 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ delay: 0.25, duration: 0.4 }}
        >
          <h2 className="text-base font-semibold text-white mb-4">Platform Breakdown</h2>
          {isLoading ? (
            <Skeleton className="h-48 w-full bg-white/5 rounded-lg" />
          ) : platformBreakdown.length === 0 ? (
            <p className="text-gray-500 text-sm">No platform data available.</p>
          ) : (
            <ResponsiveContainer width="100%" height={220}>
              <BarChart
                data={platformBreakdown}
                layout="vertical"
                margin={{ top: 0, right: 20, bottom: 0, left: 60 }}
              >
                <CartesianGrid strokeDasharray="3 3" stroke="rgba(255,255,255,0.05)" horizontal={false} />
                <XAxis type="number" tick={{ fill: '#6B7280', fontSize: 11 }} axisLine={false} tickLine={false} tickFormatter={formatNum} />
                <YAxis type="category" dataKey="platform" tick={{ fill: '#9CA3AF', fontSize: 12 }} axisLine={false} tickLine={false} width={58} />
                <Tooltip
                  contentStyle={{ background: '#12121E', border: '1px solid rgba(255,255,255,0.1)', borderRadius: '8px', color: 'white' }}
                />
                <Bar dataKey="streams" radius={[0, 4, 4, 0]}>
                  {platformBreakdown.map((_: any, index: number) => (
                    <Cell key={index} fill={PURPLE_SHADES[index % PURPLE_SHADES.length]} />
                  ))}
                </Bar>
              </BarChart>
            </ResponsiveContainer>
          )}
        </motion.div>

        {/* Country Breakdown */}
        <motion.div
          className="bg-[#12121E] rounded-xl border border-white/10 p-5"
          initial={{ opacity: 0, y: 20 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ delay: 0.3, duration: 0.4 }}
        >
          <h2 className="text-base font-semibold text-white mb-4">Country Breakdown</h2>
          {isLoading ? (
            <Skeleton className="h-48 w-full bg-white/5 rounded-lg" />
          ) : countryBreakdown.length === 0 ? (
            <p className="text-gray-500 text-sm">No country data available.</p>
          ) : (
            <div className="space-y-3 overflow-y-auto max-h-56">
              {countryBreakdown.map((c: any, i: number) => {
                const pct = Math.round(((c.streams ?? 0) / (totalStreams || 1)) * 100);
                return (
                  <div key={c.country ?? i} className="flex items-center gap-3">
                    <span className="text-sm text-gray-300 w-28 shrink-0 truncate">{c.country}</span>
                    <div className="flex-1 h-1.5 bg-white/5 rounded-full overflow-hidden">
                      <div
                        className="h-full bg-gradient-to-r from-purple-600 to-indigo-600 rounded-full"
                        style={{ width: `${pct}%` }}
                      />
                    </div>
                    <span className="text-sm text-gray-400 w-16 text-right shrink-0">{formatNum(c.streams)}</span>
                    <span className="text-xs text-gray-600 w-12 text-right shrink-0">${formatNum(c.revenue)}</span>
                  </div>
                );
              })}
            </div>
          )}
        </motion.div>
      </div>
    </div>
  );
}
