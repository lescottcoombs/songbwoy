import { useQuery, useMutation, useQueryClient, type QueryKey } from '@tanstack/react-query';

const API_BASE = '/api';

export async function adminFetch<T>(path: string, options?: RequestInit): Promise<T> {
  const res = await fetch(`${API_BASE}${path}`, {
    headers: {
      'Content-Type': 'application/json',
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

export function useAdminQuery<T>(key: QueryKey, path: string, enabled = true) {
  return useQuery<T>({
    queryKey: key,
    queryFn: () => adminFetch<T>(path),
    enabled,
  });
}

export function useAdminMutation<TData = unknown, TBody = unknown>(
  path: string | ((vars: TBody) => string),
  method: 'POST' | 'PATCH' | 'DELETE' = 'POST',
  invalidateKeys?: string[][]
) {
  const qc = useQueryClient();
  return useMutation<TData, Error, TBody>({
    mutationFn: (body) => {
      const url = typeof path === 'function' ? path(body) : path;
      return adminFetch<TData>(url, {
        method,
        body: JSON.stringify(body),
      });
    },
    onSuccess: () => {
      if (invalidateKeys) {
        for (const key of invalidateKeys) {
          qc.invalidateQueries({ queryKey: key });
        }
      }
    },
  });
}

// ── Typed hooks ───────────────────────────────────────────────────────────────

export interface AdminStats {
  totalArtists: number;
  totalReleases: number;
  releasesByStatus: Record<string, number>;
  pendingReview: number;
  liveReleases: number;
  totalRoyaltiesCents: number;
  pendingPayouts: number;
  activeSubscriptions: number;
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
    artistName: string;
    clerkUserId: string;
    bio: string | null;
    avatarUrl: string | null;
    website: string | null;
    spotifyUrl: string | null;
    appleUrl: string | null;
    instagramUrl: string | null;
    createdAt: string | null;
  };
  subscription: {
    status: string;
    billingCycle: string;
    currentPeriodEnd: string | null;
    planCode: string | null;
    planName: string | null;
    priceMonthly: number | null;
  } | null;
  releases: AdminRelease[];
  payouts: Array<{
    id: number;
    amountCents: number;
    status: string;
    method: string | null;
    createdAt: string | null;
    completedAt: string | null;
  }>;
  teamMembers: Array<{
    id: number;
    name: string;
    email: string;
    role: string;
    permission: string;
    status: string;
  }>;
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
  release: {
    id: number;
    title: string;
    version: string | null;
    language: string | null;
    genre: string | null;
    mood: string | null;
    lyrics: string | null;
    isrc: string | null;
    upc: string | null;
    writers: string | null;
    producers: string | null;
    publisher: string | null;
    copyright: string | null;
    composer: string | null;
    featuredArtists: string | null;
    audioUrl: string | null;
    artworkUrl: string | null;
    explicit: boolean | null;
    dsps: string | null;
    status: string;
    scheduledAt: string | null;
    releaseScore: number | null;
    createdAt: string | null;
  };
  artist: {
    id: number;
    artistName: string;
    avatarUrl: string | null;
    spotifyUrl: string | null;
  } | null;
  splits: Array<{
    id: number;
    name: string;
    email: string;
    role: string;
    percentage: number;
  }>;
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
