import * as React from 'react';
import {
  AlertTriangle,
  CheckCircle2,
  Clock,
  Eye,
  RefreshCw,
  Search,
  Terminal,
  XCircle,
} from 'lucide-react';
import { ContentCard, StatCard } from '@/components/cards';
import {
  DataTable,
  EmptyState,
  LoadingState,
  Pagination,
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
import { AppLayout, PageHeader } from '@/components/layout';
import { RemoteCommandDetailsDrawer } from '@/components/remote-commands';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { IconButton } from '@/components/ui/icon-button';
import { useToast } from '@/hooks/use-toast';
import { ApiError } from '@/lib/api';
import { remoteCommandsApi } from '@/services/remote-commands.api';
import type {
  RemoteCommandRecord,
  RemoteCommandStatus,
  RemoteCommandSummaryStats,
  RemoteCommandType,
} from '@/types/remote-command';

const PAGE_SIZE = 10;

import { APP_NAV_ITEMS, navigateByNavId } from '@/config/navigation';

const commandStatusConfig: Record<
  RemoteCommandStatus,
  { status: StatusType; label: string }
> = {
  pending: { status: 'pending', label: 'قيد الانتظار' },
  delivered: { status: 'info', label: 'تم التسليم' },
  executed: { status: 'active', label: 'تم التنفيذ' },
  failed: { status: 'error', label: 'فشل التنفيذ' },
};

const commandTypeLabels: Record<RemoteCommandType, string> = {
  sync_package: 'مزامنة الإعدادات (sync_package)',
  kill_switch: 'إيقاف فوري (kill_switch)',
};

function formatDate(value: string): string {
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return value;
  return new Intl.DateTimeFormat('ar-LY', {
    dateStyle: 'medium',
    timeStyle: 'short',
  }).format(date);
}

export function RemoteCommandsPage() {
  const { toast } = useToast();

  const [commands, setCommands] = React.useState<RemoteCommandRecord[]>([]);
  const [stats, setStats] = React.useState<RemoteCommandSummaryStats | null>(null);
  const [isLoading, setIsLoading] = React.useState(true);
  const [errorMessage, setErrorMessage] = React.useState<string | null>(null);

  const [searchQuery, setSearchQuery] = React.useState('');
  const [statusFilter, setStatusFilter] = React.useState<'all' | RemoteCommandStatus>('all');
  const [page, setPage] = React.useState(1);
  const [total, setTotal] = React.useState(0);

  const [selectedCommand, setSelectedCommand] = React.useState<RemoteCommandRecord | null>(null);
  const [selectedCommandId, setSelectedCommandId] = React.useState<number | null>(null);
  const [detailsLoading, setDetailsLoading] = React.useState(false);
  const [detailsError, setDetailsError] = React.useState<string | null>(null);
  const [detailsOpen, setDetailsOpen] = React.useState(false);

  const listRequestSeqRef = React.useRef(0);
  const listAbortRef = React.useRef<AbortController | null>(null);
  const detailsRequestSeqRef = React.useRef(0);
  const detailsAbortRef = React.useRef<AbortController | null>(null);

  const loadCommands = React.useCallback(async () => {
    listAbortRef.current?.abort();
    const controller = new AbortController();
    listAbortRef.current = controller;
    const requestId = ++listRequestSeqRef.current;

    setIsLoading(true);
    setErrorMessage(null);
    try {
      const result = await remoteCommandsApi.list(
        {
          search: searchQuery.trim() || undefined,
          status: statusFilter,
          page,
          pageSize: PAGE_SIZE,
        },
        { signal: controller.signal }
      );

      if (controller.signal.aborted || requestId !== listRequestSeqRef.current) {
        return;
      }

      setCommands(result.commands);
      setStats(result.stats);
      setTotal(result.total);
    } catch (error) {
      if (controller.signal.aborted || requestId !== listRequestSeqRef.current) {
        return;
      }
      const message =
        error instanceof ApiError
          ? error.message
          : 'تعذر تحميل قائمة الأوامر عن بُعد من الخادم.';
      setErrorMessage(message);
    } finally {
      if (requestId === listRequestSeqRef.current && !controller.signal.aborted) {
        setIsLoading(false);
      }
    }
  }, [page, searchQuery, statusFilter]);

  React.useEffect(() => {
    void loadCommands();
    return () => {
      listAbortRef.current?.abort();
    };
  }, [loadCommands]);

  React.useEffect(() => {
    return () => {
      detailsAbortRef.current?.abort();
    };
  }, []);

  const fetchCommandDetails = React.useCallback(
    async (commandId: number) => {
      detailsAbortRef.current?.abort();
      const controller = new AbortController();
      detailsAbortRef.current = controller;
      const requestId = ++detailsRequestSeqRef.current;

      setSelectedCommandId(commandId);
      setSelectedCommand(null);
      setDetailsError(null);
      setDetailsLoading(true);
      setDetailsOpen(true);

      try {
        const details = await remoteCommandsApi.getById(commandId, {
          signal: controller.signal,
        });
        if (controller.signal.aborted || requestId !== detailsRequestSeqRef.current) {
          return;
        }
        setSelectedCommand(details);
      } catch (error) {
        if (controller.signal.aborted || requestId !== detailsRequestSeqRef.current) {
          return;
        }
        const message =
          error instanceof ApiError
            ? error.message
            : 'تعذر تحميل تفاصيل الأمر من الخادم.';
        setDetailsError(message);
        toast({
          variant: 'destructive',
          title: 'تعذر تحميل التفاصيل',
          description: message,
        });
      } finally {
        if (requestId === detailsRequestSeqRef.current && !controller.signal.aborted) {
          setDetailsLoading(false);
        }
      }
    },
    [toast]
  );

  const handleOpenDetails = React.useCallback(
    (record: RemoteCommandRecord) => {
      void fetchCommandDetails(record.id);
    },
    [fetchCommandDetails]
  );

  const handleDetailsOpenChange = React.useCallback((open: boolean) => {
    setDetailsOpen(open);
    if (!open) {
      detailsRequestSeqRef.current += 1;
      detailsAbortRef.current?.abort();
      setDetailsLoading(false);
    }
  }, []);

  const totalPages = Math.max(1, Math.ceil(total / PAGE_SIZE));

  const columns: DataTableColumn<RemoteCommandRecord>[] = [
    {
      key: 'id',
      header: 'رقم الأمر',
      cell: (row) => <span className="font-mono text-xs font-semibold">#{row.id}</span>,
    },
    {
      key: 'clientName',
      header: 'اسم العميل',
      cell: (row) => <span className="font-medium text-foreground">{row.clientName}</span>,
    },
    {
      key: 'commandType',
      header: 'نوع الأمر',
      cell: (row) => (
        <Badge variant="outline">{commandTypeLabels[row.commandType]}</Badge>
      ),
    },
    {
      key: 'status',
      header: 'الحالة',
      cell: (row) => {
        const cfg = commandStatusConfig[row.status];
        return <StatusBadge status={cfg.status} label={cfg.label} />;
      },
    },
    {
      key: 'createdAt',
      header: 'تاريخ الإنشاء',
      cell: (row) => (
        <span className="text-sm text-muted-foreground">{formatDate(row.createdAt)}</span>
      ),
    },
    {
      key: 'actions',
      header: 'التفاصيل',
      className: 'w-20 text-center',
      cell: (row) => (
        <IconButton
          label={`عرض تفاصيل الأمر #${row.id}`}
          variant="ghost"
          size="sm"
          onClick={() => {
            window.location.assign(`/remote-commands/${row.id}`);
          }}
        >
          <Eye className="h-4 w-4" />
        </IconButton>
      ),
    },
  ];

  const hasFilters = Boolean(searchQuery.trim()) || statusFilter !== 'all';

  return (
    <AppLayout
      navItems={APP_NAV_ITEMS}
      activeNavId="remote-commands"
      brandTitle="إدارة الاشتراكات السحابية"
      onSelectNav={navigateByNavId}
    >
      <div className="space-y-6">
        <PageHeader
          title="الأوامر عن بُعد"
          description="متابعة ومراقبة الأوامر المرسلة إلى المنظومات المحلية وحالات تسليمها وتنفيذها."
          actions={
            <Button
              variant="outline"
              onClick={() => void loadCommands()}
              disabled={isLoading}
            >
              <RefreshCw className="h-4 w-4" />
              <span>تحديث</span>
            </Button>
          }
        />

        <section
          aria-label="ملخص الأوامر عن بُعد"
          className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4"
        >
          <StatCard
            label="إجمالي الأوامر"
            value={stats ? stats.total : '—'}
            description="جميع الأوامر المسجلة"
            icon={<Terminal className="h-4 w-4" />}
          />
          <StatCard
            label="أوامر قيد الانتظار"
            value={stats ? stats.pending : '—'}
            description="بانتظار الاستلام أو التنفيذ"
            icon={<Clock className="h-4 w-4" />}
          />
          <StatCard
            label="أوامر منفذة"
            value={stats ? stats.executed : '—'}
            description="تم تنفيذها بنجاح محلياً"
            icon={<CheckCircle2 className="h-4 w-4" />}
          />
          <StatCard
            label="أوامر فاشلة"
            value={stats ? stats.failed : '—'}
            description="تعذر تنفيذها على الجهاز المحلي"
            icon={<XCircle className="h-4 w-4" />}
          />
        </section>

        <ContentCard
          title="سجل الأوامر عن بُعد"
          description="عرض الأوامر الصادرة عن تعديلات الاشتراكات وحالتها الحالية."
        >
          <div className="space-y-4">
            <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
              <div className="relative flex-1 sm:max-w-sm">
                <Search className="pointer-events-none absolute start-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
                <Input
                  value={searchQuery}
                  onChange={(e) => {
                    setSearchQuery(e.target.value);
                    setPage(1);
                  }}
                  placeholder="بحث باسم العميل أو رقم الأمر..."
                  aria-label="بحث باسم العميل أو رقم الأمر"
                  className="ps-9"
                />
              </div>

              <div className="w-full sm:w-56">
                <Select
                  value={statusFilter}
                  onValueChange={(value) => {
                    setStatusFilter(value as 'all' | RemoteCommandStatus);
                    setPage(1);
                  }}
                >
                  <SelectTrigger aria-label="تصفية حسب حالة الأمر">
                    <SelectValue placeholder="جميع الحالات" />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="all">جميع الحالات</SelectItem>
                    <SelectItem value="pending">قيد الانتظار (pending)</SelectItem>
                    <SelectItem value="delivered">تم التسليم (delivered)</SelectItem>
                    <SelectItem value="executed">تم التنفيذ (executed)</SelectItem>
                    <SelectItem value="failed">فشل التنفيذ (failed)</SelectItem>
                  </SelectContent>
                </Select>
              </div>
            </div>

            {isLoading ? (
              <LoadingState label="جارٍ تحميل سجل الأوامر عن بُعد..." />
            ) : errorMessage ? (
              <EmptyState
                icon={<AlertTriangle className="h-6 w-6 text-destructive" />}
                title="تعذر تحميل الأوامر"
                description={errorMessage}
                action={
                  <Button variant="outline" onClick={() => void loadCommands()}>
                    إعادة المحاولة
                  </Button>
                }
              />
            ) : commands.length === 0 ? (
              <EmptyState
                icon={<Terminal className="h-6 w-6" />}
                title={hasFilters ? 'لا توجد نتائج مطابقة' : 'لا توجد أوامر عن بُعد مسجلة'}
                description={
                  hasFilters
                    ? 'جرّب تغيير عبارة البحث أو تصفية الحالة.'
                    : 'ستظهر هنا الأوامر الصادرة عن تعديلات الاشتراكات عند إنشائها.'
                }
                action={
                  hasFilters ? (
                    <Button
                      variant="outline"
                      onClick={() => {
                        setSearchQuery('');
                        setStatusFilter('all');
                        setPage(1);
                      }}
                    >
                      مسح التصفية
                    </Button>
                  ) : undefined
                }
              />
            ) : (
              <>
                <DataTable
                  columns={columns}
                  data={commands}
                  rowKey={(row) => String(row.id)}
                />
                {totalPages > 1 ? (
                  <Pagination
                    currentPage={page}
                    totalPages={totalPages}
                    onPageChange={setPage}
                  />
                ) : null}
              </>
            )}
          </div>
        </ContentCard>
      </div>

      <RemoteCommandDetailsDrawer
        open={detailsOpen}
        onOpenChange={handleDetailsOpenChange}
        command={selectedCommand}
        commandId={selectedCommandId}
        isLoading={detailsLoading}
        errorMessage={detailsError}
        onRetry={
          selectedCommandId !== null
            ? () => void fetchCommandDetails(selectedCommandId)
            : undefined
        }
      />
    </AppLayout>
  );
}
