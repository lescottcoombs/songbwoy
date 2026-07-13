import React, { useState } from "react";
import { Shell } from "@/components/shared/shell";
import { 
  useListMaintenanceLogs, 
  useCreateMaintenanceLog, 
  useListAlerts,
  useListVehicles,
  useUpdateVehicle,
  usePermissions
} from "@/hooks/use-fleet";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import {
  Dialog, DialogContent, DialogHeader, DialogTitle, DialogFooter
} from "@/components/ui/dialog";
import {
  Select, SelectContent, SelectItem, SelectTrigger, SelectValue
} from "@/components/ui/select";
import { AlertCircle, Wrench, BatteryCharging, CheckCircle2, FileText, Search } from "lucide-react";
import { MaintenanceType } from "@workspace/api-client-react";
import { useQueryClient } from "@tanstack/react-query";
import { getListMaintenanceLogsQueryKey, getListAlertsQueryKey, getListVehiclesQueryKey } from "@/hooks/use-fleet";
import { toast } from "sonner";
import { format } from "date-fns";
import { Textarea } from "@/components/ui/textarea";

export default function Maintenance() {
  const { data: alerts = [], isLoading: alertsLoading } = useListAlerts();
  const { data: logs = [], isLoading: logsLoading } = useListMaintenanceLogs({ limit: 50 });
  const { data: vehicles = [] } = useListVehicles();
  const queryClient = useQueryClient();

  const createLog = useCreateMaintenanceLog();
  const updateVehicle = useUpdateVehicle();

  const [isLogOpen, setIsLogOpen] = useState(false);
  const [prefillVehicleId, setPrefillVehicleId] = useState<number | undefined>();

  const activeAlerts = alerts.filter(a => a.severity === 'critical');
  const warningAlerts = alerts.filter(a => a.severity === 'warning');

  const handleCreateLog = (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    const fd = new FormData(e.currentTarget);
    const vehicleId = parseInt(fd.get("vehicleId") as string, 10);
    const type = fd.get("type") as MaintenanceType;
    const updateStatus = fd.get("updateStatus") === "on";

    createLog.mutate({
      data: {
        vehicleId,
        type,
        notes: (fd.get("notes") as string) || null,
        performedAt: new Date().toISOString()
      }
    }, {
      onSuccess: () => {
        toast.success("Maintenance logged");
        
        // Optionally resolve the vehicle status to available if requested
        if (updateStatus) {
          updateVehicle.mutate({
            id: vehicleId,
            data: { status: 'available' }
          }, {
            onSuccess: () => {
              queryClient.invalidateQueries({ queryKey: getListVehiclesQueryKey() });
              queryClient.invalidateQueries({ queryKey: getListAlertsQueryKey() });
            }
          });
        }
        
        setIsLogOpen(false);
        queryClient.invalidateQueries({ queryKey: getListMaintenanceLogsQueryKey() });
        queryClient.invalidateQueries({ queryKey: getListAlertsQueryKey() });
      },
      onError: (err: any) => toast.error(err.message)
    });
  };

  const openLogDialog = (vid?: number) => {
    setPrefillVehicleId(vid);
    setIsLogOpen(true);
  };

  return (
    <Shell>
      <div className="p-8 max-w-7xl mx-auto space-y-6">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div>
            <h1 className="text-3xl font-bold tracking-tight">Service & Alerts</h1>
            <p className="text-muted-foreground mt-1">Resolve issues, swap batteries, and track repairs.</p>
          </div>
          <Button onClick={() => openLogDialog()} className="gap-2 bg-emerald-600 hover:bg-emerald-700 text-white">
            <Wrench size={16} /> Log Service
          </Button>
        </div>

        <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
          <Card className="border-destructive/20 shadow-sm overflow-hidden">
            <CardHeader className="bg-destructive/5 pb-4">
              <CardTitle className="flex items-center gap-2 text-destructive">
                <AlertCircle size={20} /> Action Required
                <Badge variant="destructive" className="ml-auto">{activeAlerts.length}</Badge>
              </CardTitle>
            </CardHeader>
            <CardContent className="p-0">
              {alertsLoading ? (
                <div className="p-6 text-center text-muted-foreground">Checking alerts...</div>
              ) : activeAlerts.length === 0 ? (
                <div className="p-8 text-center text-muted-foreground flex flex-col items-center">
                  <CheckCircle2 size={32} className="text-emerald-500 mb-2 opacity-50" />
                  <p>All units clear.</p>
                </div>
              ) : (
                <div className="divide-y">
                  {activeAlerts.map((alert, i) => (
                    <div key={i} className="p-4 flex items-start justify-between hover:bg-muted/30 transition-colors">
                      <div className="space-y-1">
                        <div className="flex items-center gap-2">
                          <span className="font-mono font-bold">{alert.vehicleCode}</span>
                          <Badge variant="outline" className="text-xs capitalize">{alert.kind.replace(/_/g, ' ')}</Badge>
                        </div>
                        <p className="text-sm text-muted-foreground">{alert.message}</p>
                      </div>
                      <Button variant="outline" size="sm" onClick={() => openLogDialog(alert.vehicleId)}>
                        Resolve
                      </Button>
                    </div>
                  ))}
                </div>
              )}
            </CardContent>
          </Card>

          <Card className="shadow-sm overflow-hidden border-amber-500/20">
            <CardHeader className="bg-amber-500/5 pb-4">
              <CardTitle className="flex items-center gap-2 text-amber-700">
                <BatteryCharging size={20} /> Warnings & Low Battery
                <Badge variant="outline" className="ml-auto bg-amber-100 text-amber-800 border-amber-200">{warningAlerts.length}</Badge>
              </CardTitle>
            </CardHeader>
            <CardContent className="p-0">
              {alertsLoading ? (
                <div className="p-6 text-center text-muted-foreground">Checking alerts...</div>
              ) : warningAlerts.length === 0 ? (
                <div className="p-8 text-center text-muted-foreground flex flex-col items-center">
                  <CheckCircle2 size={32} className="text-emerald-500 mb-2 opacity-50" />
                  <p>No active warnings.</p>
                </div>
              ) : (
                <div className="divide-y max-h-[400px] overflow-y-auto">
                  {warningAlerts.map((alert, i) => (
                    <div key={i} className="p-4 flex items-start justify-between hover:bg-muted/30 transition-colors">
                      <div className="space-y-1">
                        <div className="flex items-center gap-2">
                          <span className="font-mono font-bold text-sm">{alert.vehicleCode}</span>
                          <span className="text-xs capitalize font-medium text-amber-700">{alert.kind.replace(/_/g, ' ')}</span>
                        </div>
                        <p className="text-sm text-muted-foreground">{alert.message}</p>
                      </div>
                      <Button variant="ghost" size="sm" onClick={() => openLogDialog(alert.vehicleId)}>
                        Log
                      </Button>
                    </div>
                  ))}
                </div>
              )}
            </CardContent>
          </Card>
        </div>

        <Card>
          <CardHeader>
            <CardTitle className="flex items-center gap-2">
              <HistoryIcon size={20} /> Service Log History
            </CardTitle>
            <CardDescription>Recent maintenance actions performed on the fleet.</CardDescription>
          </CardHeader>
          <CardContent className="p-0">
            {logsLoading ? (
              <div className="p-6 text-center">Loading logs...</div>
            ) : logs.length === 0 ? (
              <div className="p-8 text-center text-muted-foreground">No maintenance logs found.</div>
            ) : (
              <div className="divide-y">
                {logs.map((log) => {
                  const v = vehicles.find(v => v.id === log.vehicleId);
                  return (
                    <div key={log.id} className="p-4 flex flex-col sm:flex-row sm:items-center gap-4">
                      <div className="w-10 h-10 rounded-full bg-muted flex items-center justify-center shrink-0">
                        {log.type === 'battery_swap' ? <BatteryCharging size={18} className="text-emerald-600"/> :
                         log.type === 'repair' ? <Wrench size={18} className="text-primary"/> : 
                         <FileText size={18} className="text-muted-foreground"/>}
                      </div>
                      <div className="flex-1 min-w-0">
                        <div className="flex items-center gap-2 mb-1">
                          <span className="font-mono font-bold">{v ? v.code : `Unit #${log.vehicleId}`}</span>
                          <span className="text-sm font-medium capitalize text-gray-700">{log.type.replace(/_/g, ' ')}</span>
                          <span className="text-xs text-muted-foreground ml-auto whitespace-nowrap">
                            {format(new Date(log.createdAt), "MMM d, HH:mm")}
                          </span>
                        </div>
                        {log.notes && <p className="text-sm text-muted-foreground truncate">{log.notes}</p>}
                        {log.performedByStaffName && (
                          <p className="text-xs text-muted-foreground mt-1">By {log.performedByStaffName}</p>
                        )}
                      </div>
                    </div>
                  )
                })}
              </div>
            )}
          </CardContent>
        </Card>
      </div>

      <Dialog open={isLogOpen} onOpenChange={setIsLogOpen}>
        <DialogContent className="sm:max-w-[450px]">
          <DialogHeader>
            <DialogTitle>Log Maintenance</DialogTitle>
          </DialogHeader>
          <form onSubmit={handleCreateLog} className="space-y-4 pt-4">
            <div className="space-y-2">
              <Label htmlFor="vehicleId">Vehicle</Label>
              <Select name="vehicleId" defaultValue={prefillVehicleId?.toString() || ""} required>
                <SelectTrigger><SelectValue placeholder="Select vehicle" /></SelectTrigger>
                <SelectContent>
                  {vehicles.map(v => (
                    <SelectItem key={v.id} value={v.id.toString()}>{v.code}</SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
            
            <div className="space-y-2">
              <Label htmlFor="type">Service Type</Label>
              <Select name="type" defaultValue="battery_swap" required>
                <SelectTrigger><SelectValue /></SelectTrigger>
                <SelectContent>
                  <SelectItem value="battery_swap">Battery Swap</SelectItem>
                  <SelectItem value="repair">Repair</SelectItem>
                  <SelectItem value="inspection">Inspection</SelectItem>
                  <SelectItem value="other">Other</SelectItem>
                </SelectContent>
              </Select>
            </div>

            <div className="space-y-2">
              <Label htmlFor="notes">Notes (Optional)</Label>
              <Textarea id="notes" name="notes" placeholder="Replaced left brake lever..." className="h-20" />
            </div>

            <div className="flex items-center space-x-2 pt-2">
              <input type="checkbox" id="updateStatus" name="updateStatus" className="rounded border-gray-300 text-primary focus:ring-primary h-4 w-4" defaultChecked />
              <Label htmlFor="updateStatus" className="font-normal cursor-pointer">Mark vehicle as 'Available'</Label>
            </div>

            <DialogFooter className="pt-4">
              <Button type="button" variant="outline" onClick={() => setIsLogOpen(false)}>Cancel</Button>
              <Button type="submit" disabled={createLog.isPending}>{createLog.isPending ? 'Saving...' : 'Submit Log'}</Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>
    </Shell>
  );
}

// Just an icon wrapper for the missing History icon
function HistoryIcon(props: any) {
  return <FileText {...props} />;
}
