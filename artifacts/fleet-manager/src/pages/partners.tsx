import React, { useState } from "react";
import { Shell } from "@/components/shared/shell";
import {
  useListPartners,
  useCreatePartner,
  useUpdatePartner,
  useDeletePartner,
  useListVehicles,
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
import { Switch } from "@/components/ui/switch";
import { Plus, MoreHorizontal, PencilLine, Trash2 } from "lucide-react";
import { Partner } from "@workspace/api-client-react";
import { useQueryClient } from "@tanstack/react-query";
import { getListPartnersQueryKey } from "@/hooks/use-fleet";
import { toast } from "sonner";
import { Badge } from "@/components/ui/badge";
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuLabel, DropdownMenuSeparator, DropdownMenuTrigger } from "@/components/ui/dropdown-menu";
import { Redirect } from "wouter";

export default function Partners() {
  const permissions = usePermissions();
  if (!permissions.canManagePartners) {
    return <Redirect to="/dashboard" />;
  }

  const { data: partners = [], isLoading } = useListPartners();
  const { data: vehicles = [] } = useListVehicles();
  const queryClient = useQueryClient();

  const createMut = useCreatePartner();
  const updateMut = useUpdatePartner();
  const deleteMut = useDeletePartner();

  const [isDialogOpen, setIsDialogOpen] = useState(false);
  const [editPartner, setEditPartner] = useState<Partner | null>(null);

  const vehicleCountFor = (partnerId: number) => vehicles.filter(v => v.partnerId === partnerId).length;

  const handleDelete = (id: number) => {
    if (!confirm("Remove this partner? This only works if no vehicles are assigned to them.")) return;
    deleteMut.mutate({ id }, {
      onSuccess: () => {
        toast.success("Partner removed");
        queryClient.invalidateQueries({ queryKey: getListPartnersQueryKey() });
      },
      onError: (err: any) => toast.error(err.message || "Failed to remove partner")
    });
  };

  const handleSubmit = (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    const fd = new FormData(e.currentTarget);
    const data = {
      name: fd.get("name") as string,
      contactName: (fd.get("contactName") as string) || null,
      contactEmail: (fd.get("contactEmail") as string) || null,
      contactPhone: (fd.get("contactPhone") as string) || null,
      isActive: fd.get("isActive") === "on",
    };

    if (editPartner) {
      updateMut.mutate({ id: editPartner.id, data }, {
        onSuccess: () => {
          toast.success("Partner updated");
          setIsDialogOpen(false);
          setEditPartner(null);
          queryClient.invalidateQueries({ queryKey: getListPartnersQueryKey() });
        },
        onError: (err: any) => toast.error(err.message)
      });
    } else {
      createMut.mutate({ data }, {
        onSuccess: () => {
          toast.success("Partner added");
          setIsDialogOpen(false);
          queryClient.invalidateQueries({ queryKey: getListPartnersQueryKey() });
        },
        onError: (err: any) => toast.error(err.message)
      });
    }
  };

  return (
    <Shell>
      <div className="p-8 max-w-7xl mx-auto space-y-6">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div>
            <h1 className="text-3xl font-bold tracking-tight">Partners</h1>
            <p className="text-muted-foreground mt-1">External companies that supply cars, trucks, or equipment to the fleet. Managed by staff — partners don't have their own login.</p>
          </div>
          <Button onClick={() => { setEditPartner(null); setIsDialogOpen(true); }} className="gap-2">
            <Plus size={16} /> Add Partner
          </Button>
        </div>

        <div className="bg-white border rounded-lg shadow-sm overflow-hidden">
          <Table>
            <TableHeader className="bg-muted/50">
              <TableRow>
                <TableHead>Name</TableHead>
                <TableHead>Contact</TableHead>
                <TableHead>Status</TableHead>
                <TableHead>Vehicles Supplied</TableHead>
                <TableHead className="w-12"></TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {isLoading ? (
                <TableRow><TableCell colSpan={5} className="text-center py-8">Loading partners...</TableCell></TableRow>
              ) : partners.length === 0 ? (
                <TableRow><TableCell colSpan={5} className="text-center py-8 text-muted-foreground">No partners yet.</TableCell></TableRow>
              ) : (
                partners.map(p => (
                  <TableRow key={p.id}>
                    <TableCell className="font-medium">{p.name}</TableCell>
                    <TableCell className="text-xs text-muted-foreground">
                      <div className="flex flex-col gap-0.5">
                        {p.contactName && <span>{p.contactName}</span>}
                        {p.contactEmail && <span>{p.contactEmail}</span>}
                        {p.contactPhone && <span>{p.contactPhone}</span>}
                        {!p.contactName && !p.contactEmail && !p.contactPhone && <span>—</span>}
                      </div>
                    </TableCell>
                    <TableCell>
                      <Badge variant={p.isActive ? "default" : "outline"} className={p.isActive ? "bg-emerald-500 hover:bg-emerald-600 text-white border-transparent" : ""}>
                        {p.isActive ? "Active" : "Inactive"}
                      </Badge>
                    </TableCell>
                    <TableCell>{vehicleCountFor(p.id)}</TableCell>
                    <TableCell>
                      <DropdownMenu>
                        <DropdownMenuTrigger asChild>
                          <Button variant="ghost" className="h-8 w-8 p-0">
                            <MoreHorizontal className="h-4 w-4" />
                          </Button>
                        </DropdownMenuTrigger>
                        <DropdownMenuContent align="end">
                          <DropdownMenuLabel>Actions</DropdownMenuLabel>
                          <DropdownMenuItem onClick={() => { setEditPartner(p); setIsDialogOpen(true); }}>
                            <PencilLine className="mr-2 h-4 w-4" /> Edit
                          </DropdownMenuItem>
                          <DropdownMenuSeparator />
                          <DropdownMenuItem className="text-destructive" onClick={() => handleDelete(p.id)}>
                            <Trash2 className="mr-2 h-4 w-4" /> Remove
                          </DropdownMenuItem>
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

      <Dialog open={isDialogOpen} onOpenChange={(v) => { setIsDialogOpen(v); if (!v) setEditPartner(null); }}>
        <DialogContent className="sm:max-w-[450px]">
          <DialogHeader>
            <DialogTitle>{editPartner ? 'Edit Partner' : 'Add Partner'}</DialogTitle>
          </DialogHeader>
          <form onSubmit={handleSubmit} className="space-y-4 pt-4">
            <div className="space-y-2">
              <Label htmlFor="name">Company Name</Label>
              <Input id="name" name="name" defaultValue={editPartner?.name || ""} required placeholder="e.g. Island Auto Rentals Ltd" />
            </div>
            <div className="space-y-2">
              <Label htmlFor="contactName">Contact Name</Label>
              <Input id="contactName" name="contactName" defaultValue={editPartner?.contactName || ""} placeholder="Optional" />
            </div>
            <div className="grid grid-cols-2 gap-4">
              <div className="space-y-2">
                <Label htmlFor="contactEmail">Contact Email</Label>
                <Input id="contactEmail" name="contactEmail" type="email" defaultValue={editPartner?.contactEmail || ""} placeholder="Optional" />
              </div>
              <div className="space-y-2">
                <Label htmlFor="contactPhone">Contact Phone</Label>
                <Input id="contactPhone" name="contactPhone" defaultValue={editPartner?.contactPhone || ""} placeholder="Optional" />
              </div>
            </div>
            <div className="flex items-center space-x-2 py-2">
              <Switch id="isActive" name="isActive" defaultChecked={editPartner?.isActive !== false} />
              <Label htmlFor="isActive">Active (available to assign to vehicles)</Label>
            </div>
            <DialogFooter className="pt-2">
              <Button type="button" variant="outline" onClick={() => setIsDialogOpen(false)}>Cancel</Button>
              <Button type="submit" disabled={createMut.isPending || updateMut.isPending}>
                {createMut.isPending || updateMut.isPending ? 'Saving...' : 'Save Partner'}
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>
    </Shell>
  );
}
