import React, { useState } from "react";
import { Shell } from "@/components/shared/shell";
import {
  useListPartnerApplications,
  useApprovePartnerApplication,
  useRejectPartnerApplication,
  getListPartnerApplicationsQueryKey,
  getListPartnersQueryKey,
  usePermissions,
} from "@/hooks/use-fleet";
import { Button } from "@/components/ui/button";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import {
  Table, TableBody, TableCell, TableHead, TableHeader, TableRow
} from "@/components/ui/table";
import {
  Dialog, DialogContent, DialogHeader, DialogTitle, DialogFooter
} from "@/components/ui/dialog";
import { Badge } from "@/components/ui/badge";
import { Check, X } from "lucide-react";
import { PartnerApplication } from "@workspace/api-client-react";
import { useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { Redirect } from "wouter";

function statusBadge(status: PartnerApplication["status"]) {
  if (status === "approved") {
    return <Badge className="bg-emerald-500 hover:bg-emerald-600 text-white border-transparent">Approved</Badge>;
  }
  if (status === "rejected") {
    return <Badge variant="outline" className="text-destructive border-destructive/40">Rejected</Badge>;
  }
  return <Badge variant="outline">Pending</Badge>;
}

function RejectDialog({
  application,
  open,
  onOpenChange,
}: {
  application: PartnerApplication | null;
  open: boolean;
  onOpenChange: (open: boolean) => void;
}) {
  const queryClient = useQueryClient();
  const rejectMut = useRejectPartnerApplication();

  const handleSubmit = (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    if (!application) return;
    const fd = new FormData(e.currentTarget);
    const reviewNote = (fd.get("reviewNote") as string)?.trim() || undefined;
    rejectMut.mutate(
      { id: application.id, data: { reviewNote } },
      {
        onSuccess: () => {
          toast.success("Application rejected");
          onOpenChange(false);
          queryClient.invalidateQueries({ queryKey: getListPartnerApplicationsQueryKey() });
        },
        onError: (err: any) => toast.error(err.message || "Failed to reject application"),
      },
    );
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-[450px]">
        <DialogHeader>
          <DialogTitle>Reject Application — {application?.companyName}</DialogTitle>
        </DialogHeader>
        <form onSubmit={handleSubmit} className="space-y-4 pt-2">
          <div className="space-y-2">
            <Label htmlFor="reviewNote">Note (optional, sent to the applicant's record)</Label>
            <Textarea id="reviewNote" name="reviewNote" placeholder="e.g. Outside our current service area" />
          </div>
          <DialogFooter className="pt-2">
            <Button type="button" variant="outline" onClick={() => onOpenChange(false)}>Cancel</Button>
            <Button type="submit" variant="destructive" disabled={rejectMut.isPending}>
              {rejectMut.isPending ? "Rejecting..." : "Reject Application"}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}

export default function PartnerApplications() {
  const permissions = usePermissions();
  if (!permissions.canReviewPartnerApplications) {
    return <Redirect to="/dashboard" />;
  }

  const { data: applications = [], isLoading } = useListPartnerApplications();
  const queryClient = useQueryClient();
  const approveMut = useApprovePartnerApplication();
  const [rejectTarget, setRejectTarget] = useState<PartnerApplication | null>(null);

  const handleApprove = (application: PartnerApplication) => {
    if (!confirm(`Approve "${application.companyName}"? This creates a partner record and invites ${application.contactEmail} to the partner portal.`)) return;
    approveMut.mutate(
      { id: application.id },
      {
        onSuccess: () => {
          toast.success("Application approved — invite sent");
          queryClient.invalidateQueries({ queryKey: getListPartnerApplicationsQueryKey() });
          queryClient.invalidateQueries({ queryKey: getListPartnersQueryKey() });
        },
        onError: (err: any) => toast.error(err.message || "Failed to approve application"),
      },
    );
  };

  const pending = applications.filter((a) => a.status === "pending");
  const reviewed = applications.filter((a) => a.status !== "pending");

  return (
    <Shell>
      <div className="p-8 max-w-7xl mx-auto space-y-8">
        <div>
          <h1 className="text-3xl font-bold tracking-tight">Partner Applications</h1>
          <p className="text-muted-foreground mt-1">
            Companies that applied to become fleet partners through the public partner site. Approving one creates
            their partner record and invites their contact to the partner portal.
          </p>
        </div>

        <div className="bg-white border rounded-lg shadow-sm overflow-hidden">
          <div className="px-4 py-3 border-b bg-muted/50 text-sm font-medium">Pending Review ({pending.length})</div>
          <Table>
            <TableHeader className="bg-muted/50">
              <TableRow>
                <TableHead>Company</TableHead>
                <TableHead>Contact</TableHead>
                <TableHead>Categories</TableHead>
                <TableHead>Message</TableHead>
                <TableHead className="w-[220px]">Actions</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {isLoading ? (
                <TableRow><TableCell colSpan={5} className="text-center py-8">Loading applications...</TableCell></TableRow>
              ) : pending.length === 0 ? (
                <TableRow><TableCell colSpan={5} className="text-center py-8 text-muted-foreground">No pending applications.</TableCell></TableRow>
              ) : (
                pending.map((app) => (
                  <TableRow key={app.id}>
                    <TableCell className="font-medium">{app.companyName}</TableCell>
                    <TableCell className="text-xs text-muted-foreground">
                      <div className="flex flex-col gap-0.5">
                        <span>{app.contactName}</span>
                        <span>{app.contactEmail}</span>
                        {app.contactPhone && <span>{app.contactPhone}</span>}
                      </div>
                    </TableCell>
                    <TableCell className="text-sm">{app.categoriesInterested}</TableCell>
                    <TableCell className="text-sm text-muted-foreground max-w-[280px] truncate">{app.message || "—"}</TableCell>
                    <TableCell>
                      <div className="flex gap-2">
                        <Button size="sm" className="gap-1.5" disabled={approveMut.isPending} onClick={() => handleApprove(app)}>
                          <Check size={14} /> Approve
                        </Button>
                        <Button size="sm" variant="outline" className="gap-1.5 text-destructive" onClick={() => setRejectTarget(app)}>
                          <X size={14} /> Reject
                        </Button>
                      </div>
                    </TableCell>
                  </TableRow>
                ))
              )}
            </TableBody>
          </Table>
        </div>

        <div className="bg-white border rounded-lg shadow-sm overflow-hidden">
          <div className="px-4 py-3 border-b bg-muted/50 text-sm font-medium">Reviewed ({reviewed.length})</div>
          <Table>
            <TableHeader className="bg-muted/50">
              <TableRow>
                <TableHead>Company</TableHead>
                <TableHead>Contact</TableHead>
                <TableHead>Status</TableHead>
                <TableHead>Note</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {reviewed.length === 0 ? (
                <TableRow><TableCell colSpan={4} className="text-center py-8 text-muted-foreground">No reviewed applications yet.</TableCell></TableRow>
              ) : (
                reviewed.map((app) => (
                  <TableRow key={app.id}>
                    <TableCell className="font-medium">{app.companyName}</TableCell>
                    <TableCell className="text-xs text-muted-foreground">{app.contactEmail}</TableCell>
                    <TableCell>{statusBadge(app.status)}</TableCell>
                    <TableCell className="text-sm text-muted-foreground max-w-[280px] truncate">{app.reviewNote || "—"}</TableCell>
                  </TableRow>
                ))
              )}
            </TableBody>
          </Table>
        </div>
      </div>

      <RejectDialog
        application={rejectTarget}
        open={!!rejectTarget}
        onOpenChange={(open) => { if (!open) setRejectTarget(null); }}
      />
    </Shell>
  );
}
