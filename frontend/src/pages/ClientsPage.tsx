import * as React from 'react';
import { Eye, Pencil, Plus, Search } from 'lucide-react';
import {
  ClientDetailsDrawer,
  ClientFormDialog,
} from '@/components/clients';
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
import { Button } from '@/components/ui/button';
import { IconButton } from '@/components/ui/icon-button';
import { useToast } from '@/hooks/use-toast';
import { ApiError } from '@/lib/api';
import { clientsApi } from '@/services/clients.api';
import { subscriptionsApi } from '@/services/subscriptions.api';
import type { Client, ClientFormValues, ClientStatus } from '@/types/client';
import { APP_NAV_ITEMS, navigateByNavId } from '@/config/navigation';

const clientStatusConfig: Record<ClientStatus, { status: StatusType; label: string }> = {
  active: { status: 'active', label: 'نشط' },
  suspended: { status: 'error', label: 'موقوف' },
};

export function ClientsPage() {
  const { toast } = useToast();

  const [clients, setClients] = React.useState<Client[]>([]);
  const [isLoading, setIsLoading] = React.useState(true);
  const [searchQuery, setSearchQuery] = React.useState('');
  const [statusFilter, setStatusFilter] = React.useState<'all' | ClientStatus>('all');
  const [isSubmitting, setIsSubmitting] = React.useState(false);

  const [formDialogOpen, setFormDialogOpen] = React.useState(false);
  const [editingClient, setEditingClient] = React.useState<Client | null>(null);
  const [serverErrors, setServerErrors] = React.useState<Record<string, string> | undefined>();
  const [apiError, setApiError] = React.useState<string | null>(null);

  const [detailsOpen, setDetailsOpen] = React.useState(false);
  const [selectedClient, setSelectedClient] = React.useState<Client | null>(null);
  const detailsReqIdRef = React.useRef(0);

  const fetchClients = React.useCallback(async () => {
    setIsLoading(true);
    try {
      const data = await clientsApi.list();
      setClients(data);
    } catch (error) {
      const message =
        error instanceof ApiError ? error.message : 'تعذر تحميل قائمة العملاء من الخادم.';
      toast({
        variant: 'destructive',
        title: 'تعذر تحميل العملاء',
        description: message,
      });
    } finally {
      setIsLoading(false);
    }
  }, [toast]);

  React.useEffect(() => {
    void fetchClients();
  }, [fetchClients]);

  const filteredClients = React.useMemo(() => {
    const query = searchQuery.trim().toLowerCase();

    return clients.filter((client) => {
      const matchesStatus = statusFilter === 'all' || client.status === statusFilter;
      if (!matchesStatus) return false;

      if (!query) return true;

      return (
        client.name.toLowerCase().includes(query) ||
        (client.phone ?? '').toLowerCase().includes(query) ||
        (client.email ?? '').toLowerCase().includes(query)
      );
    });
  }, [clients, searchQuery, statusFilter]);

  const resetFormErrors = () => {
    setServerErrors(undefined);
    setApiError(null);
  };

  const handleOpenAdd = () => {
    setEditingClient(null);
    resetFormErrors();
    setFormDialogOpen(true);
  };

  const handleOpenEdit = (client: Client) => {
    setEditingClient(client);
    resetFormErrors();
    setFormDialogOpen(true);
  };

  const handleOpenDetails = async (client: Client) => {
    const reqId = ++detailsReqIdRef.current;
    setSelectedClient(client);
    setDetailsOpen(true);

    try {
      const [freshClient, subscription] = await Promise.all([
        clientsApi.getById(client.id),
        subscriptionsApi.findByClientId(client.id),
      ]);
      if (detailsReqIdRef.current !== reqId) return;
      setSelectedClient({
        ...freshClient,
        subscription: subscription
          ? {
              id: subscription.id,
              status: subscription.status,
              expiresAt: subscription.expiresAt,
              lanEnabled: subscription.lanEnabled,
              maxLanDevices: subscription.maxLanDevices,
              wanEnabled: subscription.wanEnabled,
            }
          : null,
      });
    } catch (error) {
      if (detailsReqIdRef.current !== reqId) return;
      const message =
        error instanceof ApiError ? error.message : 'تعذر تحديث بيانات العميل من الخادم.';
      toast({
        variant: 'destructive',
        title: 'تعذر جلب تفاصيل العميل',
        description: message,
      });
    }
  };

  const handleFormSubmit = async (values: ClientFormValues) => {
    setIsSubmitting(true);
    resetFormErrors();

    try {
      if (editingClient) {
        const updated = await clientsApi.update(editingClient.id, values);
        if (selectedClient?.id === editingClient.id) {
          setSelectedClient(updated);
        }
      } else {
        await clientsApi.create(values);
      }

      await fetchClients();

      toast({
        title: editingClient ? 'تم تحديث العميل' : 'تمت إضافة العميل',
        description: editingClient
          ? `تم حفظ التعديلات الخاصة بالعميل "${values.name}".`
          : `تم تسجيل العميل "${values.name}" في قاعدة البيانات.`,
      });

      setFormDialogOpen(false);
      setEditingClient(null);
    } catch (error) {
      if (error instanceof ApiError) {
        setServerErrors(error.fieldErrors);
        setApiError(error.message);
        toast({
          variant: 'destructive',
          title: 'فشل حفظ البيانات',
          description: error.message,
        });
      } else {
        const fallback = 'حدث خطأ غير متوقع أثناء حفظ بيانات العميل.';
        setApiError(fallback);
        toast({
          variant: 'destructive',
          title: 'فشل حفظ البيانات',
          description: fallback,
        });
      }
    } finally {
      setIsSubmitting(false);
    }
  };

  const columns: DataTableColumn<Client>[] = [
    {
      key: 'name',
      header: 'اسم العميل',
      cell: (row) => <span className="font-semibold text-foreground">{row.name}</span>,
    },
    {
      key: 'phone',
      header: 'رقم الهاتف',
      cell: (row) => (
        <span dir="ltr" className="inline-block text-muted-foreground">
          {row.phone || '—'}
        </span>
      ),
    },
    {
      key: 'email',
      header: 'البريد الإلكتروني',
      cell: (row) => (
        <span dir="ltr" className="inline-block text-muted-foreground">
          {row.email || '—'}
        </span>
      ),
    },
    {
      key: 'status',
      header: 'الحالة',
      cell: (row) => {
        const badge = clientStatusConfig[row.status];
        return <StatusBadge status={badge.status} label={badge.label} />;
      },
    },
    {
      key: 'actions',
      header: 'الإجراءات',
      align: 'end',
      cell: (row) => (
        <div className="flex items-center justify-end gap-1.5">
          <IconButton
            label={`عرض تفاصيل ${row.name}`}
            tooltip="عرض التفاصيل"
            variant="outline"
            size="sm"
            className="border-border hover:border-info hover:text-info"
            onClick={() => void handleOpenDetails(row)}
          >
            <Eye className="h-3.5 w-3.5" strokeWidth={1.6} />
          </IconButton>
          <IconButton
            label={`تعديل ${row.name}`}
            tooltip="تعديل"
            variant="outline"
            size="sm"
            className="border-border hover:border-primary hover:text-primary"
            onClick={() => handleOpenEdit(row)}
          >
            <Pencil className="h-3.5 w-3.5" strokeWidth={1.6} />
          </IconButton>
        </div>
      ),
    },
  ];

  const hasFilters = Boolean(searchQuery.trim()) || statusFilter !== 'all';
  const activeCount = React.useMemo(
    () => clients.filter((c) => c.status === 'active').length,
    [clients]
  );
  const suspendedCount = React.useMemo(
    () => clients.filter((c) => c.status === 'suspended').length,
    [clients]
  );
  const heroCountLabel = String(clients.length).padStart(2, '0');

  return (
    <AppLayout
      navItems={APP_NAV_ITEMS}
      activeNavId="clients"
      onSelectNav={navigateByNavId}
      brandTitle="إدارة الاشتراكات السحابية"
    >
      <div className="space-y-8">
        {/* Hero Header — title on start (right in RTL), primary CTA on end (left in RTL) */}
        <section className="space-y-8 pt-2">
          <div className="flex flex-col gap-5 sm:flex-row sm:items-end sm:justify-between">
            <div className="space-y-3">
              <p
                dir="ltr"
                className="inline-block font-mono text-[10px] font-medium uppercase tracking-[0.22em] text-muted-foreground"
              >
                CLIENTS DIRECTORY
              </p>
              <h1 className="text-[clamp(2rem,3.6vw,2.75rem)] font-semibold leading-[1.08] tracking-[-0.02em] text-foreground">
                العملاء
              </h1>
              <p className="max-w-xl text-sm leading-relaxed text-muted-foreground">
                إدارة بيانات العملاء وحالاتهم ومتابعة ملفاتهم والاشتراكات المرتبطة بهم.
              </p>
            </div>

            <Button
              onClick={handleOpenAdd}
              size="lg"
              className="h-12 shrink-0 px-8 text-sm font-semibold tracking-[0.02em]"
            >
              <Plus className="h-4 w-4" strokeWidth={2.25} />
              <span>إضافة عميل</span>
            </Button>
          </div>

          {/* Evenly Distributed 4-Column Hairline KPI Strip */}
          <dl className="grid grid-cols-2 border-y border-border sm:grid-cols-4 sm:divide-x sm:divide-x-reverse sm:divide-border">
            <div className="border-b border-border py-5 pe-4 sm:border-b-0 sm:px-6 sm:first:ps-0 sm:last:pe-0">
              <dt className="font-mono text-[10px] font-medium uppercase tracking-[0.16em] text-muted-foreground">
                إجمالي العملاء
              </dt>
              <dd className="font-numeral mt-2 text-3xl leading-none tabular-nums text-foreground">
                {heroCountLabel}
              </dd>
            </div>
            <div className="border-b border-border py-5 ps-4 sm:border-b-0 sm:px-6">
              <dt className="font-mono text-[10px] font-medium uppercase tracking-[0.16em] text-muted-foreground">
                النشطون
              </dt>
              <dd className="font-numeral mt-2 text-3xl leading-none tabular-nums text-info">
                {String(activeCount).padStart(2, '0')}
              </dd>
            </div>
            <div className="py-5 pe-4 sm:px-6">
              <dt className="font-mono text-[10px] font-medium uppercase tracking-[0.16em] text-muted-foreground">
                الموقوفون
              </dt>
              <dd className="font-numeral mt-2 text-3xl leading-none tabular-nums text-destructive">
                {String(suspendedCount).padStart(2, '0')}
              </dd>
            </div>
            <div className="py-5 ps-4 sm:px-6 sm:last:pe-0">
              <dt className="font-mono text-[10px] font-medium uppercase tracking-[0.16em] text-muted-foreground">
                نتائج العرض
              </dt>
              <dd className="font-numeral mt-2 text-3xl leading-none tabular-nums text-foreground">
                {String(filteredClients.length).padStart(2, '0')}
              </dd>
            </div>
          </dl>
        </section>

        {/* Open Filter Bar + Flat Hairline Table */}
        <section className="space-y-5">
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
                placeholder="بحث بالاسم أو الهاتف أو البريد الإلكتروني..."
                aria-label="بحث عن عميل"
                className="bg-transparent ps-9"
              />
            </div>

            <div className="w-full sm:w-44">
              <Select
                value={statusFilter}
                onValueChange={(value) => setStatusFilter(value as 'all' | ClientStatus)}
              >
                <SelectTrigger aria-label="تصفية حسب الحالة" className="bg-transparent">
                  <SelectValue placeholder="جميع الحالات" />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="all">جميع الحالات</SelectItem>
                  <SelectItem value="active">نشط</SelectItem>
                  <SelectItem value="suspended">موقوف</SelectItem>
                </SelectContent>
              </Select>
            </div>
          </div>

          <DataTable
            columns={columns}
            data={filteredClients}
            rowKey={(row) => String(row.id)}
            isLoading={isLoading}
            emptyTitle={hasFilters ? 'لا توجد نتائج مطابقة' : 'لا يوجد عملاء مسجلون حالياً'}
            emptyDescription={
              hasFilters
                ? 'جرّب تغيير عبارة البحث أو إزالة فلتر الحالة.'
                : 'اضغط على "إضافة عميل" لتسجيل أول عميل في قاعدة البيانات.'
            }
          />
        </section>
      </div>

      <ClientFormDialog
        open={formDialogOpen}
        onOpenChange={(open) => {
          setFormDialogOpen(open);
          if (!open) {
            setEditingClient(null);
            resetFormErrors();
          }
        }}
        client={editingClient}
        isSubmitting={isSubmitting}
        serverErrors={serverErrors}
        apiError={apiError}
        onSubmit={handleFormSubmit}
      />

      <ClientDetailsDrawer
        open={detailsOpen}
        onOpenChange={setDetailsOpen}
        client={selectedClient}
        onEdit={handleOpenEdit}
      />
    </AppLayout>
  );
}
