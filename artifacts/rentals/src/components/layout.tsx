import React from 'react';
import { Link, useLocation } from 'wouter';
import { useRider } from '@/lib/store';
import { LogOut, MapPin, Grid, History, Zap } from 'lucide-react';
import { useGetMyRentals, getGetMyRentalsQueryKey } from '@workspace/api-client-react';

export default function Layout({ children }: { children: React.ReactNode }) {
  const { riderName, logout, orgId } = useRider();
  const [location, setLocation] = useLocation();

  // Check for active rides to show global banner
  const params = { riderName: riderName || '' };
  const { data: rentalsData } = useGetMyRentals(
    params,
    { query: { enabled: !!riderName, queryKey: getGetMyRentalsQueryKey(params) } }
  );

  const activeRide = rentalsData?.rides?.find((r: any) => r.status === 'in_progress');

  const handleLogout = () => {
    logout();
    setLocation('/login');
  };

  const navItems = [
    { href: '/', label: 'Locker', icon: Grid },
    { href: '/rentals', label: 'My Rentals', icon: History },
  ];

  return (
    <div className="min-h-[100dvh] flex flex-col bg-background relative overflow-x-hidden">
      {/* Top Header */}
      <header className="sticky top-0 z-40 bg-background border-b-2 border-foreground locker-shadow-sm px-4 h-16 flex items-center justify-between">
        <Link href="/" className="font-display font-bold text-2xl tracking-tighter flex items-center gap-1">
          <Zap className="w-6 h-6 fill-primary text-foreground" />
          VONZUU
        </Link>
        
        <div className="flex items-center gap-4">
          <Link href="/region" className="flex items-center gap-1.5 text-sm font-bold bg-muted px-3 py-1.5 rounded-full border-2 border-foreground locker-shadow-sm hover:-translate-y-0.5 hover:shadow-[3px_3px_0_0_hsl(var(--foreground))] transition-transform">
            <MapPin className="w-4 h-4" />
            <span className="hidden sm:inline">Region</span>
          </Link>
          
          <div className="flex items-center gap-3 pl-4 border-l-2 border-foreground">
            <div className="flex flex-col items-end">
              <span className="text-xs font-bold leading-none">{riderName}</span>
              <span className="text-[10px] font-mono text-muted-foreground uppercase">Rider</span>
            </div>
            <button 
              onClick={handleLogout}
              className="w-8 h-8 flex items-center justify-center bg-destructive text-destructive-foreground rounded-full border-2 border-foreground locker-shadow-sm hover:scale-105 transition-transform"
            >
              <LogOut className="w-4 h-4" />
            </button>
          </div>
        </div>
      </header>

      {/* Active Ride Banner */}
      {activeRide && location !== `/ride/${activeRide.id}` && (
        <div className="bg-accent text-accent-foreground border-b-2 border-foreground px-4 py-3 flex items-center justify-between animate-in slide-in-from-top-2">
          <div className="flex items-center gap-3">
            <div className="w-2 h-2 bg-red-500 rounded-full animate-pulse" />
            <span className="font-bold text-sm sm:text-base">
              Active Ride: {activeRide.vehicleCode}
            </span>
          </div>
          <Link 
            href={`/ride/${activeRide.id}`}
            className="text-xs font-bold bg-foreground text-background px-4 py-1.5 rounded-full hover:bg-opacity-90 transition-colors"
          >
            View Ride
          </Link>
        </div>
      )}

      {/* Main Content */}
      <main className="flex-1 flex flex-col w-full max-w-5xl mx-auto p-4 sm:p-6 lg:p-8 pb-24">
        {children}
      </main>

      {/* Mobile Bottom Nav */}
      <nav className="sm:hidden fixed bottom-0 left-0 right-0 bg-background border-t-2 border-foreground flex z-40">
        {navItems.map((item) => {
          const isActive = location === item.href;
          const Icon = item.icon;
          return (
            <Link 
              key={item.href} 
              href={item.href}
              className={`flex-1 flex flex-col items-center justify-center py-3 border-r-2 last:border-r-0 border-foreground transition-colors ${
                isActive ? 'bg-primary text-primary-foreground' : 'hover:bg-muted text-foreground'
              }`}
            >
              <Icon className="w-5 h-5 mb-1" />
              <span className="text-[10px] font-bold uppercase tracking-wider">{item.label}</span>
            </Link>
          );
        })}
      </nav>

      {/* Desktop Side/Floating Nav could go here, but top nav is fine for simple app */}
    </div>
  );
}
