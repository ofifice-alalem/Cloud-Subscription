import * as React from 'react';
import {
  ExternalLink,
  Eye,
  MoreHorizontal,
  Pencil,
  Plus,
  Search,
} from 'lucide-react';
import {
  DataTable,
  StatusBadge,
  type DataTableColumn,
  type StatusType,
} from '@/components/data-display';
import {
  Input,
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/forms';
import { AppLayout } from '@/components/layout';
import { SubscriptionFormDialog } from '@/components/subscriptions';
import { Alert, AlertDescription, AlertTitle } from '@/components/ui/alert';
import { Button } from '@/components/ui/button';
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu';
import { IconButton } from '@/components/ui/icon-button';
import { useToast } from '@/hooks/use-toast';
import { ApiError } from '@/lib/api';
import { clientsApi } from '@/services/clients.api';
import { subscriptionsApi } from '@/services/subscriptions.api';
import type { Client } from '@/types/client';
import type {
  Subscription,
  SubscriptionClientOption,
  SubscriptionFormValues,
  SubscriptionStatus,
} from '@/types/subscription';
import { APP_NAV_ITEMS, navigateByNavId } from '@/config/navigation';

const subscriptionStatusConfig: Record<
  SubscriptionStatus,
  { status: StatusType; label: string }
> = {
  active: { status: 'active', label: 'نشط' },
  expired: { status: 'warning', label: 'منتهي' },
  suspended: { status: 'error', label: 'موقوف' },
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

function toExternalDomainUrl(domain: string): string {
  const trimmed = domain.trim();
  if (/^https?:\/\//i.test(trimmed)) return trimmed;
  return `https://${trimmed}`;
}

function enrichWithClient(subscription: Subscription, client?: Client): Subscription {
  if (!client) return subscription;
  return {
    ...subscription,
    clientName: client.name,
    clientStatus: client.status,
  };
}

export function SubscriptionsPage() {
  const { toast } = useToast();

  const [clients, setClients] = React.useState<Client[]>([]);
  const [highlightedSubscriptionId, setHighlightedSubscriptionId] = React.useState<number | null>(
    null
  );
  const [activationNotice, setActivationNotice] = React.useState<{
    title: string;
    description: string;
  } | null>(null);
  const highlightTimerRef = React.useRef<number | null>(null);

  React.useEffect(() => {
    return () => {
      if (highlightTimerRef.current !== null) {
        window.clearTimeout(highlightTimerRef.current);
      }
    };
  }, []);
  const [subscriptions, setSubscriptions] = React.useState<Subscription[]>([]);
  const [isLoading, setIsLoading] = React.useState(true);
  const [searchQuery, setSearchQuery] = React.useState('');
  const [statusFilter, setStatusFilter] = React.useState<'all' | SubscriptionStatus>('all');
  const [isSubmitting, setIsSubmitting] = React.useState(false);

  const [editDialogOpen, setEditDialogOpen] = React.useState(false);
  const [editingSubscription, setEditingSubscription] = React.useState<Subscription | null>(null);
  const [serverErrors, setServerErrors] = React.useState<Record<string, string> | undefined>();
  const [apiError, setApiError] = React.useState<string | null>(null);

  const fetchSubscriptionsData = React.useCallback(async () => {
    setIsLoading(true);
    try {
      const loadedClients = await clientsApi.list();
      setClients(loadedClients);

      const loadedSubs = await Promise.all(
        loadedClients.map(async (client) => {
          const sub = await subscriptionsApi.findByClientId(client.id);
          return sub ? enrichWithClient(sub, client) : null;
        })
      );

      setSubscriptions(loadedSubs.filter((item): item is Subscription => item !== null));
    } catch (error) {
      const message =
        error instanceof ApiError ? error.message : 'تعذر تحميل بيانات الاشتراكات من الخادم.';
      toast({
        variant: 'destructive',
        title: 'تعذر تحميل الاشتراكات',
        description: message,
      });
    } finally {
      setIsLoading(false);
    }
  }, [toast]);

  React.useEffect(() => {
    void fetchSubscriptionsData();
  }, [fetchSubscriptionsData]);

  const clientOptions = React.useMemo<SubscriptionClientOption[]>(() => {
    const subscribedClientIds = new Set(subscriptions.map((sub) => sub.clientId));
    return clients.map((client) => ({
      id: client.id,
      name: client.name,
      hasSubscription: subscribedClientIds.has(client.id),
    }));
  }, [clients, subscriptions]);

  const filteredSubscriptions = React.useMemo(() => {
    const query = searchQuery.trim().toLowerCase();

    return subscriptions.filter((sub) => {
      const matchesStatus = statusFilter === 'all' || sub.status === statusFilter;
      if (!matchesStatus) return false;

      if (!query) return true;

      return (
        sub.domain.toLowerCase().includes(query) ||
        sub.activationCode.toLowerCase().includes(query) ||
        (sub.clientName ?? '').toLowerCase().includes(query) ||
        (sub.deviceId ?? '').toLowerCase().includes(query)
      );
    });
  }, [subscriptions, searchQuery, statusFilter]);

  const resetFormErrors = () => {
    setServerErrors(undefined);
    setApiError(null);
  };

  const handleOpenEdit = (subscription: Subscription) => {
    setEditingSubscription(subscription);
    resetFormErrors();
    setEditDialogOpen(true);
  };

  const handleEditSubmit = async (values: SubscriptionFormValues) => {
    if (!editingSubscription) return;
    setIsSubmitting(true);
    resetFormErrors();

    const previousStatus = editingSubscription.status;
    const previousExpiresAt = editingSubscription.expiresAt;

    try {
      const updated = await subscriptionsApi.update(editingSubscription.clientId, values);
      await fetchSubscriptionsData();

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
        setHighlightedSubscriptionId(updated.id);
        setActivationNotice({ title, description });
        if (highlightTimerRef.current !== null) {
          window.clearTimeout(highlightTimerRef.current);
        }
        highlightTimerRef.current = window.setTimeout(() => {
          setHighlightedSubscriptionId(null);
          setActivationNotice(null);
        }, 5000);
      } else {
        toast({
          variant: 'success',
          title: 'تم تحديث الاشتراك',
          description: `تم حفظ تعديلات الاشتراك للدومين "${values.domain}".`,
        });
      }

      setEditDialogOpen(false);
      setEditingSubscription(null);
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
        const fallback = 'حدث خطأ غير متوقع أثناء تحديث بيانات الاشتراك.';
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

  const columns: DataTableColumn<Subscription>[] = [
    {
      key: 'client',
      header: 'العميل',
      className: 'whitespace-nowrap',
      cell: (row) => (
        <div className="flex items-center gap-1.5">
          <a
            href={`/subscriptions/${row.clientId}`}
            className="font-semibold text-foreground transition-colors hover:text-primary"
          >
            {row.clientName || `عميل #${row.clientId}`}
          </a>
          {row.clientStatus === 'suspended' && (
            <span className="text-xs text-destructive">· موقوف</span>
          )}
        </div>
      ),
    },
    {
      key: 'domain',
      header: 'الدومين',
      className: 'whitespace-nowrap',
      cell: (row) => (
        <a
          href={toExternalDomainUrl(row.domain)}
          target="_blank"
          rel="noopener noreferrer"
          dir="ltr"
          className="inline-flex items-center gap-1.5 text-sm text-muted-foreground transition-colors hover:text-primary hover:underline"
        >
          <span>{row.domain}</span>
          <ExternalLink className="h-3.5 w-3.5 shrink-0 opacity-60" />
        </a>
      ),
    },
    {
      key: 'status',
      header: 'حالة الاشتراك',
      className: 'whitespace-nowrap',
      cell: (row) => {
        const badge = subscriptionStatusConfig[row.status];
        const cmd = row.lastCommand;
        return (
          <div className="flex flex-col items-start gap-1">
            <StatusBadge status={badge.status} label={badge.label} />
            {cmd && (cmd.status === 'pending' || cmd.status === 'delivered') ? (
              <a
                href={`/remote-commands/${cmd.id}`}
                className="text-[11px] font-medium text-warning hover:underline"
              >
                بانتظار تطبيق الجهاز (#{cmd.id})
              </a>
            ) : cmd?.status === 'failed' ? (
              <a
                href={`/remote-commands/${cmd.id}`}
                className="text-[11px] font-medium text-destructive hover:underline"
              >
                فشل التطبيق على الجهاز (#{cmd.id})
              </a>
            ) : cmd?.status === 'executed' ? (
              <span className="text-[11px] text-muted-foreground">متزامن مع الجهاز</span>
            ) : null}
          </div>
        );
      },
    },
    {
      key: 'lan',
      header: 'LAN',
      className: 'whitespace-nowrap',
      cell: (row) => (
        <div className="inline-flex items-center gap-2 text-sm">
          <span
            aria-hidden="true"
            className={`h-1.5 w-1.5 shrink-0 ${
              row.lanEnabled ? 'bg-success' : 'bg-muted-foreground/50'
            }`}
          />
          <span className={row.lanEnabled ? 'text-foreground tabular-nums' : 'text-muted-foreground'}>
            {row.lanEnabled ? `${row.maxLanDevices} أجهزة` : 'معطّلة'}
          </span>
        </div>
      ),
    },
    {
      key: 'wan',
      header: 'WAN',
      className: 'whitespace-nowrap',
      cell: (row) => {
        const intervalLabel =
          row.checkIntervalMinutes >= 60 && row.checkIntervalMinutes % 60 === 0
            ? `${row.checkIntervalMinutes / 60} س`
            : `${row.checkIntervalMinutes} د`;
        return (
          <div className="inline-flex items-center gap-2 text-sm">
            <span
              aria-hidden="true"
              className={`h-1.5 w-1.5 shrink-0 ${
                row.wanEnabled ? 'bg-success' : 'bg-muted-foreground/50'
              }`}
            />
            <span className={row.wanEnabled ? 'text-foreground tabular-nums' : 'text-muted-foreground'}>
              {row.wanEnabled ? `كل ${intervalLabel}` : 'معطّلة'}
            </span>
          </div>
        );
      },
    },
    {
      key: 'expiresAt',
      header: 'انتهاء WAN',
      className: 'whitespace-nowrap',
      cell: (row) => (
        <span className="text-sm text-muted-foreground tabular-nums">
          {row.wanEnabled ? formatDate(row.expiresAt) : '—'}
        </span>
      ),
    },
    {
      key: 'lastVerifiedAt',
      header: 'آخر اتصال',
      className: 'whitespace-nowrap',
      cell: (row) => (
        <span className="text-sm text-muted-foreground tabular-nums">
          {formatDateTime(row.lastVerifiedAt, 'لم يتصل بعد')}
        </span>
      ),
    },
    {
      key: 'actions',
      header: 'الإجراءات',
      align: 'end',
      className: 'whitespace-nowrap',
      cell: (row) => (
        <div className="flex justify-end">
          <DropdownMenu>
            <DropdownMenuTrigger asChild>
              <IconButton
                label={`إجراءات اشتراك ${row.clientName || row.domain}`}
                variant="outline"
                size="sm"
                className="border-border hover:border-primary hover:text-primary"
              >
                <MoreHorizontal className="h-4 w-4" strokeWidth={1.6} />
              </IconButton>
            </DropdownMenuTrigger>
            <DropdownMenuContent align="end">
              <DropdownMenuItem
                onClick={() => window.location.assign(`/subscriptions/${row.clientId}`)}
              >
                <Eye className="h-4 w-4" />
                <span>عرض التفاصيل</span>
              </DropdownMenuItem>
              <DropdownMenuItem onClick={() => handleOpenEdit(row)}>
                <Pencil className="h-4 w-4" />
                <span>تعديل الاشتراك</span>
              </DropdownMenuItem>
            </DropdownMenuContent>
          </DropdownMenu>
        </div>
      ),
    },
  ];

  const hasFilters = Boolean(searchQuery.trim()) || statusFilter !== 'all';
  const activeCount = React.useMemo(
    () => subscriptions.filter((s) => s.status === 'active').length,
    [subscriptions]
  );
  const expiredCount = React.useMemo(
    () => subscriptions.filter((s) => s.status === 'expired').length,
    [subscriptions]
  );
  const suspendedCount = React.useMemo(
    () => subscriptions.filter((s) => s.status === 'suspended').length,
    [subscriptions]
  );

  return (
    <AppLayout
      navItems={APP_NAV_ITEMS}
      activeNavId="subscriptions"
      onSelectNav={navigateByNavId}
      brandTitle="إدارة الاشتراكات السحابية"
    >
      <div className="space-y-8">
        {/* Hero Header — MIRAGE flat editorial layout matching /clients */}
        <section className="space-y-8 pt-2">
          <div className="flex flex-col gap-5 sm:flex-row sm:items-end sm:justify-between">
            <div className="space-y-3">
              <p
                dir="ltr"
                className="inline-block font-mono text-[10px] font-medium uppercase tracking-[0.22em] text-muted-foreground"
              >
                SUBSCRIPTIONS LEDGER
              </p>
              <h1 className="text-[clamp(2rem,3.6vw,2.75rem)] font-semibold leading-[1.08] tracking-[-0.02em] text-foreground">
                الاشتراكات
              </h1>
              <p className="max-w-xl text-sm leading-relaxed text-muted-foreground">
                إدارة اشتراكات العملاء وإعدادات خدمتي LAN وWAN لكل اشتراك بشكل مستقل.
              </p>
            </div>

            <Button asChild size="lg" className="h-12 shrink-0 px-8 text-sm font-semibold tracking-[0.02em]">
              <a href="/subscriptions/new">
                <Plus className="h-4 w-4" strokeWidth={2.25} />
                <span>إضافة اشتراك</span>
              </a>
            </Button>
          </div>

          {/* Evenly Distributed 4-Column Hairline KPI Strip */}
          <dl className="grid grid-cols-2 border-y border-border sm:grid-cols-4 sm:divide-x sm:divide-x-reverse sm:divide-border">
            <div className="border-b border-border py-5 pe-4 sm:border-b-0 sm:px-6 sm:first:ps-0 sm:last:pe-0">
              <dt className="font-mono text-[10px] font-medium uppercase tracking-[0.16em] text-muted-foreground">
                إجمالي الاشتراكات
              </dt>
              <dd className="font-numeral mt-2 text-3xl leading-none tabular-nums text-foreground">
                {String(subscriptions.length).padStart(2, '0')}
              </dd>
            </div>
            <div className="border-b border-border py-5 ps-4 sm:border-b-0 sm:px-6">
              <dt className="font-mono text-[10px] font-medium uppercase tracking-[0.16em] text-muted-foreground">
                النشطة
              </dt>
              <dd className="font-numeral mt-2 text-3xl leading-none tabular-nums text-info">
                {String(activeCount).padStart(2, '0')}
              </dd>
            </div>
            <div className="py-5 pe-4 sm:px-6">
              <dt className="font-mono text-[10px] font-medium uppercase tracking-[0.16em] text-muted-foreground">
                المنتهية
              </dt>
              <dd className="font-numeral mt-2 text-3xl leading-none tabular-nums text-warning">
                {String(expiredCount).padStart(2, '0')}
              </dd>
            </div>
            <div className="py-5 ps-4 sm:px-6 sm:last:pe-0">
              <dt className="font-mono text-[10px] font-medium uppercase tracking-[0.16em] text-muted-foreground">
                الموقوفة
              </dt>
              <dd className="font-numeral mt-2 text-3xl leading-none tabular-nums text-destructive">
                {String(suspendedCount).padStart(2, '0')}
              </dd>
            </div>
          </dl>
        </section>

        {/* Open Filter Bar + Flat Hairline Table */}
        <section className="space-y-5">
          {activationNotice ? (
            <Alert variant="success">
              <AlertTitle className="flex items-center gap-2">
                <span>{activationNotice.title}</span>
                <StatusBadge status="active" label="نشط" />
              </AlertTitle>
              <AlertDescription>{activationNotice.description}</AlertDescription>
            </Alert>
          ) : null}

          <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
            <div className="relative flex-1 sm:max-w-sm">
              <Search
                aria-hidden="true"
                className="pointer-events-none absolute start-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground"
              />
              <Input
                type="search"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="بحث بالدومين أو كود التفعيل أو العميل..."
                aria-label="بحث عن اشتراك"
                className="ps-9"
              />
            </div>

            <div className="w-full sm:w-44">
              <Select
                value={statusFilter}
                onValueChange={(value) => setStatusFilter(value as 'all' | SubscriptionStatus)}
              >
                <SelectTrigger aria-label="تصفية حسب حالة الاشتراك">
                  <SelectValue placeholder="جميع الحالات" />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="all">جميع الحالات</SelectItem>
                  <SelectItem value="active">نشط</SelectItem>
                  <SelectItem value="expired">منتهي</SelectItem>
                  <SelectItem value="suspended">موقوف</SelectItem>
                </SelectContent>
              </Select>
            </div>
          </div>

          <DataTable
            columns={columns}
            data={filteredSubscriptions}
            rowKey={(row) => String(row.id)}
            rowClassName={(row) =>
              row.id === highlightedSubscriptionId
                ? 'bg-success-subtle/30 ring-1 ring-inset ring-success/40'
                : undefined
            }
            isLoading={isLoading}
            emptyTitle={hasFilters ? 'لا توجد نتائج مطابقة' : 'لا توجد اشتراكات مسجلة حالياً'}
            emptyDescription={
              hasFilters
                ? 'جرّب تغيير عبارة البحث أو إزالة فلتر الحالة.'
                : 'اضغط على "إضافة اشتراك" لإنشاء اشتراك لعميل مسجل.'
            }
          />
        </section>
      </div>

      <SubscriptionFormDialog
        open={editDialogOpen}
        onOpenChange={(open) => {
          setEditDialogOpen(open);
          if (!open) {
            setEditingSubscription(null);
            resetFormErrors();
          }
        }}
        subscription={editingSubscription}
        clients={clientOptions}
        isSubmitting={isSubmitting}
        serverErrors={serverErrors}
        apiError={apiError}
        onSubmit={handleEditSubmit}
      />
    </AppLayout>
  );
}
