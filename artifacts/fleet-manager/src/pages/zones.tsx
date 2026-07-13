import React, { useState } from "react";
import { Shell } from "@/components/shared/shell";
import { 
  useListZones, 
  useCreateZone, 
  useUpdateZone, 
  useDeleteZone,
  useListRatePlans,
  usePermissions 
} from "@/hooks/use-fleet";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import {
  Dialog, DialogContent, DialogHeader, DialogTitle, DialogFooter, DialogDescription
} from "@/components/ui/dialog";
import {
  Select, SelectContent, SelectItem, SelectTrigger, SelectValue
} from "@/components/ui/select";
import { MapPin, Plus, Trash2, PencilLine, AlertTriangle } from "lucide-react";
import { ZoneType, ZonePoint, Zone } from "@workspace/api-client-react";
import { useQueryClient } from "@tanstack/react-query";
import { getListZonesQueryKey } from "@/hooks/use-fleet";
import { toast } from "sonner";
import { LABELS } from "@/lib/constants";

export default function Zones() {
  const { data: zones = [], isLoading } = useListZones();
  const { data: ratePlans = [] } = useListRatePlans();
  const permissions = usePermissions();
  const queryClient = useQueryClient();

  const createMut = useCreateZone();
  const updateMut = useUpdateZone();
  const deleteMut = useDeleteZone();

  const [isDialogOpen, setIsDialogOpen] = useState(false);
  const [editZone, setEditZone] = useState<Zone | null>(null);

  const handleDelete = (id: number) => {
    if (!confirm("Delete this zone?")) return;
    deleteMut.mutate({ id }, {
      onSuccess: () => {
        toast.success("Zone deleted");
        queryClient.invalidateQueries({ queryKey: getListZonesQueryKey() });
      },
      onError: (err: any) => toast.error(err.message)
    });
  };

  return (
    <Shell>
      <div className="p-8 max-w-7xl mx-auto space-y-6">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div>
            <h1 className="text-3xl font-bold tracking-tight">Geofence Zones</h1>
            <p className="text-muted-foreground mt-1">Manage operating areas, parking hubs, and restricted zones.</p>
          </div>
          {permissions.canManageZones && (
            <Button onClick={() => { setEditZone(null); setIsDialogOpen(true); }} className="gap-2">
              <Plus size={16} /> Create Zone
            </Button>
          )}
        </div>

        {isLoading ? (
          <div className="py-12 text-center text-muted-foreground">Loading zones...</div>
        ) : zones.length === 0 ? (
          <div className="py-12 text-center border rounded-lg bg-white border-dashed">
            <MapPin size={32} className="mx-auto text-muted-foreground mb-3" />
            <h3 className="text-lg font-medium">No zones defined</h3>
            <p className="text-sm text-muted-foreground mb-4">Create your first operating area.</p>
            {permissions.canManageZones && (
              <Button onClick={() => { setEditZone(null); setIsDialogOpen(true); }}>Create Zone</Button>
            )}
          </div>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
            {zones.map((zone) => {
              const rp = ratePlans.find(r => r.id === zone.ratePlanId);
              return (
                <Card key={zone.id} className="flex flex-col">
                  <CardHeader className="pb-3 border-b bg-muted/20">
                    <div className="flex justify-between items-start">
                      <div className="space-y-1 text-left">
                        <CardTitle className="text-lg">{zone.name}</CardTitle>
                        <Badge variant={
                          zone.type === 'operating_area' ? 'default' :
                          zone.type === 'parking_hub' ? 'secondary' : 'destructive'
                        }>
                          {LABELS.zoneType[zone.type]}
                        </Badge>
                      </div>
                      {permissions.canManageZones && (
                        <div className="flex gap-1">
                          <Button variant="ghost" size="icon" className="h-8 w-8" onClick={() => { setEditZone(zone); setIsDialogOpen(true); }}>
                            <PencilLine size={14} />
                          </Button>
                          <Button variant="ghost" size="icon" className="h-8 w-8 text-destructive hover:bg-destructive/10" onClick={() => handleDelete(zone.id)}>
                            <Trash2 size={14} />
                          </Button>
                        </div>
                      )}
                    </div>
                  </CardHeader>
                  <CardContent className="pt-4 flex-1 flex flex-col gap-4">
                    <div className="flex items-start gap-2 text-sm">
                      <MapPin size={16} className="mt-0.5 text-muted-foreground shrink-0" />
                      <div>
                        <div className="font-medium">Boundary Polygon</div>
                        <div className="text-muted-foreground text-xs">{zone.boundary.length} coordinate points</div>
                      </div>
                    </div>
                    {rp && (
                      <div className="bg-primary/5 border border-primary/10 rounded-md p-2.5 text-sm mt-auto">
                        <div className="font-medium text-primary mb-0.5">Assigned Pricing</div>
                        <div>{rp.name} (${rp.perMinuteRate}/min)</div>
                      </div>
                    )}
                  </CardContent>
                </Card>
              );
            })}
          </div>
        )}
      </div>

      <ZoneDialog 
        open={isDialogOpen}
        onOpenChange={setIsDialogOpen}
        zone={editZone}
        ratePlans={ratePlans}
        onSave={(data: any) => {
          if (editZone) {
            updateMut.mutate({ id: editZone.id, data }, {
              onSuccess: () => {
                toast.success("Zone updated");
                setIsDialogOpen(false);
                queryClient.invalidateQueries({ queryKey: getListZonesQueryKey() });
              },
              onError: (err: any) => toast.error(err.message)
            });
          } else {
            createMut.mutate({ data: data as any }, {
              onSuccess: () => {
                toast.success("Zone created");
                setIsDialogOpen(false);
                queryClient.invalidateQueries({ queryKey: getListZonesQueryKey() });
              },
              onError: (err: any) => toast.error(err.message)
            });
          }
        }}
        isPending={createMut.isPending || updateMut.isPending}
      />
    </Shell>
  );
}

