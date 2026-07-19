import { useState } from 'react';
import { Headphones, Search, Send, Lock, ChevronRight, Loader2 } from 'lucide-react';
import { Sheet, SheetContent, SheetHeader, SheetTitle } from '@/components/ui/sheet';
import { Button } from '@/components/ui/button';
import { Skeleton } from '@/components/ui/skeleton';
import { toast } from 'sonner';
import {
  useAdminSupport,
  useAdminSupportDetail,
  useAdminSupportReply,
  useAdminSupportStatus,
  type AdminSupportTicket,
} from '@/lib/adminFetch';

const STATUS_TABS = [
  { id: 'all', label: 'All' },
  { id: 'new', label: 'New' },
  { id: 'open', label: 'Open' },
  { id: 'awaiting_customer', label: 'Awaiting Customer' },
  { id: 'escalated', label: 'Escalated' },
  { id: 'resolved', label: 'Resolved' },
  { id: 'closed', label: 'Closed' },
] as const;

const PRIORITY_STYLE: Record<string, string> = {
  urgent: 'bg-red-500/20 text-red-400',
  high: 'bg-orange-500/20 text-orange-400',
  normal: 'bg-blue-500/10 text-blue-400',
  low: 'bg-white/5 text-white/30',
};

const STATUS_STYLE: Record<string, string> = {
  new: 'bg-amber-500/15 text-amber-400',
  open: 'bg-blue-500/15 text-blue-400',
  awaiting_customer: 'bg-purple-500/15 text-purple-400',
  awaiting_internal: 'bg-indigo-500/15 text-indigo-400',
  escalated: 'bg-red-500/15 text-red-400',
  resolved: 'bg-emerald-500/15 text-emerald-400',
  closed: 'bg-white/5 text-white/20',
};

function fmtDate(iso: string | null) {
  if (!iso) return '—';
  return new Date(iso).toLocaleDateString('en-US', { month: 'short', day: 'numeric' });
}

function fmtTime(iso: string | null) {
  if (!iso) return '';
  const d = new Date(iso);
  return d.toLocaleDateString('en-US', { month: 'short', day: 'numeric' }) +
    ' at ' + d.toLocaleTimeString('en-US', { hour: '2-digit', minute: '2-digit' });
}

