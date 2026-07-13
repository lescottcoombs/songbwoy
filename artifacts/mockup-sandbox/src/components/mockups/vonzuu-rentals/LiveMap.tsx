import React, { useState } from 'react';
import { 
  Car, 
  Truck, 
  Bike, 
  Tractor, 
  Zap, 
  MapPin, 
  User, 
  Search, 
  Menu, 
  Battery, 
  BatteryMedium, 
  BatteryFull,
  CalendarDays,
  Navigation,
  ChevronDown,
  Filter
} from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Avatar, AvatarFallback, AvatarImage } from '@/components/ui/avatar';
import { Badge } from '@/components/ui/badge';
import { ScrollArea, ScrollBar } from '@/components/ui/scroll-area';

// Mock Data
const USER = {
  name: "Demo Rider",
  initials: "DR",
};

type VehicleCategory = 'e-scooter' | 'e-bike' | 'car' | 'truck' | 'equipment';
type BookingType = 'instant' | 'reserve';

interface Vehicle {
  id: string;
  name: string;
  code: string;
  category: VehicleCategory;
  bookingType: BookingType;
  battery?: number; // percentage
  price: string;
  priceUnit: string;
  distance: string;
  lat: number;
  lng: number;
}

const VEHICLES: Vehicle[] = [
  {
    id: 'v1',
    name: 'VONZUU S-Pro',
    code: 'SVG-0231',
    category: 'e-scooter',
    bookingType: 'instant',
    battery: 82,
    price: '$0.25',
    priceUnit: 'per min',
    distance: '120m away',
    lat: 35,
    lng: 40,
  },
  {
    id: 'v2',
    name: 'VONZUU E-Bike',
    code: 'SVG-0144',
    category: 'e-bike',
    bookingType: 'instant',
    battery: 45,
    price: '$0.35',
    priceUnit: 'per min',
    distance: '350m away',
    lat: 60,
    lng: 25,
  },
  {
    id: 'v3',
    name: 'Toyota Yaris Cross',
    code: 'SVG-C09',
    category: 'car',
    bookingType: 'reserve',
    price: '$45.00',
    priceUnit: 'per day',
    distance: '0.8km away',
    lat: 20,
    lng: 70,
  },
  {
    id: 'v4',
    name: 'Ford Ranger XLT',
    code: 'SVG-T02',
    category: 'truck',
    bookingType: 'reserve',
    price: '$85.00',
    priceUnit: 'per day',
    distance: '2.1km away',
    lat: 75,
    lng: 80,
  },
  {
    id: 'v5',
    name: 'Bobcat S590',
    code: 'SVG-EQ1',
    category: 'equipment',
    bookingType: 'reserve',
    price: '$150.00',
    priceUnit: 'per day',
    distance: '3.5km away',
    lat: 85,
    lng: 45,
  },
  {
    id: 'v6',
    name: 'VONZUU S-Pro',
    code: 'SVG-0199',
    category: 'e-scooter',
    bookingType: 'instant',
    battery: 12,
    price: '$0.25',
    priceUnit: 'per min',
    distance: '400m away',
    lat: 45,
    lng: 55,
  }
];

const CATEGORIES = [
  { id: 'all', label: 'All', icon: null },
  { id: 'instant', label: 'Ride Now', icon: <Zap className="w-4 h-4 mr-1.5 text-emerald-500" /> },
  { id: 'car', label: 'Cars', icon: <Car className="w-4 h-4 mr-1.5" /> },
  { id: 'truck', label: 'Trucks', icon: <Truck className="w-4 h-4 mr-1.5" /> },
  { id: 'equipment', label: 'Equipment', icon: <Tractor className="w-4 h-4 mr-1.5" /> },
];

