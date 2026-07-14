import React, { useState } from "react";
import { Shell } from "@/components/shared/shell";
import { 
  useListVehicles, 
  useCreateVehicle, 
  useUpdateVehicle, 
  useDeleteVehicle, 
  useListZones,
  useListRatePlans,
  useListPartners,
  useListVehicleActivity,
  getListVehicleActivityQueryKey,
  usePermissions 
} from "@/hooks/use-fleet";
import { StatusBadge, BatteryIndicator, CategoryBadge, OwnershipBadge } from "@/components/shared/badges";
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
import { Badge } from "@/components/ui/badge";
import { Plus, Search, MoreHorizontal, MapPin, Battery, Settings2, Trash2, Upload, History, Handshake } from "lucide-react";
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuLabel, DropdownMenuSeparator, DropdownMenuTrigger } from "@/components/ui/dropdown-menu";
import { formatDistanceToNow } from "date-fns";
import { VehicleStatus, VehicleCategory, VehicleOwnership, Vehicle } from "@workspace/api-client-react";
import { useQueryClient } from "@tanstack/react-query";
import { getListVehiclesQueryKey } from "@/hooks/use-fleet";
import { toast } from "sonner";
import { Label } from "@/components/ui/label";
import { LABELS, VEHICLE_ATTRIBUTE_FIELDS } from "@/lib/constants";
import { BulkUploadVehiclesDialog } from "@/components/shared/bulk-upload-vehicles-dialog";

const RIDE_CATEGORIES: VehicleCategory[] = ["escooter", "ebike"];

