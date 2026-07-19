import { useQuery, useMutation, useQueryClient, type QueryKey } from '@tanstack/react-query';

const API_BASE = '/api';

function adminRole(): string {
  return localStorage.getItem('songbwoy_admin_role') ?? 'super';
}

export async function adminFetch<T>(path: string, options?: RequestInit): Promise<T> {
  const res = await fetch(`${API_BASE}${path}`, {
    headers: {
      'Content-Type': 'application/json',
      'x-admin-role': adminRole(),
      ...(options?.headers ?? {}),
    },
    ...options,
  });
  if (!res.ok) {
    const text = await res.text().catch(() => res.statusText);
    throw new Error(`Admin API ${res.status}: ${text}`);
  }
  if (res.status === 204) return undefined as T;
  return res.json();
}

function useAdminQuery<T>(key: QueryKey, path: string, enabled = true) {
  return useQuery<T>({
    queryKey: key,
    queryFn: () => adminFetch<T>(path),
    enabled,
  });
}

function useAdminMutation<TInput, TOutput = { ok: boolean }>(
  path: string,
  method: 'POST' | 'PATCH' | 'DELETE' = 'POST',
  onSettled?: () => void
) {
  return useMutation<TOutput, Error, TInput>({
    mutationFn: (body) =>
      adminFetch<TOutput>(path, { method, body: JSON.stringify(body) }),
    onSettled,
  });
}

// ── Interfaces ────────────────────────────────────────────────────────────────

export interface AdminStats {
  totalArtists: number;
  totalReleases: number;
  releasesByStatus: Record<string, number>;
  pendingReview: number;
  liveReleases: number;
  totalRoyaltiesCents: number;
  pendingPayouts: number;
  activeSubscriptions: number;
  openSupportTickets: number;
  revenueByMonth: { yearMonth: string; totalCents: number }[];
}

export interface AdminUser {
  id: number;
  clerkUserId: string;
  artistName: string;
  avatarUrl: string | null;
  website: string | null;
  createdAt: string | null;
  planCode: string | null;
  planName: string | null;
  subscriptionStatus: string | null;
  releaseCount: number;
  royaltyBalanceCents: number;
}

export interface AdminUserDetail {
  artist: {
    id: number;
    clerkUserId: string | null;
    artistName: string;
    bio: string | null;
    website: string | null;
    bookingEmail: string | null;
    managerName: string | null;
    avatarUrl: string | null;
    spotifyUrl: string | null;
    appleUrl: string | null;
    instagramUrl: string | null;
    createdAt: string | null;
    updatedAt: string | null;
  };
  subscription: {
    id: number;
    status: string | null;
    billingCycle: string | null;
    currentPeriodEnd: string | null;
    planCode: string | null;
    planName: string | null;
    priceMonthly: number | null;
  } | null;
  releases: {
    id: number;
    title: string;
    status: string;
    createdAt: string | null;
    scheduledAt: string | null;
  }[];
  payouts: {
    id: number;
    amountCents: number;
    currency: string;
    status: string;
    method: string | null;
    createdAt: string | null;
    completedAt: string | null;
  }[];
  teamMembers: {
    id: number;
    name: string;
    email: string;
    role: string | null;
    permission: string | null;
    createdAt: string | null;
  }[];
  royaltyBalanceCents: number;
}

export interface AdminRelease {
  id: number;
  title: string;
  genre: string | null;
  status: string;
  artworkUrl: string | null;
  isrc: string | null;
  upc: string | null;
  explicit: boolean | null;
  dsps: string | null;
  scheduledAt: string | null;
  createdAt: string | null;
  artistId: number | null;
  artistName: string | null;
  artistAvatar: string | null;
}

