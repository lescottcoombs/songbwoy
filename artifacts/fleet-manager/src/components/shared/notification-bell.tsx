import React, { useState } from "react";
import { Bell, AlertTriangle, CheckCircle2, Info, Ban } from "lucide-react";
import { formatDistanceToNow } from "date-fns";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import {
  Popover, PopoverContent, PopoverTrigger,
} from "@/components/ui/popover";
import {
  useListBillingNotifications,
  useMarkBillingNotificationRead,
  useMarkAllBillingNotificationsRead,
  getListBillingNotificationsQueryKey,
} from "@/hooks/use-fleet";
import { useQueryClient } from "@tanstack/react-query";
import type { BillingNotification } from "@workspace/api-client-react";

const SEVERITY_ICON: Record<BillingNotification["severity"], React.ReactNode> = {
  info: <Info size={16} className="text-sky-600" />,
  warning: <AlertTriangle size={16} className="text-amber-600" />,
  critical: <Ban size={16} className="text-destructive" />,
};

/**
 * The real dunning/status notification surface -- payment failures, auto-suspensions, and
 * recoveries land here automatically (see fleetBilling.ts) instead of only showing up as a badge
 * color the billing screen. Polls in the background so a failed-payment webhook shows up without
 * a manual refresh.
 */
export function NotificationBell() {
  const [open, setOpen] = useState(false);
  const queryClient = useQueryClient();

  const { data, isLoading } = useListBillingNotifications({
    query: { queryKey: getListBillingNotificationsQueryKey(), refetchInterval: 60_000 },
  });
  const notifications = data?.notifications ?? [];
  const unreadCount = data?.unreadCount ?? 0;

  const markReadMut = useMarkBillingNotificationRead();
  const markAllReadMut = useMarkAllBillingNotificationsRead();

  const invalidate = () => queryClient.invalidateQueries({ queryKey: getListBillingNotificationsQueryKey() });

  return (
    <Popover open={open} onOpenChange={setOpen}>
      <PopoverTrigger asChild>
        <Button variant="ghost" size="icon" className="relative" aria-label="Notifications">
          <Bell size={18} />
          {unreadCount > 0 && (
            <span className="absolute -top-0.5 -right-0.5 flex h-4 min-w-4 items-center justify-center rounded-full bg-destructive px-1 text-[10px] font-semibold text-destructive-foreground">
              {unreadCount > 9 ? "9+" : unreadCount}
            </span>
          )}
        </Button>
      </PopoverTrigger>
      <PopoverContent align="end" className="w-96 p-0">
        <div className="flex items-center justify-between border-b px-4 py-3">
          <span className="text-sm font-semibold">Notifications</span>
          {unreadCount > 0 && (
            <Button
              variant="ghost"
              size="sm"
              className="h-auto p-0 text-xs text-muted-foreground hover:text-foreground"
              disabled={markAllReadMut.isPending}
              onClick={() => markAllReadMut.mutate(undefined, { onSuccess: invalidate })}
            >
              Mark all read
            </Button>
          )}
        </div>
        <div className="max-h-96 overflow-y-auto">
          {isLoading ? (
            <div className="px-4 py-8 text-center text-sm text-muted-foreground">Loading...</div>
          ) : notifications.length === 0 ? (
            <div className="px-4 py-8 text-center text-sm text-muted-foreground flex flex-col items-center gap-2">
              <CheckCircle2 size={20} className="opacity-40" />
              You're all caught up.
            </div>
          ) : (
            notifications.map((n) => (
              <button
                key={n.id}
                type="button"
                onClick={() => !n.isRead && markReadMut.mutate({ notificationId: n.id }, { onSuccess: invalidate })}
                className={`w-full text-left px-4 py-3 border-b last:border-b-0 flex gap-3 transition-colors hover:bg-muted/50 ${n.isRead ? "opacity-60" : "bg-muted/30"}`}
              >
                <div className="mt-0.5 shrink-0">{SEVERITY_ICON[n.severity]}</div>
                <div className="min-w-0 flex-1">
                  <div className="flex items-center gap-2">
                    <span className="text-sm font-medium truncate">{n.title}</span>
                    {!n.isRead && <Badge variant="secondary" className="text-[10px] shrink-0">New</Badge>}
                  </div>
                  <p className="text-xs text-muted-foreground mt-0.5 line-clamp-2">{n.message}</p>
                  <span className="text-[11px] text-muted-foreground/70">
                    {formatDistanceToNow(new Date(n.createdAt), { addSuffix: true })}
                  </span>
                </div>
              </button>
            ))
          )}
        </div>
      </PopoverContent>
    </Popover>
  );
}
