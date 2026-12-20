import { Globe, Network, Pencil, ShieldCheck, User } from 'lucide-react';
import { EmptyState, StatusBadge, type StatusType } from '@/components/data-display';
import {
  Drawer,
  DrawerContent,
  DrawerDescription,
  DrawerFooter,
  DrawerHeader,
  DrawerTitle,
} from '@/components/overlays';
import { Button } from '@/components/ui/button';
import type { Client, ClientStatus, SubscriptionStatus } from '@/types/client';

export interface ClientDetailsDrawerProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  client: Client | null;
  onEdit?: (client: Client) => void;
}

const clientStatusMap: Record<ClientStatus, { status: StatusType; label: string }> = {
  active: { status: 'active', label: 'نشط' },
  suspended: { status: 'error', label: 'موقوف' },
};

const subscriptionStatusMap: Record<SubscriptionStatus, { status: StatusType; label: string }> = {
  active: { status: 'active', label: 'نشط' },
  expired: { status: 'warning', label: 'منتهي' },
  suspended: { status: 'error', label: 'موقوف' },
};

function formatDate(value?: string | null): string {
  if (!value) return '—';
  const parsed = new Date(value);
  if (Number.isNaN(parsed.getTime())) return value;
  const year = parsed.getFullYear();
  const month = String(parsed.getMonth() + 1).padStart(2, '0');
  const day = String(parsed.getDate()).padStart(2, '0');
  return `${year}/${month}/${day}`;
}

