import { useListPartnerPortalVehicles, useListPartnerPortalNotifications } from "@workspace/api-client-react";
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Link } from "wouter";
import { Car, Bell, AlertCircle, Clock, CheckCircle2 } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Skeleton } from "@/components/ui/skeleton";
import { formatDistanceToNow } from "date-fns";

export default function DashboardOverview() {
  const { data: vehicles, isLoading: isVehiclesLoading } = useListPartnerPortalVehicles();
  const { data: notificationsData, isLoading: isNotificationsLoading } = useListPartnerPortalNotifications();

  const totalVehicles = vehicles?.length || 0;
  const activeVehicles = vehicles?.filter(v => v.status === "available" || v.status === "in_ride").length || 0;
  const maintenanceVehicles = vehicles?.filter(v => v.status === "maintenance" || v.status === "low_battery").length || 0;
  
  const recentNotifications = notificationsData?.notifications.slice(0, 5) || [];

  return (
    <div className="space-y-8">
      <div>
        <h1 className="text-3xl font-display font-bold tracking-tight">Overview</h1>
        <p className="text-muted-foreground mt-1">A quick glance at your fleet's status and recent activity.</p>
      </div>

      <div className="grid gap-6 md:grid-cols-3">
        <Card>
          <CardHeader className="flex flex-row items-center justify-between pb-2">
            <CardTitle className="text-sm font-medium text-muted-foreground">Total Vehicles</CardTitle>
            <Car className="w-4 h-4 text-muted-foreground" />
          </CardHeader>
          <CardContent>
            <div className="text-3xl font-bold font-display">
              {isVehiclesLoading ? <Skeleton className="h-8 w-16" /> : totalVehicles}
            </div>
            <p className="text-xs text-muted-foreground mt-1">Listed on VONZUU</p>
          </CardContent>
        </Card>
        
        <Card>
          <CardHeader className="flex flex-row items-center justify-between pb-2">
            <CardTitle className="text-sm font-medium text-muted-foreground">Active & Earning</CardTitle>
            <CheckCircle2 className="w-4 h-4 text-success" />
          </CardHeader>
          <CardContent>
            <div className="text-3xl font-bold font-display text-success">
              {isVehiclesLoading ? <Skeleton className="h-8 w-16" /> : activeVehicles}
            </div>
            <p className="text-xs text-muted-foreground mt-1">Available or currently rented</p>
          </CardContent>
        </Card>

        <Card>
          <CardHeader className="flex flex-row items-center justify-between pb-2">
            <CardTitle className="text-sm font-medium text-muted-foreground">Needs Attention</CardTitle>
            <AlertCircle className="w-4 h-4 text-destructive" />
          </CardHeader>
          <CardContent>
            <div className="text-3xl font-bold font-display text-destructive">
              {isVehiclesLoading ? <Skeleton className="h-8 w-16" /> : maintenanceVehicles}
            </div>
            <p className="text-xs text-muted-foreground mt-1">Maintenance or low battery</p>
          </CardContent>
        </Card>
      </div>

      <div className="grid gap-6 md:grid-cols-2">
        <Card className="col-span-1">
          <CardHeader className="flex flex-row items-center justify-between">
            <div>
              <CardTitle>Recent Activity</CardTitle>
              <CardDescription>Latest alerts and booking updates</CardDescription>
            </div>
            <Button variant="ghost" size="sm" asChild>
              <Link href="/dashboard/notifications">View All</Link>
            </Button>
          </CardHeader>
          <CardContent>
            {isNotificationsLoading ? (
              <div className="space-y-4">
                {[...Array(4)].map((_, i) => (
                  <Skeleton key={i} className="h-16 w-full" />
                ))}
              </div>
            ) : recentNotifications.length === 0 ? (
              <div className="text-center py-8 text-muted-foreground flex flex-col items-center">
                <Bell className="w-8 h-8 opacity-20 mb-3" />
                <p>No recent activity</p>
              </div>
            ) : (
              <div className="space-y-4">
                {recentNotifications.map((notif) => (
                  <div key={notif.id} className="flex items-start gap-3 p-3 rounded-lg border bg-card/50 transition-colors hover:bg-muted/50">
                    <div className={`mt-0.5 w-2 h-2 rounded-full flex-shrink-0 ${!notif.isRead ? "bg-primary" : "bg-transparent"}`} />
                    <div className="flex-1 space-y-1">
                      <div className="flex items-start justify-between gap-2">
                        <p className="text-sm font-medium leading-none">{notif.title}</p>
                        <span className="text-xs text-muted-foreground whitespace-nowrap flex items-center">
                          <Clock className="w-3 h-3 mr-1" />
                          {formatDistanceToNow(new Date(notif.createdAt), { addSuffix: true })}
                        </span>
                      </div>
                      <p className="text-xs text-muted-foreground line-clamp-2">{notif.message}</p>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </CardContent>
        </Card>

        <Card className="col-span-1 border-primary/20 bg-primary/5">
          <CardHeader>
            <CardTitle>Quick Actions</CardTitle>
            <CardDescription>Manage your fleet operations</CardDescription>
          </CardHeader>
          <CardContent className="space-y-4">
            <Button asChild className="w-full justify-start h-12" variant="outline">
              <Link href="/dashboard/vehicles">
                <Car className="w-5 h-5 mr-3 text-primary" />
                Update Vehicle Status
              </Link>
            </Button>
            <Button asChild className="w-full justify-start h-12" variant="outline">
              <Link href="/dashboard/vehicles">
                <AlertCircle className="w-5 h-5 mr-3 text-destructive" />
                Report Out of Service
              </Link>
            </Button>
          </CardContent>
        </Card>
      </div>
    </div>
  );
}
