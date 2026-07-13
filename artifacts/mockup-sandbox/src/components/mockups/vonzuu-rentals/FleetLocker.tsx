import React, { useState } from 'react';
import { 
  Car, 
  Bike, 
  Truck, 
  Wrench, 
  Zap,
  MapPin,
  BatteryCharging,
  Calendar,
  ChevronRight,
  ArrowRight,
  User,
  KeySquare,
  Unlock,
  Clock,
  CarFront
} from 'lucide-react';

// --- Types & Data ---

type Category = 'scooter' | 'bike' | 'car' | 'truck' | 'equipment';

interface Vehicle {
  id: string;
  category: Category;
  name: string;
  code: string;
  location: string;
  battery?: number;
  fuel?: string;
  type: 'instant' | 'reserve';
  price: string;
  available: boolean;
}

const VEHICLES: Vehicle[] = [
  { id: 'v1', category: 'scooter', name: 'VZ Pro Scooter', code: 'SVG-0231', location: 'Kingstown Promenade', battery: 84, type: 'instant', price: '$0.25/min', available: true },
  { id: 'v2', category: 'scooter', name: 'VZ Pro Scooter', code: 'SVG-0842', location: 'Arnos Vale Transit', battery: 32, type: 'instant', price: '$0.25/min', available: true },
  { id: 'v3', category: 'bike', name: 'City E-Bike', code: 'BGI-104', location: 'Bridgetown Hub', battery: 95, type: 'instant', price: '$0.30/min', available: true },
  { id: 'v4', category: 'car', name: 'Nissan Leaf', code: 'SVG-C11', location: 'Kingstown Depot', type: 'reserve', price: '$45/day', available: true },
  { id: 'v5', category: 'car', name: 'Toyota Yaris', code: 'GND-C02', location: 'St. George\'s Downtown', type: 'reserve', fuel: 'Full', price: '$40/day', available: true },
  { id: 'v6', category: 'truck', name: 'Ford Transit Van', code: 'SVG-T09', location: 'Campden Park Estate', type: 'reserve', price: '$85/day', available: true },
  { id: 'v7', category: 'equipment', name: 'Honda Generator 3000W', code: 'EQ-402', location: 'Kingstown Depot', type: 'reserve', price: '$35/day', available: true },
];

const CATEGORIES: { id: Category; label: string; icon: React.ElementType; count: number }[] = [
  { id: 'scooter', label: 'E-Scooter', icon: Zap, count: 24 },
  { id: 'bike', label: 'E-Bike', icon: Bike, count: 12 },
  { id: 'car', label: 'Car', icon: CarFront, count: 8 },
  { id: 'truck', label: 'Truck & Van', icon: Truck, count: 3 },
  { id: 'equipment', label: 'Equipment', icon: Wrench, count: 15 },
];

