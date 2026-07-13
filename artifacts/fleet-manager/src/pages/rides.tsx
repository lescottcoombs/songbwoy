import React, { useState } from "react";
import { Shell } from "@/components/shared/shell";
import { useListRides, useListVehicles, useCreateRide, useUpdateRide, usePermissions } from "@/hooks/use-fleet";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { 
  Table, TableBody, TableCell, TableHead, TableHeader, TableRow 
} from "@/components/ui/table";
import {
  Dialog, DialogContent, DialogHeader, DialogTitle, DialogFooter
} from "@/components/ui/dialog";
import {
  Select, SelectContent, SelectItem, SelectTrigger, SelectValue
} from "@/components/ui/select";
import { Badge } from "@/components/ui/badge";
import { Play, Square, XCircle } from "lucide-react";
import { RideStatus } from "@workspace/api-client-react";
import { useQueryClient } from "@tanstack/react-query";
import { getListRidesQueryKey, getListVehiclesQueryKey } from "@/hooks/use-fleet";
import { toast } from "sonner";
import { format, formatDistance } from "date-fns";

export default function Rides() {
  const { data: rides = [], isLoading } = useListRides({ limit: 100 });
  const { data: vehicles = [] } = useListVehicles();
  const permissions = usePermissions();
  const queryClient = useQueryClient();

  const createMut = useCreateRide();
  const updateMut = useUpdateRide();

  const [isStartOpen, setIsStartOpen] = useState(false);
  const [filterStatus, setFilterStatus] = useState<RideStatus | "ALL">("ALL");

  const filtered = rides.filter(r => filterStatus === "ALL" || r.status === filterStatus);

  const handleStartRide = (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    const fd = new FormData(e.currentTarget);
    const vehicleId = parseInt(fd.get("vehicleId") as string, 10);
    const vehicle = vehicles.find(v => v.id === vehicleId);
    
    if (!vehicle) return;

    createMut.mutate({
      data: {
        vehicleId,
        riderName: fd.get("riderName") as string,
        startLat: vehicle.lat,
        startLng: vehicle.lng,
      }
    }, {
      onSuccess: () => {
        toast.success("Ride started");
        setIsStartOpen(false);
        queryClient.invalidateQueries({ queryKey: getListRidesQueryKey() });
        queryClient.invalidateQueries({ queryKey: getListVehiclesQueryKey() });
      },
      onError: (err: any) => toast.error(err.message)
    });
  };

  const handleEndRide = (id: number, vehicleId: number, status: 'completed' | 'cancelled') => {
    const vehicle = vehicles.find(v => v.id === vehicleId);
    
    updateMut.mutate({
      id,
      data: {
        status,
        endLat: vehicle?.lat,
        endLng: vehicle?.lng,
        endedAt: new Date().toISOString(),
        // Mocking fare/distance for ops tool override
        distanceMeters: Math.floor(Math.random() * 2000) + 100,
        fare: status === 'completed' ? Math.floor(Math.random() * 500) / 100 + 1 : 0
      }
    }, {
      onSuccess: () => {
        toast.success(`Ride ${status}`);
        queryClient.invalidateQueries({ queryKey: getListRidesQueryKey() });
        queryClient.invalidateQueries({ queryKey: getListVehiclesQueryKey() });
      },
      onError: (err: any) => toast.error(err.message)
    });
  };

  // Rides are for the escooter/e-bike vertical; cars/trucks/equipment go through Bookings instead.
  const activeVehicles = vehicles.filter(v => v.status === 'available' && (v.category === 'escooter' || v.category === 'ebike'));

  return (
    <Shell>
      <div className="p-8 max-w-7xl mx-auto space-y-6">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div>
            <h1 className="text-3xl font-bold tracking-tight">Trip History</h1>
            <p className="text-muted-foreground mt-1">Live and historical escooter/e-bike ride records. Car, truck & equipment rentals are tracked under Bookings.</p>
          </div>
          {permissions.canManageRides && (
            <Button onClick={() => setIsStartOpen(true)} className="gap-2">
              <Play size={16} /> Force Start Ride
            </Button>
          )}
        </div>

        <div className="flex items-center gap-4 bg-white p-3 rounded-lg border shadow-sm w-fit">
          <Select value={filterStatus} onValueChange={(v: any) => setFilterStatus(v)}>
            <SelectTrigger className="w-[180px] border-0 shadow-none focus:ring-0 bg-transparent">
              <SelectValue placeholder="All Statuses" />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="ALL">All Statuses</SelectItem>
              <SelectItem value="in_progress">In Progress</SelectItem>
              <SelectItem value="completed">Completed</SelectItem>
              <SelectItem value="cancelled">Cancelled</SelectItem>
            </SelectContent>
          </Select>
        </div>

        <div className="bg-white border rounded-lg shadow-sm overflow-hidden">
          <Table>
            <TableHeader className="bg-muted/50">
              <TableRow>
                <TableHead>Vehicle</TableHead>
                <TableHead>Rider</TableHead>
                <TableHead>Status</TableHead>
                <TableHead>Time</TableHead>
                <TableHead>Duration / Dist</TableHead>
                <TableHead>Fare</TableHead>
                <TableHead className="w-24"></TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {isLoading ? (
                <TableRow><TableCell colSpan={7} className="text-center py-8">Loading rides...</TableCell></TableRow>
              ) : filtered.length === 0 ? (
                <TableRow><TableCell colSpan={7} className="text-center py-8 text-muted-foreground">No rides found.</TableCell></TableRow>
              ) : (
                filtered.map(r => (
                  <TableRow key={r.id}>
                    <TableCell className="font-mono font-medium">{r.vehicleCode}</TableCell>
                    <TableCell>{r.riderName}</TableCell>
                    <TableCell>
                      <Badge variant={
                        r.status === 'in_progress' ? 'secondary' : 
                        r.status === 'completed' ? 'default' : 'outline'
                      } className={r.status === 'in_progress' ? 'bg-blue-500 text-white hover:bg-blue-600' : ''}>
                        {r.status.replace('_', ' ')}
                      </Badge>
                    </TableCell>
                    <TableCell className="text-xs">
                      <div>{format(new Date(r.startedAt), "MMM d, HH:mm")}</div>
                      {r.endedAt && <div className="text-muted-foreground">to {format(new Date(r.endedAt), "HH:mm")}</div>}
                    </TableCell>
                    <TableCell className="text-xs">
                      {r.status === 'in_progress' ? (
                        <span className="text-blue-600 animate-pulse font-medium">
                          {formatDistance(new Date(r.startedAt), new Date())}
                        </span>
                      ) : (
                        <div>
                          <div>{r.durationSeconds ? Math.round(r.durationSeconds / 60) + ' min' : '-'}</div>
                          <div className="text-muted-foreground">{r.distanceMeters ? (r.distanceMeters / 1000).toFixed(1) + ' km' : ''}</div>
                        </div>
                      )}
                    </TableCell>
                    <TableCell className="font-medium">
                      {r.fare !== null ? `$${r.fare.toFixed(2)}` : '-'}
                    </TableCell>
                    <TableCell>
                      {r.status === 'in_progress' && permissions.canManageRides && (
                        <div className="flex gap-1">
                          <Button variant="ghost" size="icon" className="h-8 w-8 text-emerald-600" title="Complete Ride" onClick={() => handleEndRide(r.id, r.vehicleId, 'completed')}>
                            <Square size={14} />
                          </Button>
                          <Button variant="ghost" size="icon" className="h-8 w-8 text-destructive" title="Cancel Ride" onClick={() => handleEndRide(r.id, r.vehicleId, 'cancelled')}>
                            <XCircle size={14} />
                          </Button>
                        </div>
                      )}
                    </TableCell>
                  </TableRow>
                ))
              )}
            </TableBody>
          </Table>
        </div>
      </div>

      <Dialog open={isStartOpen} onOpenChange={setIsStartOpen}>
        <DialogContent className="sm:max-w-[400px]">
          <DialogHeader>
            <DialogTitle>Force Start Ride</DialogTitle>
          </DialogHeader>
          <form onSubmit={handleStartRide} className="space-y-4 pt-4">
            <div className="space-y-2">
              <Label htmlFor="vehicleId">Available Vehicle</Label>
              <Select name="vehicleId" required>
                <SelectTrigger><SelectValue placeholder="Select vehicle" /></SelectTrigger>
                <SelectContent>
                  {activeVehicles.map(v => (
                    <SelectItem key={v.id} value={v.id.toString()}>{v.code}</SelectItem>
                  ))}
                  {activeVehicles.length === 0 && (
                    <SelectItem value="none" disabled>No available vehicles</SelectItem>
                  )}
                </SelectContent>
              </Select>
            </div>
            
            <div className="space-y-2">
              <Label htmlFor="riderName">Rider Name / ID</Label>
              <Input id="riderName" name="riderName" required placeholder="Guest Rider" />
            </div>

            <DialogFooter className="pt-4">
              <Button type="button" variant="outline" onClick={() => setIsStartOpen(false)}>Cancel</Button>
              <Button type="submit" disabled={createMut.isPending || activeVehicles.length === 0}>
                {createMut.isPending ? 'Starting...' : 'Start Ride'}
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>
    </Shell>
  );
}
