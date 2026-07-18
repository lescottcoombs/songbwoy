import { useState } from 'react';
import { motion } from 'framer-motion';
import { DollarSign, Wallet, TrendingUp, Calendar } from 'lucide-react';
import {
  PieChart,
  Pie,
  Cell,
  Tooltip,
  ResponsiveContainer,
  Legend,
} from 'recharts';
import {
  useGetSongbwoyRoyalties,
  useListSongbwoyPayouts,
  useRequestSongbwoyWithdrawal,
  getGetSongbwoyRoyaltiesQueryKey,
  getListSongbwoyPayoutsQueryKey,
} from '@workspace/api-client-react';
import { useQueryClient } from '@tanstack/react-query';
import { Skeleton } from '@/components/ui/skeleton';
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogFooter } from '@/components/ui/dialog';
import { toast } from 'sonner';
import { cn } from '@/lib/utils';

const PURPLE_SHADES = ['#7C3AED', '#6D28D9', '#A855F7', '#C084FC', '#8B5CF6', '#5B21B6'];

const STATUS_COLORS: Record<string, string> = {
  paid: 'bg-green-500/20 text-green-400',
  pending: 'bg-amber-500/20 text-amber-400',
  processing: 'bg-blue-500/20 text-blue-400',
  failed: 'bg-red-500/20 text-red-400',
};

function formatMoney(n: number | undefined | null) {
  if (n == null) return '$0.00';
  return '$' + Number(n).toFixed(2).replace(/\B(?=(\d{3})+(?!\d))/g, ',');
}

