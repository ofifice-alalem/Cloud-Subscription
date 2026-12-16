import { AlertCircle, Clock, FileCode2, History, Server } from 'lucide-react';
import {
  EmptyState,
  LoadingState,
  StatusBadge,
  type StatusType,
} from '@/components/data-display';
import {
  Drawer,
  DrawerContent,
  DrawerDescription,
  DrawerHeader,
  DrawerTitle,
} from '@/components/overlays';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import type {
  RemoteCommandRecord,
  RemoteCommandStatus,
  RemoteCommandType,
} from '@/types/remote-command';

export interface RemoteCommandDetailsDrawerProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  command: RemoteCommandRecord | null;
  commandId?: number | null;
  isLoading?: boolean;
  errorMessage?: string | null;
  onRetry?: () => void;
}

const commandStatusMap: Record<RemoteCommandStatus, { status: StatusType; label: string }> = {
  pending: { status: 'pending', label: 'قيد الانتظار' },
  delivered: { status: 'info', label: 'تم التسليم' },
  executed: { status: 'active', label: 'تم التنفيذ' },
  failed: { status: 'error', label: 'فشل التنفيذ' },
};

const commandTypeLabelMap: Record<RemoteCommandType, string> = {
  sync_package: 'مزامنة الإعدادات (sync_package)',
  kill_switch: 'إيقاف فوري (kill_switch)',
};

function formatDateTime(value: string | null): string {
  if (!value) return '—';
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return value;
  return new Intl.DateTimeFormat('ar-LY', {
    dateStyle: 'medium',
    timeStyle: 'short',
  }).format(date);
}

