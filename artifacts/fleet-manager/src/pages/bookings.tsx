import React, { useState } from "react";
import { Shell } from "@/components/shared/shell";
import {
  useListBookings,
  useCreateBooking,
  useUpdateBooking,
  useListVehicles,
  useListRatePlans,
  usePermissions,
} from "@/hooks/use-fleet";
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
import { Plus, Play, Square, XCircle } from "lucide-react";
import { BookingStatus, BookingRateType } from "@workspace/api-client-react";
import { useQueryClient } from "@tanstack/react-query";
import { getListBookingsQueryKey, getListVehiclesQueryKey } from "@/hooks/use-fleet";
import { toast } from "sonner";
import { format } from "date-fns";
import { LABELS, BOOKABLE_CATEGORIES } from "@/lib/constants";

export default function Bookings() {
  const { data: bookings = [], isLoading } = useListBookings({ limit: 100 });
  const { data: vehicles = [] } = useListVehicles();
  const { data: ratePlans = [] } = useListRatePlans();
  const permissions = usePermissions();
  const queryClient = useQueryClient();

  const createMut = useCreateBooking();
  const updateMut = useUpdateBooking();

  const [isCreateOpen, setIsCreateOpen] = useState(false);
  const [filterStatus, setFilterStatus] = useState<BookingStatus | "ALL">("ALL");

  const filtered = bookings.filter(b => filterStatus === "ALL" || b.status === filterStatus);

  const bookableVehicles = vehicles.filter(v => BOOKABLE_CATEGORIES.includes(v.category as any) && v.status === "available");

  const handleCreate = (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    const fd = new FormData(e.currentTarget);
    const vehicleId = parseInt(fd.get("vehicleId") as string, 10);
    const vehicle = vehicles.find(v => v.id === vehicleId);
    if (!vehicle) return;

    const rateType = fd.get("rateType") as BookingRateType;
    const rate = parseFloat(fd.get("rate") as string);
    const startAt = fd.get("startAt") as string;
    const plannedEndAt = fd.get("plannedEndAt") as string;

    createMut.mutate({
      data: {
        vehicleId,
        customerName: fd.get("customerName") as string,
        rateType,
        rate,
        startAt: new Date(startAt).toISOString(),
        plannedEndAt: new Date(plannedEndAt).toISOString(),
      }
    }, {
      onSuccess: () => {
        toast.success("Booking reserved");
        setIsCreateOpen(false);
        queryClient.invalidateQueries({ queryKey: getListBookingsQueryKey() });
        queryClient.invalidateQueries({ queryKey: getListVehiclesQueryKey() });
      },
      onError: (err: any) => toast.error(err.message || "Failed to create booking")
    });
  };

  const handleTransition = (id: number, status: "active" | "completed" | "cancelled") => {
    updateMut.mutate({ id, data: { status } }, {
      onSuccess: () => {
        toast.success(`Booking ${status}`);
        queryClient.invalidateQueries({ queryKey: getListBookingsQueryKey() });
        queryClient.invalidateQueries({ queryKey: getListVehiclesQueryKey() });
      },
      onError: (err: any) => toast.error(err.message || "Failed to update booking")
    });
  };

  return (
    <Shell>
      <div className="p-8 max-w-7xl mx-auto space-y-6">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div>
            <h1 className="text-3xl font-bold tracking-tight">Bookings</h1>
            <p className="text-muted-foreground mt-1">Hourly/daily rentals for cars, trucks, and equipment. Escooter/e-bike rides are tracked separately.</p>
          </div>
          {permissions.canManageBookings && (
            <Button onClick={() => setIsCreateOpen(true)} className="gap-2">
              <Plus size={16} /> New Booking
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
              {Object.entries(LABELS.bookingStatus).map(([value, label]) => (
                <SelectItem key={value} value={value}>{label}</SelectItem>
              ))}
            </SelectContent>
          </Select>
        </div>

        <div className="bg-white border rounded-lg shadow-sm overflow-hidden">
          <Table>
            <TableHeader className="bg-muted/50">
              <TableRow>
                <TableHead>Vehicle</TableHead>
                <TableHead>Customer</TableHead>
                <TableHead>Status</TableHead>
                <TableHead>Rate</TableHead>
                <TableHead>Window</TableHead>
                <TableHead>Cost</TableHead>
                <TableHead className="w-32"></TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {isLoading ? (
                <TableRow><TableCell colSpan={7} className="text-center py-8">Loading bookings...</TableCell></TableRow>
              ) : filtered.length === 0 ? (
                <TableRow><TableCell colSpan={7} className="text-center py-8 text-muted-foreground">No bookings found.</TableCell></TableRow>
              ) : (
                filtered.map(b => (
                  <TableRow key={b.id}>
                    <TableCell className="font-mono font-medium">{b.vehicleCode}</TableCell>
                    <TableCell>{b.customerName}</TableCell>
                    <TableCell>
                      <Badge variant={
                        b.status === 'active' ? 'secondary' :
                        b.status === 'completed' ? 'default' : 'outline'
                      } className={b.status === 'active' ? 'bg-blue-500 text-white hover:bg-blue-600' : ''}>
                        {LABELS.bookingStatus[b.status]}
                      </Badge>
                    </TableCell>
                    <TableCell className="text-xs">
                      ${b.rate.toFixed(2)}/{b.rateType === "hourly" ? "hr" : "day"}
                    </TableCell>
                    <TableCell className="text-xs">
                      <div>{format(new Date(b.startAt), "MMM d, HH:mm")}</div>
                      <div className="text-muted-foreground">to {format(new Date(b.plannedEndAt), "MMM d, HH:mm")}</div>
                    </TableCell>
                    <TableCell className="font-medium">
                      {b.totalCost !== null ? `$${b.totalCost.toFixed(2)}` : '-'}
                    </TableCell>
                    <TableCell>
                      {permissions.canManageBookings && (
                        <div className="flex gap-1">
                          {b.status === 'reserved' && (
                            <>
                              <Button variant="ghost" size="icon" className="h-8 w-8 text-blue-600" title="Start rental" onClick={() => handleTransition(b.id, 'active')}>
                                <Play size={14} />
                              </Button>
                              <Button variant="ghost" size="icon" className="h-8 w-8 text-destructive" title="Cancel" onClick={() => handleTransition(b.id, 'cancelled')}>
                                <XCircle size={14} />
                              </Button>
                            </>
                          )}
                          {b.status === 'active' && (
                            <Button variant="ghost" size="icon" className="h-8 w-8 text-emerald-600" title="Complete rental" onClick={() => handleTransition(b.id, 'completed')}>
                              <Square size={14} />
                            </Button>
                          )}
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

      <Dialog open={isCreateOpen} onOpenChange={setIsCreateOpen}>
        <DialogContent className="sm:max-w-[450px]">
          <DialogHeader>
            <DialogTitle>New Booking</DialogTitle>
          </DialogHeader>
          <form onSubmit={handleCreate} className="space-y-4 pt-4">
            <div className="space-y-2">
              <Label htmlFor="vehicleId">Vehicle</Label>
              <Select name="vehicleId" required>
                <SelectTrigger><SelectValue placeholder="Select vehicle" /></SelectTrigger>
                <SelectContent>
                  {bookableVehicles.map(v => (
                    <SelectItem key={v.id} value={v.id.toString()}>{v.code} ({LABELS.vehicleCategory[v.category]})</SelectItem>
                  ))}
                  {bookableVehicles.length === 0 && (
                    <SelectItem value="none" disabled>No available cars/trucks/equipment</SelectItem>
                  )}
                </SelectContent>
              </Select>
            </div>
            <div className="space-y-2">
              <Label htmlFor="customerName">Customer Name</Label>
              <Input id="customerName" name="customerName" required placeholder="Guest customer" />
            </div>
            <div className="grid grid-cols-2 gap-4">
              <div className="space-y-2">
                <Label htmlFor="rateType">Rate Type</Label>
                <Select name="rateType" defaultValue="daily" required>
                  <SelectTrigger><SelectValue /></SelectTrigger>
                  <SelectContent>
                    <SelectItem value="hourly">Hourly</SelectItem>
                    <SelectItem value="daily">Daily</SelectItem>
                  </SelectContent>
                </Select>
              </div>
              <div className="space-y-2">
                <Label htmlFor="rate">Rate ($)</Label>
                <Input id="rate" name="rate" type="number" step="0.01" min="0" required placeholder="e.g. 65.00" />
              </div>
            </div>
            <div className="grid grid-cols-2 gap-4">
              <div className="space-y-2">
                <Label htmlFor="startAt">Start</Label>
                <Input id="startAt" name="startAt" type="datetime-local" required />
              </div>
              <div className="space-y-2">
                <Label htmlFor="plannedEndAt">Planned End</Label>
                <Input id="plannedEndAt" name="plannedEndAt" type="datetime-local" required />
              </div>
            </div>
            <DialogFooter className="pt-4">
              <Button type="button" variant="outline" onClick={() => setIsCreateOpen(false)}>Cancel</Button>
              <Button type="submit" disabled={createMut.isPending || bookableVehicles.length === 0}>
                {createMut.isPending ? 'Reserving...' : 'Reserve Booking'}
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>
    </Shell>
  );
}
