import * as React from 'react';
import {
  AlertTriangle,
  Eye,
  RefreshCw,
  Search,
  Terminal,
} from 'lucide-react';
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
import { AppLayout } from '@/components/layout';
import { RemoteCommandDetailsDrawer } from '@/components/remote-commands';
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
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, '0');
  const day = String(date.getDate()).padStart(2, '0');
  const hours = String(date.getHours()).padStart(2, '0');
  const minutes = String(date.getMinutes()).padStart(2, '0');
  return `${year}/${month}/${day} · ${hours}:${minutes}`;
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
      className: 'whitespace-nowrap',
      cell: (row) => (
        <a
          href={`/remote-commands/${row.id}`}
          dir="ltr"
          className="font-numeral inline-block text-xs font-semibold tabular-nums text-foreground transition-colors hover:text-primary"
        >
          #{row.id}
        </a>
      ),
    },
    {
      key: 'clientName',
      header: 'اسم العميل',
      className: 'whitespace-nowrap',
      cell: (row) => <span className="font-medium text-foreground">{row.clientName}</span>,
    },
    {
      key: 'commandType',
      header: 'نوع الأمر',
      className: 'whitespace-nowrap',
      cell: (row) => (
        <span
          className={
            row.commandType === 'kill_switch'
              ? 'font-mono text-xs font-medium text-destructive'
              : 'font-mono text-xs font-medium text-info'
          }
        >
          {commandTypeLabels[row.commandType]}
        </span>
      ),
    },
    {
      key: 'status',
      header: 'الحالة',
      className: 'whitespace-nowrap',
      cell: (row) => {
        const cfg = commandStatusConfig[row.status];
        return <StatusBadge status={cfg.status} label={cfg.label} />;
      },
    },
    {
      key: 'createdAt',
      header: 'تاريخ الإنشاء',
      className: 'whitespace-nowrap',
      cell: (row) => (
        <span dir="ltr" className="inline-block font-mono text-xs tabular-nums text-muted-foreground">
          {formatDate(row.createdAt)}
        </span>
      ),
    },
    {
      key: 'actions',
      header: 'التفاصيل',
      align: 'end',
      className: 'w-20 whitespace-nowrap',
      cell: (row) => (
        <div className="flex justify-end">
          <IconButton
            label={`عرض تفاصيل الأمر #${row.id}`}
            tooltip="عرض التفاصيل"
            variant="outline"
            size="sm"
            className="border-border hover:border-info hover:text-info"
            onClick={() => {
              window.location.assign(`/remote-commands/${row.id}`);
            }}
          >
            <Eye className="h-3.5 w-3.5" strokeWidth={1.6} />
          </IconButton>
        </div>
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
      <div className="space-y-8">
        {/* Flat Editorial Hero Header matching /clients, /subscriptions & /activation-requests */}
        <section className="space-y-8 pt-2">
          <div className="flex flex-col gap-5 sm:flex-row sm:items-center sm:justify-between">
            <h1 className="text-[clamp(1.85rem,3.2vw,2.5rem)] font-semibold leading-[1.1] tracking-[-0.02em] text-foreground">
              الأوامر عن بُعد
            </h1>
            <Button
              variant="outline"
              size="lg"
              className="h-11 shrink-0 px-6"
              onClick={() => void loadCommands()}
              disabled={isLoading}
            >
              <RefreshCw className="h-4 w-4" strokeWidth={1.75} />
              <span>تحديث</span>
            </Button>
          </div>

          {/* Evenly Distributed 4-Column Hairline KPI Strip */}
          <dl
            aria-label="ملخص الأوامر عن بُعد"
            className="grid grid-cols-2 border-y border-border sm:grid-cols-4 sm:divide-x sm:divide-x-reverse sm:divide-border"
          >
            <div className="border-b border-border py-5 pe-4 sm:border-b-0 sm:px-6 sm:first:ps-0 sm:last:pe-0">
              <dt className="font-mono text-[10px] font-medium uppercase tracking-[0.16em] text-muted-foreground">
                إجمالي الأوامر
              </dt>
              <dd className="font-numeral mt-2 text-3xl leading-none tabular-nums text-foreground">
                {stats ? String(stats.total).padStart(2, '0') : '—'}
              </dd>
            </div>
            <div className="border-b border-border py-5 ps-4 sm:border-b-0 sm:px-6">
              <dt className="font-mono text-[10px] font-medium uppercase tracking-[0.16em] text-muted-foreground">
                قيد الانتظار
              </dt>
              <dd className="font-numeral mt-2 text-3xl leading-none tabular-nums text-warning">
                {stats ? String(stats.pending).padStart(2, '0') : '—'}
              </dd>
            </div>
            <div className="py-5 pe-4 sm:px-6">
              <dt className="font-mono text-[10px] font-medium uppercase tracking-[0.16em] text-muted-foreground">
                أوامر منفذة
              </dt>
              <dd className="font-numeral mt-2 text-3xl leading-none tabular-nums text-success">
                {stats ? String(stats.executed).padStart(2, '0') : '—'}
              </dd>
            </div>
            <div className="py-5 ps-4 sm:px-6 sm:last:pe-0">
              <dt className="font-mono text-[10px] font-medium uppercase tracking-[0.16em] text-muted-foreground">
                أوامر فاشلة
              </dt>
              <dd className="font-numeral mt-2 text-3xl leading-none tabular-nums text-destructive">
                {stats ? String(stats.failed).padStart(2, '0') : '—'}
              </dd>
            </div>
          </dl>
        </section>

        {/* Open Filter Bar + Flat Hairline Table */}
        <section className="space-y-5">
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
        </section>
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
