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
import type { Client, ClientFormValues, ClientStatus } from '@/types/client';

export interface ClientsPageProps {
  initialClients?: Client[];
  isLoading?: boolean;
  onSaveClient?: (values: ClientFormValues, editingClient?: Client | null) => Promise<Client | void>;
}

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

const EMPTY_CLIENTS: Client[] = [];

const clientStatusConfig: Record<ClientStatus, { status: StatusType; label: string }> = {
  active: { status: 'active', label: 'نشط' },
  suspended: { status: 'error', label: 'موقوف' },
};

export function ClientsPage({
  initialClients = EMPTY_CLIENTS,
  isLoading = false,
  onSaveClient,
}: ClientsPageProps) {
  const { toast } = useToast();

  const [clients, setClients] = React.useState<Client[]>(initialClients);
  const [searchQuery, setSearchQuery] = React.useState('');
  const [statusFilter, setStatusFilter] = React.useState<'all' | ClientStatus>('all');
  const [isSubmitting, setIsSubmitting] = React.useState(false);

  const [formDialogOpen, setFormDialogOpen] = React.useState(false);
  const [editingClient, setEditingClient] = React.useState<Client | null>(null);

  const [detailsOpen, setDetailsOpen] = React.useState(false);
  const [selectedClient, setSelectedClient] = React.useState<Client | null>(null);

  React.useEffect(() => {
    setClients(initialClients);
  }, [initialClients]);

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

  const handleOpenAdd = () => {
    setEditingClient(null);
    setFormDialogOpen(true);
  };

  const handleOpenEdit = (client: Client) => {
    setEditingClient(client);
    setFormDialogOpen(true);
  };

  const handleOpenDetails = (client: Client) => {
    setSelectedClient(client);
    setDetailsOpen(true);
  };

  const handleFormSubmit = async (values: ClientFormValues) => {
    setIsSubmitting(true);
    try {
      if (onSaveClient) {
        const saved = await onSaveClient(values, editingClient);
        if (saved) {
          setClients((prev) =>
            editingClient
              ? prev.map((item) => (item.id === editingClient.id ? saved : item))
              : [saved, ...prev]
          );
        }
      } else {
        const now = new Date().toISOString();
        if (editingClient) {
          const updated: Client = {
            ...editingClient,
            name: values.name,
            phone: values.phone || null,
            email: values.email || null,
            status: values.status,
            notes: values.notes || null,
            updatedAt: now,
          };
          setClients((prev) => prev.map((item) => (item.id === editingClient.id ? updated : item)));
          if (selectedClient?.id === editingClient.id) {
            setSelectedClient(updated);
          }
        } else {
          const nextId = clients.reduce((max, item) => Math.max(max, item.id), 0) + 1;
          const created: Client = {
            id: nextId,
            name: values.name,
            phone: values.phone || null,
            email: values.email || null,
            status: values.status,
            notes: values.notes || null,
            createdAt: now,
            updatedAt: now,
            subscription: null,
          };
          setClients((prev) => [created, ...prev]);
        }
      }

      toast({
        title: editingClient ? 'تم تحديث العميل' : 'تمت إضافة العميل',
        description: editingClient
          ? `تم حفظ التعديلات الخاصة بالعميل "${values.name}".`
          : `تم تسجيل العميل "${values.name}" في القائمة.`,
      });
      setFormDialogOpen(false);
      setEditingClient(null);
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
            onClick={() => handleOpenDetails(row)}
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
                  : 'أضف عميلاً جديداً أو اربط الواجهة بواجهة برمجة التطبيقات لعرض العملاء.'
              }
            />
          </div>
        </ContentCard>
      </div>

      <ClientFormDialog
        open={formDialogOpen}
        onOpenChange={(open) => {
          setFormDialogOpen(open);
          if (!open) setEditingClient(null);
        }}
        client={editingClient}
        isSubmitting={isSubmitting}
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
