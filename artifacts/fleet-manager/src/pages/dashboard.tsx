import { useGetFleetSummary, useListAlerts } from "@/hooks/use-fleet";
import { useOrgContext } from "@/contexts/org-context";
import { Shell } from "@/components/shared/shell";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Skeleton } from "@/components/ui/skeleton";
import { AlertCircle, CarFront, CheckCircle2, Clock, MapPin, TrendingUp, Zap, ZapOff, CalendarClock } from "lucide-react";
import { format } from "date-fns";
import { Link } from "wouter";
import { Badge } from "@/components/ui/badge";
import { LABELS } from "@/lib/constants";

function StatCard({ 
  title, 
  value, 
  icon, 
  description, 
  isLoading, 
  valueClass = "text-3xl font-bold" 
}: { 
  title: string, 
  value: React.ReactNode, 
  icon: React.ReactNode, 
  description?: string,
  isLoading?: boolean,
  valueClass?: string
}) {
  return (
    <Card>
      <CardHeader className="flex flex-row items-center justify-between pb-2 space-y-0">
        <CardTitle className="text-sm font-medium text-muted-foreground">{title}</CardTitle>
        <div className="text-muted-foreground">{icon}</div>
      </CardHeader>
      <CardContent>
        {isLoading ? (
          <Skeleton className="h-9 w-20" />
        ) : (
          <div className={valueClass}>{value}</div>
        )}
        {description && <p className="text-xs text-muted-foreground mt-1">{description}</p>}
      </CardContent>
    </Card>
  );
}