function TicketDetailPanel({ ticket, onClose }: { ticket: AdminSupportTicket; onClose: () => void }) {
  const { data, refetch } = useAdminSupportDetail(ticket.id);
  const replyMutation = useAdminSupportReply(ticket.id);
  const statusMutation = useAdminSupportStatus(ticket.id);

  const [reply, setReply] = useState('');
  const [isInternal, setIsInternal] = useState(false);

  async function sendReply() {
    if (!reply.trim()) return;
    try {
      await replyMutation.mutateAsync({ body: reply, isInternal, senderName: 'Support Team' });
      setReply('');
      toast.success(isInternal ? 'Internal note added' : 'Reply sent');
      refetch();
    } catch {
      toast.error('Failed to send reply');
    }
  }

  async function updateStatus(status: string) {
    try {
      await statusMutation.mutateAsync({ status });
      toast.success(`Status updated to ${status}`);
      refetch();
    } catch {
      toast.error('Failed to update status');
    }
  }

  const messages = data?.messages ?? [];

  return (
    <div className="flex flex-col h-full">
      <SheetHeader className="px-6 pt-6 pb-4 border-b border-white/[0.06]">
        <div>
          <div className="flex items-center gap-2 mb-1">
            <span className="text-xs font-mono text-white/30">{ticket.ticketNumber}</span>
            <span className={`text-xs font-medium px-2 py-0.5 rounded-full ${PRIORITY_STYLE[ticket.priority] ?? ''}`}>
              {ticket.priority}
            </span>
            <span className={`text-xs font-medium px-2 py-0.5 rounded-full ${STATUS_STYLE[ticket.status] ?? ''}`}>
              {ticket.status.replace('_', ' ')}
            </span>
          </div>
          <SheetTitle className="text-white text-sm leading-tight">{ticket.subject}</SheetTitle>
          <div className="text-white/40 text-xs mt-1">
            {ticket.artistName ?? 'Unknown Artist'} · {ticket.category.replace('_', ' ')} · Opened {fmtDate(ticket.createdAt)}
          </div>
        </div>
      </SheetHeader>

      {/* Conversation */}
      <div className="flex-1 overflow-y-auto px-6 py-4 space-y-4">
        {messages.map((msg) => (
          <div key={msg.id} className={`${msg.senderType === 'admin' ? 'pl-6' : 'pr-6'}`}>
            <div className={`rounded-xl px-4 py-3 text-sm ${
              msg.isInternal
                ? 'bg-amber-500/10 border border-amber-500/20'
                : msg.senderType === 'admin'
                ? 'bg-blue-500/10 border border-blue-500/15'
                : 'bg-white/[0.04] border border-white/[0.06]'
            }`}>
              <div className="flex items-center justify-between mb-1.5">
                <span className="text-xs font-medium text-white/50">{msg.senderName}</span>
                {msg.isInternal && (
                  <span className="flex items-center gap-1 text-[10px] text-amber-400/70">
                    <Lock className="w-2.5 h-2.5" /> Internal note
                  </span>
                )}
              </div>
              <p className="text-white/70 whitespace-pre-wrap leading-relaxed">{msg.body}</p>
              <div className="text-[11px] text-white/20 mt-2">{fmtTime(msg.createdAt)}</div>
            </div>
          </div>
        ))}
        {messages.length === 0 && (
          <div className="text-center py-8 text-white/20 text-sm">No messages yet</div>
        )}
      </div>

      {/* Status actions */}
      <div className="px-6 py-3 border-t border-white/[0.06] flex flex-wrap gap-1.5">
        {['open', 'awaiting_customer', 'escalated', 'resolved', 'closed'].map((s) => (
          <button
            key={s}
            onClick={() => updateStatus(s)}
            disabled={ticket.status === s}
            className={`text-[11px] px-2.5 py-1 rounded-full border transition-all ${
              ticket.status === s
                ? 'border-white/20 text-white/30 bg-white/5 cursor-not-allowed'
                : 'border-white/10 text-white/40 hover:text-white/70 hover:border-white/20'
            }`}
          >
            {s.replace('_', ' ')}
          </button>
        ))}
      </div>

      {/* Reply area */}
      <div className="px-6 py-4 border-t border-white/[0.06]">
        <div className="flex items-center gap-3 mb-2">
          <span className="text-xs text-white/40">Reply as Support Team</span>
          <label className="flex items-center gap-1.5 cursor-pointer ml-auto">
            <input
              type="checkbox"
              checked={isInternal}
              onChange={(e) => setIsInternal(e.target.checked)}
              className="w-3 h-3 accent-amber-500"
            />
            <span className="text-[11px] text-amber-400/70">Internal note</span>
          </label>
        </div>
        <textarea
          value={reply}
          onChange={(e) => setReply(e.target.value)}
          placeholder={isInternal ? 'Add internal note (not visible to artist)…' : 'Type reply to artist…'}
          rows={3}
          className={`w-full px-3 py-2 rounded-lg text-sm text-white/80 placeholder:text-white/20 focus:outline-none resize-none mb-2 ${
            isInternal
              ? 'bg-amber-500/[0.06] border border-amber-500/20 focus:border-amber-500/40'
              : 'bg-white/[0.04] border border-white/[0.08] focus:border-blue-500/40'
          }`}
        />
        <Button
          className={`w-full text-sm ${isInternal ? 'bg-amber-600 hover:bg-amber-500' : 'bg-blue-600 hover:bg-blue-500'} text-white`}
          onClick={sendReply}
          disabled={!reply.trim() || replyMutation.isPending}
        >
          {replyMutation.isPending ? <Loader2 className="w-4 h-4 mr-2 animate-spin" /> : <Send className="w-4 h-4 mr-2" />}
          {isInternal ? 'Save Note' : 'Send Reply'}
        </Button>
      </div>
    </div>
  );
}

