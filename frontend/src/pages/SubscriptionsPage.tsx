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
import type {
  Subscription,
  SubscriptionClientOption,
  SubscriptionFormValues,
  SubscriptionStatus,
} from '@/types/subscription';

export interface SubscriptionsPageProps {
  initialSubscriptions?: Subscription[];
  clients?: SubscriptionClientOption[];
  isLoading?: boolean;
  onSaveSubscription?: (
    values: SubscriptionFormValues,
    editingSubscription?: Subscription | null
  ) => Promise<void>;
}

const EMPTY_SUBSCRIPTIONS: Subscription[] = [];
const EMPTY_CLIENTS: SubscriptionClientOption[] = [];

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

function formatDate(value: string): string {
  const parsed = new Date(value);
  if (Number.isNaN(parsed.getTime())) return value;
  return parsed.toLocaleDateString('ar-LY', {
    year: 'numeric',
    month: 'short',
    day: 'numeric',
  });
}

export function SubscriptionsPage({
  initialSubscriptions = EMPTY_SUBSCRIPTIONS,
  clients = EMPTY_CLIENTS,
  isLoading = false,
  onSaveSubscription,
}: SubscriptionsPageProps) {
  const { toast } = useToast();

  const [searchQuery, setSearchQuery] = React.useState('');
  const [statusFilter, setStatusFilter] = React.useState<'all' | SubscriptionStatus>('all');
  const [isSubmitting, setIsSubmitting] = React.useState(false);

  const [formDialogOpen, setFormDialogOpen] = React.useState(false);
  const [editingSubscription, setEditingSubscription] = React.useState<Subscription | null>(null);

  const [detailsOpen, setDetailsOpen] = React.useState(false);
  const [selectedSubscription, setSelectedSubscription] = React.useState<Subscription | null>(null);

  const clientOptions = React.useMemo<SubscriptionClientOption[]>(() => {
    const subscribedClientIds = new Set(initialSubscriptions.map((sub) => sub.clientId));
    return clients.map((client) => ({
      ...client,
      hasSubscription: client.hasSubscription ?? subscribedClientIds.has(client.id),
    }));
  }, [clients, initialSubscriptions]);

  const filteredSubscriptions = React.useMemo(() => {
    const query = searchQuery.trim().toLowerCase();

    return initialSubscriptions.filter((sub) => {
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
  }, [initialSubscriptions, searchQuery, statusFilter]);

  const handleSelectNav = (id: string) => {
    const target = routeByNavId[id];
    if (target && typeof window !== 'undefined' && window.location.pathname !== target) {
      window.location.assign(target);
    }
  };

  const handleOpenAdd = () => {
    setEditingSubscription(null);
    setFormDialogOpen(true);
  };

  const handleOpenEdit = (subscription: Subscription) => {
    setEditingSubscription(subscription);
    setFormDialogOpen(true);
  };

  const handleOpenDetails = (subscription: Subscription) => {
    setSelectedSubscription(subscription);
    setDetailsOpen(true);
  };

  const handleFormSubmit = async (values: SubscriptionFormValues) => {
    if (!onSaveSubscription) {
      toast({
        title: 'واجهة جاهزة للربط',
        description: 'هذه المرحلة مخصصة للواجهة فقط؛ سيتم الحفظ الفعلي عند ربط واجهة برمجة التطبيقات.',
      });
      return;
    }

    setIsSubmitting(true);
    try {
      await onSaveSubscription(values, editingSubscription);
      setFormDialogOpen(false);
      setEditingSubscription(null);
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
            onClick={() => handleOpenDetails(row)}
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
                  : 'ستظهر الاشتراكات هنا عند ربط الواجهة بواجهة برمجة التطبيقات.'
              }
            />
          </div>
        </ContentCard>
      </div>

      <SubscriptionFormDialog
        open={formDialogOpen}
        onOpenChange={(open) => {
          setFormDialogOpen(open);
          if (!open) setEditingSubscription(null);
        }}
        subscription={editingSubscription}
        clients={clientOptions}
        isSubmitting={isSubmitting}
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
