import React, { useState } from "react";
import { Shell } from "@/components/shared/shell";
import { 
  useListVehicles, 
  useCreateVehicle, 
  useUpdateVehicle, 
  useDeleteVehicle, 
  useListZones,
  useListRatePlans,
  usePermissions 
} from "@/hooks/use-fleet";
import { StatusBadge, BatteryIndicator } from "@/components/shared/badges";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { 
  Table, TableBody, TableCell, TableHead, TableHeader, TableRow 
} from "@/components/ui/table";
import {
  Dialog, DialogContent, DialogHeader, DialogTitle, DialogTrigger, DialogFooter
} from "@/components/ui/dialog";
import {
  Select, SelectContent, SelectItem, SelectTrigger, SelectValue
} from "@/components/ui/select";
import { Plus, Search, MoreHorizontal, MapPin, Battery, Settings2, Trash2 } from "lucide-react";
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuLabel, DropdownMenuSeparator, DropdownMenuTrigger } from "@/components/ui/dropdown-menu";
import { formatDistanceToNow } from "date-fns";
import { VehicleStatus, Vehicle } from "@workspace/api-client-react";
import { useQueryClient } from "@tanstack/react-query";
import { getListVehiclesQueryKey } from "@/hooks/use-fleet";
import { toast } from "sonner";
import { Label } from "@/components/ui/label";

