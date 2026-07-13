import { Show } from "@clerk/react";
import { useAuth } from "@clerk/react";
import { Switch, Route, Redirect } from "wouter";

import LandingPage from "@/pages/landing";
import Dashboard from "@/pages/dashboard";
import LiveMap from "@/pages/map";
import Vehicles from "@/pages/vehicles";
import Zones from "@/pages/zones";
import Pricing from "@/pages/pricing";
import Maintenance from "@/pages/maintenance";
import Rides from "@/pages/rides";
import Bookings from "@/pages/bookings";
import Partners from "@/pages/partners";
import PartnerApplications from "@/pages/partner-applications";
import Staff from "@/pages/staff";
import Organizations from "@/pages/organizations";
import Billing from "@/pages/billing";
import PartnerPortalVehicles from "@/pages/partner-portal/vehicles";
import { OrgProvider } from "@/contexts/org-context";
import { useGetSession, getGetSessionQueryKey } from "@/hooks/use-fleet";

export function HomeRedirect() {
  return (
    <>
      <Show when="signed-in">
        <Redirect to="/dashboard" />
      </Show>
      <Show when="signed-out">
        <LandingPage />
      </Show>
    </>
  );
}

export function ProtectedRoute({ component: Component, ...rest }: any) {
  return (
    <Route {...rest}>
      {params => (
        <>
          <Show when="signed-in">
            <Component params={params} />
          </Show>
          <Show when="signed-out">
            <Redirect to="/" />
          </Show>
        </>
      )}
    </Route>
  );
}

function StaffRouter() {
  return (
    <Switch>
      <Route path="/" component={HomeRedirect} />
      <ProtectedRoute path="/dashboard" component={Dashboard} />
      <ProtectedRoute path="/map" component={LiveMap} />
      <ProtectedRoute path="/vehicles" component={Vehicles} />
      <ProtectedRoute path="/zones" component={Zones} />
      <ProtectedRoute path="/pricing" component={Pricing} />
      <ProtectedRoute path="/maintenance" component={Maintenance} />
      <ProtectedRoute path="/rides" component={Rides} />
      <ProtectedRoute path="/bookings" component={Bookings} />
      <ProtectedRoute path="/partners" component={Partners} />
      <ProtectedRoute path="/partner-applications" component={PartnerApplications} />
      <ProtectedRoute path="/staff" component={Staff} />
      <ProtectedRoute path="/organizations" component={Organizations} />
      <ProtectedRoute path="/billing" component={Billing} />

      <Route>
        <div className="flex h-screen w-full flex-col items-center justify-center bg-background">
          <h1 className="text-4xl font-bold">404</h1>
          <p className="text-muted-foreground mt-2">Page not found</p>
          <Button variant="link" asChild className="mt-4">
            <Link href="/">Return Home</Link>
          </Button>
        </div>
      </Route>
    </Switch>
  );
}

function PartnerPortalRouter() {
  return (
    <Switch>
      <Route path="/" component={PartnerPortalVehicles} />
      <ProtectedRoute path="/vehicles" component={PartnerPortalVehicles} />
      <Route>
        <Redirect to="/" />
      </Route>
    </Switch>
  );
}

function FullScreenSpinner() {
  return (
    <div className="flex h-screen w-full items-center justify-center bg-background text-muted-foreground text-sm">
      Loading...
    </div>
  );
}

/**
 * Signed-in users are either fleet staff or an invited partner portal
 * contact -- decided by GET /fleet/session, which must be checked BEFORE
 * anything calls GET /fleet/staff/me (that endpoint auto-provisions a staff
 * account for any signed-in user it doesn't recognize, which would silently
 * turn a partner's invited email into staff). "new_staff" (a genuinely new
 * sign-in) falls through to the normal staff flow, which auto-provisions.
 */
export function MainRouter() {
  const { isSignedIn } = useAuth();
  const { data: session, isLoading } = useGetSession({
    query: { queryKey: getGetSessionQueryKey(), staleTime: Infinity, enabled: !!isSignedIn },
  });

  if (!isSignedIn) {
    return <StaffRouter />;
  }

  if (isLoading) {
    return <FullScreenSpinner />;
  }

  if (session?.type === "partner") {
    return <PartnerPortalRouter />;
  }

  return (
    <OrgProvider>
      <StaffRouter />
    </OrgProvider>
  );
}

// Needed missing import
import { Button } from "@/components/ui/button";
import { Link } from "wouter";
