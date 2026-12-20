import * as React from 'react';
import {
  AlertCircle,
  ArrowLeft,
  ArrowRight,
  CheckCircle2,
  Clock,
  ExternalLink,
  FileCode2,
  RefreshCw,
  Send,
  Server,
  XCircle,
} from 'lucide-react';
import {
  EmptyState,
  LoadingState,
  StatusBadge,
  type StatusType,
} from '@/components/data-display';
import { AppLayout } from '@/components/layout';
import { Button } from '@/components/ui/button';
import { APP_NAV_ITEMS, navigateByNavId } from '@/config/navigation';
import { ApiError } from '@/lib/api';
import { remoteCommandsApi } from '@/services/remote-commands.api';
import type { KillSwitchPayload, SyncPackagePayload } from '@/types/local-protocol';
import type {
  RemoteCommandRecord,
  RemoteCommandStatus,
  RemoteCommandType,
} from '@/types/remote-command';

export interface RemoteCommandDetailsPageProps {
  commandId: number;
}

const commandStatusMap: Record<RemoteCommandStatus, { status: StatusType; label: string }> = {
  pending: { status: 'pending', label: 'بانتظار الاستلام' },
  delivered: { status: 'info', label: 'تم التوصيل للجهاز' },
  executed: { status: 'active', label: 'تم التنفيذ بنجاح' },
  failed: { status: 'error', label: 'فشل التنفيذ' },
};

const commandTypeLabelMap: Record<RemoteCommandType, string> = {
  sync_package: 'تحديث إعدادات الاشتراك',
  kill_switch: 'إيقاف فوري للخدمة',
};

const subStatusLabels: Record<string, string> = {
  active: 'نشط',
  suspended: 'موقوف',
  expired: 'منتهي',
};

function formatDate(value: string | null | undefined): string {
  if (!value) return '—';
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return value;
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, '0');
  const day = String(date.getDate()).padStart(2, '0');
  return `${year}/${month}/${day}`;
}

function formatDateTime(value: string | null | undefined): string {
  if (!value) return '—';
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return value;
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, '0');
  const day = String(date.getDate()).padStart(2, '0');
  const hours = String(date.getHours()).padStart(2, '0');
  const minutes = String(date.getMinutes()).padStart(2, '0');
  const seconds = String(date.getSeconds()).padStart(2, '0');
  return `${year}/${month}/${day} · ${hours}:${minutes}:${seconds}`;
}

