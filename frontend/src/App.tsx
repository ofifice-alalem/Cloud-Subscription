import * as React from 'react';
import { TooltipProvider } from '@/components/ui/tooltip';
import { Toaster } from '@/components/ui/toaster';
import { ComponentsShowcase } from '@/pages/ComponentsShowcase';
import { ThemesPage } from '@/pages/ThemesPage';
import { ClientsPage } from '@/pages/ClientsPage';
import { SubscriptionsPage } from '@/pages/SubscriptionsPage';
import { SubscriptionCreatePage } from '@/pages/SubscriptionCreatePage';
import { SubscriptionDetailsPage } from '@/pages/SubscriptionDetailsPage';
import { RemoteCommandsPage } from '@/pages/RemoteCommandsPage';
import { RemoteCommandDetailsPage } from '@/pages/RemoteCommandDetailsPage';
import { RemoteCommandCyberPreviewPage } from '@/pages/RemoteCommandCyberPreviewPage';
import { ActivationRequestsPage } from '@/pages/ActivationRequestsPage';
import { LocalSimulatorPage } from '@/pages/LocalSimulatorPage';
import { useTheme } from '@/hooks/use-theme';

export function App() {
  // Initialize persisted theme, visual theme, and accent palette on app boot
  useTheme();

  const pathname = typeof window !== 'undefined' ? window.location.pathname : '/';
  const isClientsRoute = pathname.startsWith('/clients');
  const isSubscriptionCreateRoute = pathname === '/subscriptions/new';
  const subscriptionDetailsMatch = pathname.match(/^\/subscriptions\/(\d+)$/);
  const isSubscriptionsRoute = pathname === '/subscriptions' || pathname === '/';
  const isActivationRequestsRoute = pathname.startsWith('/activation-requests');
  const isRemoteCommandCyberPreviewRoute = pathname === '/design-preview/remote-command';
  const remoteCommandDetailsMatch = pathname.match(/^\/remote-commands\/(\d+)$/);
  const isRemoteCommandsRoute = pathname === '/remote-commands';
  const isLocalSimulatorRoute = pathname.startsWith('/local-simulator');
  const isComponentsRoute = pathname.startsWith('/components');
  const isThemesRoute = pathname.startsWith('/themes');

  React.useEffect(() => {
    if (typeof window !== 'undefined' && window.location.pathname === '/') {
      window.history.replaceState(null, '', '/subscriptions');
    }
  }, []);

  return (
    <TooltipProvider delayDuration={200}>
      {isClientsRoute ? (
        <ClientsPage />
      ) : isSubscriptionCreateRoute ? (
        <SubscriptionCreatePage />
      ) : subscriptionDetailsMatch ? (
        <SubscriptionDetailsPage clientId={Number(subscriptionDetailsMatch[1])} />
      ) : isSubscriptionsRoute ? (
        <SubscriptionsPage />
      ) : isActivationRequestsRoute ? (
        <ActivationRequestsPage />
      ) : isRemoteCommandCyberPreviewRoute ? (
        <RemoteCommandCyberPreviewPage />
      ) : remoteCommandDetailsMatch ? (
        <RemoteCommandDetailsPage commandId={Number(remoteCommandDetailsMatch[1])} />
      ) : isRemoteCommandsRoute ? (
        <RemoteCommandsPage />
      ) : isLocalSimulatorRoute ? (
        <LocalSimulatorPage />
      ) : isThemesRoute ? (
        <ThemesPage />
      ) : isComponentsRoute ? (
        <ComponentsShowcase />
      ) : (
        <SubscriptionsPage />
      )}
      <Toaster />
    </TooltipProvider>
  );
}

export default App;
