import React, { useState } from 'react';
import { useRider } from '@/lib/store';
import { 
  useListRiderVehicles, 
  getListRiderVehiclesQueryKey,
  useStartRiderRide,
  useCreateRiderBooking,
  type VehicleCategory,
  type RiderVehicle
} from '@workspace/api-client-react';
import { Loader2, Battery, MapPin, Zap, CalendarClock, ChevronRight, X } from 'lucide-react';
import { useLocation } from 'wouter';
import { Button } from '@/components/ui/button';
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogDescription } from '@/components/ui/dialog';
import { Label } from '@/components/ui/label';
import { Input } from '@/components/ui/input';

const CATEGORIES: { id: VehicleCategory; label: string; icon: string; color: string }[] = [
  { id: 'escooter', label: 'E-Scooters', icon: '🛴', color: 'bg-primary text-primary-foreground' },
  { id: 'ebike', label: 'E-Bikes', icon: '🚲', color: 'bg-accent text-accent-foreground' },
  { id: 'car', label: 'Cars', icon: '🚗', color: 'bg-secondary text-secondary-foreground' },
  { id: 'truck', label: 'Trucks', icon: '🚚', color: 'bg-blue-500 text-white' },
  { id: 'equipment', label: 'Equipment', icon: '🚜', color: 'bg-orange-500 text-white' },
];

export default function Locker() {
  const { orgId, riderName } = useRider();
  const [, setLocation] = useLocation();
  const [category, setCategory] = useState<VehicleCategory>('escooter');
  const [selectedVehicle, setSelectedVehicle] = useState<RiderVehicle | null>(null);

  const params = { orgId: orgId!, category };
  const { data: vehicles, isLoading } = useListRiderVehicles(
    params,
    { query: { enabled: !!orgId, queryKey: getListRiderVehiclesQueryKey(params) } }
  );

  const startRide = useStartRiderRide();
  const createBooking = useCreateRiderBooking();

  const handleUnlock = async (vehicleId: number) => {
    try {
      // Simulate grabbing user location for the start of the ride
      const startLat = 13.1939; // Default St Vincent approx
      const startLng = -61.2248;

      const ride = await startRide.mutateAsync({
        data: {
          vehicleId,
          riderName: riderName!,
          startLat,
          startLng
        }
      });
      setLocation(`/ride/${ride.id}`);
    } catch (err) {
      console.error('Failed to start ride:', err);
    }
  };

  const handleReserve = async (vehicleId: number, startAt: string, endAt: string) => {
    try {
      await createBooking.mutateAsync({
        data: {
          vehicleId,
          riderName: riderName!,
          startAt: new Date(startAt).toISOString(),
          plannedEndAt: new Date(endAt).toISOString()
        }
      });
      setSelectedVehicle(null);
      setLocation('/rentals');
    } catch (err) {
      console.error('Failed to reserve:', err);
    }
  };

  return (
    <div className="space-y-6">
      {/* Category Tabs */}
      <div className="flex overflow-x-auto pb-4 -mx-4 px-4 sm:mx-0 sm:px-0 gap-3 no-scrollbar snap-x">
        {CATEGORIES.map((cat) => (
          <button
            key={cat.id}
            onClick={() => setCategory(cat.id)}
            className={`snap-start shrink-0 flex items-center gap-3 px-6 py-4 rounded-xl border-4 transition-all duration-200 ${
              category === cat.id 
                ? `${cat.color} border-foreground locker-shadow -translate-y-1` 
                : 'bg-card text-foreground border-foreground locker-shadow-sm hover:-translate-y-1 hover:locker-shadow'
            }`}
          >
            <span className="text-2xl">{cat.icon}</span>
            <span className="font-display font-bold text-lg tracking-wide uppercase">{cat.label}</span>
          </button>
        ))}
      </div>

      {/* Vehicle Grid */}
      <div>
        <h2 className="text-2xl font-black font-display uppercase tracking-tight mb-4 flex items-center gap-2">
          Available {CATEGORIES.find(c => c.id === category)?.label}
          <span className="text-sm font-mono bg-muted text-muted-foreground px-2 py-1 rounded-md border-2 border-foreground align-middle">
            {vehicles?.length || 0}
          </span>
        </h2>

        {isLoading ? (
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
            {[1, 2, 3].map((i) => (
              <div key={i} className="bg-card border-4 border-foreground/10 rounded-xl h-40 animate-pulse" />
            ))}
          </div>
        ) : vehicles && vehicles.length > 0 ? (
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4 sm:gap-6">
            {vehicles.map((v, idx) => (
              <VehicleCard 
                key={v.id} 
                vehicle={v} 
                index={idx}
                onSelect={() => setSelectedVehicle(v)}
              />
            ))}
          </div>
        ) : (
          <div className="bg-card border-4 border-dashed border-foreground/30 rounded-xl p-12 text-center">
            <span className="text-4xl mb-4 block opacity-50">
              {CATEGORIES.find(c => c.id === category)?.icon}
            </span>
            <h3 className="text-xl font-bold mb-2">None Available</h3>
            <p className="text-muted-foreground font-mono text-sm">
              There are no {category} units ready to rent in this region right now.
            </p>
          </div>
        )}
      </div>

      {/* Action Dialog */}
      {selectedVehicle && (
        <VehicleActionDialog
          vehicle={selectedVehicle}
          isOpen={!!selectedVehicle}
          onClose={() => setSelectedVehicle(null)}
          onUnlock={() => handleUnlock(selectedVehicle.id)}
          onReserve={(start, end) => handleReserve(selectedVehicle.id, start, end)}
          isUnlocking={startRide.isPending}
          isReserving={createBooking.isPending}
        />
      )}
    </div>
  );
}

