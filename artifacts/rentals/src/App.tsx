import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { Toaster } from '@/components/ui/toaster';
import { TooltipProvider } from '@/components/ui/tooltip';
import NotFound from '@/pages/not-found';
import { Route, Switch, Router as WouterRouter, useLocation } from 'wouter';
import { RiderProvider, useRider } from '@/lib/store';
import { useEffect } from 'react';

// Pages
import Login from '@/pages/login';
import RegionPicker from '@/pages/region-picker';
import Locker from '@/pages/locker';
import ActiveRide from '@/pages/active-ride';
import MyRentals from '@/pages/my-rentals';
import Layout from '@/components/layout';

const queryClient = new QueryClient();

function ProtectedRoute({ component: Component, ...rest }: any) {
  const { riderName, orgId } = useRider();
  const [, setLocation] = useLocation();

  useEffect(() => {
    if (!riderName) {
      setLocation('/login');
    } else if (!orgId && rest.path !== '/region') {
      setLocation('/region');
    }
  }, [riderName, orgId, setLocation, rest.path]);

  if (!riderName) return null;
  if (!orgId && rest.path !== '/region') return null;

  return <Component {...rest} />;
}

function Router() {
  return (
    <Switch>
      <Route path="/login" component={Login} />
      <Route path="/region">
        {() => <ProtectedRoute path="/region" component={RegionPicker} />}
      </Route>
      <Route path="/">
        {() => (
          <Layout>
            <ProtectedRoute path="/" component={Locker} />
          </Layout>
        )}
      </Route>
      <Route path="/ride/:id">
        {() => (
          <Layout>
            <ProtectedRoute path="/ride/:id" component={ActiveRide} />
          </Layout>
        )}
      </Route>
      <Route path="/rentals">
        {() => (
          <Layout>
            <ProtectedRoute path="/rentals" component={MyRentals} />
          </Layout>
        )}
      </Route>
      <Route component={NotFound} />
    </Switch>
  );
}

function App() {
  return (
    <QueryClientProvider client={queryClient}>
      <TooltipProvider>
        <RiderProvider>
          <WouterRouter base={import.meta.env.BASE_URL.replace(/\/$/, '')}>
            <Router />
          </WouterRouter>
        </RiderProvider>
        <Toaster />
      </TooltipProvider>
    </QueryClientProvider>
  );
}

export default App;
