import React, { useState } from "react";
import { Shell } from "@/components/shared/shell";
import { useOrgContext } from "@/contexts/org-context";
import {
  usePermissions,
  useListBillingPlans,
  useListOrgSubscriptions,
  useUpdateOrgSubscription,
  useListBillingEvents,
  getListOrgSubscriptionsQueryKey,
  getListBillingEventsQueryKey,
} from "@/hooks/use-fleet";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Skeleton } from "@/components/ui/skeleton";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { Switch } from "@/components/ui/switch";
import {
  Dialog, DialogContent, DialogHeader, DialogTitle, DialogDescription, DialogFooter,
} from "@/components/ui/dialog";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { AlertTriangle, CreditCard, Settings } from "lucide-react";
import { useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { format } from "date-fns";
import type { OrgSubscription, SubscriptionStatus } from "@workspace/api-client-react";

const STATUS_STYLES: Record<SubscriptionStatus, string> = {
  trialing: "bg-sky-100 text-sky-700 border-sky-200",
  active: "bg-emerald-100 text-emerald-700 border-emerald-200",
  past_due: "bg-amber-100 text-amber-700 border-amber-200",
  suspended: "bg-red-100 text-red-700 border-red-200",
  canceled: "bg-gray-100 text-gray-600 border-gray-200",
};

const STATUS_LABELS: Record<SubscriptionStatus, string> = {
  trialing: "Trialing",
  active: "Active",
  past_due: "Payment failed",
  suspended: "Suspended",
  canceled: "Canceled",
};

function StatusBadge({ status }: { status: SubscriptionStatus }) {
  return (
    <Badge variant="outline" className={STATUS_STYLES[status]}>
      {status === "past_due" && <AlertTriangle size={12} className="mr-1" />}
      {STATUS_LABELS[status]}
    </Badge>
  );
}

function money(cents: number) {
  return `$${(cents / 100).toFixed(2)}`;
}

export default function Billing() {
  const { isHeadOffice } = useOrgContext();
  const permissions = usePermissions();
  const queryClient = useQueryClient();
  // Head-office admins get the full manage dialog (plan/status/cancel/notes). A regional org's
  // own admin can self-serve just a plan change for their own org -- mirror the backend's field
  // restrictions here so nobody sees a control that would just 403.
  const canManageFull = permissions.canManageBilling && isHeadOffice;
  const canManageOwnPlan = permissions.canManageBilling && !isHeadOffice;
  const canManage = canManageFull || canManageOwnPlan;

  const { data: plans = [], isLoading: isLoadingPlans } = useListBillingPlans();
  const { data: subscriptions = [], isLoading: isLoadingSubs } = useListOrgSubscriptions({
    query: { queryKey: getListOrgSubscriptionsQueryKey() },
  });

  const [managingSub, setManagingSub] = useState<OrgSubscription | null>(null);

  const lapsedCount = subscriptions.filter((s) => s.status === "past_due" || s.status === "suspended").length;

  return (
    <Shell>
      <div className="p-8 max-w-6xl mx-auto space-y-8">
        <div>
          <h1 className="text-3xl font-bold tracking-tight">Platform Billing</h1>
          <p className="text-muted-foreground mt-1">
            {isHeadOffice
              ? "Subscription status for your organization and every regional org beneath it -- the fee for using this platform, separate from ride/rental fares. Failed payments now escalate and notify admins automatically; you no longer need to watch this screen for a status change."
              : canManageOwnPlan
                ? "Your organization's subscription to the fleet-manager platform. You can change your plan yourself; status and cancellation are managed by head office."
                : "Your organization's subscription to the fleet-manager platform."}
          </p>
        </div>

        {isHeadOffice && (
          <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
            <SummaryStat label="Organizations" value={subscriptions.length} isLoading={isLoadingSubs} />
            <SummaryStat
              label="Active"
              value={subscriptions.filter((s) => s.status === "active").length}
              isLoading={isLoadingSubs}
            />
            <SummaryStat
              label="Trialing"
              value={subscriptions.filter((s) => s.status === "trialing").length}
              isLoading={isLoadingSubs}
            />
            <SummaryStat
              label="Needs attention"
              value={lapsedCount}
              isLoading={isLoadingSubs}
              valueClass={lapsedCount > 0 ? "text-2xl font-bold text-destructive" : "text-2xl font-bold"}
            />
          </div>
        )}

        <Card>
          <CardHeader>
            <CardTitle>Subscriptions</CardTitle>
          </CardHeader>
          <CardContent className="p-0">
            <Table>
              <TableHeader className="bg-muted/50">
                <TableRow>
                  <TableHead>Organization</TableHead>
                  <TableHead>Plan</TableHead>
                  <TableHead>Status</TableHead>
                  <TableHead>Current period ends</TableHead>
                  <TableHead>Last payment</TableHead>
                  {canManage && <TableHead className="text-right">Actions</TableHead>}
                </TableRow>
              </TableHeader>
              <TableBody>
                {isLoadingSubs || isLoadingPlans ? (
                  <TableRow>
                    <TableCell colSpan={6} className="text-center py-8">
                      <Skeleton className="h-6 w-full" />
                    </TableCell>
                  </TableRow>
                ) : subscriptions.length === 0 ? (
                  <TableRow>
                    <TableCell colSpan={6} className="text-center py-8 text-muted-foreground">
                      No subscriptions found.
                    </TableCell>
                  </TableRow>
                ) : (
                  subscriptions.map((sub) => (
                    <TableRow key={sub.id}>
                      <TableCell className="font-medium">{sub.orgName}</TableCell>
                      <TableCell>
                        {sub.plan.name}
                        <span className="text-muted-foreground text-xs ml-1">
                          ({money(sub.plan.priceCents)}/{sub.plan.billingInterval})
                        </span>
                      </TableCell>
                      <TableCell>
                        <div className="flex items-center gap-2 flex-wrap">
                          <StatusBadge status={sub.status} />
                          {sub.cancelAtPeriodEnd && (
                            <Badge variant="secondary" className="text-[10px]">Cancels at period end</Badge>
                          )}
                          {sub.consecutiveFailedPayments > 0 && (
                            <span className="text-[11px] text-destructive">
                              {sub.consecutiveFailedPayments} failed payment{sub.consecutiveFailedPayments === 1 ? "" : "s"}
                            </span>
                          )}
                        </div>
                      </TableCell>
                      <TableCell className="text-sm text-muted-foreground">
                        {sub.currentPeriodEnd ? format(new Date(sub.currentPeriodEnd), "PP") : "-"}
                      </TableCell>
                      <TableCell className="text-sm">
                        {sub.lastPaymentStatus ? (
                          <span className={sub.lastPaymentStatus === "failed" ? "text-destructive font-medium" : "text-muted-foreground"}>
                            {sub.lastPaymentStatus === "failed" ? "Failed" : "Succeeded"}
                            {sub.lastPaymentAt ? ` \u00b7 ${format(new Date(sub.lastPaymentAt), "PP")}` : ""}
                          </span>
                        ) : (
                          <span className="text-muted-foreground">Never billed</span>
                        )}
                      </TableCell>
                      {canManage && (
                        <TableCell className="text-right">
                          <Button variant="outline" size="sm" className="gap-1.5" onClick={() => setManagingSub(sub)}>
                            <Settings size={14} /> {canManageFull ? "Manage" : "Change plan"}
                          </Button>
                        </TableCell>
                      )}
                    </TableRow>
                  ))
                )}
              </TableBody>
            </Table>
          </CardContent>
        </Card>
      </div>

      {managingSub && (
        <ManageSubscriptionDialog
          subscription={managingSub}
          plans={plans}
          restrictToPlanOnly={!canManageFull}
          onClose={() => setManagingSub(null)}
          onSaved={() => {
            queryClient.invalidateQueries({ queryKey: getListOrgSubscriptionsQueryKey() });
            setManagingSub(null);
          }}
        />
      )}
    </Shell>
  );
}

function SummaryStat({
  label, value, isLoading, valueClass = "text-2xl font-bold",
}: { label: string; value: React.ReactNode; isLoading?: boolean; valueClass?: string }) {
  return (
    <Card>
      <CardContent className="pt-6">
        <div className="text-xs text-muted-foreground uppercase tracking-wide flex items-center gap-1.5">
          <CreditCard size={12} /> {label}
        </div>
        {isLoading ? <Skeleton className="h-7 w-12 mt-2" /> : <div className={`${valueClass} mt-1`}>{value}</div>}
      </CardContent>
    </Card>
  );
}

function ManageSubscriptionDialog({
  subscription, plans, restrictToPlanOnly = false, onClose, onSaved,
}: {
  subscription: OrgSubscription;
  plans: { id: number; name: string; priceCents: number; billingInterval: string }[];
  /** True for a regional org's own admin -- only the plan field is editable; status, cancellation, and notes are head-office only. */
  restrictToPlanOnly?: boolean;
  onClose: () => void;
  onSaved: () => void;
}) {
  const [planId, setPlanId] = useState(String(subscription.plan.id));
  const [status, setStatus] = useState<SubscriptionStatus>(subscription.status);
  const [cancelAtPeriodEnd, setCancelAtPeriodEnd] = useState(subscription.cancelAtPeriodEnd);
  const [notes, setNotes] = useState(subscription.notes ?? "");

  const updateMut = useUpdateOrgSubscription();
  const { data: events = [], isLoading: isLoadingEvents } = useListBillingEvents(subscription.orgId, {
    query: { queryKey: getListBillingEventsQueryKey(subscription.orgId) },
  });

  const handleSave = () => {
    updateMut.mutate(
      {
        orgId: subscription.orgId,
        data: {
          planId: Number(planId) !== subscription.plan.id ? Number(planId) : undefined,
          ...(restrictToPlanOnly
            ? {}
            : {
                status: status !== subscription.status ? status : undefined,
                cancelAtPeriodEnd: cancelAtPeriodEnd !== subscription.cancelAtPeriodEnd ? cancelAtPeriodEnd : undefined,
                notes: notes !== (subscription.notes ?? "") ? notes : undefined,
              }),
        },
      },
      {
        onSuccess: () => {
          toast.success(
            restrictToPlanOnly ? "Your plan was updated" : `Subscription updated for ${subscription.orgName}`,
          );
          onSaved();
        },
        onError: (err: any) => toast.error(err.message),
      },
    );
  };

  return (
    <Dialog open onOpenChange={(open) => !open && onClose()}>
      <DialogContent className="max-w-lg">
        <DialogHeader>
          <DialogTitle>{subscription.orgName} subscription</DialogTitle>
          <DialogDescription>
            {restrictToPlanOnly
              ? "Change your organization's plan. Status, cancellation, and notes are managed by head office."
              : "Manage plan and status manually until this is wired up to a live payment provider."}
          </DialogDescription>
        </DialogHeader>

        <div className="space-y-4 py-2">
          <div className="space-y-1.5">
            <Label>Plan</Label>
            <Select value={planId} onValueChange={setPlanId}>
              <SelectTrigger><SelectValue /></SelectTrigger>
              <SelectContent>
                {plans.map((p) => (
                  <SelectItem key={p.id} value={String(p.id)}>
                    {p.name} ({money(p.priceCents)}/{p.billingInterval})
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>

          {!restrictToPlanOnly && (
            <>
              <div className="space-y-1.5">
                <Label>Status</Label>
                <Select value={status} onValueChange={(v) => setStatus(v as SubscriptionStatus)}>
                  <SelectTrigger><SelectValue /></SelectTrigger>
                  <SelectContent>
                    {(["trialing", "active", "past_due", "suspended", "canceled"] as SubscriptionStatus[]).map((s) => (
                      <SelectItem key={s} value={s}>{STATUS_LABELS[s]}</SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>

              <div className="flex items-center justify-between rounded-md border p-3">
                <div>
                  <Label>Cancel at period end</Label>
                  <p className="text-xs text-muted-foreground">Keeps access until the current period ends, then cancels.</p>
                </div>
                <Switch checked={cancelAtPeriodEnd} onCheckedChange={setCancelAtPeriodEnd} />
              </div>

              <div className="space-y-1.5">
                <Label>Notes</Label>
                <Textarea
                  value={notes}
                  onChange={(e) => setNotes(e.target.value)}
                  placeholder="Why was this changed manually, e.g. invoice paid by wire outside Stripe"
                  rows={2}
                />
              </div>
            </>
          )}

          <div className="space-y-1.5">
            <Label className="text-xs text-muted-foreground uppercase tracking-wide">Recent activity</Label>
            {isLoadingEvents ? (
              <Skeleton className="h-16 w-full" />
            ) : events.length === 0 ? (
              <p className="text-sm text-muted-foreground">No billing events yet.</p>
            ) : (
              <div className="space-y-2 max-h-40 overflow-y-auto">
                {events.map((ev) => (
                  <div key={ev.id} className="text-xs border-l-2 border-muted pl-2">
                    <div className="flex items-center justify-between">
                      <span className="font-medium capitalize">{ev.eventType.replace(/_/g, " ")}</span>
                      <span className="text-muted-foreground">{format(new Date(ev.occurredAt), "PPp")}</span>
                    </div>
                    <p className="text-muted-foreground">{ev.message}</p>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>

        <DialogFooter>
          <Button variant="outline" onClick={onClose}>Close</Button>
          <Button onClick={handleSave} disabled={updateMut.isPending}>
            {updateMut.isPending ? "Saving..." : "Save changes"}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
