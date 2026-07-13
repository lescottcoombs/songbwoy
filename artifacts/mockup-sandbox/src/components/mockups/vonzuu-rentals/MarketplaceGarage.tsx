import React, { useState } from "react";
import { 
  Map as MapIcon, 
  User, 
  Search, 
  Zap, 
  Calendar, 
  Battery, 
  Fuel, 
  ChevronDown,
  Star,
  Clock,
  Filter,
  MapPin,
  Car,
  Truck,
  Wrench,
  Bike,
  Navigation2
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Avatar, AvatarFallback } from "@/components/ui/avatar";
import { Input } from "@/components/ui/input";

type VehicleCategory = 'all' | 'e-scooter' | 'e-bike' | 'car' | 'truck' | 'equipment';

interface Vehicle {
  id: string;
  code: string;
  type: VehicleCategory;
  name: string;
  location: string;
  price: string;
  priceUnit: string;
  distance: string;
  bookingType: 'instant' | 'reserve';
  statusValue: string;
  statusLabel: 'Battery' | 'Fuel' | 'Electric';
  rating?: number;
  trips?: number;
  gradient: string;
  icon: React.ElementType;
}

const DEMO_VEHICLES: Vehicle[] = [
  {
    id: "v1",
    code: "SVG-0231",
    type: "e-scooter",
    name: "Ninebot Max G30",
    location: "Bay Street, Kingstown",
    price: "0.20",
    priceUnit: "min",
    distance: "0.1 mi",
    bookingType: "instant",
    statusValue: "85%",
    statusLabel: "Battery",
    gradient: "from-emerald-400 to-teal-600",
    icon: Zap
  },
  {
    id: "v2",
    code: "SVG-0844",
    type: "car",
    name: "Suzuki Jimny 4x4",
    location: "Argyle Airport, SVG",
    price: "65",
    priceUnit: "day",
    distance: "8.4 mi",
    bookingType: "reserve",
    statusValue: "Full",
    statusLabel: "Fuel",
    rating: 4.9,
    trips: 124,
    gradient: "from-blue-500 to-indigo-700",
    icon: Car
  },
  {
    id: "v3",
    code: "BGI-992",
    type: "e-bike",
    name: "RadRunner 2",
    location: "Bridgetown Port",
    price: "0.25",
    priceUnit: "min",
    distance: "0.3 mi",
    bookingType: "instant",
    statusValue: "62%",
    statusLabel: "Battery",
    gradient: "from-orange-400 to-rose-500",
    icon: Bike
  },
  {
    id: "v4",
    code: "GND-110",
    type: "truck",
    name: "Toyota Hilux",
    location: "St. George's Hub",
    price: "90",
    priceUnit: "day",
    distance: "2.1 mi",
    bookingType: "reserve",
    statusValue: "3/4",
    statusLabel: "Fuel",
    rating: 4.7,
    trips: 89,
    gradient: "from-slate-600 to-slate-900",
    icon: Truck
  },
  {
    id: "v5",
    code: "SVG-E01",
    type: "equipment",
    name: "Honda Portable Generator",
    location: "Kingstown Industrial",
    price: "40",
    priceUnit: "day",
    distance: "1.5 mi",
    bookingType: "reserve",
    statusValue: "Full",
    statusLabel: "Fuel",
    rating: 5.0,
    trips: 12,
    gradient: "from-amber-500 to-orange-700",
    icon: Wrench
  },
  {
    id: "v6",
    code: "SVG-0288",
    type: "e-scooter",
    name: "Ninebot Max G30",
    location: "Cruise Terminal, Kingstown",
    price: "0.20",
    priceUnit: "min",
    distance: "0.4 mi",
    bookingType: "instant",
    statusValue: "98%",
    statusLabel: "Battery",
    gradient: "from-emerald-400 to-teal-600",
    icon: Zap
  }
];

const CATEGORIES: { id: VehicleCategory; label: string; icon: React.ElementType }[] = [
  { id: 'all', label: 'All', icon: Search },
  { id: 'e-scooter', label: 'Scooters', icon: Zap },
  { id: 'e-bike', label: 'Bikes', icon: Bike },
  { id: 'car', label: 'Cars', icon: Car },
  { id: 'truck', label: 'Trucks', icon: Truck },
  { id: 'equipment', label: 'Equipment', icon: Wrench },
];