export default function Vehicles() {
  const { data: vehicles = [], isLoading } = useListVehicles();
  const { data: zones = [] } = useListZones();
  const { data: ratePlans = [] } = useListRatePlans();
  const permissions = usePermissions();
  const queryClient = useQueryClient();

  const createMut = useCreateVehicle();
  const updateMut = useUpdateVehicle();
  const deleteMut = useDeleteVehicle();

  const [search, setSearch] = useState("");
  const [filterStatus, setFilterStatus] = useState<VehicleStatus | "ALL">("ALL");

  const [isCreateOpen, setIsCreateOpen] = useState(false);
  const [editVehicle, setEditVehicle] = useState<Vehicle | null>(null);

  const filtered = vehicles.filter(v => {
    if (filterStatus !== "ALL" && v.status !== filterStatus) return false;
    if (search && !v.code.toLowerCase().includes(search.toLowerCase())) return false;
    return true;
  });

  const handleDelete = (id: number) => {
    if (!confirm("Are you sure you want to delete this vehicle? This cannot be undone.")) return;
    deleteMut.mutate({ id }, {
      onSuccess: () => {
        toast.success("Vehicle deleted");
        queryClient.invalidateQueries({ queryKey: getListVehiclesQueryKey() });
      },
      onError: (err: any) => toast.error(`Failed to delete: ${err.message || "Unknown error"}`)
    });
  };

  const handleCreateSubmit = (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    const fd = new FormData(e.currentTarget);
    createMut.mutate({
      data: {
        code: fd.get("code") as string,
        status: fd.get("status") as VehicleStatus,
        batteryPercent: parseInt(fd.get("batteryPercent") as string, 10),
        lat: parseFloat(fd.get("lat") as string),
        lng: parseFloat(fd.get("lng") as string),
        locked: fd.get("locked") === "true",
        ratePlanId: fd.get("ratePlanId") && fd.get("ratePlanId") !== "none" ? parseInt(fd.get("ratePlanId") as string, 10) : undefined
      }
    }, {
      onSuccess: () => {
        toast.success("Vehicle created");
        setIsCreateOpen(false);
        queryClient.invalidateQueries({ queryKey: getListVehiclesQueryKey() });
      },
      onError: (err: any) => toast.error(err.message || "Failed to create vehicle")
    });
  };

  const handleEditSubmit = (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    if (!editVehicle) return;
    const fd = new FormData(e.currentTarget);
    updateMut.mutate({
      id: editVehicle.id,
      data: {
        code: fd.get("code") as string,
        status: fd.get("status") as VehicleStatus,
        batteryPercent: parseInt(fd.get("batteryPercent") as string, 10),
        lat: parseFloat(fd.get("lat") as string),
        lng: parseFloat(fd.get("lng") as string),
        locked: fd.get("locked") === "true",
        ratePlanId: fd.get("ratePlanId") && fd.get("ratePlanId") !== "none" ? parseInt(fd.get("ratePlanId") as string, 10) : null
      }
    }, {
      onSuccess: () => {
        toast.success("Vehicle updated");
        setEditVehicle(null);
        queryClient.invalidateQueries({ queryKey: getListVehiclesQueryKey() });
      },
      onError: (err: any) => toast.error(err.message || "Failed to update vehicle")
    });
  };

  return (
    <Shell>
      <div className="p-8 max-w-7xl mx-auto space-y-6">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div>
            <h1 className="text-3xl font-bold tracking-tight">Vehicles</h1>
            <p className="text-muted-foreground mt-1">Manage the scooter fleet inventory and state.</p>
          </div>
          {permissions.canManageVehicles && (
            <Button onClick={() => setIsCreateOpen(true)} className="gap-2">
              <Plus size={16} /> Add Vehicle
            </Button>
          )}
        </div>

        <div className="flex flex-col sm:flex-row items-center gap-4 bg-white p-3 rounded-lg border shadow-sm">
          <div className="relative flex-1">
            <Search className="absolute left-2.5 top-2.5 h-4 w-4 text-muted-foreground" />
            <Input 
              placeholder="Search by code (e.g. SCT-014)..." 
              className="pl-9 bg-transparent border-0 shadow-none focus-visible:ring-0"
              value={search}
              onChange={e => setSearch(e.target.value)}
            />
          </div>
          <div className="h-8 w-px bg-border hidden sm:block"></div>
          <Select value={filterStatus} onValueChange={(v: any) => setFilterStatus(v)}>
            <SelectTrigger className="w-[180px] border-0 shadow-none focus:ring-0 bg-transparent">
              <SelectValue placeholder="All Statuses" />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="ALL">All Statuses</SelectItem>
              <SelectItem value="available">Available</SelectItem>
              <SelectItem value="in_ride">In Ride</SelectItem>
              <SelectItem value="low_battery">Low Battery</SelectItem>
              <SelectItem value="maintenance">Maintenance</SelectItem>
              <SelectItem value="out_of_service">Out of Service</SelectItem>
            </SelectContent>
          </Select>
        </div>

        <div className="bg-white border rounded-lg shadow-sm overflow-hidden">
          <Table>
            <TableHeader className="bg-muted/50">
              <TableRow>
                <TableHead className="w-32">Unit Code</TableHead>
                <TableHead>Status</TableHead>
                <TableHead>Battery</TableHead>
                <TableHead>Location</TableHead>
                <TableHead>Lock State</TableHead>
                <TableHead>Last Ping</TableHead>
                <TableHead className="w-12"></TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {isLoading ? (
                <TableRow><TableCell colSpan={7} className="text-center py-8">Loading vehicles...</TableCell></TableRow>
              ) : filtered.length === 0 ? (
                <TableRow><TableCell colSpan={7} className="text-center py-8 text-muted-foreground">No vehicles found.</TableCell></TableRow>
              ) : (
                filtered.map(v => (
                  <TableRow key={v.id}>
                    <TableCell className="font-mono font-medium">{v.code}</TableCell>
                    <TableCell><StatusBadge status={v.status} /></TableCell>
                    <TableCell><BatteryIndicator percent={v.batteryPercent} /></TableCell>
                    <TableCell>
                      <div className="text-xs text-muted-foreground flex flex-col gap-0.5">
                        <span>{v.lat.toFixed(4)}, {v.lng.toFixed(4)}</span>
                        {v.withinZoneIds.length > 0 && (
                          <span className="font-medium text-primary">
                            In Zone
                          </span>
                        )}
                      </div>
                    </TableCell>
                    <TableCell>
                      <div className={`text-xs font-medium px-2 py-1 rounded inline-flex ${v.locked ? 'bg-gray-100 text-gray-700' : 'bg-amber-100 text-amber-800'}`}>
                        {v.locked ? 'Locked' : 'Unlocked'}
                      </div>
                    </TableCell>
                    <TableCell className="text-xs text-muted-foreground">
                      {formatDistanceToNow(new Date(v.lastPingAt), { addSuffix: true })}
                    </TableCell>
                    <TableCell>
                      <DropdownMenu>
                        <DropdownMenuTrigger asChild>
                          <Button variant="ghost" className="h-8 w-8 p-0">
                            <MoreHorizontal className="h-4 w-4" />
                          </Button>
                        </DropdownMenuTrigger>
                        <DropdownMenuContent align="end">
                          <DropdownMenuLabel>Actions</DropdownMenuLabel>
                          {permissions.canUpdateVehicleState && (
                            <DropdownMenuItem onClick={() => setEditVehicle(v)}>
                              <Settings2 className="mr-2 h-4 w-4" /> Edit details
                            </DropdownMenuItem>
                          )}
                          {permissions.canManageVehicles && (
                            <>
                              <DropdownMenuSeparator />
                              <DropdownMenuItem className="text-destructive" onClick={() => handleDelete(v.id)}>
                                <Trash2 className="mr-2 h-4 w-4" /> Delete vehicle
                              </DropdownMenuItem>
                            </>
                          )}
                        </DropdownMenuContent>
                      </DropdownMenu>
                    </TableCell>
                  </TableRow>
                ))
              )}
            </TableBody>
          </Table>
        </div>
      </div>

      <VehicleDialog 
        open={isCreateOpen || !!editVehicle}
        onOpenChange={(v: boolean) => { if (!v) { setIsCreateOpen(false); setEditVehicle(null); } }}
        vehicle={editVehicle}
        ratePlans={ratePlans}
        onSubmit={editVehicle ? handleEditSubmit : handleCreateSubmit}
        isPending={createMut.isPending || updateMut.isPending}
      />
    </Shell>
  );
}

