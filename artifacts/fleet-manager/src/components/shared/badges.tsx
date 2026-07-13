import { Badge } from "@/components/ui/badge";
import { LABELS } from "@/lib/constants";
import { VehicleStatus, AlertSeverity, VehicleCategory, VehicleOwnership } from "@workspace/api-client-react";

export function StatusBadge({ status }: { status: VehicleStatus }) {
  const variants: Record<VehicleStatus, "default" | "secondary" | "destructive" | "outline"> = {
    available: "default",
    in_ride: "secondary",
    low_battery: "outline", // we can color it amber via class
    maintenance: "destructive",
    out_of_service: "outline",
  };

  const className: Record<VehicleStatus, string> = {
    available: "bg-emerald-500 hover:bg-emerald-600 text-white border-transparent",
    in_ride: "bg-blue-500 hover:bg-blue-600 text-white border-transparent",
    low_battery: "bg-amber-500 hover:bg-amber-600 text-white border-transparent",
    maintenance: "bg-red-500 hover:bg-red-600 text-white border-transparent",
    out_of_service: "bg-gray-200 text-gray-700 border-gray-300 dark:bg-gray-800 dark:text-gray-300 dark:border-gray-700",
  };

  return (
    <Badge variant={variants[status]} className={className[status]}>
      {LABELS.status[status]}
    </Badge>
  );
}

export function CategoryBadge({ category }: { category: VehicleCategory }) {
  const className: Record<VehicleCategory, string> = {
    escooter: "bg-violet-500 hover:bg-violet-600 text-white border-transparent",
    ebike: "bg-fuchsia-500 hover:bg-fuchsia-600 text-white border-transparent",
    car: "bg-sky-600 hover:bg-sky-700 text-white border-transparent",
    truck: "bg-orange-600 hover:bg-orange-700 text-white border-transparent",
    equipment: "bg-teal-600 hover:bg-teal-700 text-white border-transparent",
  };

  return <Badge className={className[category]}>{LABELS.vehicleCategory[category]}</Badge>;
}

export function OwnershipBadge({ ownership }: { ownership: VehicleOwnership }) {
  return (
    <Badge variant={ownership === "in_house" ? "secondary" : "outline"}>
      {LABELS.ownership[ownership]}
    </Badge>
  );
}

export function BatteryIndicator({ percent }: { percent: number }) {
  let colorClass = "text-emerald-500";
  if (percent <= 20) colorClass = "text-red-500";
  else if (percent <= 40) colorClass = "text-amber-500";
  
  return (
    <div className="flex items-center gap-1.5 font-mono text-sm">
      <div className="w-5 h-2.5 border border-gray-400 rounded-sm relative p-[1px] flex items-center">
        <div className={`h-full rounded-[1px] bg-current ${colorClass}`} style={{ width: `${percent}%` }} />
      </div>
      <span className={percent <= 20 ? colorClass + " font-bold" : ""}>{percent}%</span>
    </div>
  );
}
