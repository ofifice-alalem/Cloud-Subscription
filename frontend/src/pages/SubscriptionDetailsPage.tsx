import * as React from 'react';
import {
  ArrowRight,
  Globe,
  Network,
  Pencil,
  Power,
  PowerOff,
  RefreshCw,
  ShieldCheck,
  User,
} from 'lucide-react';
import { EmptyState, LoadingState, StatusBadge, type StatusType } from '@/components/data-display';
import { AppLayout, PageHeader } from '@/components/layout';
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
  return parsed.toLocaleDateString('ar-LY', {
    year: 'numeric',
    month: 'short',
    day: 'numeric',
  });
}

function formatDateTime(value?: string | null, fallback = '—'): string {
  if (!value) return fallback;
  const parsed = new Date(value);
  if (Number.isNaN(parsed.getTime())) return value;
  return parsed.toLocaleString('ar-LY', {
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
  });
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
      <div className="space-y-6">
        <PageHeader
          title={subscription?.clientName ? `اشتراك: ${subscription.clientName}` : 'تفاصيل الاشتراك'}
          description={subscription?.domain || 'عرض تفاصيل الاشتراك وإعدادات خدمتي LAN وWAN'}
          actions={
            <>
              <Button variant="outline" asChild>
                <a href="/subscriptions">
                  <ArrowRight className="h-4 w-4" />
                  <span>العودة إلى الاشتراكات</span>
                </a>
              </Button>
              {subscription && (
                <>
                  {subscription.status === 'suspended' ? (
                    <Button
                      variant="default"
                      disabled={isReactivating}
                      onClick={handleRequestReactivate}
                    >
                      <Power className="h-4 w-4" />
                      <span>
                        {isReactivating ? 'جارٍ إعادة التفعيل...' : 'إعادة تفعيل الخدمات'}
                      </span>
                    </Button>
                  ) : subscription.status === 'active' ? (
                    <Button
                      variant="destructive"
                      disabled={isTriggeringKillSwitch || hasInFlightKillSwitch}
                      onClick={() => setKillSwitchConfirmOpen(true)}
                    >
                      <PowerOff className="h-4 w-4" />
                      <span>
                        {isTriggeringKillSwitch ? 'جارٍ الإرسال...' : 'إيقاف خدمات العميل'}
                      </span>
                    </Button>
                  ) : null}
                  <Button
                    variant={subscription.status === 'suspended' ? 'outline' : 'default'}
                    onClick={() => {
                      setServerErrors(undefined);
                      setApiError(null);
                      setEditOpen(true);
                    }}
                  >
                    <Pencil className="h-4 w-4" />
                    <span>تعديل الاشتراك</span>
                  </Button>
                </>
              )}
            </>
          }
        />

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
              <Alert
                variant={
                  activeKillSwitchInfo.status === 'failed'
                    ? 'destructive'
                    : activeKillSwitchInfo.status === 'executed'
                      ? 'info'
                      : 'warning'
                }
              >
                <AlertTitle className="flex flex-wrap items-center justify-between gap-2">
                  <span className="flex items-center gap-2">
                    <PowerOff className="h-4 w-4" />
                    <span>أمر إيقاف خدمات العميل (#{activeKillSwitchInfo.id})</span>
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
                  </span>
                  <div className="flex items-center gap-2">
                    {activeKillSwitchInfo.status === 'failed' && (
                      <Button
                        type="button"
                        variant="destructive"
                        size="sm"
                        disabled={isTriggeringKillSwitch}
                        onClick={() => setKillSwitchConfirmOpen(true)}
                      >
                        <PowerOff className="h-3.5 w-3.5" />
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
                      <RefreshCw className="h-3.5 w-3.5" />
                      <span>تحديث الحالة</span>
                    </Button>
                    <Button variant="outline" size="sm" asChild>
                      <a href={`/remote-commands/${activeKillSwitchInfo.id}`}>تفاصيل الأمر</a>
                    </Button>
                  </div>
                </AlertTitle>
                <AlertDescription>
                  {activeKillSwitchInfo.status === 'executed'
                    ? 'تم تنفيذ أمر الإيقاف اليدوي بنجاح على جهاز العميل (مع الحفاظ على عمل الشبكة الداخلية LAN).'
                    : activeKillSwitchInfo.status === 'failed'
                      ? activeKillSwitchInfo.errorMessage ||
                        'تعذر تنفيذ أمر إيقاف الخدمات على جهاز العميل.'
                      : activeKillSwitchInfo.status === 'delivered'
                        ? 'استلم جهاز العميل أمر إيقاف الخدمات وهو قيد التنفيذ الآن.'
                        : 'الأمر بانتظار استلامه وتنفيذه من جهاز العميل.'}
                </AlertDescription>
              </Alert>
            ) : null}

            {subscription.lastCommand &&
            subscription.lastCommand.commandType !== 'kill_switch' &&
            (subscription.lastCommand.status === 'pending' ||
              subscription.lastCommand.status === 'delivered') ? (
              <Alert variant="warning">
                <AlertTitle>الاشتراك بانتظار تطبيق التعديلات على جهاز العميل</AlertTitle>
                <AlertDescription className="flex flex-wrap items-center justify-between gap-2">
                  <span>
                    تم اعتماد التعديلات في السحابة، وما زال الأمر (#{subscription.lastCommand.id}) بانتظار
                    استلامه وتنفيذه من المنظومة المحلية لدى العميل.
                  </span>
                  <Button variant="outline" size="sm" asChild>
                    <a href={`/remote-commands/${subscription.lastCommand.id}`}>متابعة الأمر</a>
                  </Button>
                </AlertDescription>
              </Alert>
            ) : subscription.lastCommand?.status === 'failed' &&
              subscription.lastCommand.commandType !== 'kill_switch' ? (
              <Alert variant="destructive">
                <AlertTitle>
                  فشل تطبيق آخر تعديل على جهاز العميل — لم يُطبّق التعديل
                </AlertTitle>
                <AlertDescription className="flex flex-wrap items-center justify-between gap-2">
                  <span>
                    {subscription.lastCommand.commandType === 'sync_package'
                      ? 'تمت إعادة بيانات الاشتراك في السحابة إلى آخر وضع مطبّق بنجاح على الجهاز. '
                      : ''}
                    {subscription.lastCommand.errorMessage ||
                      `تعذر تنفيذ الأمر (#${subscription.lastCommand.id}) على الجهاز المحلي.`}
                  </span>
                  <Button variant="outline" size="sm" asChild>
                    <a href={`/remote-commands/${subscription.lastCommand.id}`}>عرض التفاصيل</a>
                  </Button>
                </AlertDescription>
              </Alert>
            ) : null}

            <section
              className={`overflow-hidden rounded-control border transition-colors ${
                activationNotice
                  ? 'border-success/60 bg-success-subtle/20'
                  : 'border-border'
              }`}
            >
            {/* Row 1: 4-Column Hairline KPI Strip */}
            <div className="grid grid-cols-1 divide-y divide-border sm:grid-cols-2 sm:divide-x sm:divide-x-reverse lg:grid-cols-4 lg:divide-y-0">
              <div className="p-6">
                <p className="text-sm font-medium text-muted-foreground">حالة الاشتراك</p>
                <p className="mt-2.5 text-3xl font-bold tracking-tight text-foreground">
                  {subBadge.label}
                </p>
                <div className="mt-3 flex items-center gap-2 text-xs">
                  <StatusBadge status={subBadge.status} label={subBadge.label} />
                  <span className="text-muted-foreground">الربط: {bindBadge.label}</span>
                </div>
              </div>

              <div className="p-6">
                <p className="text-sm font-medium text-muted-foreground">أجهزة الشبكة المحلية (LAN)</p>
                <p className="mt-2.5 text-3xl font-bold tracking-tight text-foreground tabular-nums">
                  {subscription.lanEnabled ? subscription.maxLanDevices : 0}
                </p>
                <div className="mt-3 flex items-center gap-2 text-xs">
                  <StatusBadge
                    status={subscription.lanEnabled ? 'active' : 'inactive'}
                    label={subscription.lanEnabled ? 'مفعّلة' : 'معطّلة'}
                  />
                  <span className="text-muted-foreground">أجهزة إضافية</span>
                </div>
              </div>

              <div className="p-6">
                <p className="text-sm font-medium text-muted-foreground">الفحص الدوري (WAN)</p>
                <p className="mt-2.5 text-3xl font-bold tracking-tight text-foreground tabular-nums">
                  {subscription.wanEnabled ? `${subscription.checkIntervalMinutes} د` : '—'}
                </p>
                <div className="mt-3 flex items-center gap-2 text-xs">
                  <StatusBadge status={wanBadge.status} label={wanBadge.shortLabel} />
                  <span className="text-muted-foreground">{wanBadge.kpiSubtitle}</span>
                </div>
              </div>

              <div className="p-6">
                <p className="text-sm font-medium text-muted-foreground">انتهاء خدمة WAN</p>
                <p className="mt-2.5 text-2xl font-bold tracking-tight text-foreground">
                  {formatDate(subscription.expiresAt, subscription.wanEnabled ? 'غير محدد' : 'LAN فقط')}
                </p>
                <p className="mt-3 text-xs text-muted-foreground">
                  بدأ في {formatDate(subscription.startsAt)}
                </p>
              </div>
            </div>

            {/* Row 2: Client Info (Right in RTL) + Binding Details (Left in RTL) */}
            <div className="grid divide-y divide-border border-t border-border lg:grid-cols-12 lg:divide-x lg:divide-x-reverse lg:divide-y-0">
              <div className="p-6 lg:col-span-4">
                <div className="flex items-center justify-between gap-3">
                  <div className="flex items-center gap-2">
                    <User className="h-4 w-4 text-muted-foreground" />
                    <h2 className="text-base font-semibold text-foreground">بيانات العميل</h2>
                  </div>
                  {subscription.clientStatus && (
                    <StatusBadge
                      status={subscription.clientStatus === 'active' ? 'active' : 'error'}
                      label={subscription.clientStatus === 'active' ? 'نشط' : 'موقوف'}
                    />
                  )}
                </div>

                <dl className="mt-4 divide-y divide-border text-sm">
                  <div className="flex items-center justify-between gap-4 py-2.5">
                    <dt className="text-muted-foreground">الاسم</dt>
                    <dd className="font-semibold text-foreground">
                      {subscription.clientName || `عميل #${subscription.clientId}`}
                    </dd>
                  </div>
                  <div className="flex items-center justify-between gap-4 py-2.5">
                    <dt className="text-muted-foreground">البريد الإلكتروني</dt>
                    <dd dir="ltr" className="truncate font-mono text-xs text-foreground">
                      {subscription.clientEmail || '—'}
                    </dd>
                  </div>
                  <div className="flex items-center justify-between gap-4 py-2.5">
                    <dt className="text-muted-foreground">معرّف العميل</dt>
                    <dd className="tabular-nums text-foreground">#{subscription.clientId}</dd>
                  </div>
                  <div className="flex items-center justify-between gap-4 py-2.5">
                    <dt className="text-muted-foreground">ملف العميل</dt>
                    <dd>
                      <a href="/clients" className="font-medium text-primary hover:underline">
                        إدارة العملاء
                      </a>
                    </dd>
                  </div>
                </dl>
              </div>

              <div className="p-6 lg:col-span-8">
                <div className="flex items-center justify-between gap-3">
                  <div className="flex items-center gap-2">
                    <ShieldCheck className="h-4 w-4 text-muted-foreground" />
                    <h2 className="text-base font-semibold text-foreground">بيانات الربط والتحقق</h2>
                  </div>
                  <StatusBadge status={bindBadge.status} label={bindBadge.label} />
                </div>

                <dl className="mt-4 divide-y divide-border text-sm">
                  <div className="flex items-center justify-between gap-4 py-2.5">
                    <dt className="text-muted-foreground">الدومين</dt>
                    <dd dir="ltr" className="font-mono text-xs font-medium text-foreground">
                      {subscription.domain}
                    </dd>
                  </div>
                  <div className="flex items-center justify-between gap-4 py-2.5">
                    <dt className="text-muted-foreground">كود التفعيل</dt>
                    <dd dir="ltr" className="font-mono text-xs font-medium text-foreground">
                      {subscription.activationCode}
                    </dd>
                  </div>
                  <div className="flex items-center justify-between gap-4 py-2.5">
                    <dt className="text-muted-foreground">معرّف الجهاز</dt>
                    <dd dir="ltr" className="font-mono text-xs font-medium text-foreground">
                      {subscription.deviceId || 'غير مربوط'}
                    </dd>
                  </div>
                  <div className="flex items-center justify-between gap-4 py-2.5">
                    <dt className="text-muted-foreground">آخر تحقق سحابي</dt>
                    <dd className="text-foreground tabular-nums">
                      {formatDateTime(subscription.lastVerifiedAt, 'لم يتم التحقق بعد')}
                    </dd>
                  </div>
                  <div className="flex items-center justify-between gap-4 py-2.5">
                    <dt className="text-muted-foreground">آخر استلام أمر من العميل</dt>
                    <dd className="text-foreground tabular-nums">
                      {formatDateTime(subscription.lastCommandReceivedAt, 'لم يستلم أمراً بعد')}
                    </dd>
                  </div>
                  <div className="flex items-center justify-between gap-4 py-2.5">
                    <dt className="text-muted-foreground">آخر مزامنة مع العميل</dt>
                    <dd className="text-foreground tabular-nums">
                      {formatDateTime(subscription.lastSyncedAt, 'لم تتم المزامنة بعد')}
                    </dd>
                  </div>
                </dl>
              </div>
            </div>

            {/* Row 3: 2-Column Independent Services Split */}
            <div className="grid divide-y divide-border border-t border-border lg:grid-cols-2 lg:divide-x lg:divide-x-reverse lg:divide-y-0">
              <div className="p-6">
                <div className="flex items-start justify-between gap-3">
                  <div className="flex items-center gap-2.5">
                    <Network className="h-4 w-4 text-primary" />
                    <div>
                      <h2 className="text-base font-semibold text-foreground">
                        خدمة الشبكة المحلية (LAN)
                      </h2>
                      <p className="text-xs text-muted-foreground">
                        تعمل داخل المحل باستقلالية تامة عن الإنترنت.
                      </p>
                    </div>
                  </div>
                  <StatusBadge
                    status={subscription.lanEnabled ? 'active' : 'inactive'}
                    label={subscription.lanEnabled ? 'مفعّلة' : 'معطّلة'}
                  />
                </div>

                <dl className="mt-5 divide-y divide-border text-sm">
                  <div className="flex items-center justify-between py-2.5">
                    <dt className="text-muted-foreground">الحد الأقصى لأجهزة LAN</dt>
                    <dd className="font-semibold text-foreground tabular-nums">
                      {subscription.maxLanDevices} أجهزة
                    </dd>
                  </div>
                  <div className="flex items-center justify-between py-2.5">
                    <dt className="text-muted-foreground">نطاق الاحتساب</dt>
                    <dd className="text-foreground">الأجهزة الإضافية (دون localhost)</dd>
                  </div>
                </dl>
              </div>

              <div className="p-6">
                <div className="flex items-start justify-between gap-3">
                  <div className="flex items-center gap-2.5">
                    <Globe className="h-4 w-4 text-primary" />
                    <div>
                      <h2 className="text-base font-semibold text-foreground">
                        خدمة الربط الخارجي (WAN)
                      </h2>
                      <p className="text-xs text-muted-foreground">
                        التحقق السحابي والمزامنة وتاريخ الصلاحية.
                      </p>
                    </div>
                  </div>
                  <StatusBadge status={wanBadge.status} label={wanBadge.label} />
                </div>

                <dl className="mt-5 divide-y divide-border text-sm">
                  <div className="flex items-center justify-between py-2.5">
                    <dt className="text-muted-foreground">مدة الفحص الدوري</dt>
                    <dd className="font-semibold text-foreground tabular-nums">
                      {subscription.checkIntervalMinutes} دقيقة
                    </dd>
                  </div>
                  <div className="flex items-center justify-between py-2.5">
                    <dt className="text-muted-foreground">تاريخ انتهاء WAN</dt>
                    <dd className="font-semibold text-foreground">
                      {formatDate(
                        subscription.expiresAt,
                        subscription.wanEnabled ? 'غير محدد' : 'غير مطلوب (LAN فقط)'
                      )}
                    </dd>
                  </div>
                </dl>
              </div>
            </div>
          </section>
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
