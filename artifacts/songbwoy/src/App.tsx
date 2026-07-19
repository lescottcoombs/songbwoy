import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { Route, Switch, Router as WouterRouter, Redirect, useLocation } from 'wouter';
import { Toaster } from 'sonner';
import { TooltipProvider } from '@/components/ui/tooltip';

// Artist pages
import Layout from '@/components/Layout';
import DashboardPage from '@/pages/DashboardPage';
import ReleasesPage from '@/pages/ReleasesPage';
import AnalyticsPage from '@/pages/AnalyticsPage';
import RoyaltiesPage from '@/pages/RoyaltiesPage';
import CampaignHubPage from '@/pages/CampaignHubPage';
import AiStudioPage from '@/pages/AiStudioPage';
import TeamPage from '@/pages/TeamPage';
import FilesPage from '@/pages/FilesPage';
import LinkInBioPage from '@/pages/LinkInBioPage';
import SettingsPage from '@/pages/SettingsPage';
import NotFound from '@/pages/not-found';

// Admin pages
import AdminLayout from '@/pages/admin/AdminLayout';
import AdminLoginPage from '@/pages/admin/AdminLoginPage';
import AdminDashboardPage from '@/pages/admin/AdminDashboardPage';
import AdminUsersPage from '@/pages/admin/AdminUsersPage';
import AdminReleasesPage from '@/pages/admin/AdminReleasesPage';
import AdminArtistsPage from '@/pages/admin/AdminArtistsPage';

const queryClient = new QueryClient({
  defaultOptions: {
    queries: {
      retry: 1,
      staleTime: 30000,
    },
  },
});

function AdminRouter() {
  return (
    <Switch>
      <Route path="/admin/login" component={AdminLoginPage} />
      <Route>
        <AdminLayout>
          <Switch>
            <Route path="/admin" component={AdminDashboardPage} />
            <Route path="/admin/users" component={AdminUsersPage} />
            <Route path="/admin/releases" component={AdminReleasesPage} />
            <Route path="/admin/artists" component={AdminArtistsPage} />
            {/* Stub pages */}
            <Route path="/admin/finance">
              <ComingSoon title="Finance" />
            </Route>
            <Route path="/admin/support">
              <ComingSoon title="Support" />
            </Route>
            <Route path="/admin/content">
              <ComingSoon title="Content & Marketing" />
            </Route>
            <Route path="/admin/settings">
              <ComingSoon title="Settings" />
            </Route>
            <Route component={NotFound} />
          </Switch>
        </AdminLayout>
      </Route>
    </Switch>
  );
}

function ComingSoon({ title }: { title: string }) {
  return (
    <div className="flex flex-col items-center justify-center h-full py-32 text-white/20">
      <div className="text-4xl mb-4">🚧</div>
      <div className="text-lg font-semibold text-white/30">{title}</div>
      <div className="text-sm mt-2">Coming soon</div>
    </div>
  );
}

function ArtistRouter() {
  return (
    <Layout>
      <Switch>
        <Route path="/">
          <Redirect to="/dashboard" />
        </Route>
        <Route path="/dashboard" component={DashboardPage} />
        <Route path="/releases" component={ReleasesPage} />
        <Route path="/analytics" component={AnalyticsPage} />
        <Route path="/royalties" component={RoyaltiesPage} />
        <Route path="/campaigns/:id" component={CampaignHubPage} />
        <Route path="/campaigns" component={CampaignHubPage} />
        <Route path="/ai-studio" component={AiStudioPage} />
        <Route path="/team" component={TeamPage} />
        <Route path="/files" component={FilesPage} />
        <Route path="/link-in-bio" component={LinkInBioPage} />
        <Route path="/settings" component={SettingsPage} />
        <Route component={NotFound} />
      </Switch>
    </Layout>
  );
}

function Router() {
  const [location] = useLocation();
  if (location.startsWith('/admin')) {
    return <AdminRouter />;
  }
  return <ArtistRouter />;
}

function App() {
  return (
    <QueryClientProvider client={queryClient}>
      <TooltipProvider>
        <WouterRouter base={import.meta.env.BASE_URL.replace(/\/$/, '')}>
          <Router />
        </WouterRouter>
        <Toaster
          theme="dark"
          toastOptions={{
            style: {
              background: '#12121E',
              border: '1px solid rgba(255,255,255,0.1)',
              color: 'white',
            },
          }}
        />
      </TooltipProvider>
    </QueryClientProvider>
  );
}

export default App;