export default function AdminSupportPage() {
  const [activeTab, setActiveTab] = useState<string>('all');
  const [search, setSearch] = useState('');
  const [selectedTicket, setSelectedTicket] = useState<AdminSupportTicket | null>(null);

  const { data: tickets, isLoading } = useAdminSupport(activeTab, 'all', search);

  // Stats
  const newCount = tickets?.filter((t) => t.status === 'new').length ?? 0;
  const escalatedCount = tickets?.filter((t) => t.status === 'escalated').length ?? 0;

  return (
    <div className="p-8">
      <div className="mb-6">
        <h1 className="text-2xl font-bold text-white">Support Tickets</h1>
        <p className="text-white/40 text-sm mt-1">Manage artist support requests and inquiries</p>
      </div>

      {/* Quick stats */}
      <div className="grid grid-cols-3 gap-3 mb-6">
        {[
          { label: 'New', count: newCount, color: 'text-amber-400' },
          { label: 'Escalated', count: escalatedCount, color: 'text-red-400' },
          { label: 'Total Open', count: tickets?.filter((t) => !['resolved', 'closed'].includes(t.status)).length ?? 0, color: 'text-blue-400' },
        ].map(({ label, count, color }) => (
          <div key={label} className="bg-white/[0.03] border border-white/[0.06] rounded-xl p-4">
            <div className={`text-2xl font-bold ${color}`}>{count}</div>
            <div className="text-xs text-white/30 mt-0.5">{label}</div>
          </div>
        ))}
      </div>

      {/* Tabs */}
      <div className="flex flex-wrap gap-1 bg-white/[0.03] border border-white/[0.06] rounded-lg p-1 w-fit mb-5">
        {STATUS_TABS.map((tab) => (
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
          placeholder="Search tickets…"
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
              <th className="text-left text-xs font-medium text-white/30 px-5 py-3">Ticket</th>
              <th className="text-left text-xs font-medium text-white/30 px-4 py-3">Artist</th>
              <th className="text-left text-xs font-medium text-white/30 px-4 py-3">Category</th>
              <th className="text-left text-xs font-medium text-white/30 px-4 py-3">Priority</th>
              <th className="text-left text-xs font-medium text-white/30 px-4 py-3">Status</th>
              <th className="text-left text-xs font-medium text-white/30 px-4 py-3">Date</th>
              <th className="w-8" />
            </tr>
          </thead>
          <tbody>
            {isLoading && Array.from({ length: 4 }).map((_, i) => (
              <tr key={i} className="border-b border-white/[0.04]">
                {Array.from({ length: 6 }).map((_, j) => (
                  <td key={j} className="px-4 py-3"><Skeleton className="h-5 w-24 bg-white/5 rounded" /></td>
                ))}
                <td />
              </tr>
            ))}
            {!isLoading && tickets?.length === 0 && (
              <tr>
                <td colSpan={7} className="text-center py-16 text-white/20 text-sm">
                  <Headphones className="w-8 h-8 mx-auto mb-3 opacity-40" />
                  No tickets found
                </td>
              </tr>
            )}
            {!isLoading && tickets?.map((ticket) => (
              <tr
                key={ticket.id}
                className="border-b border-white/[0.04] hover:bg-white/[0.03] cursor-pointer transition-colors"
                onClick={() => setSelectedTicket(ticket)}
              >
                <td className="px-5 py-3">
                  <div className="font-mono text-xs text-white/40 mb-0.5">{ticket.ticketNumber}</div>
                  <div className="text-sm text-white/80 font-medium line-clamp-1 max-w-[220px]">{ticket.subject}</div>
                  {ticket.messageCount > 0 && (
                    <div className="text-[11px] text-white/20 mt-0.5">{ticket.messageCount} message{ticket.messageCount !== 1 ? 's' : ''}</div>
                  )}
                </td>
                <td className="px-4 py-3 text-sm text-white/50">{ticket.artistName ?? '—'}</td>
                <td className="px-4 py-3 text-sm text-white/40">{ticket.category.replace('_', ' ')}</td>
                <td className="px-4 py-3">
                  <span className={`text-xs font-medium px-2 py-0.5 rounded-full ${PRIORITY_STYLE[ticket.priority] ?? ''}`}>
                    {ticket.priority}
                  </span>
                </td>
                <td className="px-4 py-3">
                  <span className={`text-xs font-medium px-2 py-0.5 rounded-full ${STATUS_STYLE[ticket.status] ?? ''}`}>
                    {ticket.status.replace('_', ' ')}
                  </span>
                </td>
                <td className="px-4 py-3 text-sm text-white/30">{fmtDate(ticket.createdAt)}</td>
                <td className="px-3 py-3"><ChevronRight className="w-4 h-4 text-white/20" /></td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      <Sheet open={selectedTicket !== null} onOpenChange={(open) => !open && setSelectedTicket(null)}>
        <SheetContent className="w-[480px] sm:max-w-[480px] bg-[#0D0D1A] border-white/[0.08] p-0">
          {selectedTicket && (
            <TicketDetailPanel ticket={selectedTicket} onClose={() => setSelectedTicket(null)} />
          )}
        </SheetContent>
      </Sheet>
    </div>
  );
}