function VehicleCard({ vehicle, index, onSelect }: { vehicle: RiderVehicle; index: number; onSelect: () => void }) {
  const isInstant = vehicle.bookingType === 'instant';

  return (
    <div 
      className="bg-card border-4 border-foreground rounded-xl p-5 locker-shadow-sm hover:locker-shadow hover:-translate-y-1 hover:-translate-x-1 transition-all duration-200 flex flex-col justify-between cursor-pointer animate-in fade-in zoom-in-95"
      style={{ animationDelay: `${index * 50}ms` }}
      onClick={onSelect}
    >
      <div className="flex justify-between items-start mb-6">
        <div>
          <div className="font-mono text-sm text-muted-foreground uppercase tracking-widest mb-1">
            Unit ID
          </div>
          <div className="font-display font-black text-3xl tracking-tighter">
            {vehicle.code}
          </div>
        </div>
        <div className="flex items-center gap-1.5 bg-foreground text-background px-3 py-1 rounded-full font-mono text-sm font-bold shadow-sm">
          <Battery className="w-4 h-4" />
          {vehicle.batteryPercent}%
        </div>
      </div>

      <div className="flex items-end justify-between mt-auto">
        <div>
          <div className="font-mono text-xs text-muted-foreground uppercase tracking-widest mb-1">
            Rate
          </div>
          <div className="font-bold text-xl text-primary">
            {vehicle.priceLabel}
          </div>
        </div>
        
        <button className={`w-12 h-12 flex items-center justify-center rounded-xl border-2 border-foreground locker-shadow-sm ${isInstant ? 'bg-accent text-foreground' : 'bg-secondary text-foreground'}`}>
          <ChevronRight className="w-6 h-6" />
        </button>
      </div>
    </div>
  );
}

