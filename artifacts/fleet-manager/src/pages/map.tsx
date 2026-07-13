import React, { useMemo } from "react";
import { Shell } from "@/components/shared/shell";
import { useListVehicles, useListZones, getListVehiclesQueryKey } from "@/hooks/use-fleet";
import { Card } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { MapPin, Info, Battery, Lock, Unlock, AlertTriangle } from "lucide-react";

// Kingstown rough bounds for coordinate mapping to a simplified canvas
// Lat: ~13.15 to 13.17, Lng: ~-61.24 to -61.21
const MAP_BOUNDS = {
  minLat: 13.145,
  maxLat: 13.175,
  minLng: -61.245,
  maxLng: -61.205,
};

function latLngToPercent(lat: number, lng: number) {
  const y = 100 - ((lat - MAP_BOUNDS.minLat) / (MAP_BOUNDS.maxLat - MAP_BOUNDS.minLat)) * 100;
  const x = ((lng - MAP_BOUNDS.minLng) / (MAP_BOUNDS.maxLng - MAP_BOUNDS.minLng)) * 100;
  return { x: Math.max(0, Math.min(100, x)), y: Math.max(0, Math.min(100, y)) };
}

export default function LiveMap() {
  const { data: vehicles = [] } = useListVehicles({}, { query: { refetchInterval: 10000, queryKey: getListVehiclesQueryKey() } });
  const { data: zones = [] } = useListZones();
  
  const [selectedVehicleId, setSelectedVehicleId] = React.useState<number | null>(null);

  const selectedVehicle = useMemo(() => 
    vehicles.find(v => v.id === selectedVehicleId),
  [vehicles, selectedVehicleId]);

  return (
    <Shell>
      <div className="flex h-full min-w-0">
        <div className="flex-1 relative bg-slate-50 overflow-hidden isolate">
          {/* Abstract map background pattern */}
          <div className="absolute inset-0 opacity-[0.03] pointer-events-none" 
               style={{ backgroundImage: 'radial-gradient(#000 1px, transparent 1px)', backgroundSize: '20px 20px' }}></div>
          
          <div className="absolute top-4 left-4 z-10 bg-white/90 backdrop-blur shadow-sm border rounded-lg p-3 w-64 text-sm pointer-events-none">
            <h3 className="font-semibold mb-2 flex items-center gap-2"><MapPin size={16} className="text-primary"/> Kingstown Live Map</h3>
            <div className="grid grid-cols-2 gap-y-1 text-xs">
              <div className="flex items-center gap-1.5"><div className="w-2 h-2 rounded-full bg-emerald-500"/> Available</div>
              <div className="flex items-center gap-1.5"><div className="w-2 h-2 rounded-full bg-blue-500"/> In Ride</div>
              <div className="flex items-center gap-1.5"><div className="w-2 h-2 rounded-full bg-amber-500"/> Low Battery</div>
              <div className="flex items-center gap-1.5"><div className="w-2 h-2 rounded-full bg-red-500"/> Maintenance</div>
            </div>
          </div>

          {/* Zones Layer */}
          <svg className="absolute inset-0 w-full h-full pointer-events-none" preserveAspectRatio="none">
            {zones.map((zone) => {
              const points = zone.boundary.map(pt => {
                const { x, y } = latLngToPercent(pt.lat, pt.lng);
                return `${x}%,${y}%`;
              }).join(" ");
              
              let fill = "rgba(0,0,0,0.05)";
              let stroke = "rgba(0,0,0,0.2)";
              if (zone.type === "operating_area") { fill = "rgba(20, 200, 100, 0.05)"; stroke = "rgba(20, 200, 100, 0.4)"; }
              if (zone.type === "no_ride" || zone.type === "no_parking") { fill = "rgba(250, 50, 50, 0.08)"; stroke = "rgba(250, 50, 50, 0.4)"; }
              if (zone.type === "parking_hub") { fill = "rgba(50, 100, 250, 0.1)"; stroke = "rgba(50, 100, 250, 0.6)"; }

              return (
                <polygon 
                  key={zone.id} 
                  points={points} 
                  fill={fill} 
                  stroke={stroke} 
                  strokeWidth="2"
                  strokeDasharray={zone.type === "no_ride" ? "4 4" : "none"}
                />
              );
            })}
          </svg>

          {/* Vehicles Layer */}
          {vehicles.map((v) => {
            const { x, y } = latLngToPercent(v.lat, v.lng);
            const isSelected = selectedVehicleId === v.id;
            
            let color = "bg-gray-500";
            let pingColor = "bg-gray-500";
            if (v.status === 'available') { color = "bg-emerald-500"; pingColor = "bg-emerald-400"; }
            else if (v.status === 'in_ride') { color = "bg-blue-500"; pingColor = "bg-blue-400"; }
            else if (v.status === 'low_battery') { color = "bg-amber-500"; pingColor = "bg-amber-400"; }
            else if (v.status === 'maintenance') { color = "bg-red-500"; pingColor = "bg-red-400"; }
            
            return (
              <button
                key={v.id}
                onClick={() => setSelectedVehicleId(v.id)}
                className={`absolute w-4 h-4 -ml-2 -mt-2 rounded-full border-2 border-white shadow-sm transition-transform ${color} ${isSelected ? 'scale-150 z-20 shadow-md ring-2 ring-primary ring-offset-1' : 'hover:scale-125 z-10'}`}
                style={{ left: `${x}%`, top: `${y}%` }}
              >
                {/* Status Ping for active rides or critical states */}
                {(v.status === 'in_ride' || v.status === 'maintenance') && !isSelected && (
                  <span className="absolute inset-0 flex h-full w-full">
                    <span className={`animate-ping absolute inline-flex h-full w-full rounded-full opacity-75 ${pingColor}`}></span>
                  </span>
                )}
              </button>
            )
          })}
        </div>

        {/* Info Sidebar */}
        <div className="w-80 border-l bg-white shadow-[-4px_0_15px_-3px_rgba(0,0,0,0.05)] flex flex-col z-20">
          <div className="p-4 border-b">
            <h2 className="font-semibold text-lg">Unit Details</h2>
          </div>
          
          <div className="flex-1 overflow-y-auto p-4">
            {selectedVehicle ? (
              <div className="space-y-6">
                <div>
                  <div className="flex items-center justify-between mb-2">
                    <h3 className="text-2xl font-bold font-mono">{selectedVehicle.code}</h3>
                    <Badge variant={
                      selectedVehicle.status === 'available' ? 'default' : 
                      selectedVehicle.status === 'in_ride' ? 'secondary' : 
                      selectedVehicle.status === 'maintenance' ? 'destructive' : 'outline'
                    }>
                      {selectedVehicle.status.replace(/_/g, ' ')}
                    </Badge>
                  </div>
                  <p className="text-sm text-muted-foreground flex items-center gap-1.5">
                    <MapPin size={14} /> {selectedVehicle.lat.toFixed(5)}, {selectedVehicle.lng.toFixed(5)}
                  </p>
                </div>

                <div className="grid grid-cols-2 gap-3">
                  <Card className="p-3 bg-muted/30">
                    <div className="text-xs text-muted-foreground mb-1 flex items-center gap-1"><Battery size={14}/> Battery</div>
                    <div className={`text-lg font-bold ${selectedVehicle.batteryPercent <= 20 ? 'text-red-500' : selectedVehicle.batteryPercent <= 40 ? 'text-amber-500' : 'text-emerald-500'}`}>
                      {selectedVehicle.batteryPercent}%
                    </div>
                  </Card>
                  <Card className="p-3 bg-muted/30">
                    <div className="text-xs text-muted-foreground mb-1 flex items-center gap-1">
                      {selectedVehicle.locked ? <Lock size={14}/> : <Unlock size={14}/>} Lock State
                    </div>
                    <div className="text-lg font-bold">
                      {selectedVehicle.locked ? 'Locked' : 'Unlocked'}
                    </div>
                  </Card>
                </div>

                {selectedVehicle.withinZoneIds.length > 0 && (
                  <div>
                    <h4 className="text-sm font-semibold mb-2">Current Zones</h4>
                    <div className="flex flex-wrap gap-2">
                      {selectedVehicle.withinZoneIds.map(zid => {
                        const z = zones.find(z => z.id === zid);
                        return z ? <Badge key={zid} variant="outline">{z.name}</Badge> : null;
                      })}
                    </div>
                  </div>
                )}
              </div>
            ) : (
              <div className="h-full flex flex-col items-center justify-center text-muted-foreground text-center space-y-3">
                <Info size={40} className="opacity-20" />
                <p className="text-sm">Click a vehicle on the map<br/>to view its details.</p>
              </div>
            )}
          </div>
        </div>
      </div>
    </Shell>
  );
}
