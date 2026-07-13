import { useState } from "react";
import { useListPartnerPortalVehicles, useUpdatePartnerPortalVehicle, getListPartnerPortalVehiclesQueryKey, getListPartnerPortalNotificationsQueryKey } from "@workspace/api-client-react";
import type { Vehicle, PartnerPortalVehicleStatus } from "@workspace/api-client-react";
import { useQueryClient } from "@tanstack/react-query";
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from "@/components/ui/card";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Skeleton } from "@/components/ui/skeleton";
import { Edit2, Battery, MapPin } from "lucide-react";
import { toast } from "sonner";

export default function DashboardVehicles() {
  const queryClient = useQueryClient();
  const { data: vehicles, isLoading } = useListPartnerPortalVehicles();
  const updateVehicle = useUpdatePartnerPortalVehicle();
  
  const [editingVehicle, setEditingVehicle] = useState<Vehicle | null>(null);
  const [status, setStatus] = useState<PartnerPortalVehicleStatus | undefined>();
  const [attributesStr, setAttributesStr] = useState("");

  const getStatusBadge = (status: string) => {
    switch (status) {
      case "available": return <Badge variant="success">Available</Badge>;
      case "in_ride": return <Badge variant="default" className="bg-blue-500 hover:bg-blue-600">In Ride</Badge>;
      case "low_battery": return <Badge variant="warning">Low Battery</Badge>;
      case "maintenance": return <Badge variant="destructive">Maintenance</Badge>;
      case "out_of_service": return <Badge variant="secondary">Out of Service</Badge>;
      default: return <Badge variant="outline">{status}</Badge>;
    }
  };

  const handleEditClick = (vehicle: Vehicle) => {
    setEditingVehicle(vehicle);
    setStatus(vehicle.status as PartnerPortalVehicleStatus);
    setAttributesStr(vehicle.attributes ? JSON.stringify(vehicle.attributes, null, 2) : "{}");
  };

  const handleSave = () => {
    if (!editingVehicle) return;

    let parsedAttributes = undefined;
    if (attributesStr.trim()) {
      try {
        parsedAttributes = JSON.parse(attributesStr);
        if (typeof parsedAttributes !== 'object' || parsedAttributes === null) {
          throw new Error("Attributes must be a JSON object");
        }
      } catch (err) {
        toast.error("Invalid JSON format for attributes.");
        return;
      }
    }

    updateVehicle.mutate(
      { 
        id: editingVehicle.id, 
        data: { 
          status: status,
          attributes: parsedAttributes
        } 
      },
      {
        onSuccess: () => {
          toast.success("Vehicle updated successfully");
          queryClient.invalidateQueries({ queryKey: getListPartnerPortalVehiclesQueryKey() });
          queryClient.invalidateQueries({ queryKey: getListPartnerPortalNotificationsQueryKey() });
          setEditingVehicle(null);
        },
        onError: (err: any) => {
          toast.error(err.message || "Failed to update vehicle");
        }
      }
    );
  };

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-3xl font-display font-bold tracking-tight">My Fleet</h1>
        <p className="text-muted-foreground mt-1">Manage your supplied vehicles, check their status, and update settings.</p>
      </div>

      <Card>
        <CardHeader className="pb-4">
          <CardTitle>All Vehicles</CardTitle>
        </CardHeader>
        <CardContent className="p-0">
          {isLoading ? (
            <div className="p-6 space-y-4">
              {[...Array(5)].map((_, i) => (
                <Skeleton key={i} className="h-12 w-full" />
              ))}
            </div>
          ) : !vehicles?.length ? (
            <div className="p-12 text-center text-muted-foreground">
              <p>No vehicles found. Once your fleet is onboarded by our staff, they will appear here.</p>
            </div>
          ) : (
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>Code</TableHead>
                  <TableHead>Category</TableHead>
                  <TableHead>Status</TableHead>
                  <TableHead>Location</TableHead>
                  <TableHead>Battery</TableHead>
                  <TableHead className="text-right">Actions</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {vehicles.map((v) => (
                  <TableRow key={v.id}>
                    <TableCell className="font-medium">{v.code}</TableCell>
                    <TableCell className="capitalize">{v.category}</TableCell>
                    <TableCell>{getStatusBadge(v.status)}</TableCell>
                    <TableCell>
                      <div className="flex items-center text-muted-foreground text-xs">
                        <MapPin className="w-3 h-3 mr-1" />
                        {v.lat.toFixed(4)}, {v.lng.toFixed(4)}
                      </div>
                    </TableCell>
                    <TableCell>
                      <div className="flex items-center gap-2">
                        <div className="w-16 h-2 bg-muted rounded-full overflow-hidden">
                          <div 
                            className={`h-full ${v.batteryPercent > 20 ? 'bg-success' : 'bg-destructive'}`} 
                            style={{ width: `${v.batteryPercent}%` }} 
                          />
                        </div>
                        <span className="text-xs text-muted-foreground">{v.batteryPercent}%</span>
                      </div>
                    </TableCell>
                    <TableCell className="text-right">
                      <Button variant="ghost" size="sm" onClick={() => handleEditClick(v)}>
                        <Edit2 className="w-4 h-4 mr-2" />
                        Edit
                      </Button>
                    </TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          )}
        </CardContent>
      </Card>

      <Dialog open={!!editingVehicle} onOpenChange={(open) => !open && setEditingVehicle(null)}>
        <DialogContent className="sm:max-w-[425px]">
          <DialogHeader>
            <DialogTitle>Edit Vehicle {editingVehicle?.code}</DialogTitle>
            <DialogDescription>
              Update operational status or specific attributes like license plates and rates.
            </DialogDescription>
          </DialogHeader>
          <div className="grid gap-4 py-4">
            <div className="grid gap-2">
              <Label htmlFor="status">Operational Status</Label>
              <Select 
                value={status} 
                onValueChange={(val) => setStatus(val as PartnerPortalVehicleStatus)}
              >
                <SelectTrigger>
                  <SelectValue placeholder="Select status" />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="available">Available</SelectItem>
                  <SelectItem value="maintenance">Maintenance</SelectItem>
                  <SelectItem value="out_of_service">Out of Service</SelectItem>
                  {/* Keep the current value if it's not one of the allowed settable ones, but disable it */}
                  {editingVehicle?.status === "in_ride" && <SelectItem value="in_ride" disabled>In Ride (Controlled by system)</SelectItem>}
                  {editingVehicle?.status === "low_battery" && <SelectItem value="low_battery" disabled>Low Battery (Controlled by system)</SelectItem>}
                </SelectContent>
              </Select>
              <p className="text-[0.8rem] text-muted-foreground">Only operational statuses can be changed manually.</p>
            </div>
            
            <div className="grid gap-2">
              <Label htmlFor="attributes">Attributes (JSON)</Label>
              <textarea
                id="attributes"
                className="flex min-h-[120px] w-full rounded-md border border-input bg-background px-3 py-2 text-sm font-mono placeholder:text-muted-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
                value={attributesStr}
                onChange={(e) => setAttributesStr(e.target.value)}
                placeholder='{"licensePlate": "ABC-123"}'
              />
              <p className="text-[0.8rem] text-muted-foreground">Edit category-specific fields (e.g. licensePlate, dailyRate).</p>
            </div>
          </div>
          <DialogFooter>
            <Button variant="outline" onClick={() => setEditingVehicle(null)}>Cancel</Button>
            <Button onClick={handleSave} disabled={updateVehicle.isPending}>
              {updateVehicle.isPending ? "Saving..." : "Save changes"}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}