export function ClientDetailsDrawer({
  open,
  onOpenChange,
  client,
  onEdit,
}: ClientDetailsDrawerProps) {
  if (!client) {
    return (
      <Drawer open={open} onOpenChange={onOpenChange}>
        <DrawerContent side="end" className="max-w-lg overflow-hidden">
          <DrawerHeader className="space-y-2 border-b border-border pb-5">
            <p
              dir="ltr"
              className="inline-block font-mono text-[9px] font-medium uppercase tracking-[0.22em] text-muted-foreground"
            >
              CLIENT PROFILE
            </p>
            <DrawerTitle>تفاصيل العميل</DrawerTitle>
            <DrawerDescription>لم يتم تحديد عميل لعرض بياناته.</DrawerDescription>
          </DrawerHeader>
          <EmptyState
            title="لا توجد بيانات عميل"
            description="اختر عميلاً من الجدول لعرض معلوماته وحالة اشتراكه."
          />
        </DrawerContent>
      </Drawer>
    );
  }

  const clientBadge = clientStatusMap[client.status];
  const subscription = client.subscription;
  const subscriptionBadge = subscription ? subscriptionStatusMap[subscription.status] : null;

  return (
    <Drawer open={open} onOpenChange={onOpenChange}>
      <DrawerContent side="end" className="max-w-lg gap-0 overflow-hidden p-0">
        <DrawerHeader className="shrink-0 space-y-2.5 border-b border-border px-6 pb-5 pt-6 pe-14">
          <div className="flex flex-wrap items-center gap-3">
            <p
              dir="ltr"
              className="inline-block font-mono text-[9px] font-medium uppercase tracking-[0.22em] text-primary"
            >
              CLIENT #{String(client.id).padStart(2, '0')}
            </p>
            <StatusBadge status={clientBadge.status} label={clientBadge.label} />
          </div>
          <DrawerTitle className="text-xl font-semibold tracking-[-0.01em]">
            {client.name}
          </DrawerTitle>
          <DrawerDescription>ملف العميل وتفاصيل الاشتراك والخدمات المرتبطة</DrawerDescription>
        </DrawerHeader>

        <div className="min-h-0 flex-1 space-y-8 overflow-y-auto px-6 py-6">
          {/* Client Identity — smooth gradient alternating rows (zero heavy borders) */}
          <section className="space-y-3">
            <div className="flex items-center gap-2 px-1 text-muted-foreground">
              <User className="h-3.5 w-3.5" strokeWidth={1.6} />
              <h3 className="font-mono text-[10px] font-semibold uppercase tracking-[0.18em]">
                معلومات العميل
              </h3>
            </div>

            <dl className="text-sm">
              <div className="table-row-hover flex items-center justify-between gap-4 px-3.5 py-4 transition-colors">
                <dt className="text-xs text-muted-foreground">اسم العميل</dt>
                <dd className="font-medium text-foreground">{client.name}</dd>
              </div>
              <div className="table-row-alt table-row-hover flex items-center justify-between gap-4 px-3.5 py-4 transition-colors">
                <dt className="text-xs text-muted-foreground">رقم الهاتف</dt>
                <dd dir="ltr" className="font-mono text-xs tabular-nums text-foreground">
                  {client.phone || '—'}
                </dd>
              </div>
              <div className="table-row-hover flex items-center justify-between gap-4 px-3.5 py-4 transition-colors">
                <dt className="text-xs text-muted-foreground">البريد الإلكتروني</dt>
                <dd dir="ltr" className="font-mono text-xs text-info">
                  {client.email || '—'}
                </dd>
              </div>
              <div className="table-row-alt table-row-hover flex items-center justify-between gap-4 px-3.5 py-4 transition-colors">
                <dt className="text-xs text-muted-foreground">تاريخ التسجيل</dt>
                <dd dir="ltr" className="font-mono text-xs tabular-nums text-muted-foreground">
                  {formatDate(client.createdAt)}
                </dd>
              </div>
              <div className="table-row-hover space-y-1.5 px-3.5 py-4 transition-colors">
                <dt className="text-xs text-muted-foreground">الملاحظات</dt>
                <dd className="text-sm leading-relaxed text-foreground">
                  {client.notes || 'لا توجد ملاحظات مسجلة.'}
                </dd>
              </div>
            </dl>
          </section>

          {/* Subscription & Services — smooth gradient alternating rows */}
          <section className="space-y-3 border-t border-border pt-6">
            <div className="flex items-center justify-between gap-3 px-1">
              <div className="flex items-center gap-2 text-muted-foreground">
                <ShieldCheck className="h-3.5 w-3.5" strokeWidth={1.6} />
                <h3 className="font-mono text-[10px] font-semibold uppercase tracking-[0.18em]">
                  الاشتراك والخدمات
                </h3>
              </div>
              {subscriptionBadge ? (
                <StatusBadge status={subscriptionBadge.status} label={subscriptionBadge.label} />
              ) : null}
            </div>

            {subscription && subscriptionBadge ? (
              <dl className="text-sm">
                <div className="table-row-hover flex items-center justify-between gap-4 px-3.5 py-4 transition-colors">
                  <dt className="text-xs text-muted-foreground">تاريخ الانتهاء</dt>
                  <dd dir="ltr" className="font-mono text-xs tabular-nums text-foreground">
                    {formatDate(subscription.expiresAt)}
                  </dd>
                </div>
                <div className="table-row-alt table-row-hover flex items-center justify-between gap-4 px-3.5 py-4 transition-colors">
                  <dt className="inline-flex items-center gap-2 text-xs text-muted-foreground">
                    <Network className="h-3.5 w-3.5" strokeWidth={1.6} />
                    <span>خدمة الشبكة المحلية (LAN)</span>
                  </dt>
                  <dd>
                    <StatusBadge
                      status={subscription.lanEnabled ? 'active' : 'inactive'}
                      label={subscription.lanEnabled ? 'مفعّلة' : 'معطّلة'}
                    />
                  </dd>
                </div>
                <div className="table-row-hover flex items-center justify-between gap-4 px-3.5 py-4 transition-colors">
                  <dt className="text-xs text-muted-foreground">الحد الأقصى لأجهزة LAN</dt>
                  <dd className="font-numeral text-sm tabular-nums text-foreground">
                    {subscription.maxLanDevices} أجهزة
                  </dd>
                </div>
                <div className="table-row-alt table-row-hover flex items-center justify-between gap-4 px-3.5 py-4 transition-colors">
                  <dt className="inline-flex items-center gap-2 text-xs text-muted-foreground">
                    <Globe className="h-3.5 w-3.5" strokeWidth={1.6} />
                    <span>خدمة الربط الخارجي (WAN)</span>
                  </dt>
                  <dd>
                    <StatusBadge
                      status={subscription.wanEnabled ? 'active' : 'inactive'}
                      label={subscription.wanEnabled ? 'مفعّلة' : 'معطّلة'}
                    />
                  </dd>
                </div>
              </dl>
            ) : (
              <div className="py-6 text-center">
                <p className="text-sm font-medium text-foreground">لا يوجد اشتراك مرتبط</p>
                <p className="mt-1 text-xs text-muted-foreground">
                  ستظهر هنا معلومات الاشتراك وحالة خدمتي LAN وWAN عند ربطه بالعميل.
                </p>
              </div>
            )}
          </section>
        </div>

        <DrawerFooter className="mt-0 shrink-0 border-t border-border px-6 py-4 sm:flex-col">
          <div className={onEdit ? 'grid w-full grid-cols-2 gap-3' : 'grid w-full grid-cols-1'}>
            {onEdit && (
              <Button
                type="button"
                className="w-full"
                onClick={() => {
                  onOpenChange(false);
                  onEdit(client);
                }}
              >
                <Pencil className="h-3.5 w-3.5" strokeWidth={1.75} />
                <span>تعديل بيانات العميل</span>
              </Button>
            )}
            <Button
              type="button"
              variant="outline"
              className="w-full"
              onClick={() => onOpenChange(false)}
            >
              إغلاق
            </Button>
          </div>
        </DrawerFooter>
      </DrawerContent>
    </Drawer>
  );
}
