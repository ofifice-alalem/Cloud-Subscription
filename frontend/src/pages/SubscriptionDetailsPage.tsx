import * as React from 'react';
import {
  ArrowRight,
  ExternalLink,
  Globe,
  Network,
  Pencil,
  Power,
  PowerOff,
  RefreshCw,
  ShieldCheck,
  Sparkles,
  User,
} from 'lucide-react';
import { EmptyState, LoadingState, StatusBadge, type StatusType } from '@/components/data-display';
import { AppLayout } from '@/components/layout';
import { ConfirmationDialog } from '@/components/overlays';
import { SubscriptionFormDialog } from '@/components/subscriptions';
import { Alert, AlertDescription, AlertTitle } from '@/components/ui/alert';
import { Button } from '@/components/ui/button';
import { useToast } from '@/hooks/use-toast';
import { ApiError } from '@/lib/api';
import { clientsApi } from '@/services/clients.api';
import { remoteCommandsApi } from '@/services/remote-commands.api';
import { subscriptionsApi } from '@/services/subscriptions.api';
import type {
  BindingStatus,
  Subscription,
  SubscriptionClientOption,
  SubscriptionFormValues,
  SubscriptionStatus,
} from '@/types/subscription';

export interface SubscriptionDetailsPageProps {
  clientId: number;
}

import { APP_NAV_ITEMS, navigateByNavId } from '@/config/navigation';

const subscriptionStatusMap: Record<SubscriptionStatus, { status: StatusType; label: string }> = {
  active: { status: 'active', label: 'نشط' },
  expired: { status: 'warning', label: 'منتهي' },
  suspended: { status: 'error', label: 'موقوف' },
};

const bindingStatusMap: Record<BindingStatus, { status: StatusType; label: string }> = {
  unbound: { status: 'inactive', label: 'غير مربوط' },
  bound: { status: 'active', label: 'مربوط' },
  mismatch: { status: 'error', label: 'غير متطابق' },
};

function formatDate(value?: string | null, fallback = '—'): string {
  if (!value) return fallback;
  const parsed = new Date(value);
  if (Number.isNaN(parsed.getTime())) return value;
  const year = parsed.getFullYear();
  const month = String(parsed.getMonth() + 1).padStart(2, '0');
  const day = String(parsed.getDate()).padStart(2, '0');
  return `${year}/${month}/${day}`;
}

function formatDateTime(value?: string | null, fallback = '—'): string {
  if (!value) return fallback;
  const parsed = new Date(value);
  if (Number.isNaN(parsed.getTime())) return value;
  const datePart = formatDate(value);
  const hours = String(parsed.getHours()).padStart(2, '0');
  const minutes = String(parsed.getMinutes()).padStart(2, '0');
  return `${datePart} · ${hours}:${minutes}`;
}