export interface AdminReleaseDetail {
  release: AdminRelease & {
    language: string | null;
    mood: string | null;
    writers: string | null;
    producers: string | null;
    publisher: string | null;
    copyright: string | null;
    composer: string | null;
    featuredArtists: string | null;
    lyrics: string | null;
    releaseScore: number | null;
    updatedAt: string | null;
  };
  artist: {
    id: number;
    artistName: string;
    bio: string | null;
    spotifyUrl: string | null;
    appleUrl: string | null;
    avatarUrl: string | null;
    createdAt: string | null;
  } | null;
  splits: { id: number; name: string; email: string; role: string | null; percentage: number }[];
  fuga: {
    id: number;
    releaseId: number;
    fugaProductId: string | null;
    fugaStatus: string;
    submissionDate: string | null;
    assignedOperator: string | null;
    deliveryNotes: string | null;
    errorMessage: string | null;
    createdAt: string | null;
    updatedAt: string | null;
  } | null;
}

export interface AdminArtist {
  id: number;
  artistName: string;
  avatarUrl: string | null;
  spotifyUrl: string | null;
  appleUrl: string | null;
  instagramUrl: string | null;
  createdAt: string | null;
  planCode: string | null;
  planName: string | null;
  releaseCount: number;
  lifetimeRoyaltiesCents: number;
  lifetimeStreams: number;
}

export interface AdminFugaEntry {
  id: number;
  title: string;
  status: string;
  isrc: string | null;
  upc: string | null;
  scheduledAt: string | null;
  createdAt: string | null;
  artistName: string | null;
  fugaId: number | null;
  fugaProductId: string | null;
  fugaStatus: string;
  submissionDate: string | null;
  assignedOperator: string | null;
  deliveryNotes: string | null;
  errorMessage: string | null;
}

export interface AdminCatalogueEntry {
  id: number;
  title: string;
  genre: string | null;
  status: string;
  isrc: string | null;
  upc: string | null;
  language: string | null;
  explicit: boolean | null;
  scheduledAt: string | null;
  createdAt: string | null;
  artistId: number | null;
  artistName: string | null;
  fugaProductId: string | null;
}

export interface AdminSupportTicket {
  id: number;
  ticketNumber: string;
  artistId: number | null;
  artistName: string | null;
  subject: string;
  category: string;
  priority: string;
  status: string;
  assignedTo: string | null;
  relatedReleaseId: number | null;
  messageCount: number;
  createdAt: string | null;
  updatedAt: string | null;
}

export interface AdminSupportMessage {
  id: number;
  ticketId: number;
  senderType: string;
  senderName: string;
  body: string;
  isInternal: boolean;
  createdAt: string | null;
}

export interface AdminSupportDetail {
  ticket: AdminSupportTicket;
  messages: AdminSupportMessage[];
}

export interface AdminAuditEntry {
  id: number;
  adminRole: string;
  adminLabel: string | null;
  action: string;
  entityType: string | null;
  entityId: number | null;
  entityLabel: string | null;
  previousValue: string | null;
  newValue: string | null;
  reason: string | null;
  ipAddress: string | null;
  createdAt: string | null;
}

export interface AdminAuditLog {
  logs: AdminAuditEntry[];
  total: number;
  page: number;
  pages: number;
}

export interface AdminSetting {
  id: number;
  key: string;
  value: string | null;
  label: string;
  category: string;
  inputType: string;
  updatedAt: string | null;
}

export interface AdminNotificationTemplate {
  id: number;
  code: string;
  name: string;
  channel: string;
  subject: string | null;
  body: string;
  isActive: boolean;
  updatedAt: string | null;
}

// ── Hooks ─────────────────────────────────────────────────────────────────────

export function useAdminStats() {
  return useAdminQuery<AdminStats>(['admin', 'stats'], '/songbwoy/admin/stats');
}

export function useAdminUsers(q = '', plan = 'all') {
  return useAdminQuery<AdminUser[]>(
    ['admin', 'users', q, plan],
    `/songbwoy/admin/users?q=${encodeURIComponent(q)}&plan=${plan}`
  );
}

export function useAdminUserDetail(id: number | null) {
  return useAdminQuery<AdminUserDetail>(
    ['admin', 'users', id],
    `/songbwoy/admin/users/${id}`,
    id !== null
  );
}

export function useAdminReleases(status = 'all', q = '') {
  return useAdminQuery<AdminRelease[]>(
    ['admin', 'releases', status, q],
    `/songbwoy/admin/releases?status=${status}&q=${encodeURIComponent(q)}`
  );
}

