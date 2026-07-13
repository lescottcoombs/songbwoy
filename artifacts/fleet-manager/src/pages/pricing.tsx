import React, { useState } from "react";
import { Shell } from "@/components/shared/shell";
import { 
  useListRatePlans, 
  useCreateRatePlan, 
  useUpdateRatePlan, 
  useDeleteRatePlan,
  usePermissions 
} from "@/hooks/use-fleet";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Card, CardContent, CardHeader, CardTitle, CardFooter } from "@/components/ui/card";
import {
  Dialog, DialogContent, DialogHeader, DialogTitle, DialogFooter, DialogDescription
} from "@/components/ui/dialog";
import { Switch } from "@/components/ui/switch";
import { Plus, Trash2, PencilLine, CircleDollarSign, Check, X } from "lucide-react";
import { RatePlan, PricingModel } from "@workspace/api-client-react";
import { useQueryClient } from "@tanstack/react-query";
import { getListRatePlansQueryKey } from "@/hooks/use-fleet";
import { toast } from "sonner";
import { Redirect } from "wouter";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { LABELS } from "@/lib/constants";

export default function Pricing() {
  const permissions = usePermissions();
  if (!permissions.isAdmin) {
    return <Redirect to="/dashboard" />;
  }

  const { data: ratePlans = [], isLoading } = useListRatePlans();
  const queryClient = useQueryClient();

  const createMut = useCreateRatePlan();
  const updateMut = useUpdateRatePlan();
  const deleteMut = useDeleteRatePlan();

  const [isDialogOpen, setIsDialogOpen] = useState(false);
  const [editPlan, setEditPlan] = useState<RatePlan | null>(null);

  const handleDelete = (id: number) => {
    if (!confirm("Delete this rate plan?")) return;
    deleteMut.mutate({ id }, {
      onSuccess: () => {
        toast.success("Rate plan deleted");
        queryClient.invalidateQueries({ queryKey: getListRatePlansQueryKey() });
      },
      onError: (err: any) => toast.error(err.message)
    });
  };

  const handleToggleActive = (plan: RatePlan, isActive: boolean) => {
    updateMut.mutate({ id: plan.id, data: { isActive } }, {
      onSuccess: () => {
        toast.success(`Plan marked ${isActive ? 'active' : 'inactive'}`);
        queryClient.invalidateQueries({ queryKey: getListRatePlansQueryKey() });
      },
      onError: (err: any) => toast.error(err.message)
    });
  };

  return (
    <Shell>
      <div className="p-8 max-w-7xl mx-auto space-y-6">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div>
            <h1 className="text-3xl font-bold tracking-tight">Rate Plans</h1>
            <p className="text-muted-foreground mt-1">Manage pricing tiers for unlocks, minutes, and passes.</p>
          </div>
          <Button onClick={() => { setEditPlan(null); setIsDialogOpen(true); }} className="gap-2">
            <Plus size={16} /> New Plan
          </Button>
        </div>

        {isLoading ? (
          <div className="py-12 text-center text-muted-foreground">Loading plans...</div>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
            {ratePlans.map((plan) => (
              <Card key={plan.id} className={`flex flex-col ${!plan.isActive ? 'opacity-60 grayscale-[0.3]' : ''}`}>
                <CardHeader className="pb-3 border-b bg-muted/10 relative">
                  {!plan.isActive && (
                    <div className="absolute top-4 right-4 text-[10px] font-bold uppercase tracking-wider bg-muted px-2 py-0.5 rounded text-muted-foreground">
                      Inactive
                    </div>
                  )}
                  <CardTitle className="text-xl flex items-center gap-2">
                    <CircleDollarSign size={20} className="text-primary" />
                    {plan.name}
                  </CardTitle>
                </CardHeader>
                <CardContent className="pt-6 flex-1 space-y-4">
                  <div className="text-[10px] font-bold uppercase tracking-wider text-primary">
                    {LABELS.pricingModel[plan.pricingModel]}
                  </div>
                  {plan.pricingModel === "per_minute" ? (
                    <>
                      <div className="flex items-end gap-2">
                        <div className="text-4xl font-extrabold">${plan.perMinuteRate.toFixed(2)}</div>
                        <div className="text-muted-foreground font-medium mb-1">/ min</div>
                      </div>
                      <ul className="space-y-2 text-sm">
                        <li className="flex items-center gap-2">
                          <Check size={16} className="text-emerald-500" />
                          <span><strong>${plan.unlockFee.toFixed(2)}</strong> unlock fee</span>
                        </li>
                        {plan.passPrice && plan.passDurationDays ? (
                          <li className="flex items-center gap-2">
                            <Check size={16} className="text-emerald-500" />
                            <span><strong>${plan.passPrice.toFixed(2)}</strong> for {plan.passDurationDays} days</span>
                          </li>
                        ) : (
                          <li className="flex items-center gap-2 text-muted-foreground">
                            <X size={16} />
                            <span>No day pass option</span>
                          </li>
                        )}
                      </ul>
                    </>
                  ) : (
                    <>
                      <div className="flex items-end gap-2">
                        <div className="text-4xl font-extrabold">${plan.dailyRate?.toFixed(2) ?? "—"}</div>
                        <div className="text-muted-foreground font-medium mb-1">/ day</div>
                      </div>
                      <ul className="space-y-2 text-sm">
                        <li className="flex items-center gap-2">
                          {plan.hourlyRate != null ? <Check size={16} className="text-emerald-500" /> : <X size={16} className="text-muted-foreground" />}
                          <span>{plan.hourlyRate != null ? <><strong>${plan.hourlyRate.toFixed(2)}</strong> hourly rate</> : "No hourly rate"}</span>
                        </li>
                      </ul>
                    </>
                  )}
                </CardContent>
                <CardFooter className="bg-muted/10 border-t p-3 flex justify-between items-center">
                  <div className="flex items-center gap-2 text-sm">
                    <Switch 
                      checked={plan.isActive} 
                      onCheckedChange={(c) => handleToggleActive(plan, c)} 
                    />
                    <span className="text-muted-foreground">{plan.isActive ? 'Active' : 'Archived'}</span>
                  </div>
                  <div className="flex gap-1">
                    <Button variant="ghost" size="icon" className="h-8 w-8" onClick={() => { setEditPlan(plan); setIsDialogOpen(true); }}>
                      <PencilLine size={14} />
                    </Button>
                    <Button variant="ghost" size="icon" className="h-8 w-8 text-destructive hover:bg-destructive/10" onClick={() => handleDelete(plan.id)}>
                      <Trash2 size={14} />
                    </Button>
                  </div>
                </CardFooter>
              </Card>
            ))}
          </div>
        )}
      </div>

      <PlanDialog 
        open={isDialogOpen}
        onOpenChange={setIsDialogOpen}
        plan={editPlan}
        onSave={(data: any) => {
          if (editPlan) {
            updateMut.mutate({ id: editPlan.id, data }, {
              onSuccess: () => {
                toast.success("Plan updated");
                setIsDialogOpen(false);
                queryClient.invalidateQueries({ queryKey: getListRatePlansQueryKey() });
              },
              onError: (err: any) => toast.error(err.message)
            });
          } else {
            createMut.mutate({ data: data as any }, {
              onSuccess: () => {
                toast.success("Plan created");
                setIsDialogOpen(false);
                queryClient.invalidateQueries({ queryKey: getListRatePlansQueryKey() });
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

function PlanDialog({ open, onOpenChange, plan, onSave, isPending }: any) {
  const isEdit = !!plan;
  const [pricingModel, setPricingModel] = useState<PricingModel>(plan?.pricingModel || "per_minute");

  React.useEffect(() => {
    if (open) setPricingModel(plan?.pricingModel || "per_minute");
  }, [open, plan]);

  const handleSubmit = (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    const fd = new FormData(e.currentTarget);
    const passPrice = fd.get("passPrice");
    const passDays = fd.get("passDurationDays");
    const hourlyRate = fd.get("hourlyRate");
    const dailyRate = fd.get("dailyRate");

    onSave({
      name: fd.get("name") as string,
      pricingModel,
      unlockFee: pricingModel === "per_minute" ? parseFloat(fd.get("unlockFee") as string) : 0,
      perMinuteRate: pricingModel === "per_minute" ? parseFloat(fd.get("perMinuteRate") as string) : 0,
      hourlyRate: pricingModel === "hourly_daily" && hourlyRate ? parseFloat(hourlyRate as string) : null,
      dailyRate: pricingModel === "hourly_daily" && dailyRate ? parseFloat(dailyRate as string) : null,
      passPrice: passPrice ? parseFloat(passPrice as string) : null,
      passDurationDays: passDays ? parseInt(passDays as string, 10) : null,
      isActive: fd.get("isActive") === "on",
    });
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-[450px]">
        <DialogHeader>
          <DialogTitle>{isEdit ? 'Edit Rate Plan' : 'Create Rate Plan'}</DialogTitle>
        </DialogHeader>
        <form onSubmit={handleSubmit} className="space-y-4 pt-4">
          <div className="space-y-2">
            <Label htmlFor="name">Plan Name</Label>
            <Input id="name" name="name" defaultValue={plan?.name || ""} required placeholder="Standard Tier" />
          </div>

          <div className="space-y-2">
            <Label htmlFor="pricingModel">Pricing Model</Label>
            <Select value={pricingModel} onValueChange={(v: PricingModel) => setPricingModel(v)}>
              <SelectTrigger><SelectValue /></SelectTrigger>
              <SelectContent>
                <SelectItem value="per_minute">Per-Minute (escooter/e-bike)</SelectItem>
                <SelectItem value="hourly_daily">Hourly/Daily (car/truck/equipment)</SelectItem>
              </SelectContent>
            </Select>
          </div>

          {pricingModel === "per_minute" ? (
            <>
              <div className="grid grid-cols-2 gap-4">
                <div className="space-y-2">
                  <Label htmlFor="unlockFee">Unlock Fee ($)</Label>
                  <Input id="unlockFee" name="unlockFee" type="number" step="0.01" min="0" defaultValue={plan?.unlockFee ?? 1.00} required />
                </div>
                <div className="space-y-2">
                  <Label htmlFor="perMinuteRate">Per Minute Rate ($)</Label>
                  <Input id="perMinuteRate" name="perMinuteRate" type="number" step="0.01" min="0" defaultValue={plan?.perMinuteRate ?? 0.15} required />
                </div>
              </div>

              <div className="p-4 bg-muted/30 rounded-lg space-y-4 border">
                <div className="font-medium text-sm">Optional Day Pass</div>
                <div className="grid grid-cols-2 gap-4">
                  <div className="space-y-2">
                    <Label htmlFor="passPrice">Pass Price ($)</Label>
                    <Input id="passPrice" name="passPrice" type="number" step="0.01" min="0" defaultValue={plan?.passPrice ?? ""} placeholder="Leave empty for none" />
                  </div>
                  <div className="space-y-2">
                    <Label htmlFor="passDurationDays">Duration (Days)</Label>
                    <Input id="passDurationDays" name="passDurationDays" type="number" min="1" defaultValue={plan?.passDurationDays ?? ""} placeholder="e.g. 1 or 7" />
                  </div>
                </div>
              </div>
            </>
          ) : (
            <div className="grid grid-cols-2 gap-4">
              <div className="space-y-2">
                <Label htmlFor="hourlyRate">Hourly Rate ($)</Label>
                <Input id="hourlyRate" name="hourlyRate" type="number" step="0.01" min="0" defaultValue={plan?.hourlyRate ?? ""} placeholder="Optional" />
              </div>
              <div className="space-y-2">
                <Label htmlFor="dailyRate">Daily Rate ($)</Label>
                <Input id="dailyRate" name="dailyRate" type="number" step="0.01" min="0" defaultValue={plan?.dailyRate ?? ""} placeholder="Optional" />
              </div>
              <p className="col-span-2 text-[10px] text-muted-foreground">At least one of hourly or daily rate is required.</p>
            </div>
          )}

          <div className="flex items-center space-x-2 py-2">
            <Switch id="isActive" name="isActive" defaultChecked={plan?.isActive !== false} />
            <Label htmlFor="isActive">Active (available for assignment)</Label>
          </div>

          <DialogFooter className="pt-2">
            <Button type="button" variant="outline" onClick={() => onOpenChange(false)}>Cancel</Button>
            <Button type="submit" disabled={isPending}>{isPending ? 'Saving...' : 'Save Plan'}</Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
