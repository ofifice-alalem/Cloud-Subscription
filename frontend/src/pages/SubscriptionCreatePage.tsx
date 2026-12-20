import * as React from 'react';
import { ArrowRight } from 'lucide-react';
import { LoadingState } from '@/components/data-display';
import { AppLayout } from '@/components/layout';
import { SubscriptionForm } from '@/components/subscriptions';
import { Button } from '@/components/ui/button';
import { useToast } from '@/hooks/use-toast';
import { ApiError } from '@/lib/api';
import { clientsApi } from '@/services/clients.api';
import { subscriptionsApi } from '@/services/subscriptions.api';
import type { SubscriptionClientOption, SubscriptionFormValues } from '@/types/subscription';
import { APP_NAV_ITEMS, navigateByNavId } from '@/config/navigation';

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
      navItems={APP_NAV_ITEMS}
      activeNavId="subscriptions"
      onSelectNav={navigateByNavId}
      brandTitle="إدارة الاشتراكات السحابية"
    >
      <div className="space-y-8">
        {/* Flat Editorial Hero Header matching /clients & /subscriptions */}
        <section className="flex flex-col gap-5 pt-2 sm:flex-row sm:items-end sm:justify-between">
          <div className="space-y-3">
            <p
              dir="ltr"
              className="inline-block font-mono text-[10px] font-medium uppercase tracking-[0.22em] text-muted-foreground"
            >
              NEW SUBSCRIPTION
            </p>
            <h1 className="text-[clamp(1.85rem,3.4vw,2.5rem)] font-semibold leading-[1.1] tracking-[-0.02em] text-foreground">
              إضافة اشتراك جديد
            </h1>
            <p className="max-w-xl text-sm leading-relaxed text-muted-foreground">
              أنشئ اشتراكاً واحداً للعميل وحدد إعدادات خدمتي LAN وWAN بشكل مستقل.
            </p>
          </div>

          <Button variant="outline" size="lg" className="h-11 shrink-0 px-6" asChild>
            <a href="/subscriptions">
              <ArrowRight className="h-4 w-4" strokeWidth={1.75} />
              <span>العودة إلى الاشتراكات</span>
            </a>
          </Button>
        </section>

        {/* Open Seamless Form Surface (no nested outer ContentCard box) */}
        <section className="pb-6">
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
        </section>
      </div>
    </AppLayout>
  );
}