export function FleetLocker() {
  const [activeCategory, setActiveCategory] = useState<Category>('scooter');
  const [selectedVehicle, setSelectedVehicle] = useState<string | null>(null);

  const filteredVehicles = VEHICLES.filter(v => v.category === activeCategory);

  return (
    <div className="min-h-[100dvh] bg-[#f7f9f8] text-slate-900 font-sans flex flex-col relative pb-safe">
      {/* HEADER */}
      <header className="px-6 py-6 flex items-center justify-between bg-white/80 backdrop-blur-md sticky top-0 z-10 border-b border-slate-200">
        <div className="flex items-center gap-2">
          <div className="w-8 h-8 rounded-full bg-[#10b981] flex items-center justify-center shadow-sm">
            <KeySquare className="w-4 h-4 text-white" />
          </div>
          <span className="font-bold text-xl tracking-tight text-slate-900">VONZUU</span>
        </div>
        
        <button className="flex items-center gap-2 px-3 py-1.5 bg-slate-100 rounded-full hover:bg-slate-200 transition-colors">
          <div className="w-6 h-6 rounded-full bg-slate-300 overflow-hidden flex items-center justify-center">
            <User className="w-4 h-4 text-slate-600" />
          </div>
          <span className="text-sm font-semibold pr-1">My Rentals</span>
        </button>
      </header>

      <main className="flex-1 flex flex-col p-6 max-w-lg mx-auto w-full">
        <div className="mb-8 mt-2">
          <h1 className="text-4xl font-extrabold tracking-tight mb-2 text-slate-900">Fleet Locker</h1>
          <p className="text-slate-500 font-medium text-lg">Select a category to grab-and-go.</p>
        </div>

        {/* CATEGORY TILES (Hardware-like) */}
        <div className="grid grid-cols-2 gap-4 mb-10">
          {CATEGORIES.slice(0, 4).map((cat) => (
            <CategoryTile 
              key={cat.id} 
              {...cat} 
              isActive={activeCategory === cat.id} 
              onClick={() => setActiveCategory(cat.id)} 
            />
          ))}
          <div className="col-span-2">
            <CategoryTile 
              {...CATEGORIES[4]} 
              isActive={activeCategory === CATEGORIES[4].id} 
              onClick={() => setActiveCategory(CATEGORIES[4].id)} 
              fullWidth
            />
          </div>
        </div>

        {/* VEHICLE LIST */}
        <div className="flex-1 flex flex-col">
          <div className="flex items-center justify-between mb-4">
            <h2 className="text-xl font-bold flex items-center gap-2">
              Available Units
              <span className="text-sm font-semibold bg-slate-200 text-slate-600 px-2 py-0.5 rounded-full">
                {CATEGORIES.find(c => c.id === activeCategory)?.count} nearby
              </span>
            </h2>
          </div>

          <div className="flex flex-col gap-3 pb-24">
            {filteredVehicles.length > 0 ? (
              filteredVehicles.map(vehicle => (
                <VehicleRow 
                  key={vehicle.id} 
                  vehicle={vehicle} 
                  isSelected={selectedVehicle === vehicle.id}
                  onClick={() => setSelectedVehicle(vehicle.id)}
                />
              ))
            ) : (
              <div className="text-center py-12 bg-white rounded-2xl border border-dashed border-slate-300">
                <p className="text-slate-500 font-medium">No units available nearby.</p>
              </div>
            )}
          </div>
        </div>
      </main>

      {/* FLOATING ACTION SHEET (if a vehicle is selected) */}
      <div 
        className={`fixed bottom-0 left-0 right-0 bg-white shadow-[0_-10px_40px_rgba(0,0,0,0.08)] border-t border-slate-200 rounded-t-3xl transition-transform duration-300 ease-in-out z-20 ${
          selectedVehicle ? 'translate-y-0' : 'translate-y-full'
        }`}
      >
        {selectedVehicle && (() => {
          const v = VEHICLES.find(v => v.id === selectedVehicle)!;
          const isInstant = v.type === 'instant';
          
          return (
            <div className="p-6 max-w-lg mx-auto w-full pb-safe-bottom">
              <div className="flex items-start justify-between mb-6">
                <div>
                  <div className="flex items-center gap-2 mb-1">
                    <span className="font-mono bg-slate-100 text-slate-600 px-2 py-0.5 rounded text-xs font-bold border border-slate-200">
                      {v.code}
                    </span>
                    {isInstant ? (
                      <span className="flex items-center gap-1.5 text-sm font-semibold text-[#10b981]">
                        <span className="relative flex h-2.5 w-2.5">
                          <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-[#10b981] opacity-75"></span>
                          <span className="relative inline-flex rounded-full h-2.5 w-2.5 bg-[#10b981]"></span>
                        </span>
                        Ready Now
                      </span>
                    ) : (
                      <span className="flex items-center gap-1.5 text-sm font-semibold text-amber-600">
                        <Calendar className="w-3.5 h-3.5" />
                        Reserve Ahead
                      </span>
                    )}
                  </div>
                  <h3 className="text-2xl font-bold text-slate-900">{v.name}</h3>
                  <div className="flex items-center gap-1 text-slate-500 mt-1">
                    <MapPin className="w-4 h-4" />
                    <span className="text-sm font-medium">{v.location}</span>
                  </div>
                </div>
                <div className="text-right">
                  <div className="text-xl font-bold text-slate-900">{v.price}</div>
                </div>
              </div>

              <div className="flex gap-3">
                <button 
                  onClick={() => setSelectedVehicle(null)}
                  className="px-6 py-4 rounded-2xl bg-slate-100 text-slate-700 font-bold hover:bg-slate-200 transition-colors"
                >
                  Cancel
                </button>
                <button className="flex-1 flex items-center justify-center gap-2 px-6 py-4 rounded-2xl bg-[#10b981] text-white font-bold text-lg shadow-lg shadow-[#10b981]/30 hover:bg-[#0e9f6e] transition-colors">
                  {isInstant ? (
                    <>
                      <Unlock className="w-5 h-5" />
                      Slide to Unlock
                    </>
                  ) : (
                    <>
                      <Clock className="w-5 h-5" />
                      Pick Dates
                    </>
                  )}
                </button>
              </div>
            </div>
          );
        })()}
      </div>
      
      {/* Overlay when a vehicle is selected */}
      {selectedVehicle && (
        <div 
          className="fixed inset-0 bg-slate-900/20 backdrop-blur-sm z-10 transition-opacity"
          onClick={() => setSelectedVehicle(null)}
        />
      )}
    </div>
  );
}

// --- Subcomponents ---

function CategoryTile({ 
  label, 
  icon: Icon, 
  isActive, 
  onClick, 
  fullWidth = false 
}: { 
  label: string; 
  icon: React.ElementType; 
  isActive: boolean; 
  onClick: () => void;
  fullWidth?: boolean;
}) {
  return (
    <button
      onClick={onClick}
      className={`
        relative overflow-hidden flex flex-col p-4 rounded-3xl text-left transition-all duration-200 border-2
        ${fullWidth ? 'flex-row items-center justify-between' : 'h-36 justify-between'}
        ${isActive 
          ? 'bg-slate-900 border-slate-900 shadow-xl shadow-slate-900/10' 
          : 'bg-white border-transparent shadow-sm hover:border-slate-200 hover:shadow-md'
        }
      `}
    >
      <div className={`
        flex items-center justify-center rounded-2xl
        ${fullWidth ? 'w-14 h-14' : 'w-12 h-12'}
        ${isActive ? 'bg-slate-800 text-white' : 'bg-slate-100 text-slate-700'}
      `}>
        <Icon className={fullWidth ? 'w-7 h-7' : 'w-6 h-6'} />
      </div>
      
      <div className={fullWidth ? 'flex-1 ml-4' : ''}>
        <h3 className={`font-bold ${fullWidth ? 'text-xl' : 'text-lg'} ${isActive ? 'text-white' : 'text-slate-900'}`}>
          {label}
        </h3>
      </div>
      
      {isActive && (
        <div className="absolute top-4 right-4 w-3 h-3 rounded-full bg-[#10b981] ring-4 ring-[#10b981]/20" />
      )}
    </button>
  );
}

function VehicleRow({ 
  vehicle, 
  isSelected, 
  onClick 
}: { 
  vehicle: Vehicle; 
  isSelected: boolean; 
  onClick: () => void;
}) {
  const isInstant = vehicle.type === 'instant';

  return (
    <button
      onClick={onClick}
      className={`
        w-full text-left p-4 rounded-2xl border transition-all duration-200
        ${isSelected 
          ? 'bg-[#10b981]/5 border-[#10b981] ring-1 ring-[#10b981]' 
          : 'bg-white border-slate-200 hover:border-[#10b981]/50 shadow-sm hover:shadow-md'
        }
      `}
    >
      <div className="flex justify-between items-start mb-3">
        <div className="flex items-center gap-2">
          {isInstant ? (
            <div className="flex items-center justify-center w-8 h-8 rounded-full bg-[#10b981]/10 text-[#10b981]">
              <div className="w-2.5 h-2.5 rounded-full bg-[#10b981]" />
            </div>
          ) : (
            <div className="flex items-center justify-center w-8 h-8 rounded-full bg-amber-100 text-amber-600">
              <Calendar className="w-4 h-4" />
            </div>
          )}
          <span className="font-mono text-xs font-bold text-slate-500 bg-slate-100 px-2 py-1 rounded">
            {vehicle.code}
          </span>
        </div>
        
        <div className="flex items-center gap-2">
          {vehicle.battery !== undefined && (
            <div className="flex items-center gap-1 text-sm font-bold text-slate-700 bg-slate-100 px-2 py-1 rounded-full">
              <BatteryCharging className="w-3.5 h-3.5 text-[#10b981]" />
              {vehicle.battery}%
            </div>
          )}
        </div>
      </div>

      <div className="flex justify-between items-end">
        <div>
          <h4 className="font-bold text-lg text-slate-900">{vehicle.name}</h4>
          <div className="flex items-center gap-1 text-slate-500 mt-0.5">
            <MapPin className="w-3.5 h-3.5" />
            <span className="text-sm">{vehicle.location}</span>
          </div>
        </div>
        <div className="w-8 h-8 rounded-full bg-slate-100 flex items-center justify-center text-slate-400">
          <ChevronRight className="w-5 h-5" />
        </div>
      </div>
    </button>
  );
}