export function useAdminReleaseDetail(id: number | null) {
  return useAdminQuery<AdminReleaseDetail>(
    ['admin', 'releases', id],
    `/songbwoy/admin/releases/${id}`,
    id !== null
  );
}

export function useAdminArtists() {
  return useAdminQuery<AdminArtist[]>(['admin', 'artists'], '/songbwoy/admin/artists');
}

export function useAdminFugaQueue(fugaStatus = 'all') {
  return useAdminQuery<AdminFugaEntry[]>(
    ['admin', 'fuga', fugaStatus],
    `/songbwoy/admin/fuga?fugaStatus=${fugaStatus}`
  );
}

export function useAdminCatalogue(q = '') {
  return useAdminQuery<AdminCatalogueEntry[]>(
    ['admin', 'catalogue', q],
    `/songbwoy/admin/catalogue?q=${encodeURIComponent(q)}`
  );
}

export function useAdminSupport(status = 'all', category = 'all', q = '') {
  return useAdminQuery<AdminSupportTicket[]>(
    ['admin', 'support', status, category, q],
    `/songbwoy/admin/support?status=${status}&category=${category}&q=${encodeURIComponent(q)}`
  );
}

export function useAdminSupportDetail(id: number | null) {
  return useAdminQuery<AdminSupportDetail>(
    ['admin', 'support', id],
    `/songbwoy/admin/support/${id}`,
    id !== null
  );
}

export function useAdminAuditLog(page = 1, role = 'all', action = '') {
  return useAdminQuery<AdminAuditLog>(
    ['admin', 'audit', page, role, action],
    `/songbwoy/admin/audit?page=${page}&role=${role}&action=${encodeURIComponent(action)}`
  );
}

export function useAdminSettings() {
  return useAdminQuery<Record<string, AdminSetting[]>>(['admin', 'settings'], '/songbwoy/admin/settings');
}

export function useAdminNotificationTemplates() {
  return useAdminQuery<AdminNotificationTemplate[]>(
    ['admin', 'notification-templates'],
    '/songbwoy/admin/notification-templates'
  );
}

// ── Mutations ─────────────────────────────────────────────────────────────────

export function useAdminUpdateFuga(releaseId: number) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (body: Partial<AdminFugaEntry>) =>
      adminFetch(`/songbwoy/admin/fuga/${releaseId}`, { method: 'POST', body: JSON.stringify(body) }),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ['admin', 'fuga'] });
      qc.invalidateQueries({ queryKey: ['admin', 'releases', releaseId] });
    },
  });
}

export function useAdminSupportReply(ticketId: number) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (body: { body: string; isInternal?: boolean; senderName?: string }) =>
      adminFetch(`/songbwoy/admin/support/${ticketId}/reply`, { method: 'POST', body: JSON.stringify(body) }),
    onSuccess: () => qc.invalidateQueries({ queryKey: ['admin', 'support', ticketId] }),
  });
}

export function useAdminSupportStatus(ticketId: number) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (body: { status?: string; priority?: string; assignedTo?: string }) =>
      adminFetch(`/songbwoy/admin/support/${ticketId}/status`, { method: 'POST', body: JSON.stringify(body) }),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ['admin', 'support'] });
      qc.invalidateQueries({ queryKey: ['admin', 'support', ticketId] });
    },
  });
}

export function useAdminUpdateSettings() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (body: Record<string, string>) =>
      adminFetch('/songbwoy/admin/settings', { method: 'PATCH', body: JSON.stringify(body) }),
    onSuccess: () => qc.invalidateQueries({ queryKey: ['admin', 'settings'] }),
  });
}

export function useAdminUpdateNotificationTemplate(id: number) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (body: { subject?: string; body?: string; isActive?: boolean }) =>
      adminFetch(`/songbwoy/admin/notification-templates/${id}`, { method: 'PATCH', body: JSON.stringify(body) }),
    onSuccess: () => qc.invalidateQueries({ queryKey: ['admin', 'notification-templates'] }),
  });
}
