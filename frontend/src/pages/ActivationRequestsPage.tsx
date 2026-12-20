import * as React from 'react';
import {
  CheckCircle2,
  Copy,
  KeyRound,
  Phone,
  RefreshCw,
  XCircle,
} from 'lucide-react';
import {
  DataTable,
  EmptyState,
  LoadingState,
  StatusBadge,
  type DataTableColumn,
  type StatusType,
} from '@/components/data-display';
import {
  FormField,
  Input,
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
  Switch,
} from '@/components/forms';
import { AppLayout } from '@/components/layout';
import {
  ConfirmationDialog,
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from '@/components/overlays';
import { Button } from '@/components/ui/button';
import { Tooltip, TooltipContent, TooltipTrigger } from '@/components/ui/tooltip';
import { APP_NAV_ITEMS, navigateByNavId } from '@/config/navigation';
import { useToast } from '@/hooks/use-toast';
import { ApiError } from '@/lib/api';
import { activationRequestsApi } from '@/services/activation-requests.api';
import type {
  ActivationRequestRecord,
  ActivationRequestStatus,
} from '@/types/activation-request';

const requestStatusMap: Record<
  ActivationRequestStatus,
  { status: StatusType; label: string }
> = {
  pending: { status: 'pending', label: 'بانتظار التأكيد' },
  code_issued: { status: 'info', label: 'تم إصدار الرمز' },
  completed: { status: 'active', label: 'تم الربط وإضافة العميل' },
  expired: { status: 'warning', label: 'انتهت صلاحية الرمز' },
  rejected: { status: 'error', label: 'مرفوض' },
};

function formatDateTime(value: string | null): string {
  if (!value) return '—';
  const d = new Date(value);
  if (Number.isNaN(d.getTime())) return value;
  const year = d.getFullYear();
  const month = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  const hours = String(d.getHours()).padStart(2, '0');
  const minutes = String(d.getMinutes()).padStart(2, '0');
  return `${year}/${month}/${day} · ${hours}:${minutes}`;
}

export function ActivationRequestsPage() {
  const { toast } = useToast();

  const [requests, setRequests] = React.useState<ActivationRequestRecord[]>([]);
  const [isLoading, setIsLoading] = React.useState(true);
  const [errorMessage, setErrorMessage] = React.useState<string | null>(null);

  const [selectedRequest, setSelectedRequest] =
    React.useState<ActivationRequestRecord | null>(null);
  const [issueDialogOpen, setIssueDialogOpen] = React.useState(false);
  const [rejectTarget, setRejectTarget] = React.useState<ActivationRequestRecord | null>(null);
  const [isSubmitting, setIsSubmitting] = React.useState(false);

  const [clientName, setClientName] = React.useState('');
  const [domain, setDomain] = React.useState('');
  const [expiryMinutes, setExpiryMinutes] = React.useState('15');
  const [lanEnabled, setLanEnabled] = React.useState(true);
  const [maxLanDevices, setMaxLanDevices] = React.useState(5);
  const [wanEnabled, setWanEnabled] = React.useState(true);
  const [checkIntervalMinutes, setCheckIntervalMinutes] = React.useState(15);

  const loadRequests = React.useCallback(async () => {
    setIsLoading(true);
    setErrorMessage(null);
    try {
      const data = await activationRequestsApi.list();
      setRequests(data);
    } catch (error) {
      const message =
        error instanceof ApiError
          ? error.message
          : 'تعذر تحميل طلبات التفعيل من الخادم.';
      setErrorMessage(message);
    } finally {
      setIsLoading(false);
    }
  }, []);

  React.useEffect(() => {
    void loadRequests();
  }, [loadRequests]);

  const openIssueDialog = (row: ActivationRequestRecord) => {
    setSelectedRequest(row);
    setClientName(row.clientName ?? '');
    setDomain(row.domain ?? '');
    setExpiryMinutes('15');
    setLanEnabled(row.lanEnabled);
    setMaxLanDevices(row.maxLanDevices);
    setWanEnabled(row.wanEnabled);
    setCheckIntervalMinutes(row.checkIntervalMinutes);
    setIssueDialogOpen(true);
  };

  const handleIssueCode = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedRequest || !domain.trim()) {
      toast({
        variant: 'destructive',
        title: 'بيانات ناقصة',
        description: 'يرجى إدخال الدومين المرتبط بجهاز العميل.',
      });
      return;
    }

    setIsSubmitting(true);
    try {
      const updated = await activationRequestsApi.issueCode(selectedRequest.id, {
        clientName: clientName.trim() || undefined,
        domain: domain.trim(),
        expiryMinutes: Number(expiryMinutes) || 15,
        lanEnabled,
        maxLanDevices,
        wanEnabled,
        checkIntervalMinutes,
      });

      setIssueDialogOpen(false);
      await loadRequests();
      toast({
        title: 'تم توليد رمز التفعيل المؤقت',
        description: `الرمز: ${updated.pairingCode} — يظهر الآن لدى العميل لتأكيد الربط.`,
      });
    } catch (error) {
      const message =
        error instanceof ApiError ? error.message : 'تعذر إصدار رمز التفعيل.';
      toast({ variant: 'destructive', title: 'فشل الإصدار', description: message });
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleReject = async (row: ActivationRequestRecord) => {
    try {
      await activationRequestsApi.reject(row.id);
      await loadRequests();
      toast({ title: 'تم رفض الطلب', description: `تم تحديث حالة الطلب #${row.id}.` });
    } catch (error) {
      const message = error instanceof ApiError ? error.message : 'تعذر رفض الطلب.';
      toast({ variant: 'destructive', title: 'خطأ', description: message });
    }
  };

  const columns: DataTableColumn<ActivationRequestRecord>[] = [
    {
      key: 'id',
      header: 'الطلب',
      className: 'whitespace-nowrap',
      cell: (row) => (
        <span dir="ltr" className="font-numeral inline-block text-xs font-semibold tabular-nums text-foreground">
          #{row.id}
        </span>
      ),
    },
    {
      key: 'phone',
      header: 'رقم الهاتف / الاسم',
      className: 'whitespace-nowrap',
      cell: (row) => (
        <div className="space-y-1 text-start">
          <div className="inline-flex items-center gap-1.5 font-mono text-xs font-medium text-foreground">
            <Phone className="h-3.5 w-3.5 shrink-0 text-muted-foreground" strokeWidth={1.6} />
            <span dir="ltr" className="tabular-nums">{row.phone}</span>
          </div>
          {row.clientName ? (
            <p className="text-xs text-muted-foreground">{row.clientName}</p>
          ) : null}
        </div>
      ),
    },
    {
      key: 'deviceId',
      header: 'نهاية الجهاز / المعرّف',
      className: 'whitespace-nowrap',
      cell: (row) => (
        <div className="space-y-1 text-start">
          <div>
            <span
              dir="ltr"
              className="font-numeral inline-block text-xs font-semibold tracking-[0.06em] text-primary"
            >
              ***{row.deviceLast4}
            </span>
          </div>
          <p className="text-start">
            <span dir="ltr" className="inline-block font-mono text-[11px] text-muted-foreground">
              {row.deviceId}
            </span>
          </p>
        </div>
      ),
    },
    {
      key: 'pairingCode',
      header: 'الرمز المؤقت / الدومين',
      className: 'whitespace-nowrap',
      cell: (row) =>
        row.pairingCode ? (
          <div className="space-y-1 text-start">
            <div className="inline-flex items-center gap-2">
              <span dir="ltr" className="font-mono text-xs font-semibold tracking-[0.04em] text-foreground">
                {row.pairingCode}
              </span>
              <button
                type="button"
                aria-label="نسخ الرمز المؤقت"
                title="نسخ الرمز المؤقت"
                className="inline-flex h-6 w-6 items-center justify-center rounded-control border border-border text-muted-foreground transition-colors hover:border-primary hover:text-primary"
                onClick={() => {
                  if (typeof navigator !== 'undefined' && navigator.clipboard) {
                    void navigator.clipboard.writeText(row.pairingCode!);
                  }
                }}
              >
                <Copy className="h-3 w-3" strokeWidth={1.75} />
              </button>
            </div>
            {row.domain ? (
              <p className="text-start">
                <span dir="ltr" className="inline-block font-mono text-[11px] text-info">
                  {row.domain}
                </span>
              </p>
            ) : null}
          </div>
        ) : (
          <span className="text-xs text-muted-foreground">—</span>
        ),
    },
    {
      key: 'status',
      header: 'الحالة',
      className: 'whitespace-nowrap',
      cell: (row) => {
        const cfg = requestStatusMap[row.status];
        return (
          <div className="space-y-1 text-start">
            <StatusBadge status={cfg.status} label={cfg.label} />
            {row.status === 'code_issued' && row.expiresAt ? (
              <p className="text-[11px] text-muted-foreground">
                ينتهي:{' '}
                <span dir="ltr" className="inline-block font-mono tabular-nums">
                  {formatDateTime(row.expiresAt)}
                </span>
              </p>
            ) : null}
          </div>
        );
      },
    },
    {
      key: 'actions',
      header: 'الإجراءات',
      align: 'end',
      className: 'whitespace-nowrap',
      cell: (row) =>
        row.status === 'completed' ? (
          <div className="ms-auto flex w-[164px]">
            <Button variant="outline" size="sm" className="h-8 w-full px-3" asChild>
              <a href={row.clientId ? `/subscriptions/${row.clientId}` : '/clients'}>
                <CheckCircle2 className="h-3.5 w-3.5" strokeWidth={1.75} />
                <span>عرض الاشتراك</span>
              </a>
            </Button>
          </div>
        ) : (
          <div className="ms-auto flex w-[164px] items-center gap-1.5">
            <Button
              type="button"
              size="sm"
              className="h-8 flex-1 px-3"
              onClick={() => openIssueDialog(row)}
            >
              <KeyRound className="h-3.5 w-3.5" strokeWidth={1.75} />
              <span>
                {row.status === 'pending' ? 'توليد رمز' : 'إعادة توليد'}
              </span>
            </Button>
            {row.status !== 'rejected' ? (
              <Tooltip>
                <TooltipTrigger asChild>
                  <Button
                    type="button"
                    size="sm"
                    variant="outline"
                    aria-label="رفض الطلب"
                    className="h-8 w-8 shrink-0 border-destructive/45 p-0 text-destructive hover:border-destructive hover:bg-destructive/10 hover:text-destructive"
                    onClick={() => setRejectTarget(row)}
                  >
                    <XCircle className="h-3.5 w-3.5" strokeWidth={1.75} />
                  </Button>
                </TooltipTrigger>
                <TooltipContent side="top">رفض الطلب</TooltipContent>
              </Tooltip>
            ) : null}
          </div>
        ),
    },
  ];

  const pendingCount = React.useMemo(
    () => requests.filter((r) => r.status === 'pending').length,
    [requests]
  );
  const issuedCount = React.useMemo(
    () => requests.filter((r) => r.status === 'code_issued').length,
    [requests]
  );
  const completedCount = React.useMemo(
    () => requests.filter((r) => r.status === 'completed').length,
    [requests]
  );

  return (
    <AppLayout
      navItems={APP_NAV_ITEMS}
      activeNavId="activation-requests"
      brandTitle="إدارة الاشتراكات السحابية"
      onSelectNav={navigateByNavId}
    >
      <div className="space-y-8">
        {/* Flat Editorial Hero Header matching /clients & /subscriptions */}
        <section className="space-y-8 pt-2">
          <div className="flex flex-col gap-5 sm:flex-row sm:items-center sm:justify-between">
            <h1 className="text-[clamp(1.85rem,3.2vw,2.5rem)] font-semibold leading-[1.1] tracking-[-0.02em] text-foreground">
              طلبات التفعيل الأولي
            </h1>

            <Button
              variant="outline"
              size="lg"
              className="h-11 shrink-0 px-6"
              onClick={() => void loadRequests()}
              disabled={isLoading}
            >
              <RefreshCw className="h-4 w-4" strokeWidth={1.75} />
              <span>تحديث</span>
            </Button>
          </div>

          {/* Evenly Distributed 4-Column Hairline KPI Strip */}
          <dl className="grid grid-cols-2 border-y border-border sm:grid-cols-4 sm:divide-x sm:divide-x-reverse sm:divide-border">
            <div className="border-b border-border py-5 pe-4 sm:border-b-0 sm:px-6 sm:first:ps-0 sm:last:pe-0">
              <dt className="font-mono text-[10px] font-medium uppercase tracking-[0.16em] text-muted-foreground">
                إجمالي الطلبات
              </dt>
              <dd className="font-numeral mt-2 text-3xl leading-none tabular-nums text-foreground">
                {String(requests.length).padStart(2, '0')}
              </dd>
            </div>
            <div className="border-b border-border py-5 ps-4 sm:border-b-0 sm:px-6">
              <dt className="font-mono text-[10px] font-medium uppercase tracking-[0.16em] text-muted-foreground">
                بانتظار التأكيد
              </dt>
              <dd className="font-numeral mt-2 text-3xl leading-none tabular-nums text-warning">
                {String(pendingCount).padStart(2, '0')}
              </dd>
            </div>
            <div className="py-5 pe-4 sm:px-6">
              <dt className="font-mono text-[10px] font-medium uppercase tracking-[0.16em] text-muted-foreground">
                تم إصدار الرمز
              </dt>
              <dd className="font-numeral mt-2 text-3xl leading-none tabular-nums text-info">
                {String(issuedCount).padStart(2, '0')}
              </dd>
            </div>
            <div className="py-5 ps-4 sm:px-6 sm:last:pe-0">
              <dt className="font-mono text-[10px] font-medium uppercase tracking-[0.16em] text-muted-foreground">
                مكتمل
              </dt>
              <dd className="font-numeral mt-2 text-3xl leading-none tabular-nums text-success">
                {String(completedCount).padStart(2, '0')}
              </dd>
            </div>
          </dl>
        </section>

        {/* Open Flat Table */}
        <section>
          {isLoading ? (
            <LoadingState label="جارٍ تحميل طلبات التفعيل..." />
          ) : errorMessage ? (
            <EmptyState
              title="تعذر تحميل الطلبات"
              description={errorMessage}
              action={
                <Button variant="outline" onClick={() => void loadRequests()}>
                  إعادة المحاولة
                </Button>
              }
            />
          ) : requests.length === 0 ? (
            <EmptyState
              icon={<KeyRound className="h-6 w-6" />}
              title="لا توجد طلبات تفعيل واردة"
              description="عندما يرسل جهاز عميل جديد طلب ربط من المنظومة المحلية أو من المحاكي سيظهر هنا."
            />
          ) : (
            <DataTable
              columns={columns}
              data={requests}
              rowKey={(row) => String(row.id)}
            />
          )}
        </section>
      </div>

      <Dialog open={issueDialogOpen} onOpenChange={setIssueDialogOpen}>
        <DialogContent className="max-w-lg">
          <DialogHeader>
            <DialogTitle>توليد رمز تفعيل مؤقت وربط الدومين</DialogTitle>
            <DialogDescription>
              نهاية معرّف الجهاز: <span dir="ltr" className="font-mono font-bold">***{selectedRequest?.deviceLast4}</span> — الهاتف:{' '}
              <span dir="ltr">{selectedRequest?.phone}</span>
            </DialogDescription>
          </DialogHeader>

          <form onSubmit={(e) => void handleIssueCode(e)} className="space-y-5">
            <FormField id="issue-client-name" label="اسم العميل (اختياري)">
              <Input
                id="issue-client-name"
                value={clientName}
                onChange={(e) => setClientName(e.target.value)}
                placeholder="مثال: سوبر ماركت النور"
              />
            </FormField>

            <FormField id="issue-domain" label="الدومين المربوط بالجهاز" required>
              <Input
                id="issue-domain"
                dir="ltr"
                className="text-end"
                value={domain}
                onChange={(e) => setDomain(e.target.value)}
                placeholder="shop.example.com"
                required
              />
            </FormField>

            <FormField id="issue-expiry" label="صلاحية الرمز المؤقت">
              <Select value={expiryMinutes} onValueChange={setExpiryMinutes}>
                <SelectTrigger id="issue-expiry">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="5">5 دقائق</SelectItem>
                  <SelectItem value="10">10 دقائق</SelectItem>
                  <SelectItem value="15">15 دقيقة</SelectItem>
                  <SelectItem value="30">30 دقيقة</SelectItem>
                </SelectContent>
              </Select>
            </FormField>

            <div className="grid gap-4 sm:grid-cols-2">
              <div className="flex items-center justify-between border-b border-border py-2.5">
                <span className="text-sm font-medium">تفعيل خدمة LAN</span>
                <Switch checked={lanEnabled} onCheckedChange={setLanEnabled} />
              </div>
              <FormField id="issue-max-lan" label="الحد الأقصى لأجهزة LAN">
                <Input
                  id="issue-max-lan"
                  type="number"
                  min={0}
                  value={maxLanDevices}
                  onChange={(e) => setMaxLanDevices(Number(e.target.value) || 0)}
                />
              </FormField>
            </div>

            <div className="grid gap-4 sm:grid-cols-2">
              <div className="flex items-center justify-between border-b border-border py-2.5">
                <span className="text-sm font-medium">تفعيل خدمة WAN</span>
                <Switch checked={wanEnabled} onCheckedChange={setWanEnabled} />
              </div>
              <FormField id="issue-wan-interval" label="فحص WAN (بالدقائق)">
                <Input
                  id="issue-wan-interval"
                  type="number"
                  min={1}
                  value={checkIntervalMinutes}
                  onChange={(e) => setCheckIntervalMinutes(Number(e.target.value) || 15)}
                />
              </FormField>
            </div>

            <div className="grid grid-cols-12 gap-3 border-t border-border pt-5">
              <Button
                type="submit"
                size="lg"
                disabled={isSubmitting}
                className="col-span-8 h-12 w-full text-sm font-semibold"
              >
                {isSubmitting ? 'جارٍ التوليد...' : 'توليد الرمز وإرساله'}
              </Button>
              <Button
                type="button"
                size="lg"
                variant="outline"
                onClick={() => setIssueDialogOpen(false)}
                disabled={isSubmitting}
                className="col-span-4 h-12 w-full border-primary-border text-sm text-muted-foreground hover:border-primary hover:bg-primary-subtle/40 hover:text-foreground"
              >
                إلغاء
              </Button>
            </div>
          </form>
        </DialogContent>
      </Dialog>
      <ConfirmationDialog
        open={Boolean(rejectTarget)}
        onOpenChange={(open) => {
          if (!open) setRejectTarget(null);
        }}
        variant="destructive"
        title="تأكيد رفض الطلب وإلغاء الرمز"
        description={
          rejectTarget
            ? `هل أنت متأكد من رفض طلب التفعيل #${rejectTarget.id}${
                rejectTarget.phone ? ` للرقم ${rejectTarget.phone}` : ''
              } وإلغاء أي رمز مؤقت مرتبط به؟`
            : ''
        }
        confirmLabel="تأكيد الرفض"
        cancelLabel="تراجع"
        onConfirm={() => {
          if (!rejectTarget) return;
          const target = rejectTarget;
          setRejectTarget(null);
          void handleReject(target);
        }}
      />
    </AppLayout>
  );
}
