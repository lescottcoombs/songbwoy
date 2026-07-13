import { ReactNode } from "react";
import { Link, useLocation } from "wouter";
import {
  useGetSession,
  getGetSessionQueryKey,
  useGetPartnerPortalMe,
  getGetPartnerPortalMeQueryKey,
  useListPartnerPortalNotifications,
  getListPartnerPortalNotificationsQueryKey,
} from "@workspace/api-client-react";
import { Logo } from "@/components/shared/logo";
import { Button } from "@/components/ui/button";
import { LayoutDashboard, Car, Bell, LogOut, Loader2, AlertTriangle } from "lucide-react";
import { useClerk } from "@clerk/react";
import { Badge } from "@/components/ui/badge";

export default function DashboardLayout({ children }: { children: ReactNode }) {
  const [location] = useLocation();
  const { signOut } = useClerk();
  
  const { data: session, isLoading: isLoadingSession } = useGetSession({
    query: {
      queryKey: getGetSessionQueryKey(),
      retry: false,
    }
  });

  const { data: me, isLoading: isLoadingMe } = useGetPartnerPortalMe({
    query: {
      queryKey: getGetPartnerPortalMeQueryKey(),
      enabled: session?.type === "partner",
    }
  });

  const { data: notificationsData } = useListPartnerPortalNotifications({
    query: {
      queryKey: getListPartnerPortalNotificationsQueryKey(),
      enabled: session?.type === "partner",
      refetchInterval: 30000,
    }
  });

  if (isLoadingSession || (session?.type === "partner" && isLoadingMe)) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-muted/30">
        <Loader2 className="w-8 h-8 animate-spin text-primary" />
      </div>
    );
  }

  if (!session) {
    window.location.href = "/sign-in";
    return null;
  }

  if (session.type !== "partner") {
    return (
      <div className="min-h-screen flex flex-col items-center justify-center bg-muted/30 p-4">
        <div className="max-w-md w-full bg-card border rounded-xl p-8 text-center shadow-sm">
          <div className="mx-auto w-16 h-16 bg-destructive/10 text-destructive rounded-full flex items-center justify-center mb-6">
            <AlertTriangle className="w-8 h-8" />
          </div>
          <h1 className="text-2xl font-bold mb-4 font-display">No Partner Access</h1>
          <p className="text-muted-foreground mb-8">
            This account is registered as staff but does not have access to the partner portal. If you represent a fleet company, please apply for a partner account.
          </p>
          <div className="flex flex-col gap-3">
            <Button asChild className="w-full">
              <Link href="/apply">Apply to be a Partner</Link>
            </Button>
            <Button variant="outline" onClick={() => signOut()} className="w-full">
              Sign Out
            </Button>
          </div>
        </div>
      </div>
    );
  }

  const navItems = [
    { href: "/dashboard", label: "Overview", icon: LayoutDashboard },
    { href: "/dashboard/vehicles", label: "My Fleet", icon: Car },
    { 
      href: "/dashboard/notifications", 
      label: "Notifications", 
      icon: Bell,
      badge: notificationsData?.unreadCount ? notificationsData.unreadCount : undefined
    },
  ];

  return (
    <div className="min-h-screen flex flex-col md:flex-row bg-muted/20">
      {/* Sidebar */}
      <aside className="w-full md:w-64 border-b md:border-b-0 md:border-r bg-card flex flex-col sticky top-0 md:h-screen z-10">
        <div className="h-16 flex items-center px-6 border-b">
          <Logo />
        </div>
        
        <nav className="flex-1 overflow-y-auto py-6 px-4 space-y-1">
          {navItems.map((item) => {
            const isActive = location === item.href;
            return (
              <Link key={item.href} href={item.href}>
                <div className={`flex items-center gap-3 px-3 py-2.5 rounded-md transition-colors cursor-pointer ${
                  isActive 
                    ? "bg-primary/10 text-primary font-medium" 
                    : "text-muted-foreground hover:bg-muted hover:text-foreground"
                }`}>
                  <item.icon className="w-5 h-5" />
                  <span className="flex-1">{item.label}</span>
                  {item.badge !== undefined && item.badge > 0 && (
                    <Badge variant={isActive ? "default" : "secondary"} className="h-5 px-1.5 min-w-[20px] justify-center">
                      {item.badge}
                    </Badge>
                  )}
                </div>
              </Link>
            );
          })}
        </nav>
        
        <div className="p-4 border-t">
          <div className="px-3 py-2 mb-2">
            <p className="text-sm font-medium text-foreground truncate">{me?.partnerName}</p>
            <p className="text-xs text-muted-foreground truncate">{me?.email}</p>
          </div>
          <Button 
            variant="ghost" 
            className="w-full justify-start text-muted-foreground hover:text-foreground" 
            onClick={() => signOut()}
          >
            <LogOut className="w-4 h-4 mr-2" />
            Sign out
          </Button>
        </div>
      </aside>

      {/* Main Content */}
      <main className="flex-1 overflow-y-auto">
        <div className="p-6 md:p-8 max-w-6xl mx-auto">
          {children}
        </div>
      </main>
    </div>
  );
}
