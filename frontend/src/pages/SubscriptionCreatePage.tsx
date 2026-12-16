import * as React from 'react';
import { ArrowRight, CreditCard, Layers, Palette, Users } from 'lucide-react';
import { ContentCard } from '@/components/cards';
import { LoadingState } from '@/components/data-display';
import { AppLayout, PageHeader, type NavItem } from '@/components/layout';
import { SubscriptionForm } from '@/components/subscriptions';
import { Button } from '@/components/ui/button';
import { useToast } from '@/hooks/use-toast';
import { ApiError } from '@/lib/api';
import { clientsApi } from '@/services/clients.api';
import { subscriptionsApi } from '@/services/subscriptions.api';
import type { SubscriptionClientOption, SubscriptionFormValues } from '@/types/subscription';

const navItems: NavItem[] = [
  { id: 'clients', label: 'العملاء', section: 'الإدارة', icon: <Users className="h-4 w-4" /> },
  {
    id: 'subscriptions',
    label: 'الاشتراكات',
    section: 'الإدارة',
    icon: <CreditCard className="h-4 w-4" />,
  },
  { id: 'components', label: 'معرض المكونات', section: 'النظام', icon: <Layers className="h-4 w-4" /> },
  { id: 'themes', label: 'الثيمات والألوان', section: 'النظام', icon: <Palette className="h-4 w-4" /> },
];

const routeByNavId: Record<string, string> = {
  clients: '/clients',
  subscriptions: '/subscriptions',
  components: '/components',
  themes: '/themes',
};

export function SubscriptionCreatePage() {
  const { toast } = useToast();

  const [clientOptions, setClientOptions] = React.useState<SubscriptionClientOption[]>([]);
  const [isLoadingClients, setIsLoadingClients] = React.useState(true);
  const [isSubmitting, setIsSubmitting] = React.useState(false);
  const [serverErrors, setServerErrors] = React.useState<Record<string, string> | undefined>();
  const [apiError, setApiError] = React.useState<string | null>(null);

  React.useEffect(() => {
    let active = true;

    async function loadClients() {
      setIsLoadingClients(true);
      try {
        const loadedClients = await clientsApi.list();
        const checks = await Promise.all(
          loadedClients.map(async (client) => {
            const existingSub = await subscriptionsApi.findByClientId(client.id);
            return {
              id: client.id,
              name: client.name,
              hasSubscription: Boolean(existingSub),
            };
          })
        );
        if (active) {
          setClientOptions(checks);
        }
      } catch (error) {
        if (!active) return;
        const message =
          error instanceof ApiError ? error.message : 'تعذر تحميل قائمة العملاء من الخادم.';
        toast({
          variant: 'destructive',
          title: 'تعذر تحميل العملاء',
          description: message,
        });
      } finally {
        if (active) setIsLoadingClients(false);
      }
    }

    void loadClients();
    return () => {
      active = false;
    };
  }, [toast]);

  const handleSelectNav = (id: string) => {
    const target = routeByNavId[id];
    if (target && typeof window !== 'undefined' && window.location.pathname !== target) {
      window.location.assign(target);
    }
  };

  const handleSubmit = async (values: SubscriptionFormValues) => {
    setIsSubmitting(true);
    setServerErrors(undefined);
    setApiError(null);

    try {
      const clientId = Number(values.clientId);
      await subscriptionsApi.create(clientId, values);

      toast({
        title: 'تم إنشاء الاشتراك',
        description: `تم تسجيل الاشتراك للدومين "${values.domain}" بنجاح.`,
      });

      window.location.assign(`/subscriptions/${clientId}`);
    } catch (error) {
      if (error instanceof ApiError) {
        setServerErrors(error.fieldErrors);
        setApiError(error.message);
        toast({
          variant: 'destructive',
          title: 'فشل إنشاء الاشتراك',
          description: error.message,
        });
      } else {
        const fallback = 'حدث خطأ غير متوقع أثناء إنشاء الاشتراك.';
        setApiError(fallback);
        toast({
          variant: 'destructive',
          title: 'فشل إنشاء الاشتراك',
          description: fallback,
        });
      }
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <AppLayout
      navItems={navItems}
      activeNavId="subscriptions"
      onSelectNav={handleSelectNav}
      brandTitle="إدارة الاشتراكات السحابية"
    >
      <div className="mx-auto max-w-4xl space-y-6">
        <PageHeader
          title="إضافة اشتراك جديد"
          description="أنشئ اشتراكاً واحداً للعميل وحدد إعدادات خدمتي LAN وWAN بشكل مستقل."
          actions={
            <Button variant="outline" asChild>
              <a href="/subscriptions">
                <ArrowRight className="h-4 w-4" />
                <span>العودة إلى الاشتراكات</span>
              </a>
            </Button>
          }
        />

        <ContentCard
          title="بيانات الاشتراك والخدمات"
          description="ابحث عن العميل بالاسم ثم أكمل بيانات الربط وإعدادات الشبكة."
        >
          {isLoadingClients ? (
            <LoadingState variant="skeleton" rows={5} />
          ) : (
            <SubscriptionForm
              mode="create"
              clients={clientOptions}
              submitLabel="إنشاء الاشتراك"
              isSubmitting={isSubmitting}
              serverErrors={serverErrors}
              apiError={apiError}
              onSubmit={handleSubmit}
              onCancel={() => window.location.assign('/subscriptions')}
            />
          )}
        </ContentCard>
      </div>
    </AppLayout>
  );
}
