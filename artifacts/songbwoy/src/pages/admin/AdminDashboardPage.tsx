import { useLocation } from 'wouter';
import {
  Users,
  Disc,
  CheckCircle2,
  Clock,
  DollarSign,
  Wallet,
  TrendingUp,
  AlertCircle,
} from 'lucide-react';
import {
  AreaChart,
  Area,
  BarChart,
  Bar,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  ResponsiveContainer,
  Cell,
} from 'recharts';
import { Skeleton } from '@/components/ui/skeleton';
import { useAdminStats } from '@/lib/adminFetch';

const STATUS_COLORS: Record<string, string> = {
  live: '#10B981',
  submitted: '#F59E0B',
  draft: '#6B7280',
  scheduled: '#8B5CF6',
  rejected: '#EF4444',
  needs_correction: '#F97316',
  archived: '#374151',
};

function StatCard({
  label,
  value,
  sub,
  icon: Icon,
  accent,
  onClick,
}: {
  label: string;
  value: string | number;
  sub?: string;
  icon: React.ElementType;
  accent: string;
  onClick?: () => void;
}) {
  return (
    <button
      onClick={onClick}
      className="group w-full text-left p-5 rounded-xl bg-white/[0.03] border border-white/[0.06] hover:border-white/[0.12] hover:bg-white/[0.05] transition-all"
    >
      <div className="flex items-start justify-between mb-4">
        <div className={`w-9 h-9 rounded-lg flex items-center justify-center ${accent}`}>
          <Icon className="w-4.5 h-4.5" />
        </div>
      </div>
      <div className="text-2xl font-bold text-white mb-0.5">{value}</div>
      <div className="text-xs text-white/40">{label}</div>
      {sub && <div className="text-xs text-white/25 mt-0.5">{sub}</div>}
    </button>
  );
}

