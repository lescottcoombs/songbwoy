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
import AdminFugaPage from '@/pages/admin/AdminFugaPage';
import AdminCataloguePage from '@/pages/admin/AdminCataloguePage';
import AdminSupportPage from '@/pages/admin/AdminSupportPage';
import AdminAuditPage from '@/pages/admin/AdminAuditPage';
import AdminSettingsPage from '@/pages/admin/AdminSettingsPage';
import AdminNotificationsPage from '@/pages/admin/AdminNotificationsPage';

const queryClient = new QueryClient({
  defaultOptions: {
    queries: { retry: 1, staleTime: 30000 },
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
            <Route path="/admin/fuga" component={AdminFugaPage} />
            <Route path="/admin/catalogue" component={AdminCataloguePage} />
            <Route path="/admin/support" component={AdminSupportPage} />
            <Route path="/admin/audit" component={AdminAuditPage} />
            <Route path="/admin/settings" component={AdminSettingsPage} />
            <Route path="/admin/notifications" component={AdminNotificationsPage} />
            {/* Remaining stubs */}
            <Route path="/admin/finance">
              <ComingSoon title="Finance & Royalties" subtitle="Royalty imports, artist ledgers, and withdrawal approvals" />
            </Route>
            <Route path="/admin/content">
              <ComingSoon title="Content & Marketing" subtitle="Banners, announcements, FAQs, and CMS pages" />
            </Route>
            <Route component={NotFound} />
          </Switch>
        </AdminLayout>
      </Route>
    </Switch>
  );
}

function ComingSoon({ title, subtitle }: { title: string; subtitle?: string }) {
  return (
    <div className="flex flex-col items-center justify-center h-full py-32 text-white/20">
      <div className="text-4xl mb-4">🚧</div>
      <div className="text-lg font-semibold text-white/30">{title}</div>
      {subtitle && <div className="text-sm mt-2 text-white/15 max-w-xs text-center">{subtitle}</div>}
      <div className="text-xs mt-3 text-white/10">Priority 2 — coming after stable launch</div>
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
  if (location.startsWith('/admin')) return <AdminRouter />;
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
