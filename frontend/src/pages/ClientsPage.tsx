import * as React from 'react';
import { Eye, Layers, Palette, Pencil, Plus, Search, Users } from 'lucide-react';
import {
  ClientDetailsDrawer,
  ClientFormDialog,
} from '@/components/clients';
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
import { Button } from '@/components/ui/button';
import { IconButton } from '@/components/ui/icon-button';
import { useToast } from '@/hooks/use-toast';
import { ApiError } from '@/lib/api';
import { clientsApi } from '@/services/clients.api';
import type { Client, ClientFormValues, ClientStatus } from '@/types/client';

const navItems: NavItem[] = [
  {
    id: 'clients',
    label: 'العملاء',
    section: 'الإدارة',
    icon: <Users className="h-4 w-4" />,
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
  components: '/components',
  themes: '/themes',
};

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
    setSelectedClient(client);
    setDetailsOpen(true);

    try {
      const freshClient = await clientsApi.getById(client.id);
      setSelectedClient(freshClient);
    } catch (error) {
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
        <div className="flex items-center justify-end gap-1">
          <IconButton
            label={`عرض تفاصيل ${row.name}`}
            tooltip="عرض التفاصيل"
            variant="ghost"
            size="sm"
            onClick={() => void handleOpenDetails(row)}
          >
            <Eye className="h-4 w-4" />
          </IconButton>
          <IconButton
            label={`تعديل ${row.name}`}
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
      activeNavId="clients"
      onSelectNav={handleSelectNav}
      brandTitle="إدارة الاشتراكات السحابية"
    >
      <div className="space-y-6">
        <PageHeader
          title="العملاء"
          description="إدارة بيانات العملاء وحالاتهم ومتابعة ملفاتهم والاشتراكات المرتبطة بهم."
          actions={
            <Button onClick={handleOpenAdd}>
              <Plus className="h-4 w-4" />
              <span>إضافة عميل</span>
            </Button>
          }
        />

        <ContentCard
          title="قائمة العملاء"
          description="ابحث بالاسم أو رقم الهاتف أو البريد الإلكتروني، أو صفّ القائمة حسب الحالة."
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
                  placeholder="بحث عن عميل..."
                  aria-label="بحث عن عميل"
                  className="ps-9"
                />
              </div>

              <div className="w-full sm:w-44">
                <Select
                  value={statusFilter}
                  onValueChange={(value) => setStatusFilter(value as 'all' | ClientStatus)}
                >
                  <SelectTrigger aria-label="تصفية حسب الحالة">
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
          </div>
        </ContentCard>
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