function fmt$(cents: number) {
  return `$${(cents / 100).toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
}

function fmtMonth(ym: string) {
  const [y, m] = ym.split('-');
  return new Date(Number(y), Number(m) - 1, 1).toLocaleString('default', { month: 'short', year: '2-digit' });
}

export default function AdminDashboardPage() {
  const [, navigate] = useLocation();
  const { data: stats, isLoading } = useAdminStats();

  const statusChartData = stats
    ? Object.entries(stats.releasesByStatus).map(([status, count]) => ({
        status,
        count,
        color: STATUS_COLORS[status] ?? '#6B7280',
      }))
    : [];

  const revenueData = (stats?.revenueByMonth ?? []).map((r) => ({
    month: fmtMonth(r.yearMonth),
    revenue: +(r.totalCents / 100).toFixed(2),
  }));

  if (isLoading) {
    return (
      <div className="p-8 space-y-6">
        <Skeleton className="h-8 w-48 bg-white/5" />
        <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
          {Array.from({ length: 8 }).map((_, i) => (
            <Skeleton key={i} className="h-28 rounded-xl bg-white/5" />
          ))}
        </div>
      </div>
    );
  }

  const pendingReviewReleases = stats?.pendingReview ?? 0;

  return (
    <div className="p-8 space-y-8">
      {/* Header */}
      <div>
        <h1 className="text-2xl font-bold text-white">Platform Overview</h1>
        <p className="text-white/40 text-sm mt-1">Live metrics across the entire Songbwoy platform</p>
      </div>

      {/* KPI Cards */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        <StatCard
          label="Registered Artists"
          value={(stats?.totalArtists ?? 0).toLocaleString()}
          icon={Users}
          accent="bg-purple-500/15 text-purple-400"
          onClick={() => navigate('/admin/users')}
        />
        <StatCard
          label="Total Releases"
          value={(stats?.totalReleases ?? 0).toLocaleString()}
          icon={Disc}
          accent="bg-blue-500/15 text-blue-400"
          onClick={() => navigate('/admin/releases')}
        />
        <StatCard
          label="Live Releases"
          value={(stats?.liveReleases ?? 0).toLocaleString()}
          icon={CheckCircle2}
          accent="bg-emerald-500/15 text-emerald-400"
          onClick={() => navigate('/admin/releases?status=live')}
        />
        <StatCard
          label="Pending Review"
          value={pendingReviewReleases}
          sub={pendingReviewReleases > 0 ? 'Needs attention' : undefined}
          icon={Clock}
          accent={
            pendingReviewReleases > 0
              ? 'bg-amber-500/20 text-amber-400'
              : 'bg-white/5 text-white/40'
          }
          onClick={() => navigate('/admin/releases?status=submitted')}
        />
        <StatCard
          label="Platform Royalties"
          value={fmt$(stats?.totalRoyaltiesCents ?? 0)}
          icon={DollarSign}
          accent="bg-green-500/15 text-green-400"
          onClick={() => navigate('/admin/finance')}
        />
        <StatCard
          label="Pending Payouts"
          value={stats?.pendingPayouts ?? 0}
          icon={Wallet}
          accent={
            (stats?.pendingPayouts ?? 0) > 0
              ? 'bg-orange-500/20 text-orange-400'
              : 'bg-white/5 text-white/40'
          }
        />
        <StatCard
          label="Active Subscriptions"
          value={stats?.activeSubscriptions ?? 0}
          icon={TrendingUp}
          accent="bg-indigo-500/15 text-indigo-400"
          onClick={() => navigate('/admin/users')}
        />
        <StatCard
          label="Open Alerts"
          value={pendingReviewReleases}
          icon={AlertCircle}
          accent="bg-red-500/15 text-red-400"
        />
      </div>

      {/* Charts row */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        {/* Revenue trend */}
        <div className="p-5 rounded-xl bg-white/[0.03] border border-white/[0.06]">
          <h2 className="text-sm font-semibold text-white mb-1">Revenue by Month</h2>
          <p className="text-white/30 text-xs mb-5">Total royalties reported to the platform</p>
          {revenueData.length === 0 ? (
            <div className="h-48 flex items-center justify-center text-white/20 text-sm">
              No revenue data yet
            </div>
          ) : (
            <ResponsiveContainer width="100%" height={180}>
              <AreaChart data={revenueData} margin={{ top: 5, right: 5, left: 0, bottom: 0 }}>
                <defs>
                  <linearGradient id="rev-grad" x1="0" y1="0" x2="0" y2="1">
                    <stop offset="5%" stopColor="#F59E0B" stopOpacity={0.3} />
                    <stop offset="95%" stopColor="#F59E0B" stopOpacity={0} />
                  </linearGradient>
                </defs>
                <CartesianGrid strokeDasharray="3 3" stroke="rgba(255,255,255,0.04)" />
                <XAxis dataKey="month" tick={{ fontSize: 10, fill: 'rgba(255,255,255,0.3)' }} axisLine={false} tickLine={false} />
                <YAxis tick={{ fontSize: 10, fill: 'rgba(255,255,255,0.3)' }} axisLine={false} tickLine={false} tickFormatter={(v) => `$${v}`} />
                <Tooltip
                  contentStyle={{ background: '#12121E', border: '1px solid rgba(255,255,255,0.1)', borderRadius: 8, fontSize: 12 }}
                  labelStyle={{ color: 'rgba(255,255,255,0.7)' }}
                  itemStyle={{ color: '#F59E0B' }}
                  formatter={(v: number) => [`$${v.toFixed(2)}`, 'Revenue']}
                />
                <Area type="monotone" dataKey="revenue" stroke="#F59E0B" fill="url(#rev-grad)" strokeWidth={2} dot={false} />
              </AreaChart>
            </ResponsiveContainer>
          )}
        </div>

        {/* Releases by status */}
        <div className="p-5 rounded-xl bg-white/[0.03] border border-white/[0.06]">
          <h2 className="text-sm font-semibold text-white mb-1">Releases by Status</h2>
          <p className="text-white/30 text-xs mb-5">Breakdown across all release states</p>
          {statusChartData.length === 0 ? (
            <div className="h-48 flex items-center justify-center text-white/20 text-sm">
              No release data yet
            </div>
          ) : (
            <ResponsiveContainer width="100%" height={180}>
              <BarChart data={statusChartData} margin={{ top: 5, right: 5, left: -20, bottom: 0 }}>
                <CartesianGrid strokeDasharray="3 3" stroke="rgba(255,255,255,0.04)" />
                <XAxis dataKey="status" tick={{ fontSize: 10, fill: 'rgba(255,255,255,0.3)' }} axisLine={false} tickLine={false} />
                <YAxis tick={{ fontSize: 10, fill: 'rgba(255,255,255,0.3)' }} axisLine={false} tickLine={false} allowDecimals={false} />
                <Tooltip
                  contentStyle={{ background: '#12121E', border: '1px solid rgba(255,255,255,0.1)', borderRadius: 8, fontSize: 12 }}
                  labelStyle={{ color: 'rgba(255,255,255,0.7)' }}
                  cursor={{ fill: 'rgba(255,255,255,0.03)' }}
                />
                <Bar dataKey="count" radius={[4, 4, 0, 0]} maxBarSize={48}>
                  {statusChartData.map((entry, index) => (
                    <Cell key={index} fill={entry.color} fillOpacity={0.85} />
                  ))}
                </Bar>
              </BarChart>
            </ResponsiveContainer>
          )}
        </div>
      </div>

      {/* Action queues */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        {/* Releases needing review */}
        <div className="p-5 rounded-xl bg-white/[0.03] border border-white/[0.06]">
          <div className="flex items-center justify-between mb-4">
            <div>
              <h2 className="text-sm font-semibold text-white">Releases Awaiting Review</h2>
              <p className="text-white/30 text-xs mt-0.5">{pendingReviewReleases} items need attention</p>
            </div>
            <button
              onClick={() => navigate('/admin/releases?status=submitted')}
              className="text-amber-400 text-xs hover:text-amber-300 transition-colors font-medium"
            >
              View all →
            </button>
          </div>
          {pendingReviewReleases === 0 ? (
            <div className="py-8 text-center text-white/20 text-sm">
              <CheckCircle2 className="w-8 h-8 mx-auto mb-2 text-emerald-500/40" />
              All releases reviewed
            </div>
          ) : (
            <div className="text-white/50 text-sm py-4 text-center">
              {pendingReviewReleases} release{pendingReviewReleases !== 1 ? 's' : ''} waiting →{' '}
              <button onClick={() => navigate('/admin/releases?status=submitted')} className="text-amber-400 hover:underline">
                Review now
              </button>
            </div>
          )}
        </div>

        {/* Quick links */}
        <div className="p-5 rounded-xl bg-white/[0.03] border border-white/[0.06]">
          <h2 className="text-sm font-semibold text-white mb-4">Quick Actions</h2>
          <div className="space-y-2">
            {[
              { label: 'Review submitted releases', href: '/admin/releases?status=submitted', count: pendingReviewReleases, urgent: true },
              { label: 'View all artists', href: '/admin/artists', count: stats?.totalArtists ?? 0 },
              { label: 'Manage users', href: '/admin/users', count: stats?.totalArtists ?? 0 },
              { label: 'Releases needing correction', href: '/admin/releases?status=needs_correction', count: stats?.releasesByStatus?.['needs_correction'] ?? 0 },
            ].map((item) => (
              <button
                key={item.label}
                onClick={() => navigate(item.href)}
                className="w-full flex items-center justify-between p-3 rounded-lg bg-white/[0.03] hover:bg-white/[0.07] transition-colors group"
              >
                <span className={`text-sm ${item.urgent && item.count > 0 ? 'text-amber-300' : 'text-white/60 group-hover:text-white/80'}`}>
                  {item.label}
                </span>
                <span className={`text-xs font-medium px-2 py-0.5 rounded-full ${
                  item.urgent && item.count > 0
                    ? 'bg-amber-500/20 text-amber-400'
                    : 'bg-white/5 text-white/30'
                }`}>
                  {item.count}
                </span>
              </button>
            ))}
          </div>
        </div>
      </div>
    </div>
  );
}