export function MarketplaceGarage() {
  const [activeCategory, setActiveCategory] = useState<VehicleCategory>('all');
  
  const filteredVehicles = DEMO_VEHICLES.filter(v => activeCategory === 'all' || v.type === activeCategory);

  return (
    <div className="flex flex-col min-h-[100dvh] bg-gray-50 text-slate-900 font-sans pb-24 selection:bg-emerald-200">
      
      {/* Header */}
      <header className="sticky top-0 z-30 bg-white/80 backdrop-blur-md border-b border-gray-200/50 px-4 pt-12 pb-4">
        <div className="flex items-center justify-between mb-4">
          <div className="flex items-center gap-2">
            <div className="w-8 h-8 rounded-xl bg-[hsl(160,85%,40%)] flex items-center justify-center text-white font-bold text-lg shadow-sm">
              V
            </div>
            <span className="font-bold text-xl tracking-tight text-slate-900">VONZUU</span>
          </div>
          <div className="flex items-center gap-3">
            <Button variant="ghost" size="sm" className="text-emerald-700 font-medium hover:bg-emerald-50 hover:text-emerald-800 rounded-full px-4 h-9">
              <Clock className="w-4 h-4 mr-2" />
              My Rentals
            </Button>
            <Avatar className="h-9 w-9 border border-gray-200 shadow-sm">
              <AvatarFallback className="bg-slate-100 text-slate-600 font-medium text-sm">JD</AvatarFallback>
            </Avatar>
          </div>
        </div>

        {/* Location & Search */}
        <div className="flex gap-2">
          <div className="relative flex-1">
            <MapPin className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-emerald-600" />
            <Input 
              defaultValue="Kingstown, SVG" 
              className="pl-9 pr-4 h-11 bg-white border-gray-200 shadow-sm rounded-xl font-medium focus-visible:ring-emerald-500"
              readOnly
            />
          </div>
          <Button variant="outline" className="h-11 w-11 rounded-xl border-gray-200 shadow-sm p-0 flex-shrink-0">
            <Filter className="w-4 h-4 text-slate-600" />
          </Button>
        </div>
      </header>

      {/* Categories Tabs */}
      <div className="bg-white border-b border-gray-200/50 sticky top-[138px] z-20">
        <div className="flex overflow-x-auto hide-scrollbar px-4 py-3 gap-2">
          {CATEGORIES.map(cat => {
            const Icon = cat.icon;
            const isActive = activeCategory === cat.id;
            return (
              <button
                key={cat.id}
                onClick={() => setActiveCategory(cat.id)}
                className={`flex items-center gap-2 px-4 py-2 rounded-full whitespace-nowrap transition-all duration-200 text-sm font-medium border ${
                  isActive 
                    ? "bg-slate-900 text-white border-slate-900 shadow-sm" 
                    : "bg-white text-slate-600 border-gray-200 hover:border-emerald-300 hover:bg-emerald-50"
                }`}
              >
                <Icon className={`w-4 h-4 ${isActive ? "text-emerald-400" : "text-slate-400"}`} />
                {cat.label}
              </button>
            );
          })}
        </div>
      </div>

      {/* Main Feed */}
      <main className="flex-1 px-4 py-6 max-w-2xl mx-auto w-full">
        <div className="flex items-center justify-between mb-6">
          <h1 className="text-xl font-bold text-slate-900">
            {activeCategory === 'all' ? 'Available Near You' : `${CATEGORIES.find(c => c.id === activeCategory)?.label} Near You`}
          </h1>
          <span className="text-sm font-medium text-slate-500">{filteredVehicles.length} found</span>
        </div>

        <div className="grid gap-6">
          {filteredVehicles.map(vehicle => (
            <Card key={vehicle.id} className="overflow-hidden border-gray-200 shadow-sm hover:shadow-md transition-shadow duration-300 rounded-2xl bg-white group">
              {/* Photo Area / Metaphor */}
              <div className={`relative h-48 w-full bg-gradient-to-br ${vehicle.gradient} flex items-center justify-center p-6`}>
                {/* Simulated depth/noise overlay */}
                <div className="absolute inset-0 opacity-10 bg-[radial-gradient(ellipse_at_center,_var(--tw-gradient-stops))] from-white to-transparent mix-blend-overlay"></div>
                
                {/* Vehicle Icon representation */}
                <vehicle.icon className="w-24 h-24 text-white/90 drop-shadow-lg transform group-hover:scale-105 transition-transform duration-500" />
                
                {/* Badges Overlay */}
                <div className="absolute top-3 right-3 flex flex-col gap-2 items-end">
                  {vehicle.bookingType === 'instant' ? (
                    <Badge className="bg-white/95 text-emerald-700 hover:bg-white font-semibold shadow-sm border-0 gap-1 backdrop-blur-md">
                      <Zap className="w-3 h-3 fill-emerald-500" /> Instant Unlock
                    </Badge>
                  ) : (
                    <Badge className="bg-slate-900/90 text-white hover:bg-slate-900 font-medium shadow-sm border-0 gap-1.5 backdrop-blur-md">
                      <Calendar className="w-3 h-3" /> Reserve Ahead
                    </Badge>
                  )}
                  <Badge variant="secondary" className="bg-black/20 text-white border-0 backdrop-blur-md font-mono text-xs font-medium">
                    {vehicle.code}
                  </Badge>
                </div>
                
                {/* Distance Overlay */}
                <div className="absolute bottom-3 left-3">
                  <Badge variant="secondary" className="bg-white/90 text-slate-700 hover:bg-white border-0 shadow-sm backdrop-blur-md gap-1">
                    <Navigation2 className="w-3 h-3" /> {vehicle.distance}
                  </Badge>
                </div>
              </div>

              {/* Card Body */}
              <CardContent className="p-4">
                <div className="flex justify-between items-start mb-2">
                  <div>
                    <h3 className="font-bold text-lg text-slate-900 leading-tight mb-1 group-hover:text-emerald-700 transition-colors">
                      {vehicle.name}
                    </h3>
                    <div className="flex items-center text-sm text-slate-500 gap-1">
                      <MapPin className="w-3.5 h-3.5" />
                      {vehicle.location}
                    </div>
                  </div>
                  <div className="text-right">
                    <div className="font-bold text-xl text-slate-900">
                      <span className="text-sm font-normal text-slate-500 mr-0.5">$</span>
                      {vehicle.price}
                    </div>
                    <div className="text-xs text-slate-500 font-medium">
                      per {vehicle.priceUnit}
                    </div>
                  </div>
                </div>

                <div className="flex items-center justify-between mt-5 pt-4 border-t border-gray-100">
                  <div className="flex gap-4">
                    {/* Status Pill */}
                    <div className="flex items-center gap-1.5 text-sm font-medium text-slate-700 bg-slate-50 px-2 py-1 rounded-md">
                      {vehicle.statusLabel === 'Fuel' ? (
                        <Fuel className="w-4 h-4 text-slate-400" />
                      ) : (
                        <Battery className={`w-4 h-4 ${parseInt(vehicle.statusValue) > 20 || vehicle.statusValue === 'Full' ? 'text-emerald-500' : 'text-red-500'}`} />
                      )}
                      {vehicle.statusValue}
                    </div>
                    
                    {/* Rating Pill if exists */}
                    {vehicle.rating && (
                      <div className="flex items-center gap-1 text-sm font-medium text-slate-700">
                        <Star className="w-4 h-4 fill-amber-400 text-amber-400" />
                        {vehicle.rating} <span className="text-slate-400 font-normal">({vehicle.trips})</span>
                      </div>
                    )}
                  </div>

                  {/* Action Button */}
                  <Button 
                    className={`rounded-xl font-bold shadow-sm ${
                      vehicle.bookingType === 'instant' 
                        ? 'bg-[hsl(160,85%,40%)] hover:bg-[hsl(160,85%,35%)] text-white' 
                        : 'bg-slate-900 hover:bg-slate-800 text-white'
                    }`}
                  >
                    {vehicle.bookingType === 'instant' ? 'Unlock' : 'Book'}
                  </Button>
                </div>
              </CardContent>
            </Card>
          ))}
        </div>
      </main>

      {/* Floating Map Toggle (Airbnb Style) */}
      <div className="fixed bottom-6 left-1/2 -translate-x-1/2 z-40">
        <Button className="rounded-full shadow-[0_8px_30px_rgb(0,0,0,0.12)] bg-slate-900 hover:bg-slate-800 text-white px-6 h-12 gap-2 text-sm font-bold border border-slate-700 transition-transform active:scale-95">
          Map View <MapIcon className="w-4 h-4" />
        </Button>
      </div>

      <style dangerouslySetInnerHTML={{__html: `
        .hide-scrollbar::-webkit-scrollbar {
          display: none;
        }
        .hide-scrollbar {
          -ms-overflow-style: none;
          scrollbar-width: none;
        }
      `}} />
    </div>
  );
}
