import React, { useState } from "react";
import { Shell } from "@/components/shared/shell";
import { useOrgContext } from "@/contexts/org-context";
import {
  useListOrganizations,
  useCreateOrganization,
  useGetOrganizationsRollupSummary,
  usePermissions,
  getListOrganizationsQueryKey,
} from "@/hooks/use-fleet";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import {
  Dialog, DialogContent, DialogHeader, DialogTitle, DialogFooter, DialogDescription, DialogTrigger,
} from "@/components/ui/dialog";
import {
  Select, SelectContent, SelectItem, SelectTrigger, SelectValue,
} from "@/components/ui/select";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { Badge } from "@/components/ui/badge";
import { Building2, Plus } from "lucide-react";
import { useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { Redirect } from "wouter";

export default function Organizations() {
  const permissions = usePermissions();
  const { isHeadOffice } = useOrgContext();
  if (!isHeadOffice) {
    return <Redirect to="/dashboard" />;
  }

  const { data: organizations = [], isLoading } = useListOrganizations();
  const { data: rollup, isLoading: isLoadingRollup } = useGetOrganizationsRollupSummary();
  const queryClient = useQueryClient();
  const createMut = useCreateOrganization();

  const [isDialogOpen, setIsDialogOpen] = useState(false);
  const [name, setName] = useState("");
  const [slug, setSlug] = useState("");
  const [parentOrgId, setParentOrgId] = useState<string>("");

  const resetForm = () => {
    setName("");
    setSlug("");
    setParentOrgId("");
  };

  const handleCreate = () => {
    if (!name.trim() || !slug.trim() || !parentOrgId) {
      toast.error("Name, slug, and parent organization are required");
      return;
    }
    createMut.mutate(
      { data: { name: name.trim(), slug: slug.trim(), parentOrgId: Number(parentOrgId) } },
      {
        onSuccess: () => {
          toast.success("Organization created");
          queryClient.invalidateQueries({ queryKey: getListOrganizationsQueryKey() });
          setIsDialogOpen(false);
          resetForm();
        },
        onError: (err: any) => toast.error(err.message),
      },
    );
  };

  return (
    <Shell>
      <div className="p-8 max-w-5xl mx-auto space-y-8">
        <div className="flex items-center justify-between">
          <div>
            <h1 className="text-3xl font-bold tracking-tight">Organizations</h1>
            <p className="text-muted-foreground mt-1">
              Head-office view of every organization in your hierarchy.
            </p>
          </div>
          {permissions.canManageOrganizations && (
            <Dialog open={isDialogOpen} onOpenChange={(open) => { setIsDialogOpen(open); if (!open) resetForm(); }}>
              <DialogTrigger asChild>
                <Button className="gap-2">
                  <Plus size={16} /> New Organization
                </Button>
              </DialogTrigger>
              <DialogContent>
                <DialogHeader>
                  <DialogTitle>Create Organization</DialogTitle>
                  <DialogDescription>
                    Add a new regional or country organization under one you control.
                  </DialogDescription>
                </DialogHeader>
                <div className="space-y-4 py-2">
                  <div className="space-y-1.5">
                    <Label htmlFor="org-name">Name</Label>
                    <Input id="org-name" value={name} onChange={(e) => setName(e.target.value)} placeholder="e.g. Barbados Ops" />
                  </div>
                  <div className="space-y-1.5">
                    <Label htmlFor="org-slug">Slug</Label>
                    <Input
                      id="org-slug"
                      value={slug}
                      onChange={(e) => setSlug(e.target.value.toLowerCase().replace(/[^a-z0-9-]/g, "-"))}
                      placeholder="e.g. barbados-ops"
                    />
                  </div>
                  <div className="space-y-1.5">
                    <Label>Parent Organization</Label>
                    <Select value={parentOrgId} onValueChange={setParentOrgId}>
                      <SelectTrigger>
                        <SelectValue placeholder="Select parent org" />
                      </SelectTrigger>
                      <SelectContent>
                        {organizations.map((org) => (
                          <SelectItem key={org.id} value={String(org.id)}>{org.name}</SelectItem>
                        ))}
                      </SelectContent>
                    </Select>
                  </div>
                </div>
                <DialogFooter>
                  <Button variant="outline" onClick={() => setIsDialogOpen(false)}>Cancel</Button>
                  <Button onClick={handleCreate} disabled={createMut.isPending}>
                    {createMut.isPending ? "Creating..." : "Create"}
                  </Button>
                </DialogFooter>
              </DialogContent>
            </Dialog>
          )}
        </div>

        <Card>
          <CardHeader>
            <CardTitle>Combined Fleet Summary</CardTitle>
          </CardHeader>
          <CardContent>
            {isLoadingRollup ? (
              <p className="text-sm text-muted-foreground">Loading rollup...</p>
            ) : (
              <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
                <SummaryStat label="Total Vehicles" value={rollup?.combined.totalVehicles} />
                <SummaryStat label="Active Rides" value={rollup?.combined.activeRidesCount} />
                <SummaryStat label="Revenue Today" value={`$${(rollup?.combined.revenueTodayTotal ?? 0).toFixed(2)}`} />
                <SummaryStat label="Open Alerts" value={rollup?.combined.openAlertsCount} />
              </div>
            )}
          </CardContent>
        </Card>

        <div className="bg-white border rounded-lg shadow-sm overflow-hidden">
          <Table>
            <TableHeader className="bg-muted/50">
              <TableRow>
                <TableHead>Organization</TableHead>
                <TableHead>Slug</TableHead>
                <TableHead>Vehicles</TableHead>
                <TableHead>Active Rides</TableHead>
                <TableHead>Revenue Today</TableHead>
                <TableHead>Alerts</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {isLoading || isLoadingRollup ? (
                <TableRow><TableCell colSpan={6} className="text-center py-8">Loading organizations...</TableCell></TableRow>
              ) : organizations.length === 0 ? (
                <TableRow><TableCell colSpan={6} className="text-center py-8 text-muted-foreground">No organizations found.</TableCell></TableRow>
              ) : (
                organizations.map((org) => {
                  const orgSummary = rollup?.byOrg.find((s) => s.orgId === org.id);
                  return (
                    <TableRow key={org.id}>
                      <TableCell className="font-medium flex items-center gap-2">
                        {org.parentOrgId === null ? <Building2 size={14} className="text-primary" /> : null}
                        {org.name}
                        {org.parentOrgId === null && (
                          <Badge variant="secondary" className="text-[10px] uppercase">Head Office</Badge>
                        )}
                      </TableCell>
                      <TableCell className="text-muted-foreground font-mono text-xs">{org.slug}</TableCell>
                      <TableCell>{orgSummary?.totalVehicles ?? "-"}</TableCell>
                      <TableCell>{orgSummary?.activeRidesCount ?? "-"}</TableCell>
                      <TableCell>{orgSummary ? `$${orgSummary.revenueTodayTotal.toFixed(2)}` : "-"}</TableCell>
                      <TableCell>{orgSummary?.openAlertsCount ?? "-"}</TableCell>
                    </TableRow>
                  );
                })
              )}
            </TableBody>
          </Table>
        </div>
      </div>
    </Shell>
  );
}

function SummaryStat({ label, value }: { label: string; value: React.ReactNode }) {
  return (
    <div>
      <div className="text-xs text-muted-foreground uppercase tracking-wide">{label}</div>
      <div className="text-2xl font-bold mt-1">{value ?? "-"}</div>
    </div>
  );
}
