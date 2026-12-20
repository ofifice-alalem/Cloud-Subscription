import { TooltipProvider } from '@/components/ui/tooltip';
import { Toaster } from '@/components/ui/toaster';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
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
  const isSubscriptionsRoute = pathname === '/subscriptions';
  const isActivationRequestsRoute = pathname.startsWith('/activation-requests');
  const isRemoteCommandCyberPreviewRoute = pathname === '/design-preview/remote-command';
  const remoteCommandDetailsMatch = pathname.match(/^\/remote-commands\/(\d+)$/);
  const isRemoteCommandsRoute = pathname === '/remote-commands';
  const isLocalSimulatorRoute = pathname.startsWith('/local-simulator');
  const isComponentsRoute = pathname.startsWith('/components');
  const isThemesRoute = pathname.startsWith('/themes');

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
        <main className="flex min-h-screen items-center justify-center bg-background p-6">
          <Card className="w-full max-w-lg">
            <CardHeader>
              <CardTitle className="text-2xl">نظام إدارة الاشتراكات السحابية</CardTitle>
              <CardDescription>
                تم تجهيز نظام التصميم الموحد للواجهة الأمامية مع دعم الثيمات والألوان التلقائية والاتجاه RTL.
              </CardDescription>
            </CardHeader>
            <CardContent className="flex flex-wrap items-center gap-3">
              <Button asChild>
                <a href="/clients">إدارة العملاء (/clients)</a>
              </Button>
              <Button asChild variant="outline">
                <a href="/subscriptions">إدارة الاشتراكات (/subscriptions)</a>
              </Button>
              <Button asChild variant="outline">
                <a href="/activation-requests">طلبات التفعيل (/activation-requests)</a>
              </Button>
              <Button asChild variant="outline">
                <a href="/remote-commands">الأوامر عن بُعد (/remote-commands)</a>
              </Button>
              <Button asChild variant="outline">
                <a href="/local-simulator">محاكي المنظومة المحلية (/local-simulator)</a>
              </Button>
              <Button variant="soft" asChild>
                <a href="/components">معرض المكونات (/components)</a>
              </Button>
              <Button variant="soft" asChild>
                <a href="/themes">الثيمات والألوان (/themes)</a>
              </Button>
            </CardContent>
          </Card>
        </main>
      )}
      <Toaster />
    </TooltipProvider>
  );
}

export default App;