export default function Vehicles() {
  const { data: vehicles = [], isLoading } = useListVehicles();
  const { data: zones = [] } = useListZones();
  const { data: ratePlans = [] } = useListRatePlans();
  const { data: partners = [] } = useListPartners();
  const permissions = usePermissions();
  const queryClient = useQueryClient();

  const createMut = useCreateVehicle();
  const updateMut = useUpdateVehicle();
  const deleteMut = useDeleteVehicle();

  const [search, setSearch] = useState("");
  const [filterStatus, setFilterStatus] = useState<VehicleStatus | "ALL">("ALL");
  const [filterCategory, setFilterCategory] = useState<VehicleCategory | "ALL">("ALL");

  const [isCreateOpen, setIsCreateOpen] = useState(false);
  const [isBulkUploadOpen, setIsBulkUploadOpen] = useState(false);
  const [editVehicle, setEditVehicle] = useState<Vehicle | null>(null);
  const [activityVehicle, setActivityVehicle] = useState<Vehicle | null>(null);

  const filtered = vehicles.filter(v => {
    if (filterStatus !== "ALL" && v.status !== filterStatus) return false;
    if (filterCategory !== "ALL" && v.category !== filterCategory) return false;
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

  const buildPayload = (fd: FormData) => {
    const category = fd.get("category") as VehicleCategory;
    const ownership = fd.get("ownership") as VehicleOwnership;
    const partnerIdRaw = fd.get("partnerId") as string | null;
    const attributes: Record<string, string | number | null> = {};
    for (const field of VEHICLE_ATTRIBUTE_FIELDS[category] ?? []) {
      const raw = (fd.get(`attr_${field.key}`) as string | null)?.trim();
      if (!raw) {
        attributes[field.key] = null;
      } else {
        attributes[field.key] = field.type === "number" ? parseFloat(raw) : raw;
      }
    }
    return {
      code: fd.get("code") as string,
      category,
      status: fd.get("status") as VehicleStatus,
      batteryPercent: parseInt(fd.get("batteryPercent") as string, 10),
      lat: parseFloat(fd.get("lat") as string),
      lng: parseFloat(fd.get("lng") as string),
      locked: fd.get("locked") === "true",
      ownership,
      partnerId: ownership === "partner" && partnerIdRaw && partnerIdRaw !== "none" ? parseInt(partnerIdRaw, 10) : null,
      attributes,
      ratePlanId: fd.get("ratePlanId") && fd.get("ratePlanId") !== "none" ? parseInt(fd.get("ratePlanId") as string, 10) : null,
    };
  };

  const handleCreateSubmit = (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    const fd = new FormData(e.currentTarget);
    createMut.mutate({
      data: buildPayload(fd)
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
      data: buildPayload(fd)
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
            <p className="text-muted-foreground mt-1">Manage escooters, e-bikes, cars, trucks, and equipment across the fleet.</p>
          </div>
          {permissions.canManageVehicles && (
            <div className="flex gap-2">
              <Button variant="outline" onClick={() => setIsBulkUploadOpen(true)} className="gap-2">
                <Upload size={16} /> Bulk Upload Fleet
              </Button>
              <Button onClick={() => setIsCreateOpen(true)} className="gap-2">
                <Plus size={16} /> Add Vehicle
              </Button>
            </div>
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
          <Select value={filterCategory} onValueChange={(v: any) => setFilterCategory(v)}>
            <SelectTrigger className="w-[160px] border-0 shadow-none focus:ring-0 bg-transparent">
              <SelectValue placeholder="All Categories" />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="ALL">All Categories</SelectItem>
              {Object.entries(LABELS.vehicleCategory).map(([value, label]) => (
                <SelectItem key={value} value={value}>{label}</SelectItem>
              ))}
            </SelectContent>
          </Select>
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
                <TableHead>Category</TableHead>
                <TableHead>Status</TableHead>
                <TableHead>Ownership</TableHead>
                <TableHead>Details</TableHead>
                <TableHead>Location</TableHead>
                <TableHead>Lock State</TableHead>
                <TableHead>Last Touched</TableHead>
                <TableHead className="w-12"></TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {isLoading ? (
                <TableRow><TableCell colSpan={9} className="text-center py-8">Loading vehicles...</TableCell></TableRow>
              ) : filtered.length === 0 ? (
                <TableRow><TableCell colSpan={9} className="text-center py-8 text-muted-foreground">No vehicles found.</TableCell></TableRow>
              ) : (
                filtered.map(v => {
                  const partner = partners.find(p => p.id === v.partnerId);
                  const isScooterLike = RIDE_CATEGORIES.includes(v.category);
                  return (
                    <TableRow key={v.id}>
                      <TableCell className="font-mono font-medium">{v.code}</TableCell>
                      <TableCell><CategoryBadge category={v.category} /></TableCell>
                      <TableCell><StatusBadge status={v.status} /></TableCell>
                      <TableCell>
                        <div className="flex flex-col gap-0.5">
                          <OwnershipBadge ownership={v.ownership} />
                          {v.ownership === "partner" && partner && (
                            <span className="text-[11px] text-muted-foreground">{partner.name}</span>
                          )}
                        </div>
                      </TableCell>
                      <TableCell className="text-xs text-muted-foreground">
                        {isScooterLike ? (
                          <BatteryIndicator percent={v.batteryPercent} />
                        ) : (
                          <div className="flex flex-col gap-0.5">
                            {v.attributes?.licensePlate != null && <span className="font-mono">{String(v.attributes.licensePlate)}</span>}
                            {v.attributes?.dailyRate != null && <span>${v.attributes.dailyRate}/day override</span>}
                            {v.attributes?.licensePlate == null && v.attributes?.dailyRate == null && <span>—</span>}
                          </div>
                        )}
                      </TableCell>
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
                      <TableCell>
                        <button
                          type="button"
                          onClick={() => setActivityVehicle(v)}
                          className="flex flex-col gap-0.5 text-left hover:underline"
                          title="View edit history"
                        >
                          {v.lastEditedBySource ? (
                            <Badge
                              variant={v.lastEditedBySource === "partner" ? "outline" : "secondary"}
                              className={`text-[11px] gap-1 w-fit ${v.lastEditedBySource === "partner" ? "border-amber-300 text-amber-800 bg-amber-50" : ""}`}
                            >
                              {v.lastEditedBySource === "partner" ? <Handshake size={11} /> : <Settings2 size={11} />}
                              {v.lastEditedBySource === "partner" ? "Partner" : "Staff"}: {v.lastEditedByLabel}
                            </Badge>
                          ) : (
                            <span className="text-xs text-muted-foreground">No edits yet</span>
                          )}
                          <span className="text-[11px] text-muted-foreground">
                            Pinged {formatDistanceToNow(new Date(v.lastPingAt), { addSuffix: true })}
                          </span>
                        </button>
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
                            <DropdownMenuItem onClick={() => setActivityVehicle(v)}>
                              <History className="mr-2 h-4 w-4" /> View edit history
                            </DropdownMenuItem>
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
                  );
                })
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
        partners={partners}
        onSubmit={editVehicle ? handleEditSubmit : handleCreateSubmit}
        isPending={createMut.isPending || updateMut.isPending}
      />

      <BulkUploadVehiclesDialog
        open={isBulkUploadOpen}
        onOpenChange={setIsBulkUploadOpen}
        partners={partners}
      />

      <VehicleActivityDialog
        vehicle={activityVehicle}
        onOpenChange={(v: boolean) => { if (!v) setActivityVehicle(null); }}
      />
    </Shell>
  );
}

function formatFieldValue(value: unknown): string {
  if (value === null || value === undefined) return "—";
  if (typeof value === "boolean") return value ? "Locked" : "Unlocked";
  return String(value);
}

function VehicleActivityDialog({ vehicle, onOpenChange }: { vehicle: Vehicle | null; onOpenChange: (open: boolean) => void }) {
  const { data, isLoading } = useListVehicleActivity(vehicle?.id ?? 0, {
    query: { queryKey: getListVehicleActivityQueryKey(vehicle?.id ?? 0), enabled: !!vehicle },
  });
  const activity = data?.activity ?? [];

  return (
    <Dialog open={!!vehicle} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-[520px]">
        <DialogHeader>
          <DialogTitle>Edit history{vehicle ? ` — ${vehicle.code}` : ""}</DialogTitle>
        </DialogHeader>
        <div className="max-h-[420px] overflow-y-auto -mx-1 px-1">
          {isLoading ? (
            <p className="text-sm text-muted-foreground py-6 text-center">Loading...</p>
          ) : activity.length === 0 ? (
            <p className="text-sm text-muted-foreground py-6 text-center">No edits recorded for this vehicle yet.</p>
          ) : (
            <ul className="space-y-3">
              {activity.map((entry) => (
                <li key={entry.id} className="border rounded-lg p-3">
                  <div className="flex items-center justify-between gap-2">
                    <Badge
                      variant={entry.source === "partner" ? "outline" : "secondary"}
                      className={`text-[11px] gap-1 ${entry.source === "partner" ? "border-amber-300 text-amber-800 bg-amber-50" : ""}`}
                    >
                      {entry.source === "partner" ? <Handshake size={11} /> : <Settings2 size={11} />}
                      {entry.actorLabel}
                    </Badge>
                    <span className="text-[11px] text-muted-foreground">
                      {formatDistanceToNow(new Date(entry.createdAt), { addSuffix: true })}
                    </span>
                  </div>
                  <ul className="mt-2 space-y-1">
                    {Object.entries(entry.changes as Record<string, { from: unknown; to: unknown }>).map(([field, change]) => (
                      <li key={field} className="text-xs text-muted-foreground">
                        <span className="font-medium text-foreground">{field}</span>: {formatFieldValue(change.from)} → {formatFieldValue(change.to)}
                      </li>
                    ))}
                  </ul>
                </li>
              ))}
            </ul>
          )}
        </div>
      </DialogContent>
    </Dialog>
  );
}

function VehicleDialog({ open, onOpenChange, vehicle, ratePlans, partners, onSubmit, isPending }: any) {
  const isEdit = !!vehicle;
  const [category, setCategory] = useState<VehicleCategory>(vehicle?.category || "escooter");
  const [ownership, setOwnership] = useState<VehicleOwnership>(vehicle?.ownership || "in_house");
  const isScooterLike = RIDE_CATEGORIES.includes(category);

  React.useEffect(() => {
    if (open) {
      setCategory(vehicle?.category || "escooter");
      setOwnership(vehicle?.ownership || "in_house");
    }
  }, [open, vehicle]);

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-[520px]">
        <DialogHeader>
          <DialogTitle>{isEdit ? 'Edit Vehicle' : 'Add Vehicle'}</DialogTitle>
        </DialogHeader>
        <form onSubmit={onSubmit} className="space-y-4 pt-4">
          <div className="grid grid-cols-2 gap-4">
            <div className="space-y-2">
              <Label htmlFor="code">Unit Code / Plate</Label>
              <Input id="code" name="code" defaultValue={vehicle?.code || ""} required placeholder="SCT-123" />
            </div>
            <div className="space-y-2">
              <Label htmlFor="category">Category</Label>
              <Select name="category" value={category} onValueChange={(v: VehicleCategory) => setCategory(v)} required>
                <SelectTrigger><SelectValue /></SelectTrigger>
                <SelectContent>
                  {Object.entries(LABELS.vehicleCategory).map(([value, label]) => (
                    <SelectItem key={value} value={value}>{label}</SelectItem>
                  ))}
                </SelectContent>
              </Select>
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
              <Label htmlFor="locked">Lock State</Label>
              <Select name="locked" defaultValue={vehicle?.locked === false ? "false" : "true"} required>
                <SelectTrigger><SelectValue /></SelectTrigger>
                <SelectContent>
                  <SelectItem value="true">Locked</SelectItem>
                  <SelectItem value="false">Unlocked</SelectItem>
                </SelectContent>
              </Select>
            </div>

            {isScooterLike ? (
              <div className="space-y-2">
                <Label htmlFor="batteryPercent">Battery %</Label>
                <Input id="batteryPercent" name="batteryPercent" type="number" min="0" max="100" defaultValue={vehicle?.batteryPercent ?? 100} required />
              </div>
            ) : (
              <>
                <input type="hidden" name="batteryPercent" value={vehicle?.batteryPercent ?? 100} />
                {(VEHICLE_ATTRIBUTE_FIELDS[category] ?? []).map((field) => (
                  <div className="space-y-2" key={field.key}>
                    <Label htmlFor={`attr_${field.key}`}>{field.label}</Label>
                    <Input
                      id={`attr_${field.key}`}
                      name={`attr_${field.key}`}
                      type={field.type === "number" ? "number" : "text"}
                      min={field.type === "number" ? "0" : undefined}
                      step={field.type === "number" ? "0.01" : undefined}
                      defaultValue={vehicle?.attributes?.[field.key] ?? ""}
                      placeholder={field.placeholder}
                    />
                  </div>
                ))}
              </>
            )}

            <div className="space-y-2">
              <Label htmlFor="lat">Latitude</Label>
              <Input id="lat" name="lat" type="number" step="any" defaultValue={vehicle?.lat || 13.155} required />
            </div>
            <div className="space-y-2">
              <Label htmlFor="lng">Longitude</Label>
              <Input id="lng" name="lng" type="number" step="any" defaultValue={vehicle?.lng || -61.225} required />
            </div>

            <div className="space-y-2">
              <Label htmlFor="ownership">Ownership</Label>
              <Select name="ownership" value={ownership} onValueChange={(v: VehicleOwnership) => setOwnership(v)} required>
                <SelectTrigger><SelectValue /></SelectTrigger>
                <SelectContent>
                  <SelectItem value="in_house">In-House</SelectItem>
                  <SelectItem value="partner">Partner</SelectItem>
                </SelectContent>
              </Select>
            </div>
            {ownership === "partner" && (
              <div className="space-y-2">
                <Label htmlFor="partnerId">Partner</Label>
                <Select name="partnerId" defaultValue={vehicle?.partnerId?.toString() || "none"} required>
                  <SelectTrigger><SelectValue placeholder="Select partner" /></SelectTrigger>
                  <SelectContent>
                    {partners.length === 0 && <SelectItem value="none" disabled>No partners yet</SelectItem>}
                    {partners.map((p: any) => (
                      <SelectItem key={p.id} value={p.id.toString()}>{p.name}</SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
            )}

            <div className="col-span-2 space-y-2">
              <Label htmlFor="ratePlanId">Assign Rate Plan (Optional)</Label>
              <Select name="ratePlanId" defaultValue={vehicle?.ratePlanId?.toString() || "none"}>
                <SelectTrigger><SelectValue placeholder="Default pricing" /></SelectTrigger>
                <SelectContent>
                  <SelectItem value="none">Default Pricing</SelectItem>
                  {ratePlans.map((rp: any) => (
                    <SelectItem key={rp.id} value={rp.id.toString()}>
                      {rp.name} ({rp.pricingModel === "hourly_daily" ? `$${rp.hourlyRate ?? "—"}/hr, $${rp.dailyRate ?? "—"}/day` : `$${rp.perMinuteRate}/min`})
                    </SelectItem>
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