function toExternalDomainUrl(domain: string): string {
  if (/^https?:\/\//i.test(domain)) return domain;
  return `https://${domain}`;
}

interface ChangeDiffRow {
  label: string;
  previousValue: string;
  newValue: string;
  changed: boolean;
}

function buildSyncChanges(
  current: Partial<SyncPackagePayload>,
  previous: Partial<SyncPackagePayload> | null | undefined
): ChangeDiffRow[] {
  const rows: ChangeDiffRow[] = [
    {
      label: 'حالة الاشتراك',
      previousValue: previous?.status ? (subStatusLabels[previous.status] ?? previous.status) : '—',
      newValue: current.status ? (subStatusLabels[current.status] ?? current.status) : '—',
      changed: Boolean(previous && previous.status !== current.status),
    },
    {
      label: 'تاريخ انتهاء الاشتراك',
      previousValue: previous ? formatDate(previous.expiresAt) : '—',
      newValue: formatDate(current.expiresAt),
      changed: Boolean(previous && (previous.expiresAt ?? null) !== (current.expiresAt ?? null)),
    },
    {
      label: 'خدمة الشبكة المحلية (LAN)',
      previousValue: previous?.lan ? (previous.lan.enabled ? 'مفعّلة' : 'معطّلة') : '—',
      newValue: current.lan ? (current.lan.enabled ? 'مفعّلة' : 'معطّلة') : '—',
      changed: Boolean(previous?.lan && current.lan && previous.lan.enabled !== current.lan.enabled),
    },
    {
      label: 'الحد الأقصى لأجهزة LAN',
      previousValue: previous?.lan ? `${previous.lan.maxDevices} أجهزة` : '—',
      newValue: current.lan ? `${current.lan.maxDevices} أجهزة` : '—',
      changed: Boolean(
        previous?.lan && current.lan && previous.lan.maxDevices !== current.lan.maxDevices
      ),
    },
    {
      label: 'خدمة الربط الخارجي (WAN)',
      previousValue: previous?.wan ? (previous.wan.enabled ? 'مفعّلة' : 'معطّلة') : '—',
      newValue: current.wan ? (current.wan.enabled ? 'مفعّلة' : 'معطّلة') : '—',
      changed: Boolean(previous?.wan && current.wan && previous.wan.enabled !== current.wan.enabled),
    },
    {
      label: 'فترة فحص WAN',
      previousValue: previous?.wan ? `كل ${previous.wan.checkIntervalMinutes} دقيقة` : '—',
      newValue: current.wan ? `كل ${current.wan.checkIntervalMinutes} دقيقة` : '—',
      changed: Boolean(
        previous?.wan &&
          current.wan &&
          previous.wan.checkIntervalMinutes !== current.wan.checkIntervalMinutes
      ),
    },
  ];

  const onlyChanged = rows.filter((r) => r.changed);
  return onlyChanged.length > 0 ? onlyChanged : rows;
}

export function RemoteCommandDetailsPage({ commandId }: RemoteCommandDetailsPageProps) {
  const [command, setCommand] = React.useState<RemoteCommandRecord | null>(null);
  const [isLoading, setIsLoading] = React.useState(true);
  const [errorMessage, setErrorMessage] = React.useState<string | null>(null);
  const jsonSectionRef = React.useRef<HTMLElement | null>(null);
  const jsonDetailsRef = React.useRef<HTMLDetailsElement | null>(null);

  const handleJumpToJson = React.useCallback(() => {
    if (jsonDetailsRef.current) {
      jsonDetailsRef.current.open = true;
    }
    jsonSectionRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' });
  }, []);

  const loadDetails = React.useCallback(async () => {
    setIsLoading(true);
    setErrorMessage(null);
    try {
      const data = await remoteCommandsApi.getById(commandId);
      setCommand(data);
    } catch (error) {
      const message =
        error instanceof ApiError ? error.message : 'تعذر تحميل تفاصيل الأمر من الخادم.';
      setErrorMessage(message);
    } finally {
      setIsLoading(false);
    }
  }, [commandId]);

  React.useEffect(() => {
    void loadDetails();
  }, [loadDetails]);

  const statusInfo = command ? commandStatusMap[command.status] : null;
  const isSync = command?.commandType === 'sync_package';
  const syncChanges =
    command && isSync
      ? buildSyncChanges(
          command.payload as Partial<SyncPackagePayload>,
          (command.previousPayload ?? null) as Partial<SyncPackagePayload> | null
        )
      : [];

  const timelineSteps = command
    ? [
        {
          id: 'created',
          code: 'CREATED',
          title: 'إنشاء الأمر وإدراجه في قائمة الإرسال',
          time: command.createdAt,
          done: true,
          failed: false,
          icon: <Clock className="h-3.5 w-3.5" />,
        },
        {
          id: 'sent',
          code: 'DISPATCHED',
          title: 'إرسال الأمر إلى الجهاز المحلي',
          time: command.sentAt,
          done: Boolean(command.sentAt),
          failed: false,
          icon: <Send className="h-3.5 w-3.5" />,
        },
        {
          id: 'delivered',
          code: 'DELIVERED',
          title: 'استلام الأمر وتأكيد الوصول',
          time: command.deliveredAt,
          done: Boolean(command.deliveredAt),
          failed: false,
          icon: <CheckCircle2 className="h-3.5 w-3.5" />,
        },
        {
          id: 'final',
          code: command.status === 'failed' ? 'FAILED' : 'EXECUTED',
          title:
            command.status === 'failed' ? 'فشل تنفيذ الأمر' : 'تنفيذ الأمر واعتماده محلياً',
          time: command.executedAt,
          done: command.status === 'executed',
          failed: command.status === 'failed',
          icon:
            command.status === 'failed' ? (
              <XCircle className="h-3.5 w-3.5" />
            ) : (
              <CheckCircle2 className="h-3.5 w-3.5" />
            ),
        },
      ]
    : [];

  return (
    <AppLayout
      navItems={APP_NAV_ITEMS}
      activeNavId="remote-commands"
      brandTitle="إدارة الاشتراكات السحابية"
      onSelectNav={navigateByNavId}
    >
      <div className="w-full space-y-10 pb-8">
        {/* Hero Editorial Header */}
        <section className="space-y-7 pt-1">
          <div className="flex flex-col gap-6 lg:flex-row lg:items-center lg:justify-between">
            <div className="min-w-0 space-y-4">
              <div className="space-y-2">
                <h1 className="text-[clamp(1.75rem,3vw,2.6rem)] font-bold leading-tight tracking-tight text-foreground">
                  {command ? `أمر ${commandTypeLabelMap[command.commandType]}` : 'تفاصيل الأمر عن بُعد'}
                </h1>
                {command && (
                  <p className="text-sm text-muted-foreground">
                    العميل:{' '}
                    <span className="font-semibold text-foreground">{command.clientName}</span>
                  </p>
                )}
              </div>

              <div className="flex flex-wrap items-center gap-2.5">
                <Button
                  variant="outline"
                  size="lg"
                  className="h-11 px-5 text-[13px] font-medium"
                  onClick={() => void loadDetails()}
                  disabled={isLoading}
                >
                  <RefreshCw className={`h-3.5 w-3.5 ${isLoading ? 'animate-spin' : ''}`} />
                  <span>تحديث</span>
                </Button>
                {command && (
                  <Button
                    type="button"
                    variant="outline"
                    size="lg"
                    className="h-11 border-info/50 px-5 text-[13px] font-medium text-info hover:border-info hover:bg-info/10 hover:text-info"
                    onClick={handleJumpToJson}
                  >
                    <FileCode2 className="h-3.5 w-3.5" strokeWidth={1.75} />
                    <span>عرض JSON</span>
                  </Button>
                )}
                <Button
                  variant="outline"
                  size="lg"
                  className="h-11 border-border px-5 text-[13px] font-medium text-muted-foreground hover:border-foreground/40 hover:text-foreground"
                  asChild
                >
                  <a href="/remote-commands">
                    <ArrowRight className="h-3.5 w-3.5" strokeWidth={1.75} />
                    <span>العودة إلى الأوامر</span>
                  </a>
                </Button>
              </div>
            </div>

            {/* Bare Giant Gradient Command Numeral + Prominent Status */}
            <div className="flex shrink-0 flex-col items-start gap-3 self-start lg:items-end lg:self-center">
              <div
                dir="ltr"
                className="hero-numeral pb-0.5 text-[clamp(4rem,8.5vw,7rem)] leading-[1.0] tracking-[0.22em]"
              >
                {command ? command.id : commandId}
              </div>
              {statusInfo && (
                <StatusBadge
                  status={statusInfo.status}
                  label={statusInfo.label}
                  className="text-lg sm:text-xl [&_svg]:h-[22px] [&_svg]:w-[22px]"
                />
              )}
            </div>
          </div>

          {/* 3-Column Hairline Metadata Strip */}
          {command && statusInfo && (
            <div className="border-t border-border pt-6">
              <dl className="grid grid-cols-1 gap-x-8 gap-y-5 sm:grid-cols-3 sm:divide-x sm:divide-x-reverse sm:divide-border">
                <div className="sm:pe-6">
                  <dt className="font-mono text-[10px] uppercase tracking-[0.16em] text-muted-foreground">
                    نوع الأمر
                  </dt>
                  <dd className="mt-2 text-sm font-semibold text-foreground">
                    {commandTypeLabelMap[command.commandType]}
                  </dd>
                </div>
                <div className="sm:px-6">
                  <dt className="font-mono text-[10px] uppercase tracking-[0.16em] text-muted-foreground">
                    رقم الاشتراك
                  </dt>
                  <dd className="mt-2">
                    <a
                      href={`/subscriptions/${command.subscriptionId}`}
                      dir="ltr"
                      className="font-numeral inline-block text-xl leading-none tabular-nums text-info transition-opacity hover:opacity-80"
                    >
                      #{command.subscriptionId}
                    </a>
                  </dd>
                </div>
                <div className="sm:ps-6">
                  <dt className="font-mono text-[10px] uppercase tracking-[0.16em] text-muted-foreground">
                    الدومين المرتبط
                  </dt>
                  <dd className="mt-2">
                    <a
                      href={toExternalDomainUrl(command.domain)}
                      target="_blank"
                      rel="noopener noreferrer"
                      dir="ltr"
                      className="inline-flex items-center gap-1.5 font-mono text-sm font-medium text-foreground transition-colors hover:text-info"
                    >
                      <span>{command.domain}</span>
                      <ExternalLink className="h-3.5 w-3.5 shrink-0 opacity-70" />
                    </a>
                  </dd>
                </div>
              </dl>
            </div>
          )}
        </section>

        {isLoading ? (
          <LoadingState variant="skeleton" rows={6} />
        ) : errorMessage || !command || !statusInfo ? (
          <EmptyState
            icon={<AlertCircle className="h-5 w-5 text-destructive" />}
            title="تعذر عرض تفاصيل الأمر"
            description={errorMessage || 'الأمر غير موجود.'}
            action={
              <Button variant="outline" asChild>
                <a href="/remote-commands">العودة إلى قائمة الأوامر</a>
              </Button>
            }
          />
        ) : (
          <div className="space-y-14 pt-6">
            {/* 2-Column Open Editorial Split: Metadata + Timeline */}
            <div className="grid gap-12 lg:grid-cols-12 lg:gap-14">
              {/* Client & Subscription Info */}
              <section className="space-y-5 lg:col-span-5">
                <div className="flex items-center justify-between border-b border-border pb-3">
                  <h2 className="inline-flex items-center gap-2 text-base font-bold text-foreground">
                    <Server className="h-4 w-4 text-info" strokeWidth={1.75} />
                    <span>بيانات العميل والاشتراك</span>
                  </h2>
                  <StatusBadge status={statusInfo.status} label={statusInfo.label} />
                </div>

                <dl className="text-sm">
                  <div className="table-row-hover flex items-center justify-between gap-4 px-3.5 py-4">
                    <dt className="text-xs text-muted-foreground">اسم العميل</dt>
                    <dd className="font-semibold text-foreground">{command.clientName}</dd>
                  </div>
                  <div className="table-row-alt table-row-hover flex items-center justify-between gap-4 px-3.5 py-4">
                    <dt className="text-xs text-muted-foreground">نوع الأمر</dt>
                    <dd className="font-medium text-foreground">
                      {commandTypeLabelMap[command.commandType]}
                    </dd>
                  </div>
                  <div className="table-row-hover flex items-center justify-between gap-4 px-3.5 py-4">
                    <dt className="text-xs text-muted-foreground">المعرّف التقني</dt>
                    <dd dir="ltr" className="font-mono text-xs text-muted-foreground">
                      {command.commandType}
                    </dd>
                  </div>
                  <div className="table-row-alt table-row-hover flex items-center justify-between gap-4 px-3.5 py-4">
                    <dt className="text-xs text-muted-foreground">الدومين المرتبط</dt>
                    <dd>
                      <a
                        href={toExternalDomainUrl(command.domain)}
                        target="_blank"
                        rel="noopener noreferrer"
                        dir="ltr"
                        className="inline-flex items-center gap-1.5 font-mono text-xs font-medium text-info hover:underline"
                      >
                        <span>{command.domain}</span>
                        <ExternalLink className="h-3 w-3 shrink-0" />
                      </a>
                    </dd>
                  </div>
                  <div className="table-row-hover flex items-center justify-between gap-4 px-3.5 py-4">
                    <dt className="text-xs text-muted-foreground">رقم الاشتراك</dt>
                    <dd dir="ltr" className="font-mono text-xs font-semibold text-foreground">
                      #{command.subscriptionId}
                    </dd>
                  </div>
                  <div className="table-row-alt table-row-hover flex items-center justify-between gap-4 px-3.5 py-4">
                    <dt className="text-xs text-muted-foreground">تاريخ الإنشاء</dt>
                    <dd dir="ltr" className="font-mono text-xs tabular-nums text-muted-foreground">
                      {formatDateTime(command.createdAt)}
                    </dd>
                  </div>
                </dl>
              </section>

              {/* Timeline */}
              <section className="space-y-5 lg:col-span-7">
                <div className="border-b border-border pb-3">
                  <h2 className="inline-flex items-center gap-2 text-base font-bold text-foreground">
                    <Clock className="h-4 w-4 text-info" strokeWidth={1.75} />
                    <span>الخط الزمني للأمر</span>
                  </h2>
                </div>

                <ol className="relative space-y-2 border-s border-border ps-7">
                  {timelineSteps.map((step, idx) => (
                    <li
                      key={step.id}
                      className={`table-row-hover relative px-4 py-4 ${
                        idx % 2 === 1 ? 'table-row-alt' : ''
                      }`}
                    >
                      <span
                        className={`absolute -start-[41px] top-4 flex h-7 w-7 items-center justify-center rounded-none border ${
                          step.failed
                            ? 'border-[hsl(var(--status-error))] bg-[hsl(var(--status-error))] text-white'
                            : step.done
                              ? 'border-info bg-background text-info'
                              : 'border-border bg-background text-muted-foreground'
                        }`}
                      >
                        {step.icon}
                      </span>
                      <div className="flex flex-col gap-1 sm:flex-row sm:items-center sm:justify-between">
                        <div className="space-y-0.5">
                          <span className="font-mono text-[10px] tracking-[0.14em] text-muted-foreground">
                            {step.code}
                          </span>
                          <p
                            className={`text-sm font-semibold ${
                              step.failed
                                ? 'text-[hsl(var(--status-error))]'
                                : step.done
                                  ? 'text-foreground'
                                  : 'text-muted-foreground'
                            }`}
                          >
                            {step.title}
                          </p>
                        </div>
                        <span
                          dir="ltr"
                          className="shrink-0 font-mono text-xs tabular-nums text-muted-foreground"
                        >
                          {step.time ? formatDateTime(step.time) : 'لم يتم بعد'}
                        </span>
                      </div>
                    </li>
                  ))}
                </ol>
              </section>
            </div>

            {/* Changes Comparison */}
            <section className="space-y-5">
              <div className="border-b border-border pb-3">
                <h2 className="text-base font-bold text-foreground">
                  التعديلات المطبّقة في هذا الأمر
                </h2>
                <p className="mt-1 text-xs text-muted-foreground">
                  {isSync
                    ? command.previousPayload
                      ? 'مقارنة بين القيم السابقة والقيم الجديدة المعتمدة.'
                      : 'القيم المعتمدة للاشتراك عند إصدار هذا الأمر.'
                    : 'تفاصيل قرار الإيقاف الفوري المرسل إلى جهاز العميل.'}
                </p>
              </div>

              {command.errorMessage ? (
                <div className="flex items-start gap-3 border border-border border-s-2 border-s-destructive bg-destructive/[0.05] px-5 py-4 text-sm">
                  <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-[hsl(var(--status-error))]" />
                  <div className="space-y-1">
                    <p className="font-bold text-[hsl(var(--status-error))]">
                      سبب تعذر التنفيذ لدى العميل
                    </p>
                    <p className="text-foreground">{command.errorMessage}</p>
                  </div>
                </div>
              ) : null}

              {isSync ? (
                <div className="overflow-x-auto">
                  <table className="w-full text-start text-sm">
                    <thead className="border-b border-border text-xs text-muted-foreground">
                      <tr>
                        <th className="px-4 py-3 text-start font-medium">البند</th>
                        <th className="px-4 py-3 text-start font-medium">القيمة السابقة</th>
                        <th className="px-4 py-3 text-start font-medium">القيمة الجديدة</th>
                      </tr>
                    </thead>
                    <tbody>
                      {syncChanges.map((row, idx) => (
                        <tr
                          key={row.label}
                          className={`table-row-hover ${idx % 2 === 1 ? 'table-row-alt' : ''}`}
                        >
                          <td className="px-4 py-4 font-medium text-foreground">{row.label}</td>
                          <td className="px-4 py-4 text-muted-foreground">{row.previousValue}</td>
                          <td className="px-4 py-4 font-semibold text-foreground">
                            <span className="inline-flex items-center gap-1.5">
                              {row.changed ? (
                                <ArrowLeft className="h-3.5 w-3.5 text-primary" />
                              ) : null}
                              <span>{row.newValue}</span>
                            </span>
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              ) : (
                <div className="border border-border border-s-2 border-s-destructive bg-destructive/[0.04] px-5 py-4 text-sm text-foreground">
                  <span className="font-bold text-[hsl(var(--status-error))]">الإجراء: </span>
                  إيقاف فوري للخدمة على جهاز العميل — السبب:{' '}
                  {(command.payload as Partial<KillSwitchPayload>).reason || 'تعليق الاشتراك'}
                </div>
              )}
            </section>

            {/* Technical JSON */}
            <section ref={jsonSectionRef} id="command-json" className="scroll-mt-6 space-y-4">
              <div className="border-b border-border pb-3">
                <h2 className="inline-flex items-center gap-2 text-base font-bold text-foreground">
                  <FileCode2 className="h-4 w-4 text-info" strokeWidth={1.75} />
                  <span>البيانات التقنية (JSON)</span>
                </h2>
              </div>
              <details ref={jsonDetailsRef}>
                <summary className="cursor-pointer text-xs font-semibold text-info hover:underline">
                  عرض / إخفاء المحتوى التقني
                </summary>
                <pre
                  dir="ltr"
                  className="mt-4 max-h-80 overflow-auto border border-border bg-muted/40 p-5 font-mono text-xs leading-relaxed text-foreground"
                >
                  {JSON.stringify(command.payload, null, 2)}
                </pre>
              </details>
            </section>
          </div>
        )}
      </div>
    </AppLayout>
  );
}
