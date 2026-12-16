import * as React from 'react';
import {
  Activity,
  CheckCircle2,
  CreditCard,
  Globe,
  Layers,
  MonitorSmartphone,
  Palette,
  RefreshCw,
  Send,
  ShieldAlert,
  Terminal,
  Users,
  XCircle,
} from 'lucide-react';
import { ContentCard, InfoCard } from '@/components/cards';
import {
  EmptyState,
  LoadingState,
  StatusBadge,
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
} from '@/components/forms';
import { AppLayout, PageHeader, type NavItem } from '@/components/layout';
import { JsonViewer } from '@/components/simulator/JsonViewer';
import { Alert, AlertDescription, AlertTitle } from '@/components/ui/alert';
import { Button } from '@/components/ui/button';
import { useToast } from '@/hooks/use-toast';
import { ApiError } from '@/lib/api';
import {
  canAcknowledgeDelivery,
  canSimulateExecution,
  getConfiguredPublicKeys,
  type SignatureVerificationResult,
} from '@/lib/protocol-crypto';
import { clientsApi } from '@/services/clients.api';
import { localProtocolApi } from '@/services/local-protocol.api';
import { subscriptionsApi } from '@/services/subscriptions.api';
import type { Client } from '@/types/client';
import type {
  CommunicationLogEntry,
  CommunicationLogKind,
  RemoteCommandStatus,
  SignedRemoteCommand,
  SimulatorHttpExchange,
} from '@/types/local-protocol';
import type { Subscription, SubscriptionStatus } from '@/types/subscription';

interface SimulatorTarget {
  client: Client;
  subscription: Subscription;
}

import { APP_NAV_ITEMS, navigateByNavId } from '@/config/navigation';

const subscriptionStatusMap: Record<SubscriptionStatus, { status: StatusType; label: string }> = {
  active: { status: 'active', label: 'نشط' },
  expired: { status: 'warning', label: 'منتهي' },
  suspended: { status: 'error', label: 'موقوف' },
};

const commandStatusMap: Record<RemoteCommandStatus, { status: StatusType; label: string }> = {
  pending: { status: 'pending', label: 'معلق' },
  delivered: { status: 'info', label: 'مُستلَم' },
  executed: { status: 'active', label: 'مُنفّذ' },
  failed: { status: 'error', label: 'فاشل' },
};

const logKindMap: Record<CommunicationLogKind, { status: StatusType; label: string }> = {
  request: { status: 'info', label: 'طلب' },
  response: { status: 'active', label: 'استجابة' },
  command: { status: 'warning', label: 'أمر' },
  delivered: { status: 'info', label: 'تأكيد استلام' },
  executed: { status: 'active', label: 'تنفيذ' },
  error: { status: 'error', label: 'خطأ' },
};

function formatDateTime(value?: string | null): string {
  if (!value) return '—';
  const parsed = new Date(value);
  if (Number.isNaN(parsed.getTime())) return value;
  return parsed.toLocaleString('ar-LY', {
    year: 'numeric',
    month: 'short',
    day: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
    second: '2-digit',
  });
}

