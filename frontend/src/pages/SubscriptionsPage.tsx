import * as React from 'react';
import {
  CreditCard,
  Eye,
  Layers,
  Palette,
  Pencil,
  Plus,
  Search,
  Users,
} from 'lucide-react';
import { ContentCard } from '@/components/cards';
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
import { AppLayout, PageHeader, type NavItem } from '@/components/layout';
import {
  SubscriptionDetailsDrawer,
  SubscriptionFormDialog,
} from '@/components/subscriptions';
import { Button } from '@/components/ui/button';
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

const navItems: NavItem[] = [
  {
    id: 'clients',
    label: 'العملاء',
    section: 'الإدارة',
    icon: <Users className="h-4 w-4" />,
  },
  {
    id: 'subscriptions',
    label: 'الاشتراكات',
    section: 'الإدارة',
    icon: <CreditCard className="h-4 w-4" />,
  },
  {
    id: 'components',
    label: 'معرض المكونات',
    section: 'النظام',
    icon: <Layers className="h-4 w-4" />,
  },
  {
    id: 'themes',
    label: 'الثيمات والألوان',
    section: 'النظام',
    icon: <Palette className="h-4 w-4" />,
  },
];

const routeByNavId: Record<string, string> = {
  clients: '/clients',
  subscriptions: '/subscriptions',
  components: '/components',
  themes: '/themes',
};

const subscriptionStatusConfig: Record<
  SubscriptionStatus,
  { status: StatusType; label: string }
> = {
  active: { status: 'active', label: 'نشط' },
  expired: { status: 'warning', label: 'منتهي' },
  suspended: { status: 'error', label: 'موقوف' },
};

