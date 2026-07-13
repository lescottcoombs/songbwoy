import React from "react";
import { Link, useLocation } from "wouter";
import { useAuth } from "@clerk/react";
import { cn } from "@/lib/utils";
import { BRAND } from "@/lib/constants";
import { useGetCurrentStaff } from "@/hooks/use-fleet";
import { useOrgContext } from "@/contexts/org-context";
import { NotificationBell } from "@/components/shared/notification-bell";
import { 
  LayoutDashboard, 
  Map, 
  MapPin, 
  CircleDollarSign, 
  Wrench, 
  History, 
  Users, 
  LogOut,
  CarFront,
  Building2,
  ChevronsUpDown,
  CalendarClock,
  Handshake,
  CreditCard
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { Separator } from "@/components/ui/separator";
import {
  DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuLabel, DropdownMenuSeparator, DropdownMenuTrigger
} from "@/components/ui/dropdown-menu";

interface SidebarItemProps {
  icon: React.ReactNode;
  label: string;
  href: string;
  isActive: boolean;
}

function SidebarItem({ icon, label, href, isActive }: SidebarItemProps) {
  return (
    <Link href={href} className={cn(
      "flex items-center gap-3 px-3 py-2 rounded-md transition-colors text-sm font-medium",
      isActive 
        ? "bg-primary text-primary-foreground" 
        : "text-sidebar-foreground hover:bg-sidebar-accent hover:text-sidebar-accent-foreground"
    )}>
      {icon}
      {label}
    </Link>
  );
}

export function Shell({ children }: { children: React.ReactNode }) {
  const [location] = useLocation();
  const { signOut } = useAuth();
  
  // Safe to call, Clerk provides auth session, backend returns staff record based on it
  const { data: staff, isLoading } = useGetCurrentStaff();
  const { activeOrg, organizations, isHeadOffice, switchOrg } = useOrgContext();

  return (
    <div className="flex min-h-screen w-full bg-background">
      <aside className="w-64 flex-shrink-0 bg-sidebar border-r border-sidebar-border flex flex-col">
        <div className="h-16 flex items-center px-6 border-b border-sidebar-border">
          <Link href="/dashboard" className="flex items-center gap-2 text-sidebar-primary-foreground font-bold text-xl tracking-tight">
            <div className="w-8 h-8 rounded bg-primary flex items-center justify-center text-white">
              <CarFront size={20} />
            </div>
            {BRAND.shortName} Ops
          </Link>
        </div>

        {isHeadOffice ? (
          <div className="px-3 pt-4">
            <DropdownMenu>
              <DropdownMenuTrigger asChild>
                <Button
                  variant="outline"
                  className="w-full justify-between bg-sidebar-accent/40 border-sidebar-border text-sidebar-foreground hover:bg-sidebar-accent"
                >
                  <span className="flex items-center gap-2 min-w-0">
                    <Building2 size={16} className="shrink-0 text-primary" />
                    <span className="truncate text-sm font-medium">{activeOrg?.name ?? "Select org"}</span>
                  </span>
                  <ChevronsUpDown size={14} className="shrink-0 opacity-60" />
                </Button>
              </DropdownMenuTrigger>
              <DropdownMenuContent align="start" className="w-56">
                <DropdownMenuLabel className="text-xs text-muted-foreground">Viewing organization</DropdownMenuLabel>
                <DropdownMenuSeparator />
                {organizations.map((org) => (
                  <DropdownMenuItem
                    key={org.id}
                    onClick={() => switchOrg(org.id)}
                    className={org.id === activeOrg?.id ? "bg-accent font-medium" : undefined}
                  >
                    {org.parentOrgId === null ? "🏢 " : "— "}
                    {org.name}
                  </DropdownMenuItem>
                ))}
              </DropdownMenuContent>
            </DropdownMenu>
          </div>
        ) : null}
        
        <div className="flex-1 py-6 px-3 flex flex-col gap-1 overflow-y-auto">
          <div className="text-xs font-semibold text-sidebar-foreground/50 uppercase tracking-wider mb-2 px-3">
            Operations
          </div>
          <SidebarItem 
            icon={<LayoutDashboard size={18} />} 
            label="Dashboard" 
            href="/dashboard" 
            isActive={location === "/dashboard"} 
          />
          <SidebarItem 
            icon={<Map size={18} />} 
            label="Live Map" 
            href="/map" 
            isActive={location === "/map"} 
          />
          <SidebarItem 
            icon={<CarFront size={18} />} 
            label="Vehicles" 
            href="/vehicles" 
            isActive={location.startsWith("/vehicles")} 
          />
          <SidebarItem 
            icon={<History size={18} />} 
            label="Rides" 
            href="/rides" 
            isActive={location.startsWith("/rides")} 
          />
          <SidebarItem
            icon={<CalendarClock size={18} />}
            label="Bookings"
            href="/bookings"
            isActive={location.startsWith("/bookings")}
          />
          
          <div className="text-xs font-semibold text-sidebar-foreground/50 uppercase tracking-wider mt-6 mb-2 px-3">
            Maintenance
          </div>
          <SidebarItem 
            icon={<Wrench size={18} />} 
            label="Service & Alerts" 
            href="/maintenance" 
            isActive={location.startsWith("/maintenance")} 
          />
          
          <div className="text-xs font-semibold text-sidebar-foreground/50 uppercase tracking-wider mt-6 mb-2 px-3">
            Configuration
          </div>
          <SidebarItem 
            icon={<MapPin size={18} />} 
            label="Zones" 
            href="/zones" 
            isActive={location.startsWith("/zones")} 
          />
          {(staff?.role === 'admin' || staff?.role === 'ops') && (
            <>
              <SidebarItem
                icon={<Handshake size={18} />}
                label="Partners"
                href="/partners"
                isActive={location === "/partners"}
              />
              <SidebarItem
                icon={<Handshake size={18} />}
                label="Partner Applications"
                href="/partner-applications"
                isActive={location.startsWith("/partner-applications")}
              />
            </>
          )}
          {(staff?.role === 'admin') && (
            <>
              <SidebarItem 
                icon={<CircleDollarSign size={18} />} 
                label="Pricing" 
                href="/pricing" 
                isActive={location.startsWith("/pricing")} 
              />
              <SidebarItem 
                icon={<Users size={18} />} 
                label="Staff" 
                href="/staff" 
                isActive={location.startsWith("/staff")} 
              />
              {isHeadOffice && (
                <SidebarItem
                  icon={<Building2 size={18} />}
                  label="Organizations"
                  href="/organizations"
                  isActive={location.startsWith("/organizations")}
                />
              )}
              <SidebarItem
                icon={<CreditCard size={18} />}
                label="Billing"
                href="/billing"
                isActive={location.startsWith("/billing")}
              />
            </>
          )}
        </div>
        
        <div className="p-4 border-t border-sidebar-border bg-sidebar-accent/50">
          <div className="flex items-center gap-3 mb-4">
            <div className="w-9 h-9 rounded-full bg-sidebar-accent flex items-center justify-center font-bold text-sm text-sidebar-foreground">
              {staff?.name?.charAt(0) || "?"}
            </div>
            <div className="flex flex-col min-w-0">
              <span className="text-sm font-medium text-sidebar-foreground truncate">
                {isLoading ? "Loading..." : staff?.name}
              </span>
              <span className="text-xs text-sidebar-foreground/60 capitalize">
                {staff?.role || "Staff"}
              </span>
            </div>
          </div>
          <Button 
            variant="outline" 
            className="w-full justify-start gap-2 bg-transparent border-sidebar-border text-sidebar-foreground hover:bg-sidebar-accent hover:text-white"
            onClick={() => signOut()}
          >
            <LogOut size={16} />
            Sign Out
          </Button>
        </div>
      </aside>
      
      <main className="flex-1 flex flex-col min-w-0 h-[100dvh] overflow-y-auto">
        <div className="h-14 flex-shrink-0 border-b border-border flex items-center justify-end px-6 gap-2 bg-background sticky top-0 z-10">
          <NotificationBell />
        </div>
        {children}
      </main>
    </div>
  );
}