export function RemoteCommandDetailsDrawer({
  open,
  onOpenChange,
  command,
  commandId,
  isLoading = false,
  errorMessage = null,
  onRetry,
}: RemoteCommandDetailsDrawerProps) {
  const statusInfo = command ? commandStatusMap[command.status] : null;
  const activeId = command?.id ?? commandId ?? null;

  return (
    <Drawer open={open} onOpenChange={onOpenChange}>
      <DrawerContent side="end" className="max-w-lg overflow-y-auto">
        <DrawerHeader className="border-b border-border pb-4 text-start">
          <div className="flex flex-wrap items-center justify-between gap-2 pe-8">
            <DrawerTitle>
              {activeId ? `تفاصيل الأمر #${activeId}` : 'تفاصيل الأمر'}
            </DrawerTitle>
            {statusInfo ? (
              <StatusBadge status={statusInfo.status} label={statusInfo.label} />
            ) : null}
          </div>
          <DrawerDescription>
            بيانات الأمر المرسل إلى المنظومة المحلية وسجل حالته وتنفيذه.
          </DrawerDescription>
        </DrawerHeader>

        {isLoading ? (
          <LoadingState label="جارٍ تحميل تفاصيل الأمر..." />
        ) : errorMessage ? (
          <EmptyState
            icon={<AlertCircle className="h-6 w-6 text-destructive" />}
            title="تعذر تحميل تفاصيل الأمر"
            description={errorMessage}
            action={
              onRetry ? (
                <Button variant="outline" onClick={onRetry}>
                  إعادة المحاولة
                </Button>
              ) : undefined
            }
          />
        ) : !command ? (
          <EmptyState
            title="لا يوجد أمر محدد"
            description="اختر أمراً من الجدول لعرض تفاصيله."
          />
        ) : (
          <div className="space-y-5 py-2">
            <section className="space-y-3 rounded-lg border border-border bg-card p-4">
              <div className="flex items-center gap-2 text-sm font-semibold text-foreground">
                <Server className="h-4 w-4 text-primary" />
                <span>معلومات الأمر والارتباط</span>
              </div>
              <dl className="grid grid-cols-1 gap-3 text-sm sm:grid-cols-2">
                <div>
                  <dt className="text-xs text-muted-foreground">رقم الأمر</dt>
                  <dd className="font-medium text-foreground">#{command.id}</dd>
                </div>
                <div>
                  <dt className="text-xs text-muted-foreground">نوع الأمر</dt>
                  <dd className="mt-0.5">
                    <Badge variant="outline">
                      {commandTypeLabelMap[command.commandType]}
                    </Badge>
                  </dd>
                </div>
                <div>
                  <dt className="text-xs text-muted-foreground">العميل</dt>
                  <dd className="font-medium text-foreground">{command.clientName}</dd>
                </div>
                <div>
                  <dt className="text-xs text-muted-foreground">الاشتراك / الدومين</dt>
                  <dd className="font-medium text-foreground" dir="ltr">
                    #{command.subscriptionId} — {command.domain}
                  </dd>
                </div>
              </dl>
            </section>

            <section className="space-y-3 rounded-lg border border-border bg-card p-4">
              <div className="flex items-center gap-2 text-sm font-semibold text-foreground">
                <Clock className="h-4 w-4 text-primary" />
                <span>الطوابع الزمنية</span>
              </div>
              <dl className="grid grid-cols-1 gap-3 text-sm sm:grid-cols-2">
                <div>
                  <dt className="text-xs text-muted-foreground">تاريخ الإنشاء</dt>
                  <dd className="text-foreground">{formatDateTime(command.createdAt)}</dd>
                </div>
                <div>
                  <dt className="text-xs text-muted-foreground">تاريخ الإرسال</dt>
                  <dd className="text-foreground">{formatDateTime(command.sentAt)}</dd>
                </div>
                <div>
                  <dt className="text-xs text-muted-foreground">تاريخ الاستلام</dt>
                  <dd className="text-foreground">{formatDateTime(command.deliveredAt)}</dd>
                </div>
                <div>
                  <dt className="text-xs text-muted-foreground">تاريخ التنفيذ</dt>
                  <dd className="text-foreground">{formatDateTime(command.executedAt)}</dd>
                </div>
              </dl>
            </section>

            {command.errorMessage ? (
              <section className="space-y-2 rounded-lg border border-destructive/40 bg-destructive-subtle p-4 text-destructive-subtle-foreground">
                <div className="flex items-center gap-2 text-sm font-semibold">
                  <AlertCircle className="h-4 w-4" />
                  <span>سبب الفشل</span>
                </div>
                <p className="text-sm">{command.errorMessage}</p>
              </section>
            ) : null}

            <section className="space-y-2 rounded-lg border border-border bg-card p-4">
              <div className="flex items-center gap-2 text-sm font-semibold text-foreground">
                <FileCode2 className="h-4 w-4 text-primary" />
                <span>بيانات الأمر (Payload)</span>
              </div>
              <pre
                dir="ltr"
                className="max-h-60 overflow-auto rounded-md bg-muted p-3 text-xs text-foreground"
              >
                {JSON.stringify(command.payload, null, 2)}
              </pre>
            </section>

            <section className="space-y-3 rounded-lg border border-border bg-card p-4">
              <div className="flex items-center gap-2 text-sm font-semibold text-foreground">
                <History className="h-4 w-4 text-primary" />
                <span>الأحداث المرتبطة في سجل الاشتراك</span>
              </div>
              {command.logs && command.logs.length > 0 ? (
                <ul className="space-y-2">
                  {command.logs.map((log) => (
                    <li
                      key={log.id}
                      className="rounded-md border border-border/70 bg-background p-3 text-xs"
                    >
                      <div className="flex items-center justify-between gap-2">
                        <span className="font-semibold text-foreground">{log.eventType}</span>
                        <span className="text-muted-foreground">
                          {formatDateTime(log.createdAt)}
                        </span>
                      </div>
                      <p className="mt-1 text-muted-foreground">{log.message}</p>
                    </li>
                  ))}
                </ul>
              ) : (
                <p className="text-xs text-muted-foreground">
                  لا توجد أحداث مسجلة متاحة لهذا الأمر حالياً.
                </p>
              )}
            </section>
          </div>
        )}
      </DrawerContent>
    </Drawer>
  );
}