function formatDate(value?: string | null): string {
  if (!value) return '—';
  const parsed = new Date(value);
  if (Number.isNaN(parsed.getTime())) return value;
  return parsed.toLocaleDateString('ar-LY', {
    year: 'numeric',
    month: 'short',
    day: 'numeric',
  });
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
  const [subscriptions, setSubscriptions] = React.useState<Subscription[]>([]);
  const [isLoading, setIsLoading] = React.useState(true);
  const [searchQuery, setSearchQuery] = React.useState('');
  const [statusFilter, setStatusFilter] = React.useState<'all' | SubscriptionStatus>('all');
  const [isSubmitting, setIsSubmitting] = React.useState(false);

  const [formDialogOpen, setFormDialogOpen] = React.useState(false);
  const [editingSubscription, setEditingSubscription] = React.useState<Subscription | null>(null);
  const [serverErrors, setServerErrors] = React.useState<Record<string, string> | undefined>();
  const [apiError, setApiError] = React.useState<string | null>(null);

  const [detailsOpen, setDetailsOpen] = React.useState(false);
  const [selectedSubscription, setSelectedSubscription] = React.useState<Subscription | null>(null);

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

  const handleSelectNav = (id: string) => {
    const target = routeByNavId[id];
    if (target && typeof window !== 'undefined' && window.location.pathname !== target) {
      window.location.assign(target);
    }
  };

  const resetFormErrors = () => {
    setServerErrors(undefined);
    setApiError(null);
  };

  const handleOpenAdd = () => {
    setEditingSubscription(null);
    resetFormErrors();
    setFormDialogOpen(true);
  };

  const handleOpenEdit = (subscription: Subscription) => {
    setEditingSubscription(subscription);
    resetFormErrors();
    setFormDialogOpen(true);
  };

  const handleOpenDetails = async (subscription: Subscription) => {
    setSelectedSubscription(subscription);
    setDetailsOpen(true);

    try {
      const freshSub = await subscriptionsApi.getByClientId(subscription.clientId);
      const matchingClient = clients.find((c) => c.id === subscription.clientId);
      setSelectedSubscription(enrichWithClient(freshSub, matchingClient));
    } catch (error) {
      const message =
        error instanceof ApiError ? error.message : 'تعذر تحديث تفاصيل الاشتراك من الخادم.';
      toast({
        variant: 'destructive',
        title: 'تعذر جلب تفاصيل الاشتراك',
        description: message,
      });
    }
  };

  const handleFormSubmit = async (values: SubscriptionFormValues) => {
    setIsSubmitting(true);
    resetFormErrors();

    try {
      if (editingSubscription) {
        const updated = await subscriptionsApi.update(editingSubscription.clientId, values);
        const matchingClient = clients.find((c) => c.id === editingSubscription.clientId);
        if (selectedSubscription?.id === editingSubscription.id) {
          setSelectedSubscription(enrichWithClient(updated, matchingClient));
        }
      } else {
        const clientId = Number(values.clientId);
        await subscriptionsApi.create(clientId, values);
      }

      await fetchSubscriptionsData();

      toast({
        title: editingSubscription ? 'تم تحديث الاشتراك' : 'تم إنشاء الاشتراك',
        description: editingSubscription
          ? `تم حفظ تعديلات الاشتراك للدومين "${values.domain}".`
          : `تم تسجيل الاشتراك للدومين "${values.domain}" في قاعدة البيانات.`,
      });

      setFormDialogOpen(false);
      setEditingSubscription(null);
    } catch (error) {
      if (error instanceof ApiError) {
        setServerErrors(error.fieldErrors);
        setApiError(error.message);
        toast({
          variant: 'destructive',
          title: 'فشل حفظ الاشتراك',
          description: error.message,
        });
      } else {
        const fallback = 'حدث خطأ غير متوقع أثناء حفظ بيانات الاشتراك.';
        setApiError(fallback);
        toast({
          variant: 'destructive',
          title: 'فشل حفظ الاشتراك',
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
      cell: (row) => (
        <span className="font-semibold text-foreground">
          {row.clientName || `عميل #${row.clientId}`}
        </span>
      ),
    },
    {
      key: 'domain',
      header: 'الدومين',
      cell: (row) => (
        <span dir="ltr" className="inline-block text-muted-foreground">
          {row.domain}
        </span>
      ),
    },
    {
      key: 'status',
      header: 'حالة الاشتراك',
      cell: (row) => {
        const badge = subscriptionStatusConfig[row.status];
        return <StatusBadge status={badge.status} label={badge.label} />;
      },
    },
    {
      key: 'lan',
      header: 'خدمة LAN',
      cell: (row) => (
        <div className="flex items-center gap-2">
          <StatusBadge
            status={row.lanEnabled ? 'active' : 'inactive'}
            label={row.lanEnabled ? 'مفعّلة' : 'معطّلة'}
          />
          <span className="text-xs text-muted-foreground">({row.maxLanDevices})</span>
        </div>
      ),
    },
    {
      key: 'wan',
      header: 'خدمة WAN',
      cell: (row) => (
        <StatusBadge
          status={row.wanEnabled ? 'active' : 'inactive'}
          label={row.wanEnabled ? 'مفعّلة' : 'معطّلة'}
        />
      ),
    },
    {
      key: 'expiresAt',
      header: 'تاريخ الانتهاء',
      cell: (row) => <span className="text-muted-foreground">{formatDate(row.expiresAt)}</span>,
    },
    {
      key: 'actions',
      header: 'الإجراءات',
      align: 'end',
      cell: (row) => (
        <div className="flex items-center justify-end gap-1">
          <IconButton
            label={`عرض تفاصيل اشتراك ${row.clientName || row.domain}`}
            tooltip="عرض التفاصيل"
            variant="ghost"
            size="sm"
            onClick={() => void handleOpenDetails(row)}
          >
            <Eye className="h-4 w-4" />
          </IconButton>
          <IconButton
            label={`تعديل اشتراك ${row.clientName || row.domain}`}
            tooltip="تعديل"
            variant="ghost"
            size="sm"
            onClick={() => handleOpenEdit(row)}
          >
            <Pencil className="h-4 w-4" />
          </IconButton>
        </div>
      ),
    },
  ];

  const hasFilters = Boolean(searchQuery.trim()) || statusFilter !== 'all';

  return (
    <AppLayout
      navItems={navItems}
      activeNavId="subscriptions"
      onSelectNav={handleSelectNav}
      brandTitle="إدارة الاشتراكات السحابية"
    >
      <div className="space-y-6">
        <PageHeader
          title="الاشتراكات"
          description="إدارة اشتراكات العملاء وإعدادات خدمتي LAN وWAN لكل اشتراك بشكل مستقل."
          actions={
            <Button onClick={handleOpenAdd}>
              <Plus className="h-4 w-4" />
              <span>إضافة اشتراك</span>
            </Button>
          }
        />

        <ContentCard
          title="قائمة الاشتراكات"
          description="ابحث باسم العميل أو الدومين أو كود التفعيل، أو صفّ حسب حالة الاشتراك."
        >
          <div className="space-y-4">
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
              isLoading={isLoading}
              emptyTitle={hasFilters ? 'لا توجد نتائج مطابقة' : 'لا توجد اشتراكات مسجلة حالياً'}
              emptyDescription={
                hasFilters
                  ? 'جرّب تغيير عبارة البحث أو إزالة فلتر الحالة.'
                  : 'اضغط على "إضافة اشتراك" لإنشاء اشتراك لعميل مسجل.'
              }
            />
          </div>
        </ContentCard>
      </div>

      <SubscriptionFormDialog
        open={formDialogOpen}
        onOpenChange={(open) => {
          setFormDialogOpen(open);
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
        onSubmit={handleFormSubmit}
      />

      <SubscriptionDetailsDrawer
        open={detailsOpen}
        onOpenChange={setDetailsOpen}
        subscription={selectedSubscription}
        onEdit={handleOpenEdit}
      />
    </AppLayout>
  );
}