export default function Dashboard() {
  const { data: summary, isLoading: isLoadingSummary } = useGetFleetSummary();
  const { data: alerts, isLoading: isLoadingAlerts } = useListAlerts();
  const { activeOrg, isHeadOffice } = useOrgContext();

  const activeAlerts = alerts?.filter(a => a.severity === 'critical') || [];

  return (
    <Shell>
      <div className="p-8 max-w-7xl mx-auto space-y-8">
        <div className="flex items-center justify-between">
          <div>
            <h1 className="text-3xl font-bold tracking-tight">Fleet Overview</h1>
            <p className="text-muted-foreground mt-1">
              {activeOrg ? `Live status of ${activeOrg.name} — scooters, e-bikes, cars, trucks & equipment.` : "Live status of the network."}
              {isHeadOffice && (
                <Link href="/organizations" className="text-primary font-medium hover:underline ml-1">
                  View combined rollup across all orgs &rarr;
                </Link>
              )}
            </p>
          </div>
          <div className="text-sm text-muted-foreground flex items-center gap-2">
            <Clock size={14} />
            {format(new Date(), "PPpp")}
          </div>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-5 gap-6">
          <StatCard
            title="Total Vehicles"
            value={summary?.totalVehicles}
            icon={<CarFront size={18} />}
            isLoading={isLoadingSummary}
            description="Deployed in network"
          />
          <StatCard
            title="Active Rides"
            value={summary?.activeRidesCount}
            icon={<Zap size={18} className="text-emerald-500" />}
            isLoading={isLoadingSummary}
            description="Escooters/e-bikes in progress"
            valueClass="text-3xl font-bold text-emerald-600"
          />
          <StatCard
            title="Active Bookings"
            value={summary?.activeBookingsCount}
            icon={<CalendarClock size={18} className="text-sky-500" />}
            isLoading={isLoadingSummary}
            description="Cars/trucks/equipment out on rental"
            valueClass="text-3xl font-bold text-sky-600"
          />
          <StatCard
            title="Today's Revenue"
            value={`$${(summary?.revenueTodayTotal || 0).toFixed(2)}`}
            icon={<TrendingUp size={18} className="text-primary" />}
            isLoading={isLoadingSummary}
            description={`${summary?.ridesTodayCount || 0} completed rides`}
          />
          <StatCard
            title="Open Alerts"
            value={summary?.openAlertsCount}
            icon={<AlertCircle size={18} className="text-destructive" />}
            isLoading={isLoadingSummary}
            description="Needs attention"
            valueClass={summary?.openAlertsCount ? "text-3xl font-bold text-destructive" : "text-3xl font-bold text-muted-foreground"}
          />
        </div>

        <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
          <Card>
            <CardHeader>
              <CardTitle>Fleet Status Breakdown</CardTitle>
            </CardHeader>
            <CardContent>
              {isLoadingSummary ? (
                <div className="space-y-4">
                  <Skeleton className="h-8 w-full" />
                  <Skeleton className="h-8 w-full" />
                  <Skeleton className="h-8 w-full" />
                </div>
              ) : (
                <div className="space-y-4">
                  {summary?.vehiclesByStatus.map(stat => (
                    <div key={stat.status} className="flex items-center justify-between">
                      <div className="flex items-center gap-3">
                        <div className={`w-3 h-3 rounded-full ${
                          stat.status === 'available' ? 'bg-emerald-500' :
                          stat.status === 'in_ride' ? 'bg-blue-500' :
                          stat.status === 'low_battery' ? 'bg-amber-500' :
                          stat.status === 'maintenance' ? 'bg-red-500' : 'bg-gray-400'
                        }`} />
                        <span className="font-medium capitalize">{stat.status.replace(/_/g, ' ')}</span>
                      </div>
                      <div className="flex items-center gap-4">
                        <span className="text-sm font-medium">{stat.count}</span>
                        <div className="w-32 h-2 bg-muted rounded-full overflow-hidden">
                          <div 
                            className={`h-full ${
                              stat.status === 'available' ? 'bg-emerald-500' :
                              stat.status === 'in_ride' ? 'bg-blue-500' :
                              stat.status === 'low_battery' ? 'bg-amber-500' :
                              stat.status === 'maintenance' ? 'bg-red-500' : 'bg-gray-400'
                            }`}
                            style={{ width: `${(stat.count / Math.max(1, summary.totalVehicles)) * 100}%` }}
                          />
                        </div>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </CardContent>
          </Card>

          <Card>
            <CardHeader>
              <CardTitle>Vehicles by Vertical</CardTitle>
            </CardHeader>
            <CardContent>
              {isLoadingSummary ? (
                <div className="space-y-4">
                  <Skeleton className="h-8 w-full" />
                  <Skeleton className="h-8 w-full" />
                  <Skeleton className="h-8 w-full" />
                </div>
              ) : (
                <div className="space-y-4">
                  {summary?.vehiclesByCategory.map(stat => (
                    <div key={stat.category} className="flex items-center justify-between">
                      <span className="font-medium">{LABELS.vehicleCategory[stat.category]}</span>
                      <div className="flex items-center gap-4">
                        <span className="text-sm font-medium">{stat.count}</span>
                        <div className="w-32 h-2 bg-muted rounded-full overflow-hidden">
                          <div
                            className="h-full bg-primary"
                            style={{ width: `${(stat.count / Math.max(1, summary.totalVehicles)) * 100}%` }}
                          />
                        </div>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </CardContent>
          </Card>

          <Card>
            <CardHeader className="flex flex-row items-center justify-between pb-2">
              <CardTitle>Critical Alerts</CardTitle>
              <Link href="/maintenance" className="text-xs font-medium text-primary hover:underline">
                View all
              </Link>
            </CardHeader>
            <CardContent>
              {isLoadingAlerts ? (
                <div className="space-y-3">
                  <Skeleton className="h-16 w-full" />
                  <Skeleton className="h-16 w-full" />
                </div>
              ) : activeAlerts.length === 0 ? (
                <div className="flex flex-col items-center justify-center py-8 text-center text-muted-foreground">
                  <CheckCircle2 size={32} className="mb-2 text-emerald-500/50" />
                  <p>No critical alerts.</p>
                  <p className="text-xs mt-1">Fleet is running smoothly.</p>
                </div>
              ) : (
                <div className="space-y-3">
                  {activeAlerts.slice(0, 5).map((alert, i) => (
                    <div key={i} className="flex items-start gap-3 p-3 rounded-md bg-destructive/10 border border-destructive/20">
                      <AlertCircle size={16} className="text-destructive mt-0.5 shrink-0" />
                      <div className="min-w-0 flex-1">
                        <div className="flex items-center justify-between mb-1">
                          <span className="font-mono text-sm font-semibold">{alert.vehicleCode}</span>
                          <Badge variant="destructive" className="text-[10px] h-4 px-1.5 py-0 uppercase">
                            {alert.kind.replace(/_/g, ' ')}
                          </Badge>
                        </div>
                        <p className="text-xs text-muted-foreground truncate">{alert.message}</p>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </CardContent>
          </Card>
        </div>
      </div>
    </Shell>
  );
}