function VehicleActionDialog({ 
  vehicle, 
  isOpen, 
  onClose, 
  onUnlock, 
  onReserve,
  isUnlocking,
  isReserving
}: { 
  vehicle: RiderVehicle; 
  isOpen: boolean; 
  onClose: () => void;
  onUnlock: () => void;
  onReserve: (s: string, e: string) => void;
  isUnlocking: boolean;
  isReserving: boolean;
}) {
  const isInstant = vehicle.bookingType === 'instant';
  
  // For reserve form
  const [startDate, setStartDate] = useState('');
  const [endDate, setEndDate] = useState('');

  return (
    <Dialog open={isOpen} onOpenChange={(open) => !open && onClose()}>
      <DialogContent className="sm:max-w-md border-4 border-foreground locker-shadow p-0 overflow-hidden gap-0 bg-background">
        <div className={`p-6 border-b-4 border-foreground flex justify-between items-start ${isInstant ? 'bg-primary text-primary-foreground' : 'bg-secondary text-secondary-foreground'}`}>
          <div>
            <div className="font-mono text-sm opacity-80 uppercase tracking-widest mb-1">
              Confirm {isInstant ? 'Unlock' : 'Reservation'}
            </div>
            <DialogTitle className="font-display font-black text-4xl tracking-tighter">
              {vehicle.code}
            </DialogTitle>
          </div>
          <div className="flex flex-col items-end gap-2">
            <div className="flex items-center gap-1.5 bg-background text-foreground px-3 py-1 rounded-full font-mono text-sm font-bold border-2 border-foreground shadow-sm">
              <Battery className="w-4 h-4" />
              {vehicle.batteryPercent}%
            </div>
            <div className="font-bold text-xl bg-background text-foreground px-3 py-1 rounded-xl border-2 border-foreground locker-shadow-sm">
              {vehicle.priceLabel}
            </div>
          </div>
        </div>

        <div className="p-6">
          {isInstant ? (
            <div className="space-y-6">
              <p className="text-lg font-medium leading-snug">
                You are about to unlock this {vehicle.category}. Billing will start immediately at <strong className="text-primary">{vehicle.priceLabel}</strong>.
              </p>
              
              <div className="bg-muted p-4 rounded-xl border-2 border-foreground font-mono text-sm space-y-2">
                <div className="flex justify-between">
                  <span className="text-muted-foreground">Unlock Fee</span>
                  <span className="font-bold text-foreground">Included</span>
                </div>
                <div className="flex justify-between">
                  <span className="text-muted-foreground">Rate</span>
                  <span className="font-bold text-foreground">{vehicle.priceLabel}</span>
                </div>
              </div>

              <Button 
                onClick={onUnlock} 
                disabled={isUnlocking}
                className="w-full h-16 text-xl uppercase tracking-wider bg-accent text-foreground hover:bg-accent/90"
              >
                {isUnlocking ? <Loader2 className="w-6 h-6 animate-spin" /> : (
                  <>
                    <Zap className="w-6 h-6 mr-2 fill-current" />
                    Unlock & Ride
                  </>
                )}
              </Button>
            </div>
          ) : (
            <div className="space-y-6">
              <p className="text-lg font-medium leading-snug">
                Reserve this {vehicle.category} ahead of time. Billing is calculated based on <strong className="text-secondary">{vehicle.priceLabel}</strong>.
              </p>

              <div className="space-y-4">
                <div className="space-y-2">
                  <Label className="font-bold uppercase tracking-wider text-xs">Start Date & Time</Label>
                  <Input 
                    type="datetime-local" 
                    value={startDate}
                    onChange={e => setStartDate(e.target.value)}
                    className="h-12 border-2 border-foreground font-mono text-sm locker-shadow-sm bg-card"
                  />
                </div>
                <div className="space-y-2">
                  <Label className="font-bold uppercase tracking-wider text-xs">End Date & Time</Label>
                  <Input 
                    type="datetime-local"
                    value={endDate}
                    onChange={e => setEndDate(e.target.value)}
                    className="h-12 border-2 border-foreground font-mono text-sm locker-shadow-sm bg-card"
                  />
                </div>
              </div>

              <Button 
                onClick={() => onReserve(startDate, endDate)} 
                disabled={isReserving || !startDate || !endDate}
                className="w-full h-16 text-xl uppercase tracking-wider bg-secondary text-secondary-foreground hover:bg-secondary/90"
              >
                {isReserving ? <Loader2 className="w-6 h-6 animate-spin" /> : (
                  <>
                    <CalendarClock className="w-6 h-6 mr-2" />
                    Reserve Unit
                  </>
                )}
              </Button>
            </div>
          )}
        </div>
      </DialogContent>
    </Dialog>
  );
}
