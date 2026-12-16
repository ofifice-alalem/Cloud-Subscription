import * as React from 'react';
import {
  CheckCircle2,
  Copy,
  KeyRound,
  Phone,
  RefreshCw,
  XCircle,
} from 'lucide-react';
import { ContentCard } from '@/components/cards';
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
import { AppLayout, PageHeader } from '@/components/layout';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/overlays';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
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
  return new Intl.DateTimeFormat('ar-LY', {
    dateStyle: 'medium',
    timeStyle: 'short',
  }).format(d);
}

export function ActivationRequestsPage() {
  const { toast } = useToast();

  const [requests, setRequests] = React.useState<ActivationRequestRecord[]>([]);
  const [isLoading, setIsLoading] = React.useState(true);
  const [errorMessage, setErrorMessage] = React.useState<string | null>(null);

  const [selectedRequest, setSelectedRequest] =
    React.useState<ActivationRequestRecord | null>(null);
  const [issueDialogOpen, setIssueDialogOpen] = React.useState(false);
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
      cell: (row) => <span className="font-mono text-xs font-semibold">#{row.id}</span>,
    },
    {
      key: 'phone',
      header: 'رقم الهاتف / الاسم',
      cell: (row) => (
        <div className="space-y-0.5">
          <div className="flex items-center gap-1.5 font-medium text-foreground">
            <Phone className="h-3.5 w-3.5 text-muted-foreground" />
            <span dir="ltr">{row.phone}</span>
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
      cell: (row) => (
        <div className="space-y-0.5">
          <Badge variant="outline" dir="ltr" className="font-mono">
            ***{row.deviceLast4}
          </Badge>
          <p dir="ltr" className="font-mono text-[11px] text-muted-foreground">
            {row.deviceId}
          </p>
        </div>
      ),
    },
    {
      key: 'pairingCode',
      header: 'الرمز المؤقت / الدومين',
      cell: (row) =>
        row.pairingCode ? (
          <div className="space-y-1">
            <div className="flex items-center gap-1.5">
              <span dir="ltr" className="font-mono text-xs font-semibold text-foreground">
                {row.pairingCode}
              </span>
              <Button
                type="button"
                variant="ghost"
                size="sm"
                onClick={() => {
                  if (typeof navigator !== 'undefined' && navigator.clipboard) {
                    void navigator.clipboard.writeText(row.pairingCode!);
                  }
                }}
              >
                <Copy className="h-3 w-3" />
              </Button>
            </div>
            {row.domain ? (
              <p dir="ltr" className="text-xs text-muted-foreground">
                {row.domain}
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
      cell: (row) => {
        const cfg = requestStatusMap[row.status];
        return (
          <div className="space-y-1">
            <StatusBadge status={cfg.status} label={cfg.label} />
            {row.status === 'code_issued' && row.expiresAt ? (
              <p className="text-[11px] text-muted-foreground">
                ينتهي: {formatDateTime(row.expiresAt)}
              </p>
            ) : null}
          </div>
        );
      },
    },
    {
      key: 'actions',
      header: 'الإجراءات',
      cell: (row) =>
        row.status === 'completed' ? (
          <Button variant="outline" size="sm" asChild>
            <a href={row.clientId ? `/subscriptions/${row.clientId}` : '/clients'}>
              <CheckCircle2 className="h-3.5 w-3.5" />
              <span>عرض الاشتراك</span>
            </a>
          </Button>
        ) : (
          <div className="flex flex-wrap items-center gap-1.5">
            <Button
              type="button"
              size="sm"
              onClick={() => openIssueDialog(row)}
            >
              <KeyRound className="h-3.5 w-3.5" />
              <span>
                {row.status === 'pending' ? 'توليد رمز وربط دومين' : 'إعادة توليد رمز'}
              </span>
            </Button>
            {row.status !== 'rejected' ? (
              <Button
                type="button"
                size="sm"
                variant="ghost"
                onClick={() => void handleReject(row)}
              >
                <XCircle className="h-3.5 w-3.5" />
              </Button>
            ) : null}
          </div>
        ),
    },
  ];

  return (
    <AppLayout
      navItems={APP_NAV_ITEMS}
      activeNavId="activation-requests"
      brandTitle="إدارة الاشتراكات السحابية"
      onSelectNav={navigateByNavId}
    >
      <div className="space-y-6">
        <PageHeader
          title="طلبات التفعيل الأولي"
          description="استقبال طلبات الربط الواردة من أجهزة العملاء الجدد، والتحقق الهاتفي، وإصدار رموز التفعيل المؤقتة."
          actions={
            <Button variant="outline" onClick={() => void loadRequests()} disabled={isLoading}>
              <RefreshCw className="h-4 w-4" />
              <span>تحديث</span>
            </Button>
          }
        />

        <ContentCard
          title="الطلبات الواردة من المنظومات المحلية"
          description="بعد تأكيد نهاية رقم الجهاز مع الزبون هاتفياً، أنشئ له رمزاً مؤقتاً واربط الدومين ليتم تسجيله تلقائياً عند تأكيده."
        >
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
        </ContentCard>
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

          <form onSubmit={(e) => void handleIssueCode(e)} className="space-y-4">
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
              <div className="flex items-center justify-between rounded-md border border-border p-3">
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
              <div className="flex items-center justify-between rounded-md border border-border p-3">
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

            <DialogFooter>
              <Button
                type="button"
                variant="outline"
                onClick={() => setIssueDialogOpen(false)}
                disabled={isSubmitting}
              >
                إلغاء
              </Button>
              <Button type="submit" disabled={isSubmitting}>
                {isSubmitting ? 'جارٍ التوليد...' : 'توليد الرمز وإرساله'}
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>
    </AppLayout>
  );
}