function ZoneDialog({ open, onOpenChange, zone, ratePlans, onSave, isPending }: any) {
  const isEdit = !!zone;
  
  // Local state for the polygon points to allow dynamic adding/removing
  const [points, setPoints] = useState<ZonePoint[]>(
    zone?.boundary || [
      { lat: 13.155, lng: -61.225 },
      { lat: 13.155, lng: -61.220 },
      { lat: 13.150, lng: -61.220 },
      { lat: 13.150, lng: -61.225 },
    ]
  );

  // Reset points when dialog opens/closes
  React.useEffect(() => {
    if (open) {
      setPoints(zone?.boundary || [
        { lat: 13.155, lng: -61.225 },
        { lat: 13.155, lng: -61.220 },
        { lat: 13.150, lng: -61.220 },
        { lat: 13.150, lng: -61.225 },
      ]);
    }
  }, [open, zone]);

  const handleSubmit = (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    if (points.length < 3) {
      toast.error("A zone must have at least 3 points");
      return;
    }
    
    const fd = new FormData(e.currentTarget);
    const ratePlanIdRaw = fd.get("ratePlanId");
    
    onSave({
      name: fd.get("name") as string,
      type: fd.get("type") as ZoneType,
      boundary: points,
      ratePlanId: ratePlanIdRaw && ratePlanIdRaw !== "none" ? parseInt(ratePlanIdRaw as string, 10) : null
    });
  };

  const updatePoint = (index: number, field: 'lat'|'lng', val: string) => {
    const newPoints = [...points];
    newPoints[index] = { ...newPoints[index], [field]: parseFloat(val) || 0 };
    setPoints(newPoints);
  };

  const removePoint = (index: number) => {
    if (points.length <= 3) {
      toast.error("Minimum 3 points required");
      return;
    }
    setPoints(points.filter((_, i) => i !== index));
  };

  const addPoint = () => {
    const last = points[points.length - 1];
    setPoints([...points, { lat: last.lat - 0.001, lng: last.lng }]);
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-[600px] max-h-[90vh] overflow-y-auto">
        <DialogHeader>
          <DialogTitle>{isEdit ? 'Edit Zone' : 'Create Zone'}</DialogTitle>
          <DialogDescription>Define the geofenced area using latitude/longitude points.</DialogDescription>
        </DialogHeader>
        <form onSubmit={handleSubmit} className="space-y-6 pt-2">
          <div className="grid grid-cols-2 gap-4">
            <div className="space-y-2">
              <Label htmlFor="name">Zone Name</Label>
              <Input id="name" name="name" defaultValue={zone?.name || ""} required placeholder="Downtown Hub" />
            </div>
            <div className="space-y-2">
              <Label htmlFor="type">Zone Type</Label>
              <Select name="type" defaultValue={zone?.type || "operating_area"} required>
                <SelectTrigger><SelectValue /></SelectTrigger>
                <SelectContent>
                  <SelectItem value="operating_area">Operating Area</SelectItem>
                  <SelectItem value="parking_hub">Parking Hub</SelectItem>
                  <SelectItem value="no_ride">No Ride Area</SelectItem>
                  <SelectItem value="no_parking">No Parking Area</SelectItem>
                </SelectContent>
              </Select>
            </div>
            <div className="col-span-2 space-y-2">
              <Label htmlFor="ratePlanId">Zone Pricing (Optional)</Label>
              <Select name="ratePlanId" defaultValue={zone?.ratePlanId?.toString() || "none"}>
                <SelectTrigger><SelectValue placeholder="Inherit default pricing" /></SelectTrigger>
                <SelectContent>
                  <SelectItem value="none">Inherit Default</SelectItem>
                  {ratePlans.map((rp: any) => (
                    <SelectItem key={rp.id} value={rp.id.toString()}>{rp.name}</SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
          </div>
          
          <div className="space-y-3">
            <div className="flex items-center justify-between">
              <Label>Boundary Polygon</Label>
              <Button type="button" variant="outline" size="sm" onClick={addPoint} className="h-7 text-xs">
                <Plus size={14} className="mr-1" /> Add Point
              </Button>
            </div>
            
            <div className="border rounded-md divide-y bg-muted/10">
              {points.map((pt, i) => (
                <div key={i} className="flex items-center gap-3 p-2">
                  <div className="text-xs font-mono text-muted-foreground w-6 text-center">{i+1}.</div>
                  <div className="flex-1 flex gap-2">
                    <Input 
                      type="number" step="any" placeholder="Lat" className="h-8 font-mono text-sm" 
                      value={pt.lat} onChange={e => updatePoint(i, 'lat', e.target.value)} required
                    />
                    <Input 
                      type="number" step="any" placeholder="Lng" className="h-8 font-mono text-sm" 
                      value={pt.lng} onChange={e => updatePoint(i, 'lng', e.target.value)} required
                    />
                  </div>
                  <Button type="button" variant="ghost" size="icon" className="h-8 w-8 text-destructive hover:bg-destructive/10 shrink-0" onClick={() => removePoint(i)}>
                    <Trash2 size={14} />
                  </Button>
                </div>
              ))}
            </div>
            <p className="text-[10px] text-muted-foreground">
              Points must be ordered sequentially around the perimeter (clockwise or counter-clockwise) to form a valid closed polygon.
            </p>
          </div>

          <DialogFooter>
            <Button type="button" variant="outline" onClick={() => onOpenChange(false)}>Cancel</Button>
            <Button type="submit" disabled={isPending}>{isPending ? 'Saving...' : 'Save Zone'}</Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
