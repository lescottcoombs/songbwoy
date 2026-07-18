import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { Route, Switch, Router as WouterRouter, Redirect } from 'wouter';
import { Toaster } from 'sonner';
import { TooltipProvider } from '@/components/ui/tooltip';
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

const queryClient = new QueryClient({
  defaultOptions: {
    queries: {
      retry: 1,
      staleTime: 30000,
    },
  },
});

function Router() {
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
