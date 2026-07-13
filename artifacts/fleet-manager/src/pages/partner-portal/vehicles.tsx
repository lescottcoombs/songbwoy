import React, { useState } from "react";
import { useAuth } from "@clerk/react";
import {
  useGetPartnerPortalMe,
  useListPartnerPortalVehicles,
  useUpdatePartnerPortalVehicle,
  getListPartnerPortalVehiclesQueryKey,
} from "@/hooks/use-fleet";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogFooter } from "@/components/ui/dialog";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { CategoryBadge } from "@/components/shared/badges";
import { CarFront, LogOut, PencilLine } from "lucide-react";
import { BRAND, LABELS } from "@/lib/constants";
import { PartnerPortalVehicleStatus, Vehicle } from "@workspace/api-client-react";
import { useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";

const EDITABLE_STATUSES: PartnerPortalVehicleStatus[] = ["available", "maintenance", "out_of_service"];

function PartnerPortalStatusBadge({ status }: { status: string }) {
  const className: Record<string, string> = {
    available: "bg-emerald-500 text-white",
    in_ride: "bg-blue-500 text-white",
    low_battery: "bg-amber-500 text-white",
    maintenance: "bg-red-500 text-white",
    out_of_service: "bg-gray-200 text-gray-700",
  };
  return (
    <span className={`inline-flex items-center rounded-full px-2.5 py-0.5 text-xs font-medium ${className[status] ?? "bg-gray-200"}`}>
      {LABELS.status[status as keyof typeof LABELS.status] ?? status}
    </span>
  );
}

export default function PartnerPortalVehicles() {
  const { signOut } = useAuth();
  const { data: me } = useGetPartnerPortalMe();
  const { data: vehicles = [], isLoading } = useListPartnerPortalVehicles();
  const updateMut = useUpdatePartnerPortalVehicle();
  const queryClient = useQueryClient();

  const [editVehicle, setEditVehicle] = useState<Vehicle | null>(null);

  const handleSubmit = (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    if (!editVehicle) return;
    const fd = new FormData(e.currentTarget);
    const licensePlate = (fd.get("licensePlate") as string)?.trim() || null;
    const dailyRateRaw = fd.get("dailyRate") as string;
    const dailyRate = dailyRateRaw ? Number(dailyRateRaw) : null;
    const status = fd.get("status") as PartnerPortalVehicleStatus;

    updateMut.mutate(
      { id: editVehicle.id, data: { attributes: { licensePlate, dailyRate }, status } },
      {
        onSuccess: () => {
          toast.success("Vehicle updated");
          setEditVehicle(null);
          queryClient.invalidateQueries({ queryKey: getListPartnerPortalVehiclesQueryKey() });
        },
        onError: (err: any) => toast.error(err.message || "Failed to update vehicle"),
      },
    );
  };

  return (
    <div className="min-h-screen w-full bg-background">
      <header className="h-16 flex items-center justify-between px-6 border-b bg-white">
        <div className="flex items-center gap-2 font-bold text-xl tracking-tight">
          <div className="w-8 h-8 rounded bg-primary flex items-center justify-center text-white">
            <CarFront size={20} />
          </div>
          {BRAND.shortName} Partner Portal
        </div>
        <div className="flex items-center gap-4">
          <div className="text-right">
            <div className="text-sm font-medium">{me?.partnerName}</div>
            <div className="text-xs text-muted-foreground">{me?.email}</div>
          </div>
          <Button variant="outline" size="sm" className="gap-2" onClick={() => signOut()}>
            <LogOut size={14} /> Sign Out
          </Button>
        </div>
      </header>

      <div className="p-8 max-w-6xl mx-auto space-y-6">
        <div>
          <h1 className="text-3xl font-bold tracking-tight">Your Vehicles</h1>
          <p className="text-muted-foreground mt-1">
            Keep the license plate, daily rate, and availability current for the vehicles you supply. Other details
            (pricing plan, category, location) are managed by fleet staff.
          </p>
        </div>

        <div className="bg-white border rounded-lg shadow-sm overflow-hidden">
          <Table>
            <TableHeader className="bg-muted/50">
              <TableRow>
                <TableHead>Unit</TableHead>
                <TableHead>Category</TableHead>
                <TableHead>License Plate</TableHead>
                <TableHead>Daily Rate</TableHead>
                <TableHead>Status</TableHead>
                <TableHead className="w-12"></TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {isLoading ? (
                <TableRow><TableCell colSpan={6} className="text-center py-8">Loading vehicles...</TableCell></TableRow>
              ) : vehicles.length === 0 ? (
                <TableRow><TableCell colSpan={6} className="text-center py-8 text-muted-foreground">You don't have any vehicles yet. Contact fleet staff to get set up.</TableCell></TableRow>
              ) : (
                vehicles.map((v) => (
                  <TableRow key={v.id}>
                    <TableCell className="font-medium font-mono">{v.code}</TableCell>
                    <TableCell><CategoryBadge category={v.category} /></TableCell>
                    <TableCell>{v.attributes?.licensePlate ? String(v.attributes.licensePlate) : "—"}</TableCell>
                    <TableCell>{typeof v.attributes?.dailyRate === "number" ? `${v.attributes.dailyRate.toFixed(2)}` : "—"}</TableCell>
                    <TableCell><PartnerPortalStatusBadge status={v.status} /></TableCell>
                    <TableCell>
                      <Button variant="ghost" size="sm" className="gap-1.5" onClick={() => setEditVehicle(v)}>
                        <PencilLine size={14} /> Edit
                      </Button>
                    </TableCell>
                  </TableRow>
                ))
              )}
            </TableBody>
          </Table>
        </div>
      </div>

      <Dialog open={!!editVehicle} onOpenChange={(v) => { if (!v) setEditVehicle(null); }}>
        <DialogContent className="sm:max-w-[420px]">
          <DialogHeader>
            <DialogTitle>Update {editVehicle?.code}</DialogTitle>
          </DialogHeader>
          <form onSubmit={handleSubmit} className="space-y-4 pt-4">
            <div className="space-y-2">
              <Label htmlFor="licensePlate">License Plate</Label>
              <Input id="licensePlate" name="licensePlate" defaultValue={editVehicle?.attributes?.licensePlate ? String(editVehicle.attributes.licensePlate) : ""} placeholder="e.g. ABC-1234" />
            </div>
            <div className="space-y-2">
              <Label htmlFor="dailyRate">Daily Rate ($)</Label>
              <Input id="dailyRate" name="dailyRate" type="number" min="0" step="0.01" defaultValue={typeof editVehicle?.attributes?.dailyRate === "number" ? editVehicle.attributes.dailyRate : ""} />
            </div>
            <div className="space-y-2">
              <Label htmlFor="status">Status</Label>
              <Select name="status" defaultValue={editVehicle && EDITABLE_STATUSES.includes(editVehicle.status as PartnerPortalVehicleStatus) ? editVehicle.status : "available"}>
                <SelectTrigger id="status"><SelectValue /></SelectTrigger>
                <SelectContent>
                  {EDITABLE_STATUSES.map((s) => (
                    <SelectItem key={s} value={s}>{LABELS.status[s]}</SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
            <DialogFooter className="pt-2">
              <Button type="button" variant="outline" onClick={() => setEditVehicle(null)}>Cancel</Button>
              <Button type="submit" disabled={updateMut.isPending}>{updateMut.isPending ? "Saving..." : "Save"}</Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>
    </div>
  );
}