function toExternalDomainUrl(domain: string): string {
  const trimmed = domain.trim();
  if (/^https?:\/\//i.test(trimmed)) return trimmed;
  return `https://${trimmed}`;
}

export function SubscriptionDetailsPage({ clientId }: SubscriptionDetailsPageProps) {
  const { toast } = useToast();

  const [subscription, setSubscription] = React.useState<Subscription | null>(null);
  const [isLoading, setIsLoading] = React.useState(true);
  const [loadError, setLoadError] = React.useState<string | null>(null);

  const [editOpen, setEditOpen] = React.useState(false);
  const [isSubmitting, setIsSubmitting] = React.useState(false);
  const [serverErrors, setServerErrors] = React.useState<Record<string, string> | undefined>();
  const [apiError, setApiError] = React.useState<string | null>(null);
  const [activationNotice, setActivationNotice] = React.useState<{
    title: string;
    description: string;
  } | null>(null);
  const [killSwitchConfirmOpen, setKillSwitchConfirmOpen] = React.useState(false);
  const [isTriggeringKillSwitch, setIsTriggeringKillSwitch] = React.useState(false);
  const [reactivateConfirmOpen, setReactivateConfirmOpen] = React.useState(false);
  const [isReactivating, setIsReactivating] = React.useState(false);
  const [isRefreshingKillSwitch, setIsRefreshingKillSwitch] = React.useState(false);
  const [trackedKillSwitch, setTrackedKillSwitch] = React.useState<{
    id: number;
    status: 'pending' | 'delivered' | 'executed' | 'failed';
    errorMessage: string | null;
  } | null>(null);
  const highlightTimerRef = React.useRef<number | null>(null);

  React.useEffect(() => {
    return () => {
      if (highlightTimerRef.current !== null) {
        window.clearTimeout(highlightTimerRef.current);
      }
    };
  }, []);

  const fetchDetails = React.useCallback(async () => {
    setIsLoading(true);
    setLoadError(null);
    try {
      const [client, sub] = await Promise.all([
        clientsApi.getById(clientId),
        subscriptionsApi.getByClientId(clientId),
      ]);
      setSubscription({
        ...sub,
        clientName: client.name,
        clientEmail: client.email,
        clientStatus: client.status,
      });
    } catch (error) {
      const message =
        error instanceof ApiError ? error.message : 'تعذر تحميل تفاصيل الاشتراك من الخادم.';
      setLoadError(message);
      setSubscription(null);
    } finally {
      setIsLoading(false);
    }
  }, [clientId]);

  React.useEffect(() => {
    void fetchDetails();
  }, [fetchDetails]);

  const handleEditSubmit = async (values: SubscriptionFormValues) => {
    if (!subscription) return;
    setIsSubmitting(true);
    setServerErrors(undefined);
    setApiError(null);

    const previousStatus = subscription.status;
    const previousExpiresAt = subscription.expiresAt;

    try {
      const updated = await subscriptionsApi.update(subscription.clientId, values);
      setTrackedKillSwitch(null);
      await fetchDetails();

      const wasActivated = previousStatus !== 'active' && updated.status === 'active';
      const wasRenewed =
        updated.status === 'active' &&
        (previousStatus === 'expired' ||
          (Boolean(updated.expiresAt) &&
            updated.expiresAt !== previousExpiresAt &&
            new Date(updated.expiresAt!).getTime() >
              (previousExpiresAt ? new Date(previousExpiresAt).getTime() : 0)));

      if (wasRenewed || wasActivated) {
        const title = wasRenewed ? 'تم تجديد الاشتراك بنجاح' : 'تم تفعيل الاشتراك بنجاح';
        const description = `أصبح اشتراك "${updated.domain}" نشطاً الآن.`;
        toast({ variant: 'success', title, description });
        setActivationNotice({ title, description });
        if (highlightTimerRef.current !== null) {
          window.clearTimeout(highlightTimerRef.current);
        }
        highlightTimerRef.current = window.setTimeout(() => {
          setActivationNotice(null);
        }, 5000);
      } else {
        toast({
          variant: 'success',
          title: 'تم تحديث الاشتراك',
          description: `تم حفظ تعديلات الاشتراك للدومين "${values.domain}".`,
        });
      }
      setEditOpen(false);
    } catch (error) {
      if (error instanceof ApiError) {
        setServerErrors(error.fieldErrors);
        setApiError(error.message);
        toast({
          variant: 'destructive',
          title: 'فشل تحديث الاشتراك',
          description: error.message,
        });
      } else {
        const fallback = 'حدث خطأ غير متوقع أثناء تحديث الاشتراك.';
        setApiError(fallback);
        toast({
          variant: 'destructive',
          title: 'فشل تحديث الاشتراك',
          description: fallback,
        });
      }
    } finally {
      setIsSubmitting(false);
    }
  };

  const clientOptions = React.useMemo<SubscriptionClientOption[]>(
    () =>
      subscription
        ? [
            {
              id: subscription.clientId,
              name: subscription.clientName || `عميل #${subscription.clientId}`,
              hasSubscription: true,
            },
          ]
        : [],
    [subscription]
  );

  const subBadge = subscription ? subscriptionStatusMap[subscription.status] : null;
  const bindBadge = subscription ? bindingStatusMap[subscription.bindingStatus] : null;

  const activeKillSwitchInfo =
    trackedKillSwitch ??
    (subscription?.lastCommand?.commandType === 'kill_switch'
      ? {
          id: subscription.lastCommand.id,
          status: subscription.lastCommand.status,
          errorMessage: subscription.lastCommand.errorMessage,
        }
      : null);

  const hasInFlightKillSwitch =
    activeKillSwitchInfo !== null &&
    (activeKillSwitchInfo.status === 'pending' || activeKillSwitchInfo.status === 'delivered');

  const isManualKillSwitchExecuted =
    activeKillSwitchInfo !== null && activeKillSwitchInfo.status === 'executed';

  const wanBadge: {
    status: StatusType;
    shortLabel: string;
    label: string;
    kpiSubtitle: string;
  } = !subscription || !subscription.wanEnabled
    ? { status: 'inactive', shortLabel: 'معطّلة', label: 'معطّلة', kpiSubtitle: 'محلي فقط' }
    : subscription.status === 'expired'
      ? {
          status: 'warning',
          shortLabel: 'متوقفة',
          label: 'متوقفة — الاشتراك منتهي',
          kpiSubtitle: 'الاشتراك منتهي',
        }
      : subscription.status === 'suspended'
        ? {
            status: 'error',
            shortLabel: 'متوقفة',
            label: 'متوقفة — الاشتراك موقوف',
            kpiSubtitle: 'الاشتراك موقوف',
          }
        : isManualKillSwitchExecuted
          ? {
              status: 'error',
              shortLabel: 'موقوفة يدوياً',
              label: 'موقوفة يدوياً',
              kpiSubtitle: 'أمر إيقاف منفّذ',
            }
          : {
              status: 'active',
              shortLabel: 'مفعّلة',
              label: 'مفعّلة',
              kpiSubtitle: 'الربط الخارجي',
            };

  const handleConfirmKillSwitch = async () => {
    if (!subscription || isTriggeringKillSwitch) return;
    setIsTriggeringKillSwitch(true);
    try {
      const created = await subscriptionsApi.triggerKillSwitch(subscription.clientId);
      setTrackedKillSwitch({
        id: created.commandId,
        status: created.status,
        errorMessage: null,
      });
      await fetchDetails();
      toast({
        variant: 'warning',
        title: 'تم إرسال أمر إيقاف خدمات العميل',
        description: `تم إنشاء الأمر #${created.commandId} بحالة قيد الانتظار (pending).`,
      });
    } catch (error) {
      const message =
        error instanceof ApiError ? error.message : 'تعذر إرسال أمر إيقاف خدمات العميل.';
      toast({
        variant: 'destructive',
        title: 'فشل إرسال أمر الإيقاف',
        description: message,
      });
    } finally {
      setIsTriggeringKillSwitch(false);
    }
  };

  const handleRequestReactivate = () => {
    if (!subscription) return;
    if (
      subscription.wanEnabled &&
      subscription.expiresAt &&
      new Date(subscription.expiresAt).getTime() <= Date.now()
    ) {
      toast({
        variant: 'warning',
        title: 'تاريخ انتهاء الاشتراك منقضٍ',
        description: 'يرجى تمديد تاريخ انتهاء WAN وتغيير الحالة إلى نشط من نافذة التعديل.',
      });
      setServerErrors(undefined);
      setApiError(null);
      setEditOpen(true);
      return;
    }
    setReactivateConfirmOpen(true);
  };

  const handleConfirmReactivate = async () => {
    if (!subscription || isReactivating) return;
    setIsReactivating(true);
    try {
      const updated = await subscriptionsApi.patch(subscription.clientId, { status: 'active' });
      setTrackedKillSwitch(null);
      await fetchDetails();

      const title = 'تمت إعادة تفعيل خدمات العميل';
      const description = `أصبح اشتراك "${updated.domain}" نشطاً وتم إرسال أمر مزامنة (sync_package) لجهاز العميل.`;
      toast({ variant: 'success', title, description });
      setActivationNotice({ title, description });
      if (highlightTimerRef.current !== null) {
        window.clearTimeout(highlightTimerRef.current);
      }
      highlightTimerRef.current = window.setTimeout(() => {
        setActivationNotice(null);
      }, 5000);
    } catch (error) {
      const message =
        error instanceof ApiError ? error.message : 'تعذر إعادة تفعيل خدمات العميل.';
      toast({
        variant: 'destructive',
        title: 'فشل إعادة التفعيل',
        description: message,
      });
    } finally {
      setIsReactivating(false);
    }
  };

  const handleRefreshKillSwitchStatus = async () => {
    if (!activeKillSwitchInfo || isRefreshingKillSwitch) return;
    setIsRefreshingKillSwitch(true);
    try {
      const fresh = await remoteCommandsApi.getById(activeKillSwitchInfo.id);
      setTrackedKillSwitch({
        id: fresh.id,
        status: fresh.status,
        errorMessage: fresh.errorMessage,
      });
      await fetchDetails();
    } catch (error) {
      const message =
        error instanceof ApiError ? error.message : 'تعذر تحديث حالة أمر الإيقاف.';
      toast({
        variant: 'destructive',
        title: 'تعذر تحديث الحالة',
        description: message,
      });
    } finally {
      setIsRefreshingKillSwitch(false);
    }
  };

  return (
    <AppLayout
      navItems={APP_NAV_ITEMS}
      activeNavId="subscriptions"
      onSelectNav={navigateByNavId}
      brandTitle="إدارة الاشتراكات السحابية"
    >
      <div className="space-y-10">
        {/* Hero Band — clean horizontal split: Client info on start (right), clickable Domain on end (left) */}
        <section className="space-y-8 pt-2">
          <div className="flex flex-col gap-6 lg:flex-row lg:items-center lg:justify-between">
            <div className="space-y-4">
              <h1 className="flex flex-wrap items-baseline gap-x-3 gap-y-1 text-[clamp(1.65rem,2.7vw,2.25rem)] font-semibold leading-[1.15] tracking-[-0.02em] text-foreground">
                <span>
                  {subscription?.clientName ? `اشتراك ${subscription.clientName}` : 'تفاصيل الاشتراك'}
                </span>
                {subscription ? (
                  <span
                    dir="ltr"
                    className="font-numeral text-[0.72em] font-medium tabular-nums text-muted-foreground"
                  >
                    #{subscription.id}
                  </span>
                ) : null}
              </h1>

              {/* Signature CTA Row */}
              {subscription && (
                <div className="flex flex-wrap items-center gap-3 pt-1">
                  <Button
                    size="lg"
                    className="h-11 px-7 text-[13px] font-semibold"
                    onClick={() => {
                      setServerErrors(undefined);
                      setApiError(null);
                      setEditOpen(true);
                    }}
                  >
                    <Pencil className="h-3.5 w-3.5" strokeWidth={1.75} />
                    <span>تعديل الاشتراك</span>
                  </Button>

                  {subscription.status === 'suspended' ? (
                    <Button
                      variant="outline"
                      size="lg"
                      disabled={isReactivating}
                      onClick={handleRequestReactivate}
                      className="h-11 border-info/50 px-5 text-[13px] font-medium text-info hover:border-info hover:bg-info/10 hover:text-info"
                    >
                      <Power className="h-3.5 w-3.5" strokeWidth={1.75} />
                      <span>{isReactivating ? 'جارٍ إعادة التفعيل...' : 'إعادة تفعيل الخدمات'}</span>
                    </Button>
                  ) : subscription.status === 'active' ? (
                    <Button
                      variant="outline"
                      size="lg"
                      disabled={isTriggeringKillSwitch || hasInFlightKillSwitch}
                      onClick={() => setKillSwitchConfirmOpen(true)}
                      className="h-11 border-destructive/45 px-5 text-[13px] font-medium text-destructive hover:border-destructive hover:bg-destructive/10 hover:text-destructive"
                    >
                      <PowerOff className="h-3.5 w-3.5" strokeWidth={1.75} />
                      <span>{isTriggeringKillSwitch ? 'جارٍ الإرسال...' : 'إيقاف خدمات العميل'}</span>
                    </Button>
                  ) : null}

                  <Button
                    variant="outline"
                    size="lg"
                    className="h-11 border-border px-5 text-[13px] font-medium text-muted-foreground hover:border-foreground/40 hover:text-foreground"
                    asChild
                  >
                    <a href="/subscriptions">
                      <ArrowRight className="h-3.5 w-3.5" strokeWidth={1.75} />
                      <span>العودة إلى الاشتراكات</span>
                    </a>
                  </Button>
                </div>
              )}
            </div>

            {/* Clickable Domain rendered with the exact bare gradient hero-numeral style (no container) */}
            {subscription?.domain && (
              <a
                href={toExternalDomainUrl(subscription.domain)}
                target="_blank"
                rel="noopener noreferrer"
                dir="ltr"
                title={`فتح ${subscription.domain}`}
                className="group shrink-0 self-start transition-opacity hover:opacity-85 lg:self-center"
              >
                <span className="hero-numeral !pointer-events-auto inline-flex items-center gap-2 pb-2 text-[clamp(2.35rem,5vw,4.35rem)] font-medium leading-[1.25] tracking-[0.04em]">
                  {subscription.domain}
                </span>
              </a>
            )}
          </div>

          {/* Scoped 1px Hairline Divider + Aligned 6-Column Metadata Strip */}
          {subscription && subBadge && (
            <div className="border-t border-border pt-6">
              <dl className="grid grid-cols-2 gap-x-6 gap-y-5 sm:grid-cols-3 lg:grid-cols-6 lg:divide-x lg:divide-x-reverse lg:divide-border">
                <div className="lg:pe-6">
                  <dt className="font-mono text-[10px] uppercase tracking-[0.16em] text-muted-foreground">
                    حالة الاشتراك
                  </dt>
                  <dd className="mt-2.5 flex items-center gap-2">
                    <StatusBadge status={subBadge.status} label={subBadge.label} />
                  </dd>
                </div>
                <div className="lg:px-6">
                  <dt className="font-mono text-[10px] uppercase tracking-[0.16em] text-muted-foreground">
                    أجهزة LAN
                  </dt>
                  <dd className="font-numeral mt-2 text-2xl leading-none tabular-nums text-foreground">
                    {subscription.lanEnabled
                      ? String(subscription.maxLanDevices).padStart(2, '0')
                      : '00'}
                  </dd>
                </div>
                <div className="lg:px-6">
                  <dt className="font-mono text-[10px] uppercase tracking-[0.16em] text-muted-foreground">
                    الفحص الدوري (WAN)
                  </dt>
                  <dd className="font-numeral mt-2 text-2xl leading-none tabular-nums text-info">
                    {subscription.wanEnabled ? `${subscription.checkIntervalMinutes} د` : 'معطّلة'}
                  </dd>
                </div>
                <div className="lg:px-6">
                  <dt className="font-mono text-[10px] uppercase tracking-[0.16em] text-muted-foreground">
                    انتهاء خدمة WAN
                  </dt>
                  <dd className="mt-2">
                    <span dir="ltr" className="inline-block font-mono text-sm font-medium tabular-nums text-foreground">
                      {formatDate(
                        subscription.expiresAt,
                        subscription.wanEnabled ? 'غير محدد' : 'LAN فقط'
                      )}
                    </span>
                  </dd>
                </div>
                <div className="lg:px-6">
                  <dt className="font-mono text-[10px] uppercase tracking-[0.16em] text-muted-foreground">
                    المساعد الذكي (AI)
                  </dt>
                  <dd className="mt-2 space-y-1">
                    <StatusBadge
                      status={
                        !subscription.aiAssistantEnabled
                          ? 'inactive'
                          : subscription.status !== 'active'
                            ? 'warning'
                            : subscription.aiAssistantExpiresAt &&
                                new Date(subscription.aiAssistantExpiresAt).getTime() <= Date.now()
                              ? 'warning'
                              : 'active'
                      }
                      label={
                        !subscription.aiAssistantEnabled
                          ? 'معطّل'
                          : subscription.status !== 'active'
                            ? 'متوقف'
                            : subscription.aiAssistantExpiresAt &&
                                new Date(subscription.aiAssistantExpiresAt).getTime() <= Date.now()
                              ? 'منتهي'
                              : 'مفعّل'
                      }
                    />
                    {subscription.aiAssistantEnabled && (
                      <p
                        dir="ltr"
                        className="font-mono text-[11px] font-medium tabular-nums text-muted-foreground"
                      >
                        {formatDate(subscription.aiAssistantExpiresAt, 'غير محدد')}
                      </p>
                    )}
                  </dd>
                </div>
                <div className="lg:ps-6">
                  <dt className="font-mono text-[10px] uppercase tracking-[0.16em] text-muted-foreground">
                    آخر اتصال
                  </dt>
                  <dd className="mt-2">
                    <span dir="ltr" className="inline-block font-mono text-sm font-medium tabular-nums text-muted-foreground">
                      {formatDateTime(subscription.lastVerifiedAt, 'لم يتصل بعد')}
                    </span>
                  </dd>
                </div>
              </dl>
            </div>
          )}
        </section>

        {isLoading ? (
          <LoadingState variant="skeleton" rows={6} />
        ) : !subscription || !subBadge || !bindBadge ? (
          <EmptyState
            title="تعذر عرض الاشتراك"
            description={loadError || 'لم يتم العثور على اشتراك لهذا العميل.'}
            icon={<ShieldCheck className="h-5 w-5" />}
            action={
              <Button variant="outline" asChild>
                <a href="/subscriptions">العودة إلى قائمة الاشتراكات</a>
              </Button>
            }
          />
        ) : (
          <div className="space-y-4">
            {activationNotice ? (
              <Alert variant="success">
                <AlertTitle className="flex items-center gap-2">
                  <span>{activationNotice.title}</span>
                  <StatusBadge status="active" label="نشط" />
                </AlertTitle>
                <AlertDescription>{activationNotice.description}</AlertDescription>
              </Alert>
            ) : null}

            {activeKillSwitchInfo ? (
              <div
                className={`flex flex-col gap-4 border border-border border-s-2 px-5 py-4 sm:flex-row sm:items-center sm:justify-between ${
                  activeKillSwitchInfo.status === 'failed'
                    ? 'border-s-destructive bg-destructive/[0.04]'
                    : activeKillSwitchInfo.status === 'executed'
                      ? 'border-s-info bg-info/[0.04]'
                      : 'border-s-warning bg-warning/[0.04]'
                }`}
              >
                <div className="space-y-1">
                  <div className="flex flex-wrap items-center gap-3">
                    <span className="inline-flex items-center gap-2 text-sm font-semibold text-foreground">
                      <PowerOff className="h-4 w-4 text-muted-foreground" strokeWidth={1.6} />
                      <span>أمر إيقاف خدمات العميل (#{activeKillSwitchInfo.id})</span>
                    </span>
                    <StatusBadge
                      status={
                        activeKillSwitchInfo.status === 'executed'
                          ? 'active'
                          : activeKillSwitchInfo.status === 'failed'
                            ? 'error'
                            : activeKillSwitchInfo.status === 'delivered'
                              ? 'info'
                              : 'pending'
                      }
                      label={
                        activeKillSwitchInfo.status === 'executed'
                          ? 'تم التنفيذ (executed)'
                          : activeKillSwitchInfo.status === 'failed'
                            ? 'فشل التنفيذ (failed)'
                            : activeKillSwitchInfo.status === 'delivered'
                              ? 'تم التوصيل (delivered)'
                              : 'قيد الانتظار (pending)'
                      }
                    />
                  </div>
                  <p className="text-xs text-muted-foreground">
                    {activeKillSwitchInfo.status === 'executed'
                      ? 'تم تنفيذ أمر الإيقاف اليدوي بنجاح على جهاز العميل (مع الحفاظ على عمل الشبكة الداخلية LAN).'
                      : activeKillSwitchInfo.status === 'failed'
                        ? activeKillSwitchInfo.errorMessage ||
                          'تعذر تنفيذ أمر إيقاف الخدمات على جهاز العميل.'
                        : activeKillSwitchInfo.status === 'delivered'
                          ? 'استلم جهاز العميل أمر إيقاف الخدمات وهو قيد التنفيذ الآن.'
                          : 'الأمر بانتظار استلامه وتنفيذه من جهاز العميل.'}
                  </p>
                </div>

                <div className="flex shrink-0 flex-wrap items-center gap-2">
                  {activeKillSwitchInfo.status === 'failed' && (
                    <Button
                      type="button"
                      variant="outline"
                      size="sm"
                      className="border-destructive/50 text-destructive hover:border-destructive hover:bg-destructive/10 hover:text-destructive"
                      disabled={isTriggeringKillSwitch}
                      onClick={() => setKillSwitchConfirmOpen(true)}
                    >
                      <PowerOff className="h-3.5 w-3.5" strokeWidth={1.75} />
                      <span>إعادة إرسال الإيقاف</span>
                    </Button>
                  )}
                  <Button
                    type="button"
                    variant="outline"
                    size="sm"
                    disabled={isRefreshingKillSwitch}
                    onClick={() => void handleRefreshKillSwitchStatus()}
                  >
                    <RefreshCw className="h-3.5 w-3.5" strokeWidth={1.75} />
                    <span>تحديث الحالة</span>
                  </Button>
                  <Button variant="outline" size="sm" asChild>
                    <a href={`/remote-commands/${activeKillSwitchInfo.id}`}>تفاصيل الأمر</a>
                  </Button>
                </div>
              </div>
            ) : null}

            {subscription.lastCommand &&
            subscription.lastCommand.commandType !== 'kill_switch' &&
            (subscription.lastCommand.status === 'pending' ||
              subscription.lastCommand.status === 'delivered') ? (
              <div className="flex flex-col gap-4 border border-border border-s-2 border-s-warning bg-warning/[0.04] px-5 py-4 sm:flex-row sm:items-center sm:justify-between">
                <div className="space-y-1">
                  <p className="text-sm font-semibold text-foreground">
                    الاشتراك بانتظار تطبيق التعديلات على جهاز العميل
                  </p>
                  <p className="text-xs text-muted-foreground">
                    تم اعتماد التعديلات في السحابة، وما زال الأمر (#{subscription.lastCommand.id}) بانتظار
                    استلامه وتنفيذه من المنظومة المحلية لدى العميل.
                  </p>
                </div>
                <Button variant="outline" size="sm" className="shrink-0" asChild>
                  <a href={`/remote-commands/${subscription.lastCommand.id}`}>متابعة الأمر</a>
                </Button>
              </div>
            ) : subscription.lastCommand?.status === 'failed' &&
              subscription.lastCommand.commandType !== 'kill_switch' ? (
              <div className="flex flex-col gap-4 border border-border border-s-2 border-s-destructive bg-destructive/[0.04] px-5 py-4 sm:flex-row sm:items-center sm:justify-between">
                <div className="space-y-1">
                  <p className="text-sm font-semibold text-foreground">
                    فشل تطبيق آخر تعديل على جهاز العميل — لم يُطبّق التعديل
                  </p>
                  <p className="text-xs text-muted-foreground">
                    {subscription.lastCommand.commandType === 'sync_package'
                      ? 'تمت إعادة بيانات الاشتراك في السحابة إلى آخر وضع مطبّق بنجاح على الجهاز. '
                      : ''}
                    {subscription.lastCommand.errorMessage ||
                      `تعذر تنفيذ الأمر (#${subscription.lastCommand.id}) على الجهاز المحلي.`}
                  </p>
                </div>
                <Button variant="outline" size="sm" className="shrink-0" asChild>
                  <a href={`/remote-commands/${subscription.lastCommand.id}`}>عرض التفاصيل</a>
                </Button>
              </div>
            ) : null}

            <div
              className={`space-y-12 border-t border-border pt-10 transition-colors ${
                activationNotice ? 'border-t-2 border-t-success' : ''
              }`}
            >
              {/* Row 2: Client Info (Right in RTL) + Binding Details (Left in RTL) */}
              <div className="grid gap-10 lg:grid-cols-12">
                <section className="space-y-4 lg:col-span-4">
                  <div className="flex items-center justify-between gap-3">
                    <div className="space-y-1">
                      <p className="text-start">
                        <span
                          dir="ltr"
                          className="inline-block font-mono text-[9px] font-medium uppercase tracking-[0.22em] text-muted-foreground"
                        >
                          CLIENT PROFILE
                        </span>
                      </p>
                      <div className="flex items-center gap-2">
                        <User className="h-4 w-4 text-muted-foreground" strokeWidth={1.6} />
                        <h2 className="text-base font-semibold text-foreground">بيانات العميل</h2>
                      </div>
                    </div>
                    {subscription.clientStatus && (
                      <StatusBadge
                        status={subscription.clientStatus === 'active' ? 'active' : 'error'}
                        label={subscription.clientStatus === 'active' ? 'نشط' : 'موقوف'}
                      />
                    )}
                  </div>

                  <dl className="text-sm">
                    <div className="table-row-hover flex items-center justify-between gap-4 px-3.5 py-4 transition-colors">
                      <dt className="text-xs text-muted-foreground">الاسم</dt>
                      <dd className="font-semibold text-foreground">
                        {subscription.clientName || `عميل #${subscription.clientId}`}
                      </dd>
                    </div>
                    <div className="table-row-alt table-row-hover flex items-center justify-between gap-4 px-3.5 py-4 transition-colors">
                      <dt className="text-xs text-muted-foreground">الدومين</dt>
                      <dd>
                        <a
                          href={toExternalDomainUrl(subscription.domain)}
                          target="_blank"
                          rel="noopener noreferrer"
                          dir="ltr"
                          className="inline-flex items-center gap-1.5 font-mono text-xs font-medium text-info hover:underline"
                        >
                          <span>{subscription.domain}</span>
                          <ExternalLink className="h-3 w-3 opacity-70" strokeWidth={1.75} />
                        </a>
                      </dd>
                    </div>
                    <div className="table-row-hover flex items-center justify-between gap-4 px-3.5 py-4 transition-colors">
                      <dt className="text-xs text-muted-foreground">البريد الإلكتروني</dt>
                      <dd dir="ltr" className="truncate font-mono text-xs text-foreground">
                        {subscription.clientEmail || '—'}
                      </dd>
                    </div>
                    <div className="table-row-alt table-row-hover flex items-center justify-between gap-4 px-3.5 py-4 transition-colors">
                      <dt className="text-xs text-muted-foreground">معرّف العميل</dt>
                      <dd dir="ltr" className="font-mono text-xs tabular-nums text-foreground">
                        #{subscription.clientId}
                      </dd>
                    </div>
                    <div className="table-row-hover flex items-center justify-between gap-4 px-3.5 py-4 transition-colors">
                      <dt className="text-xs text-muted-foreground">ملف العميل</dt>
                      <dd>
                        <a href="/clients" className="font-medium text-primary hover:underline">
                          إدارة العملاء
                        </a>
                      </dd>
                    </div>
                  </dl>
                </section>

                <section className="space-y-4 border-t border-border pt-8 lg:col-span-8 lg:border-s lg:border-t-0 lg:ps-10 lg:pt-0">
                  <div className="flex items-center justify-between gap-3">
                    <div className="space-y-1">
                      <p className="text-start">
                        <span
                          dir="ltr"
                          className="inline-block font-mono text-[9px] font-medium uppercase tracking-[0.22em] text-info"
                        >
                          BINDING & VERIFICATION
                        </span>
                      </p>
                      <div className="flex items-center gap-2">
                        <ShieldCheck className="h-4 w-4 text-info" strokeWidth={1.6} />
                        <h2 className="text-base font-semibold text-foreground">بيانات الربط والتحقق</h2>
                      </div>
                    </div>
                    <StatusBadge status={bindBadge.status} label={bindBadge.label} />
                  </div>

                  <dl className="text-sm">
                    <div className="table-row-hover flex items-center justify-between gap-4 px-3.5 py-4 transition-colors">
                      <dt className="text-xs text-muted-foreground">كود التفعيل</dt>
                      <dd dir="ltr" className="font-mono text-xs font-medium text-foreground">
                        {subscription.activationCode}
                      </dd>
                    </div>
                    <div className="table-row-alt table-row-hover flex items-center justify-between gap-4 px-3.5 py-4 transition-colors">
                      <dt className="text-xs text-muted-foreground">معرّف الجهاز</dt>
                      <dd dir="ltr" className="font-mono text-xs font-medium text-foreground">
                        {subscription.deviceId || 'غير مربوط'}
                      </dd>
                    </div>
                    <div className="table-row-hover flex items-center justify-between gap-4 px-3.5 py-4 transition-colors">
                      <dt className="text-xs text-muted-foreground">آخر تحقق سحابي</dt>
                      <dd dir="ltr" className="font-mono text-xs tabular-nums text-foreground">
                        {formatDateTime(subscription.lastVerifiedAt, 'لم يتم التحقق بعد')}
                      </dd>
                    </div>
                    <div className="table-row-alt table-row-hover flex items-center justify-between gap-4 px-3.5 py-4 transition-colors">
                      <dt className="text-xs text-muted-foreground">آخر استلام أمر من العميل</dt>
                      <dd dir="ltr" className="font-mono text-xs tabular-nums text-foreground">
                        {formatDateTime(subscription.lastCommandReceivedAt, 'لم يستلم أمراً بعد')}
                      </dd>
                    </div>
                    <div className="table-row-hover flex items-center justify-between gap-4 px-3.5 py-4 transition-colors">
                      <dt className="text-xs text-muted-foreground">آخر مزامنة مع العميل</dt>
                      <dd dir="ltr" className="font-mono text-xs tabular-nums text-foreground">
                        {formatDateTime(subscription.lastSyncedAt, 'لم تتم المزامنة بعد')}
                      </dd>
                    </div>
                  </dl>
                </section>
              </div>

              {/* Row 3: 3-Column Independent Services Split */}
              <div className="grid gap-8 border-t border-border pt-8 lg:grid-cols-3">
                <section className="space-y-4">
                  <div className="flex items-start justify-between gap-3">
                    <div className="space-y-1">
                      <p className="text-start">
                        <span
                          dir="ltr"
                          className="inline-block font-mono text-[9px] font-medium uppercase tracking-[0.22em] text-info"
                        >
                          LAN SERVICE
                        </span>
                      </p>
                      <div className="flex items-center gap-2">
                        <Network className="h-4 w-4 text-info" strokeWidth={1.6} />
                        <h2 className="text-base font-semibold text-foreground">
                          خدمة الشبكة المحلية (LAN)
                        </h2>
                      </div>
                      <p className="text-xs text-muted-foreground">
                        تعمل داخل المحل باستقلالية تامة عن الإنترنت.
                      </p>
                    </div>
                    <StatusBadge
                      status={subscription.lanEnabled ? 'active' : 'inactive'}
                      label={subscription.lanEnabled ? 'مفعّلة' : 'معطّلة'}
                    />
                  </div>

                  <dl className="text-sm">
                    <div className="table-row-hover flex items-center justify-between px-3.5 py-4 transition-colors">
                      <dt className="text-xs text-muted-foreground">الحد الأقصى لأجهزة LAN</dt>
                      <dd className="font-numeral text-sm tabular-nums text-foreground">
                        {subscription.maxLanDevices} أجهزة
                      </dd>
                    </div>
                    <div className="table-row-alt table-row-hover flex items-center justify-between px-3.5 py-4 transition-colors">
                      <dt className="text-xs text-muted-foreground">نطاق الاحتساب</dt>
                      <dd className="text-foreground">الأجهزة الإضافية (دون localhost)</dd>
                    </div>
                  </dl>
                </section>

                <section className="space-y-4 border-t border-border pt-8 lg:border-s lg:border-t-0 lg:ps-8 lg:pt-0">
                  <div className="flex items-start justify-between gap-3">
                    <div className="space-y-1">
                      <p className="text-start">
                        <span
                          dir="ltr"
                          className="inline-block font-mono text-[9px] font-medium uppercase tracking-[0.22em] text-primary"
                        >
                          WAN SERVICE
                        </span>
                      </p>
                      <div className="flex items-center gap-2">
                        <Globe className="h-4 w-4 text-primary" strokeWidth={1.6} />
                        <h2 className="text-base font-semibold text-foreground">
                          خدمة الربط الخارجي (WAN)
                        </h2>
                      </div>
                      <p className="text-xs text-muted-foreground">
                        التحقق السحابي والمزامنة وتاريخ الصلاحية.
                      </p>
                    </div>
                    <StatusBadge status={wanBadge.status} label={wanBadge.label} />
                  </div>

                  <dl className="text-sm">
                    <div className="table-row-hover flex items-center justify-between px-3.5 py-4 transition-colors">
                      <dt className="text-xs text-muted-foreground">مدة الفحص الدوري</dt>
                      <dd className="font-numeral text-sm tabular-nums text-foreground">
                        {subscription.checkIntervalMinutes} دقيقة
                      </dd>
                    </div>
                    <div className="table-row-alt table-row-hover flex items-center justify-between px-3.5 py-4 transition-colors">
                      <dt className="text-xs text-muted-foreground">تاريخ انتهاء WAN</dt>
                      <dd dir="ltr" className="font-mono text-xs font-semibold tabular-nums text-foreground">
                        {formatDate(
                          subscription.expiresAt,
                          subscription.wanEnabled ? 'غير محدد' : 'غير مطلوب (LAN فقط)'
                        )}
                      </dd>
                    </div>
                  </dl>
                </section>

                <section className="space-y-4 border-t border-border pt-8 lg:border-s lg:border-t-0 lg:ps-8 lg:pt-0">
                  <div className="flex items-start justify-between gap-3">
                    <div className="space-y-1">
                      <p className="text-start">
                        <span
                          dir="ltr"
                          className="inline-block font-mono text-[9px] font-medium uppercase tracking-[0.22em] text-success"
                        >
                          AI ASSISTANT
                        </span>
                      </p>
                      <div className="flex items-center gap-2">
                        <Sparkles className="h-4 w-4 text-success" strokeWidth={1.6} />
                        <h2 className="text-base font-semibold text-foreground">
                          خدمة المساعد الذكي (AI Assistant)
                        </h2>
                      </div>
                      <p className="text-xs text-muted-foreground">
                        اشتراك مستقل بتاريخ انتهاء خاص ويعمل محلياً دون إنترنت.
                      </p>
                    </div>
                    <StatusBadge
                      status={
                        !subscription.aiAssistantEnabled
                          ? 'inactive'
                          : subscription.status !== 'active'
                            ? 'warning'
                            : subscription.aiAssistantExpiresAt &&
                                new Date(subscription.aiAssistantExpiresAt).getTime() <= Date.now()
                              ? 'warning'
                              : 'active'
                      }
                      label={
                        !subscription.aiAssistantEnabled
                          ? 'معطّلة'
                          : subscription.status !== 'active'
                            ? 'متوقفة — الاشتراك غير نشط'
                            : subscription.aiAssistantExpiresAt &&
                                new Date(subscription.aiAssistantExpiresAt).getTime() <= Date.now()
                              ? 'منتهية'
                              : 'مفعّلة'
                      }
                    />
                  </div>

                  <dl className="text-sm">
                    <div className="table-row-hover flex items-center justify-between px-3.5 py-4 transition-colors">
                      <dt className="text-xs text-muted-foreground">تاريخ انتهاء المساعد الذكي</dt>
                      <dd
                        dir="ltr"
                        className="font-mono text-xs font-semibold tabular-nums text-foreground"
                      >
                        {formatDate(
                          subscription.aiAssistantExpiresAt,
                          subscription.aiAssistantEnabled ? 'غير محدد' : 'غير مفعّل'
                        )}
                      </dd>
                    </div>
                    <div className="table-row-alt table-row-hover flex items-center justify-between px-3.5 py-4 transition-colors">
                      <dt className="text-xs text-muted-foreground">آلية العمل</dt>
                      <dd className="text-foreground">محلياً دون إنترنت (ومع بوابة WAN عبر الإنترنت)</dd>
                    </div>
                  </dl>
                </section>
              </div>
            </div>
          </div>
        )}
      </div>

      <SubscriptionFormDialog
        open={editOpen}
        onOpenChange={(open) => {
          setEditOpen(open);
          if (!open) {
            setServerErrors(undefined);
            setApiError(null);
          }
        }}
        subscription={subscription}
        clients={clientOptions}
        isSubmitting={isSubmitting}
        serverErrors={serverErrors}
        apiError={apiError}
        onSubmit={handleEditSubmit}
      />
      <ConfirmationDialog
        open={killSwitchConfirmOpen}
        onOpenChange={setKillSwitchConfirmOpen}
        variant="destructive"
        title="تأكيد إيقاف خدمات العميل"
        description="سيؤدي هذا الإجراء إلى إيقاف الاشتراك (suspended) ومنع التحقق الخارجي (WAN)، وإرسال أمر إيقاف فوري (kill_switch) إلى المنظومة المحلية مع الإبقاء على عمل الشبكة الداخلية (LAN). هل أنت متأكد من المتابعة؟"
        confirmLabel="تأكيد إيقاف الخدمات"
        cancelLabel="إلغاء"
        onConfirm={() => void handleConfirmKillSwitch()}
      />
      <ConfirmationDialog
        open={reactivateConfirmOpen}
        onOpenChange={setReactivateConfirmOpen}
        title="تأكيد إعادة تفعيل خدمات العميل"
        description="سيؤدي هذا الإجراء إلى إعادة حالة الاشتراك إلى «نشط» وإرسال أمر مزامنة (sync_package) إلى المنظومة المحلية لاستئناف خدمات الاشتراك للعميل. هل تريد المتابعة؟"
        confirmLabel="تأكيد إعادة التفعيل"
        cancelLabel="إلغاء"
        onConfirm={() => void handleConfirmReactivate()}
      />
    </AppLayout>
  );
}