export default function RoyaltiesPage() {
  const [withdrawOpen, setWithdrawOpen] = useState(false);
  const [amount, setAmount] = useState('');
  const [method, setMethod] = useState('Bank Transfer');

  const qc = useQueryClient();
  const { data: royaltiesData, isLoading: royaltiesLoading } = useGetSongbwoyRoyalties();
  const { data: payoutsData, isLoading: payoutsLoading } = useListSongbwoyPayouts();
  const withdrawMut = useRequestSongbwoyWithdrawal();

  const royalties = royaltiesData as any;
  const payouts: any[] = (payoutsData as any)?.payouts ?? [];
  const platformBreakdown: any[] = royalties?.platformBreakdown ?? [];

  const summaryCards = [
    { label: 'Current Month', value: formatMoney(royalties?.currentMonth), icon: Calendar, color: 'text-purple-400' },
    { label: 'Previous Month', value: formatMoney(royalties?.previousMonth), icon: TrendingUp, color: 'text-blue-400' },
    { label: 'Lifetime Earnings', value: formatMoney(royalties?.lifetime), icon: DollarSign, color: 'text-green-400' },
    { label: 'Withdrawable', value: formatMoney(royalties?.withdrawable), icon: Wallet, color: 'text-amber-400' },
  ];

  async function handleWithdraw() {
    const amt = parseFloat(amount);
    if (!amt || amt <= 0) {
      toast.error('Enter a valid amount');
      return;
    }
    try {
      await withdrawMut.mutateAsync({ data: { amount: amt, method } } as any);
      toast.success('Withdrawal requested!');
      setWithdrawOpen(false);
      setAmount('');
      qc.invalidateQueries({ queryKey: getGetSongbwoyRoyaltiesQueryKey() });
      qc.invalidateQueries({ queryKey: getListSongbwoyPayoutsQueryKey() });
    } catch {
      toast.error('Failed to request withdrawal');
    }
  }

  return (
    <div className="space-y-6">
      <motion.div initial={{ opacity: 0, y: -10 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: 0.4 }}>
        <div className="flex items-center justify-between">
          <div>
            <h1 className="text-2xl font-bold text-white">Royalties</h1>
            <p className="text-gray-400 text-sm mt-1">Track your earnings and manage payouts.</p>
          </div>
          <button
            onClick={() => setWithdrawOpen(true)}
            className="flex items-center gap-2 bg-purple-600 hover:bg-purple-700 text-white px-4 py-2 rounded-lg text-sm font-medium transition-colors"
          >
            <Wallet className="w-4 h-4" /> Withdraw Earnings
          </button>
        </div>
      </motion.div>

      {/* Summary Cards */}
      {royaltiesLoading ? (
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
          {Array.from({ length: 4 }).map((_, i) => (
            <Skeleton key={i} className="h-28 rounded-xl bg-white/5" />
          ))}
        </div>
      ) : (
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
          {summaryCards.map((card, i) => {
            const Icon = card.icon;
            return (
              <motion.div
                key={card.label}
                initial={{ opacity: 0, y: 16 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ delay: i * 0.05, duration: 0.35 }}
                className="bg-[#12121E] rounded-xl border border-white/10 hover:border-purple-500/40 transition-colors p-5"
              >
                <div className="flex items-center gap-2 mb-3">
                  <Icon className={cn('w-4 h-4', card.color)} />
                  <span className="text-gray-400 text-sm">{card.label}</span>
                </div>
                <div className="text-2xl font-bold text-white">{card.value}</div>
              </motion.div>
            );
          })}
        </div>
      )}

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        {/* Pie Chart */}
        <motion.div
          className="bg-[#12121E] rounded-xl border border-white/10 p-5"
          initial={{ opacity: 0, y: 20 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ delay: 0.25, duration: 0.4 }}
        >
          <h2 className="text-base font-semibold text-white mb-4">Revenue by Platform</h2>
          {royaltiesLoading ? (
            <Skeleton className="h-48 w-full bg-white/5 rounded-lg" />
          ) : platformBreakdown.length === 0 ? (
            <p className="text-gray-500 text-sm">No data available.</p>
          ) : (
            <ResponsiveContainer width="100%" height={220}>
              <PieChart>
                <Pie
                  data={platformBreakdown}
                  dataKey="revenue"
                  nameKey="platform"
                  cx="50%"
                  cy="50%"
                  outerRadius={80}
                  innerRadius={40}
                >
                  {platformBreakdown.map((_: any, index: number) => (
                    <Cell key={index} fill={PURPLE_SHADES[index % PURPLE_SHADES.length]} />
                  ))}
                </Pie>
                <Tooltip
                  contentStyle={{ background: '#12121E', border: '1px solid rgba(255,255,255,0.1)', borderRadius: '8px', color: 'white' }}
                  formatter={(value: any) => [`$${Number(value).toFixed(2)}`, 'Revenue']}
                />
                <Legend
                  formatter={(value) => <span style={{ color: '#9CA3AF', fontSize: 12 }}>{value}</span>}
                />
              </PieChart>
            </ResponsiveContainer>
          )}
        </motion.div>

        {/* Payout History */}
        <motion.div
          className="bg-[#12121E] rounded-xl border border-white/10 p-5"
          initial={{ opacity: 0, y: 20 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ delay: 0.3, duration: 0.4 }}
        >
          <h2 className="text-base font-semibold text-white mb-4">Payout History</h2>
          {payoutsLoading ? (
            <div className="space-y-3">
              {Array.from({ length: 5 }).map((_, i) => (
                <Skeleton key={i} className="h-10 w-full bg-white/5 rounded-lg" />
              ))}
            </div>
          ) : payouts.length === 0 ? (
            <p className="text-gray-500 text-sm">No payouts yet.</p>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full">
                <thead>
                  <tr className="text-xs text-gray-500 uppercase tracking-wider border-b border-white/5">
                    <th className="pb-3 text-left">Date</th>
                    <th className="pb-3 text-right">Amount</th>
                    <th className="pb-3 text-center">Method</th>
                    <th className="pb-3 text-right">Status</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-white/5">
                  {payouts.map((p: any, i: number) => {
                    const statusKey = (p.status ?? 'pending').toLowerCase();
                    return (
                      <tr key={p.id ?? i} className="hover:bg-white/3 transition-colors">
                        <td className="py-3 text-sm text-gray-300">
                          {p.date ? new Date(p.date).toLocaleDateString() : '-'}
                        </td>
                        <td className="py-3 text-sm text-white text-right font-medium">
                          {formatMoney(p.amount)}
                        </td>
                        <td className="py-3 text-sm text-gray-400 text-center">{p.method ?? '-'}</td>
                        <td className="py-3 text-right">
                          <span className={cn('text-xs px-2 py-0.5 rounded-full font-medium', STATUS_COLORS[statusKey] ?? STATUS_COLORS.pending)}>
                            <span className="inline-block w-1.5 h-1.5 rounded-full mr-1 bg-current" />
                            {p.status ?? 'Pending'}
                          </span>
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

      {/* Withdraw Dialog */}
      <Dialog open={withdrawOpen} onOpenChange={setWithdrawOpen}>
        <DialogContent className="bg-[#12121E] border-white/10 text-white max-w-sm">
          <DialogHeader>
            <DialogTitle className="text-white">Withdraw Earnings</DialogTitle>
          </DialogHeader>
          <div className="space-y-4 mt-2">
            <div>
              <label className="text-xs text-gray-400 mb-1 block">Amount ($)</label>
              <input
                type="number"
                value={amount}
                onChange={(e) => setAmount(e.target.value)}
                min="0"
                step="0.01"
                className="w-full bg-white/5 border border-white/10 rounded-lg px-3 py-2 text-sm text-white focus:outline-none focus:border-purple-500"
                placeholder="0.00"
              />
            </div>
            <div>
              <label className="text-xs text-gray-400 mb-1 block">Payment Method</label>
              <select
                value={method}
                onChange={(e) => setMethod(e.target.value)}
                className="w-full bg-white/5 border border-white/10 rounded-lg px-3 py-2 text-sm text-white focus:outline-none focus:border-purple-500"
              >
                <option>Bank Transfer</option>
                <option>PayPal</option>
                <option>Vonzuu Pay</option>
              </select>
            </div>
          </div>
          <DialogFooter className="mt-4">
            <button
              onClick={() => setWithdrawOpen(false)}
              className="flex-1 py-2 rounded-lg border border-white/10 text-gray-300 hover:bg-white/5 text-sm transition-colors"
            >
              Cancel
            </button>
            <button
              onClick={handleWithdraw}
              disabled={withdrawMut.isPending}
              className="flex-1 py-2 rounded-lg bg-purple-600 hover:bg-purple-700 text-white text-sm font-medium transition-colors disabled:opacity-50"
            >
              {withdrawMut.isPending ? 'Processing...' : 'Withdraw'}
            </button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}
