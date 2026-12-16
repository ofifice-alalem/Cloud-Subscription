import * as React from 'react';
import {
  Activity,
  CheckCircle2,
  Globe,
  KeyRound,
  MonitorSmartphone,
  RefreshCw,
  Send,
  ShieldAlert,
  Terminal,
  Wifi,
  WifiOff,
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
  Switch,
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
  maskActivationCode,
  type SignatureVerificationResult,
} from '@/lib/protocol-crypto';
import { activationRequestsApi } from '@/services/activation-requests.api';
import { clientsApi } from '@/services/clients.api';
import { localProtocolApi } from '@/services/local-protocol.api';
import { subscriptionsApi } from '@/services/subscriptions.api';
import type { ActivationRequestStatus } from '@/types/activation-request';
import type { Client } from '@/types/client';
import type {
  CommunicationLogEntry,
  CommunicationLogKind,
  KillSwitchPayload,
  RemoteCommandStatus,
  SignedRemoteCommand,
  SimulatorHttpExchange,
  SubscriptionSyncResponseData,
  SyncPackagePayload,
  WanCheckDenialReason,
  WanCheckResponseData,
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
    activationCode?: string;
    boundAt: string;
  } | null>(null);
  const [localServiceState, setLocalServiceState] = React.useState<{
    subscriptionServicesActive: boolean;
    lanInternalActive: boolean;
    appliedCommandIds: number[];
    lastAppliedCommandId: number | null;
    lastKillSwitchReason: string | null;
    updatedAt: string;
  }>({
    subscriptionServicesActive: true,
    lanInternalActive: true,
    appliedCommandIds: [],
    lastAppliedCommandId: null,
    lastKillSwitchReason: null,
    updatedAt: new Date().toISOString(),
  });

  // 3-Scenario Tabs + Online/Offline toggle for Commands tab
  const [activeTab, setActiveTab] = React.useState<'onboarding' | 'wan' | 'commands'>('onboarding');
  const [isLocalOnline, setIsLocalOnline] = React.useState(true);

  // Tab 1 (New Customer Onboarding) state
  const [onboardDeviceId, setOnboardDeviceId] = React.useState(
    () => `POS-NEW-${Math.floor(1000 + Math.random() * 9000)}`
  );
  const [onboardPhone, setOnboardPhone] = React.useState('');
  const [onboardName, setOnboardName] = React.useState('');
  const [onboardReqId, setOnboardReqId] = React.useState<number | null>(null);
  const [onboardStatus, setOnboardStatus] = React.useState<ActivationRequestStatus | null>(null);
  const [onboardDomain, setOnboardDomain] = React.useState<string | null>(null);
  const [onboardExpiresAt, setOnboardExpiresAt] = React.useState<string | null>(null);
  const [onboardConfirmInput, setOnboardConfirmInput] = React.useState('');
  const [onboardCompletedInfo, setOnboardCompletedInfo] = React.useState<{
    clientId: number;
    domain: string;
    deviceId: string;
  } | null>(null);
  const [isOnboardBusy, setIsOnboardBusy] = React.useState(false);

  // Connection & protocol runtime state
  const [connectionState, setConnectionState] = React.useState<
    'idle' | 'connected' | 'untrusted' | 'unavailable' | 'error'
  >('idle');
  const [lastSuccessAt, setLastSuccessAt] = React.useState<string | null>(null);
  const [verificationWarning, setVerificationWarning] = React.useState<string | null>(null);
  const [isSending, setIsSending] = React.useState(false);

  // Protocol exchange viewer & received commands
  const [lastExchange, setLastExchange] = React.useState<SimulatorHttpExchange | null>(null);
  const [lastWanData, setLastWanData] = React.useState<WanCheckResponseData | null>(null);
  const [lastSyncData, setLastSyncData] = React.useState<SubscriptionSyncResponseData | null>(null);
  const [lastErrorData, setLastErrorData] = React.useState<{
    actionLabel: string;
    errorCode?: string;
    message?: string;
    httpStatus?: number;
  } | null>(null);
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
      let saved: {
        domain: string;
        deviceId: string;
        activationCode?: string;
        boundAt: string;
      } | null = null;
      try {
        const raw = localStorage.getItem(`cloud_sub_sim_bound_${activeTarget.client.id}`);
        saved = raw ? JSON.parse(raw) : null;
      } catch {
        saved = null;
      }
      setPersistedBinding(saved);
      try {
        const rawSvc = localStorage.getItem(
          `cloud_sub_sim_service_state_${activeTarget.client.id}`
        );
        if (rawSvc) {
          setLocalServiceState(JSON.parse(rawSvc));
        } else {
          setLocalServiceState({
            subscriptionServicesActive: activeTarget.subscription.status === 'active',
            lanInternalActive: true,
            appliedCommandIds: [],
            lastAppliedCommandId: null,
            lastKillSwitchReason: null,
            updatedAt: new Date().toISOString(),
          });
        }
      } catch {
        setLocalServiceState({
          subscriptionServicesActive: activeTarget.subscription.status === 'active',
          lanInternalActive: true,
          appliedCommandIds: [],
          lastAppliedCommandId: null,
          lastKillSwitchReason: null,
          updatedAt: new Date().toISOString(),
        });
      }
      setLocalDeviceId(
        saved?.deviceId || activeTarget.subscription.deviceId || `SIM-DEV-${activeTarget.client.id}`
      );
      setManualActivationCode('');
    } else {
      setLocalDeviceId('');
      setManualActivationCode('');
      setPersistedBinding(null);
    }
    setReceivedCommands([]);
    setCommandVerifications({});
    setSelectedCommandId(null);
    setLastExchange(null);
    setLastWanData(null);
    setLastSyncData(null);
    setLastErrorData(null);
    setVerificationWarning(null);
    setConnectionState('idle');
  }, [activeTarget?.client.id]);

  const authHeaders = React.useMemo(() => {
    if (!activeTarget) return null;
    return {
      domain: persistedBinding?.domain || activeTarget.subscription.domain,
      activationCode: manualActivationCode.trim() || persistedBinding?.activationCode || '',
      deviceId: localDeviceId.trim(),
    };
  }, [activeTarget, localDeviceId, manualActivationCode, persistedBinding]);

  const deviceIdLast4 = React.useMemo(() => {
    const trimmed = localDeviceId.trim();
    if (!trimmed) return '—';
    return trimmed.slice(-4);
  }, [localDeviceId]);

  const handleSimulateNewDevice = () => {
    const suffix = Math.floor(1000 + Math.random() * 9000);
    setLocalDeviceId(`POS-DEV-${suffix}`);
    setManualActivationCode('');
    if (activeTarget) {
      localStorage.removeItem(`cloud_sub_sim_bound_${activeTarget.client.id}`);
    }
    setPersistedBinding(null);
    setConnectionState('idle');
    toast({
      title: 'تمت محاكاة جهاز عميل جديد',
      description: `نهاية رقم الجهاز الجديد هي ${suffix}. أدخل رمز التفعيل المؤقت الصادر من السحابة ثم اضغط مزامنة.`,
    });
  };

  const handleSubmitOnboarding = async () => {
    if (!onboardDeviceId.trim() || !onboardPhone.trim()) {
      toast({
        variant: 'destructive',
        title: 'بيانات ناقصة',
        description: 'يرجى إدخال رقم الهاتف ومعرّف الجهاز.',
      });
      return;
    }

    setIsOnboardBusy(true);
    try {
      const created = await activationRequestsApi.submitFromLocal({
        deviceId: onboardDeviceId.trim(),
        phone: onboardPhone.trim(),
        clientName: onboardName.trim() || undefined,
      });
      setOnboardReqId(created.id);
      setOnboardStatus(created.status);
      setOnboardDomain(null);
      setOnboardExpiresAt(null);
      setOnboardConfirmInput('');
      setOnboardCompletedInfo(null);
      appendLog({
        kind: 'request',
        title: `إرسال طلب ربط جديد (#${created.id})`,
        detail: `الهاتف: ${created.phone} — نهاية الجهاز: ***${created.deviceLast4}`,
      });
      toast({
        title: 'تم إرسال طلب الربط إلى السحابة',
        description: `رقم الطلب #${created.id} — افتح صفحة «طلبات التفعيل» في السحابة لإصدار الرمز.`,
      });
    } catch (error) {
      const message = error instanceof ApiError ? error.message : 'تعذر إرسال طلب الربط.';
      toast({ variant: 'destructive', title: 'فشل إرسال الطلب', description: message });
    } finally {
      setIsOnboardBusy(false);
    }
  };

  const handleCheckOnboardingStatus = async () => {
    if (!onboardReqId || !onboardDeviceId.trim()) return;
    setIsOnboardBusy(true);
    try {
      const res = await activationRequestsApi.getLocalStatus(
        onboardReqId,
        onboardDeviceId.trim()
      );
      setOnboardStatus(res.status);
      setOnboardDomain(res.domain);
      setOnboardExpiresAt(res.expiresAt);
      appendLog({
        kind: 'response',
        title: `تحديث حالة الطلب #${onboardReqId}: ${res.status}`,
        detail:
          res.status === 'code_issued'
            ? `تم إصدار رمز مؤقت للدومين ${res.domain} — تواصل مع المسؤول لاستلامه.`
            : 'بانتظار إجراء المسؤول في السحابة',
      });
    } catch (error) {
      const message = error instanceof ApiError ? error.message : 'تعذر جلب حالة الطلب.';
      toast({ variant: 'destructive', title: 'تعذر التحديث', description: message });
    } finally {
      setIsOnboardBusy(false);
    }
  };

  const handleConfirmOnboarding = async () => {
    if (!onboardReqId || !onboardDeviceId.trim() || !onboardConfirmInput.trim()) return;
    setIsOnboardBusy(true);
    try {
      const confirmed = await activationRequestsApi.confirmFromLocal(onboardReqId, {
        deviceId: onboardDeviceId.trim(),
        pairingCode: onboardConfirmInput.trim(),
      });
      setOnboardStatus('completed');
      setOnboardCompletedInfo({
        clientId: confirmed.clientId,
        domain: confirmed.domain,
        deviceId: confirmed.deviceId,
      });
      try {
        localStorage.setItem(
          `cloud_sub_sim_bound_${confirmed.clientId}`,
          JSON.stringify({
            domain: confirmed.domain,
            deviceId: confirmed.deviceId,
            activationCode: confirmed.activationCode,
            boundAt: new Date().toISOString(),
          })
        );
      } catch {
        // Ignore storage errors
      }
      await loadTargets();
      setSelectedClientId(String(confirmed.clientId));
      appendLog({
        kind: 'response',
        title: `تم الربط النهائي وإضافة العميل (#${confirmed.clientId})`,
        detail: `الدومين ${confirmed.domain} مربوط بالجهاز ${confirmed.deviceId}`,
      });
      toast({
        title: 'تم الربط النهائي بنجاح',
        description: 'تمت إضافة العميل والاشتراك في السحابة وحفظ الاعتماد الدائم في الجهاز.',
      });
    } catch (error) {
      const message = error instanceof ApiError ? error.message : 'فشل تأكيد الربط.';
      appendLog({
        kind: 'error',
        title: 'فشل تأكيد الربط النهائي',
        detail: message,
      });
      toast({ variant: 'destructive', title: 'فشل تأكيد الربط', description: message });
    } finally {
      setIsOnboardBusy(false);
    }
  };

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
      setLastErrorData(null);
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
    setLastWanData(null);
    setLastSyncData(null);
    setLastErrorData({
      actionLabel,
      errorCode,
      message: errorMessage,
      httpStatus: exchange.httpStatus ?? undefined,
    });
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
      if (ok && result.envelope?.data) {
        setLastSyncData(result.envelope.data);
      }
      if (
        ok &&
        activeTarget &&
        result.envelope?.data.subscription.bindingStatus === 'bound'
      ) {
        const saved = {
          domain: activeTarget.subscription.domain,
          deviceId: authHeaders.deviceId,
          activationCode: authHeaders.activationCode,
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
      const ok = recordExchangeOutcome(
        'فحص WAN',
        result.exchange,
        result.error?.errorCode,
        result.error?.message,
        result.verification
      );
      if (ok && result.envelope?.data) {
        setLastWanData(result.envelope.data);
      }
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

  const handleSimulateExecution = async (
    outcome: 'executed' | 'failed',
    overrideCommandId?: number
  ) => {
    const targetCmdId = overrideCommandId ?? selectedCommandId;
    if (!authHeaders || targetCmdId === null) return;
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
      title: `إرسال نتيجة تنفيذ الأمر #${targetCmdId} (${outcome})`,
      detail: `POST /api/local/commands/${targetCmdId}/executed`,
    });

    try {
      const result = await localProtocolApi.reportExecuted(authHeaders, targetCmdId, payload);
      const ok = recordExchangeOutcome(
        `تقرير تنفيذ #${targetCmdId}`,
        result.exchange,
        result.error?.errorCode,
        result.error?.message
      );
      if (ok) {
        const executedCmd = receivedCommands.find((item) => item.commandId === targetCmdId);
        if (outcome === 'executed' && executedCmd && activeTarget) {
          setLocalServiceState((prev) => {
            if (prev.appliedCommandIds.includes(executedCmd.commandId)) {
              return prev;
            }
            const nextState =
              executedCmd.type === 'kill_switch'
                ? {
                    subscriptionServicesActive: false,
                    lanInternalActive: true, // Preserve internal LAN network operation
                    appliedCommandIds: [...prev.appliedCommandIds, executedCmd.commandId],
                    lastAppliedCommandId: Math.max(
                      prev.lastAppliedCommandId ?? 0,
                      executedCmd.commandId
                    ),
                    lastKillSwitchReason:
                      (executedCmd.payload as KillSwitchPayload).reason ||
                      'Manual service shutdown',
                    updatedAt: new Date().toISOString(),
                  }
                : {
                    subscriptionServicesActive:
                      prev.lastAppliedCommandId === null ||
                      executedCmd.commandId > prev.lastAppliedCommandId
                        ? (executedCmd.payload as SyncPackagePayload).status === 'active'
                        : prev.subscriptionServicesActive,
                    lanInternalActive: true,
                    appliedCommandIds: [...prev.appliedCommandIds, executedCmd.commandId],
                    lastAppliedCommandId: Math.max(
                      prev.lastAppliedCommandId ?? 0,
                      executedCmd.commandId
                    ),
                    lastKillSwitchReason:
                      (executedCmd.payload as SyncPackagePayload).status === 'active'
                        ? null
                        : prev.lastKillSwitchReason,
                    updatedAt: new Date().toISOString(),
                  };
            try {
              localStorage.setItem(
                `cloud_sub_sim_service_state_${activeTarget.client.id}`,
                JSON.stringify(nextState)
              );
            } catch {
              // Ignore storage quota errors
            }
            return nextState;
          });
        }

        setReceivedCommands((prev) =>
          prev.map((item) =>
            item.commandId === targetCmdId ? { ...item, status: outcome } : item
          )
        );
        appendLog({
          kind: outcome === 'executed' ? 'executed' : 'error',
          title: `أُغلقت حالة الأمر #${targetCmdId} كـ ${outcome}`,
          detail:
            outcome === 'executed' && executedCmd?.type === 'kill_switch'
              ? 'تم إيقاف خدمات الاشتراك في المحاكي مع الحفاظ على عمل الشبكة الداخلية (LAN).'
              : payload.result.message,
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

        <div className="flex flex-wrap items-center gap-2 border-b border-border pb-3">
          <Button
            type="button"
            size="sm"
            variant={activeTab === 'onboarding' ? 'default' : 'outline'}
            onClick={() => setActiveTab('onboarding')}
          >
            <KeyRound className="h-4 w-4" />
            <span>1. طلب التفعيل الأولي (عميل جديد)</span>
          </Button>
          <Button
            type="button"
            size="sm"
            variant={activeTab === 'wan' ? 'default' : 'outline'}
            onClick={() => setActiveTab('wan')}
          >
            <Globe className="h-4 w-4" />
            <span>2. التحقق الدوري (WAN Check)</span>
          </Button>
          <Button
            type="button"
            size="sm"
            variant={activeTab === 'commands' ? 'default' : 'outline'}
            onClick={() => setActiveTab('commands')}
          >
            <Terminal className="h-4 w-4" />
            <span>3. استقبال الأوامر (متصل / غير متصل)</span>
          </Button>
        </div>

        {activeTab === 'onboarding' ? (
          <div className="grid gap-5 lg:grid-cols-12">
            <ContentCard
              className="lg:col-span-6"
              title="1. إرسال طلب ربط من جهاز عميل جديد"
              description="يحاكي تثبيت المنظومة لدى عميل جديد غير مسجل بعد في منظومة الاشتراكات."
              icon={<MonitorSmartphone className="h-4 w-4" />}
            >
              <div className="space-y-4">
                <FormField id="onboard-phone" label="رقم هاتف العميل" required>
                  <Input
                    id="onboard-phone"
                    dir="ltr"
                    className="text-end"
                    placeholder="0915555532"
                    value={onboardPhone}
                    onChange={(e) => setOnboardPhone(e.target.value)}
                  />
                </FormField>

                <FormField id="onboard-name" label="اسم المحل / العميل (اختياري)">
                  <Input
                    id="onboard-name"
                    placeholder="مثال: صيدلية الشفاء"
                    value={onboardName}
                    onChange={(e) => setOnboardName(e.target.value)}
                  />
                </FormField>

                <FormField id="onboard-device" label="معرّف الجهاز التلقائي">
                  <div className="flex items-center gap-2">
                    <Input
                      id="onboard-device"
                      dir="ltr"
                      className="flex-1 text-end font-mono text-xs"
                      value={onboardDeviceId}
                      onChange={(e) => setOnboardDeviceId(e.target.value)}
                    />
                    <Button
                      type="button"
                      variant="outline"
                      size="sm"
                      onClick={() => {
                        setOnboardDeviceId(`POS-NEW-${Math.floor(1000 + Math.random() * 9000)}`);
                        setOnboardReqId(null);
                        setOnboardStatus(null);
                        setOnboardCompletedInfo(null);
                      }}
                    >
                      جهاز جديد
                    </Button>
                  </div>
                </FormField>

                <div className="flex items-center justify-between rounded-md border border-border bg-muted/40 px-3 py-2 text-xs">
                  <span className="text-muted-foreground">نهاية رقم الجهاز للتحقق الهاتفي:</span>
                  <span dir="ltr" className="font-mono text-sm font-bold text-foreground">
                    {onboardDeviceId.trim().slice(-4) || '—'}
                  </span>
                </div>

                <Button
                  type="button"
                  onClick={() => void handleSubmitOnboarding()}
                  disabled={isOnboardBusy || !onboardPhone.trim() || !onboardDeviceId.trim()}
                >
                  <Send className="h-4 w-4" />
                  <span>طلب الربط / الاشتراك في الخدمة</span>
                </Button>
              </div>
            </ContentCard>

            <ContentCard
              className="lg:col-span-6"
              title="2. استلام الرمز المؤقت وتأكيد الربط النهائي"
              description="بعد أن يتصل المسؤول بالعميل ويصدر الرمز من صفحة «طلبات التفعيل»، يظهر الرمز هنا للنسخ والتأكيد."
              icon={<KeyRound className="h-4 w-4" />}
              actions={
                onboardReqId ? (
                  <Button
                    type="button"
                    size="sm"
                    variant="outline"
                    onClick={() => void handleCheckOnboardingStatus()}
                    disabled={isOnboardBusy}
                  >
                    <RefreshCw className="h-3.5 w-3.5" />
                    <span>التحقق من حالة الطلب #{onboardReqId}</span>
                  </Button>
                ) : null
              }
            >
              {!onboardReqId ? (
                <EmptyState
                  title="لم يُرسل طلب ربط بعد"
                  description="أدخل رقم الهاتف واضغط «طلب الربط» على اليمين لإرسال الطلب إلى صفحة «طلبات التفعيل» في السحابة."
                />
              ) : (
                <div className="space-y-4">
                  <div className="flex flex-wrap items-center justify-between gap-2 rounded-md border border-border p-3 text-sm">
                    <span>حالة الطلب #{onboardReqId}:</span>
                    <StatusBadge
                      status={
                        onboardStatus === 'completed'
                          ? 'active'
                          : onboardStatus === 'code_issued'
                            ? 'info'
                            : onboardStatus === 'expired' || onboardStatus === 'rejected'
                              ? 'error'
                              : 'pending'
                      }
                      label={
                        onboardStatus === 'completed'
                          ? 'مكتمل — تم إنشاء العميل والاشتراك'
                          : onboardStatus === 'code_issued'
                            ? 'تم إصدار الرمز المؤقت'
                            : onboardStatus === 'expired'
                              ? 'انتهت صلاحية الرمز'
                              : onboardStatus === 'rejected'
                                ? 'مرفوض'
                                : 'بانتظار مراجعة السحابة'
                      }
                    />
                  </div>

                  {onboardStatus === 'code_issued' ? (
                    <div className="space-y-3 rounded-lg border border-primary/30 bg-primary/5 p-3">
                      <p className="text-xs font-medium text-foreground">
                        تم إصدار رمز التفعيل المؤقت في السحابة (الدومين:{' '}
                        <span dir="ltr">{onboardDomain}</span>). أدخل الرمز الذي استلمته من
                        مسؤول النظام للتأكيد:
                      </p>
                      {onboardExpiresAt ? (
                        <p className="text-[11px] text-muted-foreground">
                          ينتهي في: {formatDateTime(onboardExpiresAt)}
                        </p>
                      ) : null}

                      <FormField id="onboard-confirm-code" label="أدخل رمز التفعيل المؤقت">
                        <Input
                          id="onboard-confirm-code"
                          dir="ltr"
                          className="text-end font-mono text-xs"
                          placeholder="PAIR-XXXX-XXXX"
                          value={onboardConfirmInput}
                          onChange={(e) => setOnboardConfirmInput(e.target.value)}
                        />
                      </FormField>

                      <Button
                        type="button"
                        onClick={() => void handleConfirmOnboarding()}
                        disabled={isOnboardBusy || !onboardConfirmInput.trim()}
                      >
                        <CheckCircle2 className="h-4 w-4" />
                        <span>تأكيد الربط النهائي وإضافة العميل</span>
                      </Button>
                    </div>
                  ) : null}

                  {onboardCompletedInfo ? (
                    <Alert>
                      <CheckCircle2 className="h-4 w-4" />
                      <AlertTitle>تم إنشاء العميل والاشتراك بنجاح</AlertTitle>
                      <AlertDescription>
                        تمت إضافة العميل (#{onboardCompletedInfo.clientId}) وربط الدومين{' '}
                        <span dir="ltr" className="font-mono">{onboardCompletedInfo.domain}</span>{' '}
                        بالجهاز وحفظ الاعتماد الدائم محلياً. يمكنك الآن الانتقال لتبويب «التحقق الدوري» أو «استقبال الأوامر».
                      </AlertDescription>
                    </Alert>
                  ) : null}
                </div>
              )}
            </ContentCard>
          </div>
        ) : isLoadingTargets ? (
          <LoadingState variant="skeleton" rows={5} />
        ) : targets.length === 0 ? (
          <EmptyState
            title="لا توجد اشتراكات متاحة للمحاكاة"
            description="أرسل طلب تفعيل من التبويب الأول أو أنشئ عميلاً واشتراكاً فعلياً من صفحات الإدارة أولاً."
            icon={<MonitorSmartphone className="h-5 w-5" />}
            action={
              <Button type="button" onClick={() => setActiveTab('onboarding')}>
                الانتقال إلى طلب التفعيل الأولي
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
                    <div className="flex items-center gap-2">
                      <Input
                        id="sim-device-id"
                        dir="ltr"
                        className="flex-1 text-end font-mono text-xs"
                        value={localDeviceId}
                        onChange={(e) => setLocalDeviceId(e.target.value)}
                      />
                      <Button
                        type="button"
                        variant="outline"
                        size="sm"
                        onClick={handleSimulateNewDevice}
                        disabled={isSending}
                      >
                        جهاز جديد
                      </Button>
                    </div>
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
                    value: persistedBinding?.activationCode ? (
                      <div className="flex flex-wrap items-center gap-2">
                        <StatusBadge
                          status="active"
                          label={`محفوظ محلياً (${maskActivationCode(persistedBinding.activationCode)})`}
                        />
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
                  {
                    label: 'خدمات الاشتراك (محاكاة محلية)',
                    value: (
                      <StatusBadge
                        status={localServiceState.subscriptionServicesActive ? 'active' : 'error'}
                        label={
                          localServiceState.subscriptionServicesActive
                            ? 'تعمل بشكل طبيعي'
                            : 'متوقفة (Kill Switch)'
                        }
                      />
                    ),
                  },
                  {
                    label: 'الشبكة الداخلية (LAN — محاكاة)',
                    value: (
                      <StatusBadge
                        status="active"
                        label="تعمل بشكل طبيعي (محفوظة)"
                      />
                    ),
                  },
                ]}
              />
            </div>

            {/* Section B: Cloud Communication */}
            <ContentCard
              title={
                activeTab === 'wan'
                  ? 'ب. التحقق الدوري من صلاحية WAN'
                  : 'ب. استقبال الأوامر المرسلة من السحابة'
              }
              description={
                activeTab === 'wan'
                  ? 'يتحقق الجهاز من السحابة عند طلب العميل للخدمة دون أي تدخل من المسؤول.'
                  : 'تحكّم في اتصال الجهاز بالإنترنت (متصل / غير متصل) لمراقبة وصول الأوامر في صفحة /remote-commands.'
              }
              icon={<Globe className="h-4 w-4" />}
              actions={
                <div className="flex flex-wrap items-center gap-3">
                  {activeTab === 'commands' ? (
                    <div className="flex items-center gap-2 rounded-md border border-border bg-muted/40 px-3 py-1.5">
                      {isLocalOnline ? (
                        <Wifi className="h-4 w-4 text-primary" />
                      ) : (
                        <WifiOff className="h-4 w-4 text-destructive" />
                      )}
                      <span className="text-xs font-medium">
                        {isLocalOnline ? 'الجهاز متصل بالإنترنت' : 'الجهاز غير متصل بالإنترنت'}
                      </span>
                      <Switch
                        checked={isLocalOnline}
                        onCheckedChange={setIsLocalOnline}
                        aria-label="تبديل حالة اتصال الجهاز بالإنترنت"
                      />
                    </div>
                  ) : null}

                  {activeTab === 'wan' ? (
                    <Button
                      size="sm"
                      onClick={() => void runWanCheck()}
                      disabled={isSending || !localDeviceId.trim() || !authHeaders?.activationCode}
                    >
                      <Globe className="h-3.5 w-3.5" />
                      <span>إرسال فحص WAN الآن</span>
                    </Button>
                  ) : (
                    <>
                      <Button
                        size="sm"
                        variant="outline"
                        onClick={() => void runSync()}
                        disabled={
                          isSending ||
                          !localDeviceId.trim() ||
                          !isLocalOnline ||
                          !authHeaders?.activationCode
                        }
                      >
                        <RefreshCw className="h-3.5 w-3.5" />
                        <span>مزامنة الاشتراك</span>
                      </Button>
                      <Button
                        size="sm"
                        onClick={() => void runPollPending()}
                        disabled={
                          isSending ||
                          !localDeviceId.trim() ||
                          !isLocalOnline ||
                          !authHeaders?.activationCode
                        }
                      >
                        <Send className="h-3.5 w-3.5" />
                        <span>جلب الأوامر المعلقة (Poll)</span>
                      </Button>
                    </>
                  )}
                </div>
              }
            >
              {!authHeaders?.activationCode ? (
                <Alert variant="warning" className="mb-4">
                  <KeyRound className="h-4 w-4" />
                  <AlertTitle>لا يوجد اعتماد محلي محفوظ لهذا الجهاز</AlertTitle>
                  <AlertDescription>
                    أكمل التفعيل الأولي من التبويب الأول لحفظ الاعتماد الدائم محلياً، أو أدخل كود التفعيل يدوياً في حقل الاعتماد أعلاه.
                  </AlertDescription>
                </Alert>
              ) : null}
              {activeTab === 'commands' && !isLocalOnline ? (
                <Alert variant="warning" className="mb-4">
                  <WifiOff className="h-4 w-4" />
                  <AlertTitle>الجهاز المحلي غير متصل بالإنترنت حالياً</AlertTitle>
                  <AlertDescription>
                    لن يتمكن الجهاز من سحب الأوامر الجديدة؛ أي تعديل تقوم به الآن في السحابة سيبقى في صفحة الأوامر (/remote-commands) بحالة pending حتى تعيد الاتصال هنا.
                  </AlertDescription>
                </Alert>
              ) : null}
              {!lastExchange ? (
                <EmptyState
                  title="لم يُرسل أي طلب بعد"
                  description="اضغط على أحد أزرار التواصل أعلاه لإرسال طلب فعلي وعرض تفاصيل الطلب والاستجابة هنا."
                />
              ) : (
                <div className="space-y-4">
                  {activeTab === 'wan' && lastWanData ? (
                    <div
                      className={`rounded-lg border p-4 ${
                        lastWanData.allowed
                          ? 'border-primary/40 bg-primary/5'
                          : 'border-destructive/40 bg-destructive-subtle'
                      }`}
                    >
                      <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
                        <p className="text-sm font-bold text-foreground">
                          ما يظهر في شاشة العميل (نتيجة فحص الإنترنت)
                        </p>
                        <StatusBadge
                          status={lastWanData.allowed ? 'active' : 'error'}
                          label={lastWanData.allowed ? 'مسموح بالوصول' : 'مرفوض / متوقف'}
                        />
                      </div>
                      <dl className="grid gap-3 text-sm sm:grid-cols-2 lg:grid-cols-4">
                        <div>
                          <dt className="text-xs text-muted-foreground">الحالة للعميل</dt>
                          <dd className="font-medium text-foreground">
                            {
                              (
                                {
                                  ACTIVE: 'الاشتراك نشط وخدمة الإنترنت مفعّلة',
                                  WAN_DISABLED: 'خدمة الربط عبر الإنترنت معطّلة من الإدارة',
                                  SUBSCRIPTION_EXPIRED: 'انتهت مدة صلاحية الاشتراك',
                                  SUBSCRIPTION_SUSPENDED: 'الاشتراك معلّق حالياً من الإدارة',
                                  CLIENT_SUSPENDED: 'حساب العميل موقوف حالياً',
                                } satisfies Record<WanCheckDenialReason, string>
                              )[lastWanData.reason]
                            }
                          </dd>
                        </div>
                        <div>
                          <dt className="text-xs text-muted-foreground">صالح حتى</dt>
                          <dd className="font-medium text-foreground">
                            {lastWanData.validUntil ? formatDateTime(lastWanData.validUntil) : 'غير متاح'}
                          </dd>
                        </div>
                        <div>
                          <dt className="text-xs text-muted-foreground">انتهاء الاشتراك</dt>
                          <dd className="font-medium text-foreground">
                            {lastWanData.subscription.expiresAt
                              ? formatDateTime(lastWanData.subscription.expiresAt)
                              : 'غير محدد'}
                          </dd>
                        </div>
                        <div>
                          <dt className="text-xs text-muted-foreground">الأوامر المعلّقة</dt>
                          <dd className="font-medium text-foreground">
                            {lastWanData.pendingCommandsCount === 0
                              ? 'لا توجد أوامر معلّقة'
                              : `${lastWanData.pendingCommandsCount} أمر بانتظار التنفيذ`}
                          </dd>
                        </div>
                      </dl>
                    </div>
                  ) : null}

                  {activeTab === 'commands' && lastSyncData ? (
                    <div className="rounded-lg border border-primary/30 bg-primary/5 p-4">
                      <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
                        <p className="text-sm font-bold text-foreground">
                          ما يظهر في شاشة العميل (حالة الاشتراك الحالية)
                        </p>
                        <StatusBadge
                          status={subscriptionStatusMap[lastSyncData.subscription.status].status}
                          label={subscriptionStatusMap[lastSyncData.subscription.status].label}
                        />
                      </div>
                      <dl className="grid gap-3 text-sm sm:grid-cols-3">
                        <div>
                          <dt className="text-xs text-muted-foreground">الشبكة المحلية (LAN)</dt>
                          <dd className="font-medium text-foreground">
                            {lastSyncData.subscription.lan.enabled
                              ? `مفعّلة — حتى ${lastSyncData.subscription.lan.maxDevices} أجهزة كاشير`
                              : 'معطّلة'}
                          </dd>
                        </div>
                        <div>
                          <dt className="text-xs text-muted-foreground">الربط الخارجي (WAN)</dt>
                          <dd className="font-medium text-foreground">
                            {lastSyncData.subscription.wan.enabled
                              ? `مفعّل — فحص كل ${lastSyncData.subscription.wan.checkIntervalMinutes} دقيقة`
                              : 'معطّل'}
                          </dd>
                        </div>
                        <div>
                          <dt className="text-xs text-muted-foreground">الأوامر المنتظرة</dt>
                          <dd className="font-medium text-foreground">
                            {lastSyncData.pendingCommandsCount === 0
                              ? 'لا توجد أوامر جديدة'
                              : `${lastSyncData.pendingCommandsCount} أمر بانتظار التنفيذ`}
                          </dd>
                        </div>
                      </dl>
                    </div>
                  ) : null}

                  {!lastExchange.ok && lastErrorData ? (
                    <div className="rounded-lg border border-destructive/40 bg-destructive-subtle p-4 text-destructive-subtle-foreground">
                      <div className="mb-2 flex flex-wrap items-center justify-between gap-2">
                        <p className="text-sm font-bold">
                          ما يظهر في شاشة العميل (تعذر التحقق / رفض الطلب)
                        </p>
                        <StatusBadge
                          status="error"
                          label={
                            lastErrorData.httpStatus
                              ? `مرفوض (${lastErrorData.httpStatus})`
                              : 'خطأ اتصال'
                          }
                        />
                      </div>
                      <p className="text-sm font-medium">
                        {lastErrorData.errorCode === 'INVALID_CREDENTIALS'
                          ? 'بيانات التفعيل أو الدومين غير صحيحة — تعذر التحقق من الاشتراك.'
                          : lastErrorData.errorCode === 'DEVICE_MISMATCH'
                            ? 'هذا الجهاز غير مصرح له باستخدام هذا الاشتراك (الاشتراك مربوط بجهاز آخر).'
                            : lastErrorData.errorCode === 'ACTIVATION_CODE_EXPIRED'
                              ? 'انتهت صلاحية رمز التفعيل المؤقت — يرجى طلب رمز جديد من الإدارة.'
                              : lastErrorData.errorCode === 'ENDPOINT_NOT_IMPLEMENTED'
                                ? 'خدمة التحقق غير متوفرة حالياً على الخادم.'
                                : lastErrorData.message || 'تعذر إتمام الطلب مع السحابة.'}
                      </p>
                      {lastErrorData.errorCode ? (
                        <p className="mt-1 text-xs opacity-80" dir="ltr">
                          {lastErrorData.errorCode}
                        </p>
                      ) : null}
                    </div>
                  ) : null}

                  <details className="rounded-lg border border-border bg-card p-3">
                    <summary className="cursor-pointer text-xs font-medium text-muted-foreground hover:text-foreground">
                      عرض / إخفاء تفاصيل المبرمجين (JSON Request & Response)
                    </summary>
                    <div className="mt-3 grid gap-4 lg:grid-cols-2">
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
                  </details>
                </div>
              )}
            </ContentCard>

            {/* Sections C & D: Command Reception & Execution Simulation (Commands tab only) */}
            {activeTab === 'commands' ? (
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
                                تأكيد الاستلام
                              </Button>
                              <Button
                                type="button"
                                size="sm"
                                disabled={
                                  isSending || !isVerified || !canSimulateExecution(cmd.status)
                                }
                                onClick={(e) => {
                                  e.stopPropagation();
                                  setSelectedCommandId(cmd.commandId);
                                  void handleSimulateExecution('executed', cmd.commandId);
                                }}
                              >
                                <CheckCircle2 className="h-3.5 w-3.5" />
                                <span>تطبيق بنجاح</span>
                              </Button>
                              <Button
                                type="button"
                                size="sm"
                                variant="destructive"
                                disabled={
                                  isSending || !isVerified || !canSimulateExecution(cmd.status)
                                }
                                onClick={(e) => {
                                  e.stopPropagation();
                                  setSelectedCommandId(cmd.commandId);
                                  void handleSimulateExecution('failed', cmd.commandId);
                                }}
                              >
                                <XCircle className="h-3.5 w-3.5" />
                                <span>فشل</span>
                              </Button>
                            </div>
                          </div>

                          <div className="mt-3 rounded-md border border-border/70 bg-muted/40 px-3 py-2 text-xs text-foreground">
                            <span className="font-semibold">ما يظهر للعميل: </span>
                            {cmd.type === 'kill_switch'
                              ? `إشعار إيقاف فوري للخدمة على هذا الجهاز (${(cmd.payload as KillSwitchPayload).reason}).`
                              : (() => {
                                  const p = cmd.payload as SyncPackagePayload;
                                  return `تحديث الباقة: الحالة (${subscriptionStatusMap[p.status]?.label ?? p.status})، الشبكة المحلية (${p.lan.enabled ? `مفعّلة / ${p.lan.maxDevices} أجهزة` : 'معطّلة'})، الإنترنت (${p.wan.enabled ? `مفعّل / كل ${p.wan.checkIntervalMinutes} دقيقة` : 'معطّل'}).`;
                                })()}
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
            ) : null}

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
