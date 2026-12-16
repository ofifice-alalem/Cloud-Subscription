import * as React from 'react';
import {
  AlertCircle,
  ArrowLeft,
  ArrowRight,
  CheckCircle2,
  Clock,
  FileCode2,
  History,
  RefreshCw,
  Send,
  Server,
  XCircle,
} from 'lucide-react';
import { ContentCard } from '@/components/cards';
import {
  EmptyState,
  LoadingState,
  StatusBadge,
  type StatusType,
} from '@/components/data-display';
import { AppLayout, PageHeader } from '@/components/layout';
import { Badge } from '@/components/ui/badge';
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

const eventTypeLabels: Record<string, string> = {
  'command.created': 'إنشاء الأمر وإدراجه في قائمة الإرسال',
  'command.delivered': 'استلام الأمر وتأكيد وصوله من جهاز العميل',
  'command.executed': 'تنفيذ الأمر واعتماده في جهاز العميل',
  'command.failed': 'فشل تنفيذ الأمر في جهاز العميل',
};

function formatDateTime(value: string | null | undefined): string {
  if (!value) return '—';
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return value;
  return new Intl.DateTimeFormat('ar-LY', {
    dateStyle: 'medium',
    timeStyle: 'short',
  }).format(date);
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
      previousValue: previous ? formatDateTime(previous.expiresAt) : '—',
      newValue: formatDateTime(current.expiresAt),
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
          title: 'إنشاء الأمر',
          time: command.createdAt,
          done: true,
          failed: false,
          icon: <Clock className="h-4 w-4" />,
        },
        {
          id: 'sent',
          title: 'إرسال الأمر إلى الجهاز المحلي',
          time: command.sentAt,
          done: Boolean(command.sentAt),
          failed: false,
          icon: <Send className="h-4 w-4" />,
        },
        {
          id: 'delivered',
          title: 'استلام الأمر وتأكيد الوصول',
          time: command.deliveredAt,
          done: Boolean(command.deliveredAt),
          failed: false,
          icon: <CheckCircle2 className="h-4 w-4" />,
        },
        {
          id: 'final',
          title:
            command.status === 'failed'
              ? 'فشل تنفيذ الأمر'
              : 'تنفيذ الأمر واعتماده',
          time: command.executedAt,
          done: command.status === 'executed',
          failed: command.status === 'failed',
          icon:
            command.status === 'failed' ? (
              <XCircle className="h-4 w-4" />
            ) : (
              <CheckCircle2 className="h-4 w-4" />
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
      <div className="mx-auto max-w-5xl space-y-6">
        <PageHeader
          title={command ? `الأمر #${command.id}` : `الأمر #${commandId}`}
          description="سجل تفاصيل الأمر المرسل، التعديلات المطبّقة، والخط الزمني لحالة التنفيذ."
          actions={
            <div className="flex items-center gap-2">
              <Button variant="outline" onClick={() => void loadDetails()} disabled={isLoading}>
                <RefreshCw className="h-4 w-4" />
                <span>تحديث</span>
              </Button>
              <Button variant="outline" asChild>
                <a href="/remote-commands">
                  <ArrowRight className="h-4 w-4" />
                  <span>العودة إلى الأوامر</span>
                </a>
              </Button>
            </div>
          }
        />

        {isLoading ? (
          <LoadingState label="جارٍ تحميل تفاصيل الأمر..." />
        ) : errorMessage || !command ? (
          <EmptyState
            icon={<AlertCircle className="h-6 w-6 text-destructive" />}
            title="تعذر عرض تفاصيل الأمر"
            description={errorMessage || 'الأمر غير موجود.'}
            action={
              <Button variant="outline" asChild>
                <a href="/remote-commands">العودة إلى قائمة الأوامر</a>
              </Button>
            }
          />
        ) : (
          <div className="space-y-6">
            <div className="grid gap-6 lg:grid-cols-12">
              {/* Client & Subscription Info */}
              <ContentCard
                className="lg:col-span-5"
                title="بيانات العميل والاشتراك"
                icon={<Server className="h-4 w-4" />}
                actions={
                  statusInfo ? (
                    <StatusBadge status={statusInfo.status} label={statusInfo.label} />
                  ) : null
                }
              >
                <dl className="space-y-4 text-sm">
                  <div>
                    <dt className="text-xs text-muted-foreground">اسم العميل</dt>
                    <dd className="mt-1 font-semibold text-foreground">{command.clientName}</dd>
                  </div>
                  <div>
                    <dt className="text-xs text-muted-foreground">نوع الأمر</dt>
                    <dd className="mt-1">
                      <Badge variant="outline">
                        {commandTypeLabelMap[command.commandType]}
                      </Badge>
                    </dd>
                  </div>
                  <div>
                    <dt className="text-xs text-muted-foreground">الدومين المرتبط</dt>
                    <dd className="mt-1 text-start font-medium text-foreground">
                      <span dir="ltr" className="inline-block">
                        {command.domain}
                      </span>
                    </dd>
                  </div>
                  <div>
                    <dt className="text-xs text-muted-foreground">رقم الاشتراك</dt>
                    <dd className="mt-1 font-mono text-foreground">#{command.subscriptionId}</dd>
                  </div>
                </dl>
              </ContentCard>

              {/* Timeline */}
              <ContentCard
                className="lg:col-span-7"
                title="الخط الزمني للأمر"
                description="تتبع مراحل الإرسال والاستلام والتنفيذ لدى جهاز العميل."
                icon={<Clock className="h-4 w-4" />}
              >
                <ol className="relative space-y-5 border-s-2 border-border ps-6">
                  {timelineSteps.map((step) => (
                    <li key={step.id} className="relative">
                      <span
                        className={`absolute -start-[33px] top-0.5 flex h-6 w-6 items-center justify-center rounded-full border ${
                          step.failed
                            ? 'border-destructive bg-destructive text-destructive-foreground'
                            : step.done
                              ? 'border-primary bg-primary text-primary-foreground'
                              : 'border-border bg-background text-muted-foreground'
                        }`}
                      >
                        {step.icon}
                      </span>
                      <div className="flex flex-col gap-0.5 sm:flex-row sm:items-center sm:justify-between">
                        <p
                          className={`text-sm font-semibold ${
                            step.failed
                              ? 'text-destructive'
                              : step.done
                                ? 'text-foreground'
                                : 'text-muted-foreground'
                          }`}
                        >
                          {step.title}
                        </p>
                        <span className="text-xs text-muted-foreground">
                          {step.time ? formatDateTime(step.time) : 'لم يتم بعد'}
                        </span>
                      </div>
                    </li>
                  ))}
                </ol>
              </ContentCard>
            </div>

            {/* Changes Comparison */}
            <ContentCard
              title="التعديلات المطبّقة في هذا الأمر"
              description={
                isSync
                  ? command.previousPayload
                    ? 'مقارنة بين القيم السابقة والقيم الجديدة المعتمدة.'
                    : 'القيم المعتمدة للاشتراك عند إصدار هذا الأمر.'
                  : 'تفاصيل قرار الإيقاف الفوري المرسل إلى جهاز العميل.'
              }
            >
              {command.errorMessage ? (
                <div className="mb-4 flex items-start gap-2.5 rounded-lg border border-destructive/40 bg-destructive-subtle p-4 text-sm text-destructive-subtle-foreground">
                  <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
                  <div>
                    <p className="font-semibold">سبب تعذر التنفيذ لدى العميل</p>
                    <p className="mt-1">{command.errorMessage}</p>
                  </div>
                </div>
              ) : null}

              {isSync ? (
                <div className="overflow-x-auto rounded-lg border border-border">
                  <table className="w-full text-start text-sm">
                    <thead className="border-b border-border bg-muted/40 text-xs text-muted-foreground">
                      <tr>
                        <th className="px-4 py-2.5 text-start font-medium">البند</th>
                        <th className="px-4 py-2.5 text-start font-medium">القيمة السابقة</th>
                        <th className="px-4 py-2.5 text-start font-medium">القيمة الجديدة</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-border">
                      {syncChanges.map((row) => (
                        <tr key={row.label}>
                          <td className="px-4 py-3 font-medium text-foreground">{row.label}</td>
                          <td className="px-4 py-3 text-muted-foreground">{row.previousValue}</td>
                          <td className="px-4 py-3 font-semibold text-foreground">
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
                <div className="rounded-lg border border-border bg-muted/30 p-4 text-sm text-foreground">
                  <span className="font-semibold">الإجراء: </span>
                  إيقاف فوري للخدمة على جهاز العميل — السبب:{' '}
                  {(command.payload as Partial<KillSwitchPayload>).reason || 'تعليق الاشتراك'}
                </div>
              )}
            </ContentCard>

            {/* Workflow Event Logs */}
            <ContentCard
              title="سجل الأحداث المرتبطة"
              icon={<History className="h-4 w-4" />}
            >
              {command.logs && command.logs.length > 0 ? (
                <ol className="space-y-3">
                  {command.logs.map((log) => (
                    <li
                      key={log.id}
                      className="flex flex-col gap-1 rounded-lg border border-border bg-card p-3 sm:flex-row sm:items-center sm:justify-between"
                    >
                      <div className="space-y-0.5">
                        <p className="text-sm font-semibold text-foreground">
                          {eventTypeLabels[log.eventType] ?? log.eventType}
                        </p>
                        {log.message ? (
                          <p className="text-xs text-muted-foreground">{log.message}</p>
                        ) : null}
                      </div>
                      <span className="shrink-0 text-xs text-muted-foreground">
                        {formatDateTime(log.createdAt)}
                      </span>
                    </li>
                  ))}
                </ol>
              ) : (
                <p className="text-sm text-muted-foreground">
                  لا توجد أحداث مسجلة لهذا الأمر بعد.
                </p>
              )}
            </ContentCard>

            <ContentCard
              title="البيانات التقنية (JSON)"
              icon={<FileCode2 className="h-4 w-4" />}
            >
              <details>
                <summary className="cursor-pointer text-xs font-medium text-primary hover:underline">
                  عرض / إخفاء المحتوى التقني
                </summary>
                <pre
                  dir="ltr"
                  className="mt-3 max-h-72 overflow-auto rounded-md bg-muted p-4 text-xs text-foreground"
                >
                  {JSON.stringify(command.payload, null, 2)}
                </pre>
              </details>
            </ContentCard>
          </div>
        )}
      </div>
    </AppLayout>
  );
}
