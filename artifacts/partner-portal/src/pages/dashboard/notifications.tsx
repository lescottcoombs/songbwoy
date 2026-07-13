import { useListPartnerPortalNotifications, useMarkPartnerNotificationRead, useMarkAllPartnerNotificationsRead, getListPartnerPortalNotificationsQueryKey } from "@workspace/api-client-react";
import type { PartnerNotification } from "@workspace/api-client-react";
import { useQueryClient } from "@tanstack/react-query";
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import { Badge } from "@/components/ui/badge";
import { Check, CheckCircle2, Clock, Info, AlertTriangle, AlertCircle, Calendar } from "lucide-react";
import { formatDistanceToNow } from "date-fns";

export default function DashboardNotifications() {
  const queryClient = useQueryClient();
  const { data, isLoading } = useListPartnerPortalNotifications({
    query: { queryKey: getListPartnerPortalNotificationsQueryKey(), refetchInterval: 30000 }
  });
  
  const markRead = useMarkPartnerNotificationRead();
  const markAllRead = useMarkAllPartnerNotificationsRead();

  const handleMarkRead = (id: number) => {
    markRead.mutate({ notificationId: id }, {
      onSuccess: () => {
        // Optimistic update could go here, but invalidate is fine
        queryClient.invalidateQueries({ queryKey: getListPartnerPortalNotificationsQueryKey() });
      }
    });
  };

  const handleMarkAllRead = () => {
    markAllRead.mutate(undefined, {
      onSuccess: () => {
        queryClient.invalidateQueries({ queryKey: getListPartnerPortalNotificationsQueryKey() });
      }
    });
  };

  const getIconForType = (type: string, severity: string) => {
    if (severity === "critical") return <AlertCircle className="w-5 h-5 text-destructive" />;
    if (severity === "warning") return <AlertTriangle className="w-5 h-5 text-yellow-500" />;
    
    switch (type) {
      case "booking_created": return <Calendar className="w-5 h-5 text-success" />;
      case "booking_cancelled": return <AlertCircle className="w-5 h-5 text-muted-foreground" />;
      case "listing_edited_by_staff": return <Info className="w-5 h-5 text-primary" />;
      default: return <Info className="w-5 h-5 text-primary" />;
    }
  };

  return (
    <div className="space-y-6 max-w-4xl mx-auto">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="text-3xl font-display font-bold tracking-tight">Notifications</h1>
          <p className="text-muted-foreground mt-1">Stay updated on your fleet's activity and bookings.</p>
        </div>
        
        {data?.unreadCount !== undefined && data.unreadCount > 0 && (
          <Button variant="outline" onClick={handleMarkAllRead} disabled={markAllRead.isPending}>
            <CheckCircle2 className="w-4 h-4 mr-2" />
            Mark all as read
          </Button>
        )}
      </div>

      <Card>
        <CardContent className="p-0">
          {isLoading ? (
            <div className="p-6 space-y-4">
              {[...Array(5)].map((_, i) => (
                <Skeleton key={i} className="h-20 w-full" />
              ))}
            </div>
          ) : !data?.notifications.length ? (
            <div className="p-16 text-center text-muted-foreground flex flex-col items-center">
              <div className="w-16 h-16 rounded-full bg-muted flex items-center justify-center mb-4">
                <Check className="w-8 h-8 opacity-50" />
              </div>
              <h3 className="text-lg font-medium text-foreground mb-1">You're all caught up</h3>
              <p>No notifications to display.</p>
            </div>
          ) : (
            <div className="divide-y">
              {data.notifications.map((notif: PartnerNotification) => (
                <div 
                  key={notif.id} 
                  className={`p-6 transition-colors flex gap-4 ${!notif.isRead ? 'bg-primary/5 hover:bg-primary/10' : 'hover:bg-muted/50'}`}
                >
                  <div className="mt-1 flex-shrink-0">
                    {getIconForType(notif.type, notif.severity)}
                  </div>
                  
                  <div className="flex-1 space-y-1">
                    <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-2 mb-1">
                      <h4 className={`font-semibold ${!notif.isRead ? 'text-foreground' : 'text-foreground/80'}`}>
                        {notif.title}
                      </h4>
                      <span className="text-xs text-muted-foreground flex items-center shrink-0">
                        <Clock className="w-3 h-3 mr-1" />
                        {formatDistanceToNow(new Date(notif.createdAt), { addSuffix: true })}
                      </span>
                    </div>
                    
                    <p className={`text-sm ${!notif.isRead ? 'text-foreground/90' : 'text-muted-foreground'}`}>
                      {notif.message}
                    </p>
                    
                    {(notif.vehicleId || notif.bookingId) && (
                      <div className="flex gap-2 mt-3 pt-2">
                        {notif.vehicleId && <Badge variant="secondary" className="text-xs font-mono">Vehicle #{notif.vehicleId}</Badge>}
                        {notif.bookingId && <Badge variant="outline" className="text-xs font-mono bg-background">Booking #{notif.bookingId}</Badge>}
                      </div>
                    )}
                  </div>
                  
                  {!notif.isRead && (
                    <div className="flex-shrink-0">
                      <Button 
                        variant="ghost" 
                        size="icon" 
                        title="Mark as read"
                        className="text-primary hover:text-primary hover:bg-primary/10"
                        onClick={() => handleMarkRead(notif.id)}
                      >
                        <Check className="w-4 h-4" />
                      </Button>
                    </div>
                  )}
                </div>
              ))}
            </div>
          )}
        </CardContent>
      </Card>
    </div>
  );
}