export function LocalSimulatorPage() {
  const { toast } = useToast();

  // Real Cloud targets loaded from existing /api/clients + /api/clients/:id/subscription
  const [targets, setTargets] = React.useState<SimulatorTarget[]>([]);
  const [isLoadingTargets, setIsLoadingTargets] = React.useState(true);
  const [selectedClientId, setSelectedClientId] = React.useState<string>('');

  // Editable device ID & activation code so operator can test pairing, expiry & mismatch
  const [localDeviceId, setLocalDeviceId] = React.useState<string>('');
  const [manualActivationCode, setManualActivationCode] = React.useState<string>('');
  const [persistedBinding, setPersistedBinding] = React.useState<{
    domain: string;
    deviceId: string;
    boundAt: string;
  } | null>(null);

  // Connection & protocol runtime state
  const [connectionState, setConnectionState] = React.useState<
    'idle' | 'connected' | 'untrusted' | 'unavailable' | 'error'
  >('idle');
  const [lastSuccessAt, setLastSuccessAt] = React.useState<string | null>(null);
  const [verificationWarning, setVerificationWarning] = React.useState<string | null>(null);
  const [isSending, setIsSending] = React.useState(false);

  // Protocol exchange viewer & received commands
  const [lastExchange, setLastExchange] = React.useState<SimulatorHttpExchange | null>(null);
  const [receivedCommands, setReceivedCommands] = React.useState<SignedRemoteCommand[]>([]);
  const [commandVerifications, setCommandVerifications] = React.useState<
    Record<number, SignatureVerificationResult>
  >({});
  const [selectedCommandId, setSelectedCommandId] = React.useState<number | null>(null);

  const hasConfiguredPublicKeys = React.useMemo(
    () => Object.keys(getConfiguredPublicKeys()).length > 0,
    []
  );

  // Execution simulation inputs
  const [failureErrorCode, setFailureErrorCode] = React.useState('LOCAL_STORAGE_WRITE_FAILED');
  const [failureMessage, setFailureMessage] = React.useState(
    'Failed to persist updated configuration locally'
  );
  const [successMessage, setSuccessMessage] = React.useState(
    'Command applied and persisted locally'
  );

  // Chronological communication log
  const [logs, setLogs] = React.useState<CommunicationLogEntry[]>([]);

  const appendLog = React.useCallback(
    (entry: Omit<CommunicationLogEntry, 'id' | 'timestamp'>) => {
      setLogs((prev) => [
        {
          id: `${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
          timestamp: new Date().toISOString(),
          ...entry,
        },
        ...prev,
      ]);
    },
    []
  );

  const loadTargets = React.useCallback(async () => {
    setIsLoadingTargets(true);
    try {
      const clients = await clientsApi.list();
      const loaded = await Promise.all(
        clients.map(async (client) => {
          const subscription = await subscriptionsApi.findByClientId(client.id);
          return subscription ? { client, subscription } : null;
        })
      );

      const validTargets = loaded.filter((item): item is SimulatorTarget => item !== null);
      setTargets(validTargets);

      if (validTargets.length > 0) {
        setSelectedClientId((prev) => {
          if (prev && validTargets.some((t) => String(t.client.id) === prev)) {
            return prev;
          }
          return String(validTargets[0].client.id);
        });
      } else {
        setSelectedClientId('');
      }
    } catch (error) {
      const message =
        error instanceof ApiError ? error.message : 'تعذر تحميل العملاء والاشتراكات من الخادم.';
      toast({
        variant: 'destructive',
        title: 'تعذر تحميل بيانات المحاكاة',
        description: message,
      });
    } finally {
      setIsLoadingTargets(false);
    }
  }, [toast]);

  React.useEffect(() => {
    void loadTargets();
  }, [loadTargets]);

  const activeTarget = React.useMemo(
    () => targets.find((t) => String(t.client.id) === selectedClientId) ?? null,
    [targets, selectedClientId]
  );

  React.useEffect(() => {
    if (activeTarget) {
      setLocalDeviceId(activeTarget.subscription.deviceId || `SIM-DEV-${activeTarget.client.id}`);
      setManualActivationCode(activeTarget.subscription.activationCode);
      try {
        const raw = localStorage.getItem(`cloud_sub_sim_bound_${activeTarget.client.id}`);
        setPersistedBinding(raw ? JSON.parse(raw) : null);
      } catch {
        setPersistedBinding(null);
      }
    } else {
      setLocalDeviceId('');
      setManualActivationCode('');
      setPersistedBinding(null);
    }
    setReceivedCommands([]);
    setCommandVerifications({});
    setSelectedCommandId(null);
    setLastExchange(null);
    setVerificationWarning(null);
    setConnectionState('idle');
  }, [activeTarget?.client.id]);

  const authHeaders = React.useMemo(() => {
    if (!activeTarget) return null;
    return {
      domain: activeTarget.subscription.domain,
      activationCode: manualActivationCode.trim() || activeTarget.subscription.activationCode,
      deviceId: localDeviceId.trim(),
    };
  }, [activeTarget, localDeviceId, manualActivationCode]);

  const deviceIdLast4 = React.useMemo(() => {
    const trimmed = localDeviceId.trim();
    if (!trimmed) return '—';
    return trimmed.slice(-4);
  }, [localDeviceId]);

  const recordExchangeOutcome = (
    actionLabel: string,
    exchange: SimulatorHttpExchange,
    errorCode?: string,
    errorMessage?: string,
    verification?: SignatureVerificationResult
  ) => {
    setLastExchange(exchange);

    if (exchange.ok) {
      if (verification && !verification.verified) {
        setConnectionState('untrusted');
        const msg = verification.message || 'فشل التحقق من التوقيع الرقمي Ed25519.';
        setVerificationWarning(msg);
        appendLog({
          kind: 'error',
          title: `رفض التحقق الرقمي: ${actionLabel}`,
          detail: `${exchange.method} ${exchange.endpoint} — ${verification.reason}: ${msg}`,
          httpStatus: exchange.httpStatus,
        });
        toast({
          variant: 'destructive',
          title: 'استجابة غير موثوقة',
          description: msg,
        });
        return false;
      }

      setVerificationWarning(null);
      setConnectionState('connected');
      setLastSuccessAt(exchange.timestamp);
      appendLog({
        kind: 'response',
        title: `نجاح: ${actionLabel}`,
        detail: `${exchange.method} ${exchange.endpoint} → HTTP ${exchange.httpStatus}`,
        httpStatus: exchange.httpStatus,
      });
      return true;
    }

    setVerificationWarning(null);
    const isMissing = errorCode === 'ENDPOINT_NOT_IMPLEMENTED';
    setConnectionState(isMissing ? 'unavailable' : 'error');
    appendLog({
      kind: 'error',
      title: isMissing ? `نقطة النهاية غير متوفرة: ${actionLabel}` : `فشل: ${actionLabel}`,
      detail: `${exchange.method} ${exchange.endpoint} — ${errorCode || 'ERROR'}: ${errorMessage || ''}`,
      httpStatus: exchange.httpStatus,
    });
    toast({
      variant: 'destructive',
      title: isMissing ? 'واجهة البروتوكول غير منفّذة بعد' : `فشل ${actionLabel}`,
      description: errorMessage || 'تعذر تنفيذ الطلب.',
    });
    return false;
  };

  const runSync = async () => {
    if (!authHeaders) return;
    setIsSending(true);
    appendLog({
      kind: 'request',
      title: 'إرسال طلب مزامنة الاشتراك',
      detail: 'POST /api/local/subscription/sync',
    });

    try {
      const result = await localProtocolApi.syncSubscription(authHeaders);
      const ok = recordExchangeOutcome(
        'مزامنة الاشتراك',
        result.exchange,
        result.error?.errorCode,
        result.error?.message,
        result.verification
      );
      if (
        ok &&
        activeTarget &&
        result.envelope?.data.subscription.bindingStatus === 'bound'
      ) {
        const saved = {
          domain: activeTarget.subscription.domain,
          deviceId: authHeaders.deviceId,
          boundAt: result.exchange.timestamp,
        };
        setPersistedBinding(saved);
        try {
          localStorage.setItem(
            `cloud_sub_sim_bound_${activeTarget.client.id}`,
            JSON.stringify(saved)
          );
        } catch {
          // Ignore storage quota errors
        }
      }
    } finally {
      setIsSending(false);
    }
  };

  const runWanCheck = async () => {
    if (!authHeaders) return;
    setIsSending(true);
    appendLog({
      kind: 'request',
      title: 'إرسال طلب فحص WAN',
      detail: 'POST /api/local/wan-check',
    });

    try {
      const result = await localProtocolApi.wanCheck(authHeaders);
      recordExchangeOutcome(
        'فحص WAN',
        result.exchange,
        result.error?.errorCode,
        result.error?.message,
        result.verification
      );
    } finally {
      setIsSending(false);
    }
  };

  const runPollPending = async () => {
    if (!authHeaders) return;
    setIsSending(true);
    appendLog({
      kind: 'request',
      title: 'استعلام عن الأوامر المعلقة',
      detail: 'GET /api/local/commands/pending',
    });

    try {
      const result = await localProtocolApi.pollPendingCommands(authHeaders);
      if (result.envelope) {
        setCommandVerifications(result.commandVerifications ?? {});
        const commands = result.envelope.data.commands;
        setReceivedCommands(commands);
        setSelectedCommandId(commands[0]?.commandId ?? null);
      }

      const ok = recordExchangeOutcome(
        'جلب الأوامر المعلقة',
        result.exchange,
        result.error?.errorCode,
        result.error?.message,
        result.verification
      );
      if (ok && result.envelope) {
        const commands = result.envelope.data.commands;
        appendLog({
          kind: 'command',
          title: `تم استلام والتحقق من ${commands.length} أمر/أوامر`,
          detail:
            commands.length > 0
              ? `المعرّفات: ${commands.map((c) => `#${c.commandId} (${c.type})`).join(', ')}`
              : 'لا توجد أوامر معلقة حالياً.',
        });
      }
    } finally {
      setIsSending(false);
    }
  };

  const handleAcknowledgeDelivered = async (command: SignedRemoteCommand) => {
    if (!authHeaders) return;
    setIsSending(true);
    appendLog({
      kind: 'request',
      title: `تأكيد استلام الأمر #${command.commandId}`,
      detail: `POST /api/local/commands/${command.commandId}/delivered`,
    });

    try {
      const result = await localProtocolApi.acknowledgeDelivered(
        authHeaders,
        command.commandId,
        new Date().toISOString()
      );
      const ok = recordExchangeOutcome(
        `تأكيد استلام #${command.commandId}`,
        result.exchange,
        result.error?.errorCode,
        result.error?.message
      );
      if (ok) {
        setReceivedCommands((prev) =>
          prev.map((item) =>
            item.commandId === command.commandId ? { ...item, status: 'delivered' } : item
          )
        );
        appendLog({
          kind: 'delivered',
          title: `تحديث حالة الأمر #${command.commandId} إلى delivered`,
          detail: `توقيت الاستلام: ${result.envelope?.data.deliveredAt ?? '—'}`,
        });
      }
    } finally {
      setIsSending(false);
    }
  };

  const handleSimulateExecution = async (outcome: 'executed' | 'failed') => {
    if (!authHeaders || selectedCommandId === null) return;
    setIsSending(true);

    const payload =
      outcome === 'executed'
        ? {
            status: 'executed' as const,
            executedAt: new Date().toISOString(),
            result: {
              success: true as const,
              message: successMessage.trim() || 'Command executed locally',
            },
          }
        : {
            status: 'failed' as const,
            executedAt: new Date().toISOString(),
            result: {
              success: false as const,
              errorCode: failureErrorCode.trim() || 'EXECUTION_FAILED',
              message: failureMessage.trim() || 'Simulated local execution failure',
            },
          };

    appendLog({
      kind: 'request',
      title: `إرسال نتيجة تنفيذ الأمر #${selectedCommandId} (${outcome})`,
      detail: `POST /api/local/commands/${selectedCommandId}/executed`,
    });

    try {
      const result = await localProtocolApi.reportExecuted(authHeaders, selectedCommandId, payload);
      const ok = recordExchangeOutcome(
        `تقرير تنفيذ #${selectedCommandId}`,
        result.exchange,
        result.error?.errorCode,
        result.error?.message
      );
      if (ok) {
        setReceivedCommands((prev) =>
          prev.map((item) =>
            item.commandId === selectedCommandId ? { ...item, status: outcome } : item
          )
        );
        appendLog({
          kind: outcome === 'executed' ? 'executed' : 'error',
          title: `أُغلقت حالة الأمر #${selectedCommandId} كـ ${outcome}`,
          detail: payload.result.message,
        });
      }
    } finally {
      setIsSending(false);
    }
  };

  const selectedCommand = React.useMemo(
    () => receivedCommands.find((c) => c.commandId === selectedCommandId) ?? null,
    [receivedCommands, selectedCommandId]
  );

  const selectedCommandVerification = selectedCommand
    ? commandVerifications[selectedCommand.commandId]
    : undefined;
  const isSelectedCommandVerified = Boolean(selectedCommandVerification?.verified);
  const canExecuteSelected =
    Boolean(selectedCommand) &&
    isSelectedCommandVerified &&
    canSimulateExecution(selectedCommand!.status);

  const connectionBadge: { status: StatusType; label: string } =
    connectionState === 'connected'
      ? { status: 'active', label: 'متصل بالسحابة وموثّق' }
      : connectionState === 'untrusted'
        ? { status: 'error', label: 'استجابة غير موثوقة (فشل التوقيع)' }
        : connectionState === 'unavailable'
          ? { status: 'warning', label: 'واجهة /api/local غير متوفرة بعد' }
          : connectionState === 'error'
            ? { status: 'error', label: 'خطأ في الاتصال / المصادقة' }
            : { status: 'inactive', label: 'في انتظار الاختبار' };

  return (
    <AppLayout
      navItems={APP_NAV_ITEMS}
      activeNavId="local-simulator"
      onSelectNav={navigateByNavId}
      brandTitle="إدارة الاشتراكات السحابية"
    >
      <div className="space-y-6">
        <PageHeader
          title="محاكي المنظومة المحلية"
          description="أداة تطوير لاختبار بروتوكول التواصل الرسمي (/api/local/*) بين المنظومة المحلية ومنظومة الاشتراكات السحابية."
          actions={
            <Button variant="outline" onClick={() => void loadTargets()} disabled={isLoadingTargets}>
              <RefreshCw className="h-4 w-4" />
              <span>تحديث قائمة الاشتراكات</span>
            </Button>
          }
        />

        {!hasConfiguredPublicKeys && (
          <Alert variant="warning">
            <ShieldAlert className="h-4 w-4" />
            <AlertTitle>المفتاح العام للسحابة (Ed25519) غير مهيأ</AlertTitle>
            <AlertDescription>
              لم يتم ضبط <code>VITE_CLOUD_PUBLIC_KEY</code> أو <code>VITE_CLOUD_PUBLIC_KEYS</code>. لن يقبل المحاكي أي استجابة أو أمر كموثوق حتى يتم توفير المفتاح العام السحابي.
            </AlertDescription>
          </Alert>
        )}

        {verificationWarning && (
          <Alert variant="destructive">
            <ShieldAlert className="h-4 w-4" />
            <AlertTitle>فشل التحقق من التوقيع الرقمي</AlertTitle>
            <AlertDescription>{verificationWarning}</AlertDescription>
          </Alert>
        )}

        {connectionState === 'unavailable' && (
          <Alert variant="warning">
            <ShieldAlert className="h-4 w-4" />
            <AlertTitle>نقاط نهاية البروتوكول غير منفّذة بعد على الخادم</AlertTitle>
            <AlertDescription>
              يرسل المحاكي الطلبات الفعلية وفق المواصفة المعتمدة (`/api/local/*`)، وقد استجاب الخادم بعدم توفر المسار حالياً (`404`). عند تنفيذ API البروتوكول في الخلفية سيعمل المحاكي مباشرة دون أي تعديل.
            </AlertDescription>
          </Alert>
        )}

        {isLoadingTargets ? (
          <LoadingState variant="skeleton" rows={5} />
        ) : targets.length === 0 ? (
          <EmptyState
            title="لا توجد اشتراكات متاحة للمحاكاة"
            description="أنشئ عميلاً واشتراكاً فعلياً أولاً من صفحات الإدارة لاختبار التواصل من خلاله."
            icon={<MonitorSmartphone className="h-5 w-5" />}
            action={
              <Button asChild>
                <a href="/subscriptions/new">إنشاء اشتراك جديد</a>
              </Button>
            }
          />
        ) : (
          <div className="space-y-6">
            {/* Section A: Local System Identity */}
            <div className="grid gap-5 lg:grid-cols-12">
              <ContentCard
                className="lg:col-span-5"
                title="أ. هوية المنظومة المحلية"
                description="اختر عميلاً واشتراكاً فعلياً لمحاكاة الترويسات المرسلة إلى السحابة."
                icon={<MonitorSmartphone className="h-4 w-4" />}
              >
                <div className="space-y-4">
                  <FormField id="sim-target" label="العميل / الاشتراك المستهدف">
                    <Select value={selectedClientId} onValueChange={setSelectedClientId}>
                      <SelectTrigger id="sim-target">
                        <SelectValue placeholder="اختر عميلاً" />
                      </SelectTrigger>
                      <SelectContent>
                        {targets.map((item) => (
                          <SelectItem key={item.client.id} value={String(item.client.id)}>
                            {item.client.name} — {item.subscription.domain}
                          </SelectItem>
                        ))}
                      </SelectContent>
                    </Select>
                  </FormField>

                  <FormField
                    id="sim-device-id"
                    label="معرّف الجهاز المحلي (X-Device-Id)"
                    description="يمكنك تغييره لاختبار ربط الجهاز أو حالة عدم التطابق (403)."
                  >
                    <Input
                      id="sim-device-id"
                      dir="ltr"
                      className="text-end font-mono text-xs"
                      value={localDeviceId}
                      onChange={(e) => setLocalDeviceId(e.target.value)}
                    />
                  </FormField>

                  <FormField
                    id="sim-activation-code"
                    label="كود التفعيل المؤقت / الدائم (X-Activation-Code)"
                    description="أدخل أو الصق رمز التفعيل لتجربة التفعيل الأولي أو انتهاء الصلاحية."
                  >
                    <Input
                      id="sim-activation-code"
                      dir="ltr"
                      className="text-end font-mono text-xs"
                      value={manualActivationCode}
                      onChange={(e) => setManualActivationCode(e.target.value)}
                    />
                  </FormField>

                  <div className="flex flex-wrap items-center justify-between gap-2 rounded-md border border-border bg-muted/40 px-3 py-2 text-xs">
                    <span className="text-muted-foreground">نهاية رقم الجهاز للتحقق الهاتفي:</span>
                    <span dir="ltr" className="font-mono text-sm font-bold text-foreground">
                      {deviceIdLast4}
                    </span>
                  </div>
                </div>
              </ContentCard>

              <InfoCard
                className="lg:col-span-7"
                title="حالة التركيب المحلي والاتصال"
                description="تُقرأ بيانات الاشتراك من السحابة وتُستخدم لبناء ترويسات المصادقة"
                icon={<Activity className="h-4 w-4" />}
                status={<StatusBadge status={connectionBadge.status} label={connectionBadge.label} />}
                items={[
                  { label: 'اسم العميل', value: activeTarget?.client.name || '—' },
                  {
                    label: 'معرّف الجهاز المرسل',
                    value: (
                      <span dir="ltr" className="font-mono text-xs">
                        {localDeviceId || '—'}
                      </span>
                    ),
                  },
                  {
                    label: 'حالة الاتصال',
                    value: (
                      <StatusBadge
                        status={connectionBadge.status}
                        label={connectionBadge.label}
                      />
                    ),
                  },
                  { label: 'آخر اتصال ناجح', value: formatDateTime(lastSuccessAt) },
                  {
                    label: 'التخزين المحلي الدائم',
                    value: persistedBinding ? (
                      <div className="flex flex-wrap items-center gap-2">
                        <StatusBadge status="active" label="محفوظ محلياً" />
                        <Button
                          type="button"
                          variant="ghost"
                          size="sm"
                          onClick={() => {
                            if (activeTarget) {
                              localStorage.removeItem(
                                `cloud_sub_sim_bound_${activeTarget.client.id}`
                              );
                            }
                            setPersistedBinding(null);
                          }}
                        >
                          مسح
                        </Button>
                      </div>
                    ) : (
                      <StatusBadge status="inactive" label="غير مفعّل بعد" />
                    ),
                  },
                  ...(activeTarget?.subscription.bindingStatus === 'unbound' &&
                  activeTarget.subscription.activationExpiresAt
                    ? [
                        {
                          label: 'انتهاء كود التفعيل المؤقت',
                          value: formatDateTime(activeTarget.subscription.activationExpiresAt),
                        },
                      ]
                    : []),
                  {
                    label: 'حالة الاشتراك الحالية',
                    value: activeTarget ? (
                      <StatusBadge
                        status={subscriptionStatusMap[activeTarget.subscription.status].status}
                        label={subscriptionStatusMap[activeTarget.subscription.status].label}
                      />
                    ) : (
                      '—'
                    ),
                  },
                ]}
              />
            </div>

            {/* Section B: Cloud Communication */}
            <ContentCard
              title="ب. التواصل مع السحابة (Cloud Communication)"
              description="إرسال الطلبات الفعلية وفق المسارات والترويسات المعتمدة في البروتوكول."
              icon={<Globe className="h-4 w-4" />}
              actions={
                <div className="flex flex-wrap items-center gap-2">
                  <Button
                    size="sm"
                    onClick={() => void runSync()}
                    disabled={isSending || !localDeviceId.trim()}
                  >
                    <RefreshCw className="h-3.5 w-3.5" />
                    <span>مزامنة الاشتراك (Sync)</span>
                  </Button>
                  <Button
                    size="sm"
                    variant="secondary"
                    onClick={() => void runWanCheck()}
                    disabled={isSending || !localDeviceId.trim()}
                  >
                    <Globe className="h-3.5 w-3.5" />
                    <span>فحص WAN</span>
                  </Button>
                  <Button
                    size="sm"
                    variant="outline"
                    onClick={() => void runPollPending()}
                    disabled={isSending || !localDeviceId.trim()}
                  >
                    <Send className="h-3.5 w-3.5" />
                    <span>جلب الأوامر المعلقة</span>
                  </Button>
                </div>
              }
            >
              {!lastExchange ? (
                <EmptyState
                  title="لم يُرسل أي طلب بعد"
                  description="اضغط على أحد أزرار التواصل أعلاه لإرسال طلب فعلي وعرض تفاصيل الطلب والاستجابة هنا."
                />
              ) : (
                <div className="grid gap-4 lg:grid-cols-2">
                  <JsonViewer
                    title={`الطلب المرسل (${lastExchange.method} ${lastExchange.endpoint})`}
                    value={{
                      headers: lastExchange.headers,
                      ...(lastExchange.requestBody !== undefined
                        ? { body: lastExchange.requestBody }
                        : {}),
                    }}
                  />
                  <JsonViewer
                    title={`استجابة الخادم (HTTP ${lastExchange.httpStatus ?? 'Network Error'})`}
                    value={lastExchange.responseBody}
                  />
                </div>
              )}
            </ContentCard>

            {/* Sections C & D: Command Reception & Execution Simulation */}
            <div className="grid gap-5 lg:grid-cols-12">
              <ContentCard
                className="lg:col-span-7"
                title="ج. استقبال الأوامر (Command Reception)"
                description="عرض الأوامر المستلمة من GET /api/local/commands/pending وتأكيد استلامها."
                icon={<Terminal className="h-4 w-4" />}
              >
                {receivedCommands.length === 0 ? (
                  <EmptyState
                    title="لا توجد أوامر مستلمة"
                    description="استخدم زر «جلب الأوامر المعلقة» أعلاه لاستلام الأوامر المعلقة من السحابة."
                  />
                ) : (
                  <div className="space-y-3">
                    {receivedCommands.map((cmd) => {
                      const badge = commandStatusMap[cmd.status];
                      const verification = commandVerifications[cmd.commandId];
                      const isVerified = Boolean(verification?.verified);
                      const isSelected = cmd.commandId === selectedCommandId;
                      return (
                        <div
                          key={cmd.commandId}
                          onClick={() => setSelectedCommandId(cmd.commandId)}
                          className={`cursor-pointer rounded-control border p-4 transition-colors ${
                            isSelected
                              ? 'border-primary bg-primary-subtle/30'
                              : 'border-border bg-card hover:bg-muted/30'
                          }`}
                        >
                          <div className="flex flex-wrap items-center justify-between gap-2">
                            <div className="flex items-center gap-2">
                              <span className="font-mono text-sm font-bold text-foreground">
                                #{cmd.commandId}
                              </span>
                              <span className="rounded-badge bg-secondary px-2 py-0.5 font-mono text-xs text-secondary-foreground">
                                {cmd.type}
                              </span>
                              <StatusBadge
                                status={isVerified ? 'active' : 'error'}
                                label={isVerified ? 'توقيع موثوق' : 'توقيع غير موثوق'}
                              />
                            </div>
                            <div className="flex items-center gap-2">
                              <StatusBadge status={badge.status} label={badge.label} />
                              <Button
                                type="button"
                                size="sm"
                                variant="outline"
                                disabled={
                                  isSending || !isVerified || !canAcknowledgeDelivery(cmd.status)
                                }
                                onClick={(e) => {
                                  e.stopPropagation();
                                  void handleAcknowledgeDelivered(cmd);
                                }}
                              >
                                تأكيد الاستلام (delivered)
                              </Button>
                            </div>
                          </div>
                          {!isVerified && verification?.message && (
                            <p className="mt-1.5 text-xs font-medium text-destructive">
                              {verification.message}
                            </p>
                          )}
                          <p className="mt-1.5 text-xs text-muted-foreground">
                            تاريخ الإنشاء: {formatDateTime(cmd.createdAt)}
                          </p>
                          <JsonViewer className="mt-3" value={cmd.payload} />
                        </div>
                      );
                    })}
                  </div>
                )}
              </ContentCard>

              <ContentCard
                className="lg:col-span-5"
                title="د. محاكاة تنفيذ الأمر (Execution Simulation)"
                description="إرسال نتيجة تنفيذ الأمر المحدد إلى POST /api/local/commands/:id/executed."
                icon={<CheckCircle2 className="h-4 w-4" />}
              >
                {!selectedCommand ? (
                  <EmptyState
                    title="لم يُحدد أمر للتنفيذ"
                    description="اختر أمراً من قسم «استقبال الأوامر» لمحاكاة نجاحه أو فشله."
                  />
                ) : (
                  <div className="space-y-4">
                    <div className="rounded-control border bg-muted/30 px-3.5 py-2.5 text-sm">
                      الأمر المحدد:{' '}
                      <span className="font-mono font-bold">
                        #{selectedCommand.commandId} ({selectedCommand.type})
                      </span>
                    </div>

                    {!isSelectedCommandVerified ? (
                      <Alert variant="destructive">
                        <AlertDescription>
                          {selectedCommandVerification?.message ||
                            'لا يمكن محاكاة تنفيذ أمر لم ينجح التحقق من توقيعه الرقمي.'}
                        </AlertDescription>
                      </Alert>
                    ) : selectedCommand.status === 'pending' ? (
                      <Alert variant="warning">
                        <AlertDescription>
                          يجب تأكيد استلام الأمر (delivered) أولاً قبل محاكاة التنفيذ.
                        </AlertDescription>
                      </Alert>
                    ) : (selectedCommand.status === 'executed' ||
                        selectedCommand.status === 'failed') && (
                      <Alert>
                        <AlertDescription>
                          تم إغلاق هذا الأمر بحالة ({selectedCommand.status}) ولا يمكن إعادة إرسال نتيجة التنفيذ.
                        </AlertDescription>
                      </Alert>
                    )}

                    <FormField id="sim-success-msg" label="رسالة النجاح (result.message)">
                      <Input
                        id="sim-success-msg"
                        value={successMessage}
                        onChange={(e) => setSuccessMessage(e.target.value)}
                        disabled={isSending || !canExecuteSelected}
                      />
                    </FormField>

                    <Button
                      className="w-full"
                      variant="success"
                      disabled={isSending || !canExecuteSelected}
                      onClick={() => void handleSimulateExecution('executed')}
                    >
                      <CheckCircle2 className="h-4 w-4" />
                      <span>محاكاة نجاح التنفيذ (executed)</span>
                    </Button>

                    <div className="border-t pt-4 space-y-3">
                      <FormField id="sim-err-code" label="كود الخطأ (result.errorCode)">
                        <Input
                          id="sim-err-code"
                          dir="ltr"
                          className="text-end font-mono text-xs"
                          value={failureErrorCode}
                          onChange={(e) => setFailureErrorCode(e.target.value)}
                          disabled={isSending || !canExecuteSelected}
                        />
                      </FormField>
                      <FormField id="sim-err-msg" label="رسالة الفشل (result.message)">
                        <Input
                          id="sim-err-msg"
                          value={failureMessage}
                          onChange={(e) => setFailureMessage(e.target.value)}
                          disabled={isSending || !canExecuteSelected}
                        />
                      </FormField>
                      <Button
                        className="w-full"
                        variant="destructive"
                        disabled={isSending || !canExecuteSelected}
                        onClick={() => void handleSimulateExecution('failed')}
                      >
                        <XCircle className="h-4 w-4" />
                        <span>محاكاة فشل التنفيذ (failed)</span>
                      </Button>
                    </div>
                  </div>
                )}
              </ContentCard>
            </div>

            {/* Section E: Communication Log */}
            <ContentCard
              title="هـ. سجل التواصل (Communication Log)"
              description="تسلسل زمني لجميع الطلبات والاستجابات والأوامر وتأكيدات الاستلام والتنفيذ والأخطاء."
              icon={<Activity className="h-4 w-4" />}
              actions={
                logs.length > 0 ? (
                  <Button variant="ghost" size="sm" onClick={() => setLogs([])}>
                    مسح السجل
                  </Button>
                ) : undefined
              }
            >
              {logs.length === 0 ? (
                <EmptyState
                  title="سجل التواصل فارغ"
                  description="ستظهر هنا كل محاولات الاتصال والأوامر والردود بترتيب زمني."
                />
              ) : (
                <div className="divide-y divide-border rounded-control border">
                  {logs.map((entry) => {
                    const badge = logKindMap[entry.kind];
                    return (
                      <div
                        key={entry.id}
                        className="flex flex-col gap-1.5 px-4 py-3 sm:flex-row sm:items-center sm:justify-between"
                      >
                        <div className="flex items-start gap-3">
                          <StatusBadge status={badge.status} label={badge.label} />
                          <div>
                            <p className="text-sm font-medium text-foreground">{entry.title}</p>
                            <p dir="ltr" className="text-start font-mono text-xs text-muted-foreground">
                              {entry.detail}
                            </p>
                          </div>
                        </div>
                        <span className="shrink-0 text-xs text-muted-foreground tabular-nums">
                          {formatDateTime(entry.timestamp)}
                        </span>
                      </div>
                    );
                  })}
                </div>
              )}
            </ContentCard>
          </div>
        )}
      </div>
    </AppLayout>
  );
}