function VehicleDialog({ open, onOpenChange, vehicle, ratePlans, onSubmit, isPending }: any) {
  const isEdit = !!vehicle;
  
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-[500px]">
        <DialogHeader>
          <DialogTitle>{isEdit ? 'Edit Vehicle' : 'Add Vehicle'}</DialogTitle>
        </DialogHeader>
        <form onSubmit={onSubmit} className="space-y-4 pt-4">
          <div className="grid grid-cols-2 gap-4">
            <div className="space-y-2">
              <Label htmlFor="code">Unit Code</Label>
              <Input id="code" name="code" defaultValue={vehicle?.code || ""} required placeholder="SCT-123" />
            </div>
            <div className="space-y-2">
              <Label htmlFor="status">Status</Label>
              <Select name="status" defaultValue={vehicle?.status || "available"} required>
                <SelectTrigger><SelectValue /></SelectTrigger>
                <SelectContent>
                  <SelectItem value="available">Available</SelectItem>
                  <SelectItem value="in_ride">In Ride</SelectItem>
                  <SelectItem value="low_battery">Low Battery</SelectItem>
                  <SelectItem value="maintenance">Maintenance</SelectItem>
                  <SelectItem value="out_of_service">Out of Service</SelectItem>
                </SelectContent>
              </Select>
            </div>
            <div className="space-y-2">
              <Label htmlFor="batteryPercent">Battery %</Label>
              <Input id="batteryPercent" name="batteryPercent" type="number" min="0" max="100" defaultValue={vehicle?.batteryPercent ?? 100} required />
            </div>
            <div className="space-y-2">
              <Label htmlFor="locked">Lock State</Label>
              <Select name="locked" defaultValue={vehicle?.locked === false ? "false" : "true"} required>
                <SelectTrigger><SelectValue /></SelectTrigger>
                <SelectContent>
                  <SelectItem value="true">Locked</SelectItem>
                  <SelectItem value="false">Unlocked</SelectItem>
                </SelectContent>
              </Select>
            </div>
            <div className="space-y-2">
              <Label htmlFor="lat">Latitude</Label>
              <Input id="lat" name="lat" type="number" step="any" defaultValue={vehicle?.lat || 13.155} required />
            </div>
            <div className="space-y-2">
              <Label htmlFor="lng">Longitude</Label>
              <Input id="lng" name="lng" type="number" step="any" defaultValue={vehicle?.lng || -61.225} required />
            </div>
            <div className="col-span-2 space-y-2">
              <Label htmlFor="ratePlanId">Assign Rate Plan (Optional)</Label>
              <Select name="ratePlanId" defaultValue={vehicle?.ratePlanId?.toString() || "none"}>
                <SelectTrigger><SelectValue placeholder="Default pricing" /></SelectTrigger>
                <SelectContent>
                  <SelectItem value="none">Default Pricing</SelectItem>
                  {ratePlans.map((rp: any) => (
                    <SelectItem key={rp.id} value={rp.id.toString()}>{rp.name} (${rp.perMinuteRate}/min)</SelectItem>
                  ))}
                </SelectContent>
              </Select>
              <p className="text-[10px] text-muted-foreground">Override zone/default pricing for this specific vehicle.</p>
            </div>
          </div>
          <DialogFooter className="pt-4">
            <Button type="button" variant="outline" onClick={() => onOpenChange(false)}>Cancel</Button>
            <Button type="submit" disabled={isPending}>{isPending ? 'Saving...' : 'Save Vehicle'}</Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