export function LiveMap() {
  const [activeFilter, setActiveFilter] = useState('all');
  const [selectedVehicle, setSelectedVehicle] = useState<string | null>(null);

  const filteredVehicles = VEHICLES.filter(v => {
    if (activeFilter === 'all') return true;
    if (activeFilter === 'instant') return v.bookingType === 'instant';
    return v.category === activeFilter;
  });

  const BatteryIcon = ({ level }: { level: number }) => {
    if (level > 70) return <BatteryFull className="w-4 h-4 text-emerald-500" />;
    if (level > 30) return <BatteryMedium className="w-4 h-4 text-amber-500" />;
    return <Battery className="w-4 h-4 text-red-500" />;
  };

  const getCategoryIcon = (category: string) => {
    switch (category) {
      case 'e-scooter': return <Zap className="w-5 h-5" />;
      case 'e-bike': return <Bike className="w-5 h-5" />;
      case 'car': return <Car className="w-5 h-5" />;
      case 'truck': return <Truck className="w-5 h-5" />;
      case 'equipment': return <Tractor className="w-5 h-5" />;
      default: return <MapPin className="w-5 h-5" />;
    }
  };

  return (
    <div className="w-full h-[100dvh] max-w-md mx-auto bg-slate-100 flex flex-col relative overflow-hidden font-sans">
      {/* MAP BACKGROUND (Simulated with grid and CSS) */}
      <div className="absolute inset-0 z-0 bg-[#e5e7eb] pointer-events-none">
        <div className="absolute inset-0 opacity-20" 
             style={{ 
               backgroundImage: 'linear-gradient(#94a3b8 1px, transparent 1px), linear-gradient(90deg, #94a3b8 1px, transparent 1px)', 
               backgroundSize: '40px 40px' 
             }} />
        {/* Fake Parks/Water */}
        <div className="absolute top-[20%] left-[10%] w-64 h-64 bg-emerald-200 rounded-full blur-3xl opacity-30"></div>
        <div className="absolute bottom-[40%] right-[-10%] w-80 h-40 bg-blue-200 rounded-full blur-3xl opacity-40"></div>
      </div>

      {/* TOP OVERLAY / HUD */}
      <div className="relative z-10 p-4 pt-8 pb-0">
        <div className="flex items-center justify-between mb-4">
          <div className="flex items-center gap-3 bg-white/90 backdrop-blur-md px-3 py-2 rounded-full shadow-sm border border-slate-200/50">
            <Avatar className="w-8 h-8 border border-slate-200">
              <AvatarFallback className="bg-emerald-100 text-emerald-800 text-xs font-semibold">{USER.initials}</AvatarFallback>
            </Avatar>
            <div className="flex flex-col mr-2">
              <span className="text-[10px] text-slate-500 font-medium uppercase tracking-wider leading-tight">My Rentals</span>
              <span className="text-sm font-semibold text-slate-900 leading-tight">{USER.name}</span>
            </div>
            <Menu className="w-4 h-4 text-slate-400 ml-1" />
          </div>

          <div className="bg-white/90 backdrop-blur-md px-4 py-3 rounded-full shadow-sm border border-slate-200/50 flex items-center justify-center cursor-pointer hover:bg-white transition-colors">
            <Search className="w-5 h-5 text-slate-700" />
          </div>
        </div>

        {/* CATEGORY FILTERS */}
        <ScrollArea className="w-full whitespace-nowrap">
          <div className="flex w-max space-x-2 pb-4">
            {CATEGORIES.map(cat => (
              <button
                key={cat.id}
                onClick={() => setActiveFilter(cat.id)}
                className={`flex items-center px-4 py-2 rounded-full text-sm font-medium transition-all shadow-sm border ${
                  activeFilter === cat.id 
                    ? 'bg-slate-900 text-white border-slate-900' 
                    : 'bg-white/90 text-slate-700 border-slate-200 hover:bg-slate-50 backdrop-blur-md'
                }`}
              >
                {cat.icon}
                {cat.label}
              </button>
            ))}
          </div>
          <ScrollBar orientation="horizontal" className="hidden" />
        </ScrollArea>
      </div>

      {/* MAP PINS */}
      <div className="absolute inset-0 z-0">
        {filteredVehicles.map(v => {
          const isSelected = selectedVehicle === v.id;
          const isInstant = v.bookingType === 'instant';
          
          return (
            <div 
              key={v.id}
              className={`absolute transform -translate-x-1/2 -translate-y-1/2 transition-all cursor-pointer ${
                isSelected ? 'scale-110 z-20' : 'scale-100 hover:scale-105 z-10'
              }`}
              style={{ top: `${v.lat}%`, left: `${v.lng}%` }}
              onClick={() => setSelectedVehicle(v.id)}
            >
              {isInstant ? (
                // Instant unlock pin (Green circle)
                <div className={`relative flex items-center justify-center rounded-full shadow-lg border-2 ${
                  isSelected ? 'w-12 h-12 bg-emerald-500 border-white' : 'w-10 h-10 bg-emerald-500 border-white'
                }`}>
                  <span className="text-white">{getCategoryIcon(v.category)}</span>
                  {v.battery && v.battery < 20 && (
                    <div className="absolute -top-1 -right-1 w-3 h-3 bg-red-500 rounded-full border-2 border-white" />
                  )}
                </div>
              ) : (
                // Reserve pin (Dark square-ish)
                <div className={`relative flex items-center justify-center rounded-xl shadow-lg border-2 ${
                  isSelected ? 'w-12 h-12 bg-slate-900 border-white' : 'w-10 h-10 bg-slate-800 border-white'
                }`}>
                  <span className="text-white">{getCategoryIcon(v.category)}</span>
                </div>
              )}
              
              {/* Pin Shadow */}
              <div className="absolute -bottom-2 left-1/2 -translate-x-1/2 w-4 h-1 bg-black/20 blur-sm rounded-full" />
            </div>
          );
        })}

        {/* User Location Pin */}
        <div className="absolute top-[50%] left-[50%] transform -translate-x-1/2 -translate-y-1/2 flex flex-col items-center">
          <div className="w-16 h-16 bg-blue-500/20 rounded-full animate-pulse flex items-center justify-center">
            <div className="w-4 h-4 bg-blue-500 rounded-full border-2 border-white shadow-sm" />
          </div>
        </div>
        
        {/* Recenter Button */}
        <button className="absolute bottom-[40%] right-4 bg-white/90 backdrop-blur-md p-3 rounded-full shadow-md border border-slate-200 text-slate-700 hover:bg-slate-50">
          <Navigation className="w-5 h-5" />
        </button>
      </div>

      {/* BOTTOM SHEET / NEARBY LIST */}
      <div className="absolute bottom-0 left-0 right-0 z-20 flex flex-col">
        {/* Drag handle area */}
        <div className="w-full flex justify-center py-3 pb-4">
          <div className="w-12 h-1.5 bg-white/80 backdrop-blur-sm rounded-full shadow-sm" />
        </div>

        <div className="bg-white rounded-t-3xl shadow-[0_-10px_40px_rgba(0,0,0,0.08)] px-5 pt-6 pb-8 border-t border-slate-100 flex flex-col h-[35vh]">
          <div className="flex items-center justify-between mb-4">
            <h2 className="text-lg font-bold text-slate-900 flex items-center">
              Nearby Vehicles
              <Badge variant="secondary" className="ml-2 bg-slate-100 text-slate-600 border-none font-semibold">
                {filteredVehicles.length}
              </Badge>
            </h2>
            <button className="text-slate-400 hover:text-slate-600">
              <Filter className="w-5 h-5" />
            </button>
          </div>

          <ScrollArea className="flex-1 -mx-5 px-5">
            <div className="flex gap-4 pb-4">
              {filteredVehicles.map(v => (
                <div 
                  key={v.id} 
                  className={`flex-shrink-0 w-72 rounded-2xl border transition-all cursor-pointer ${
                    selectedVehicle === v.id ? 'border-emerald-500 shadow-md ring-1 ring-emerald-500/20' : 'border-slate-200 shadow-sm hover:border-slate-300'
                  }`}
                  onClick={() => setSelectedVehicle(v.id)}
                >
                  <div className="p-4 flex flex-col h-full">
                    <div className="flex justify-between items-start mb-3">
                      <div>
                        <div className="flex items-center gap-1.5 text-xs font-semibold text-slate-500 mb-1 uppercase tracking-wider">
                          {v.bookingType === 'instant' ? (
                            <span className="flex items-center text-emerald-600"><Zap className="w-3 h-3 mr-0.5" /> Ride Now</span>
                          ) : (
                            <span className="flex items-center text-indigo-600"><CalendarDays className="w-3 h-3 mr-0.5" /> Reserve</span>
                          )}
                          <span className="text-slate-300">&bull;</span>
                          <span>{v.code}</span>
                        </div>
                        <h3 className="font-bold text-slate-900 text-lg leading-tight">{v.name}</h3>
                      </div>
                      
                      {/* Price Tag */}
                      <div className="bg-slate-50 px-2 py-1 rounded-lg border border-slate-100 text-right">
                        <div className="font-bold text-slate-900">{v.price}</div>
                        <div className="text-[10px] text-slate-500 uppercase font-semibold">{v.priceUnit}</div>
                      </div>
                    </div>

                    <div className="flex items-center text-sm text-slate-600 mb-5 gap-3">
                      <span className="flex items-center gap-1 font-medium bg-slate-100 px-2 py-1 rounded-md">
                        <MapPin className="w-3.5 h-3.5 text-slate-400" /> {v.distance}
                      </span>
                      {v.battery !== undefined && (
                        <span className="flex items-center gap-1 font-medium bg-slate-100 px-2 py-1 rounded-md">
                          <BatteryIcon level={v.battery} /> {v.battery}%
                        </span>
                      )}
                    </div>

                    <div className="mt-auto">
                      {v.bookingType === 'instant' ? (
                        <Button className="w-full bg-emerald-500 hover:bg-emerald-600 text-white font-bold h-11 rounded-xl shadow-sm shadow-emerald-500/20">
                          Unlock to Ride
                        </Button>
                      ) : (
                        <Button className="w-full bg-slate-900 hover:bg-slate-800 text-white font-bold h-11 rounded-xl">
                          Select Dates
                        </Button>
                      )}
                    </div>
                  </div>
                </div>
              ))}
            </div>
            <ScrollBar orientation="horizontal" className="invisible" />
          </ScrollArea>
        </div>
      </div>
    </div>
  );
}
