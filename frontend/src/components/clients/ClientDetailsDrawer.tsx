import { Globe, Network, ShieldCheck, User } from 'lucide-react';
import { InfoCard } from '@/components/cards';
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
  return parsed.toLocaleDateString('ar-LY', {
    year: 'numeric',
    month: 'short',
    day: 'numeric',
  });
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
        <DrawerContent side="end" className="max-w-lg overflow-y-auto">
          <DrawerHeader>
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
      <DrawerContent side="end" className="max-w-lg overflow-y-auto">
        <DrawerHeader>
          <DrawerTitle>{client.name}</DrawerTitle>
          <DrawerDescription>ملف العميل وتفاصيل الاشتراك والخدمات المرتبطة</DrawerDescription>
        </DrawerHeader>

        <div className="flex-1 space-y-4 overflow-y-auto py-2">
          <InfoCard
            title="معلومات العميل"
            icon={<User className="h-4 w-4" />}
            status={<StatusBadge status={clientBadge.status} label={clientBadge.label} />}
            items={[
              { label: 'اسم العميل', value: client.name },
              { label: 'رقم الهاتف', value: client.phone || '—' },
              { label: 'البريد الإلكتروني', value: client.email || '—' },
              { label: 'الملاحظات', value: client.notes || 'لا توجد ملاحظات' },
              { label: 'تاريخ التسجيل', value: formatDate(client.createdAt) },
            ]}
          />

          {subscription && subscriptionBadge ? (
            <InfoCard
              title="الاشتراك والخدمات"
              description="يمتلك العميل اشتراكاً واحداً يضم خدمتي LAN وWAN بشكل مستقل."
              icon={<ShieldCheck className="h-4 w-4" />}
              status={<StatusBadge status={subscriptionBadge.status} label={subscriptionBadge.label} />}
              items={[
                {
                  label: 'حالة الاشتراك',
                  value: <StatusBadge status={subscriptionBadge.status} label={subscriptionBadge.label} />,
                },
                { label: 'تاريخ الانتهاء', value: formatDate(subscription.expiresAt) },
                {
                  label: 'خدمة الشبكة المحلية (LAN)',
                  value: (
                    <span className="inline-flex items-center gap-2">
                      <Network className="h-3.5 w-3.5 text-muted-foreground" />
                      <StatusBadge
                        status={subscription.lanEnabled ? 'active' : 'inactive'}
                        label={subscription.lanEnabled ? 'مفعّلة' : 'معطّلة'}
                      />
                    </span>
                  ),
                },
                {
                  label: 'الحد الأقصى لأجهزة LAN الإضافية',
                  value: `${subscription.maxLanDevices} أجهزة`,
                },
                {
                  label: 'خدمة الربط الخارجي (WAN)',
                  value: (
                    <span className="inline-flex items-center gap-2">
                      <Globe className="h-3.5 w-3.5 text-muted-foreground" />
                      <StatusBadge
                        status={subscription.wanEnabled ? 'active' : 'inactive'}
                        label={subscription.wanEnabled ? 'مفعّلة' : 'معطّلة'}
                      />
                    </span>
                  ),
                },
              ]}
            />
          ) : (
            <EmptyState
              title="لا توجد بيانات اشتراك"
              description="ستظهر هنا معلومات الاشتراك وحالة خدمتي LAN وWAN والحد الأقصى للأجهزة وتاريخ الانتهاء عند ربطها."
              icon={<ShieldCheck className="h-5 w-5" />}
            />
          )}
        </div>

        <DrawerFooter className="border-t pt-4">
          {onEdit && (
            <Button
              type="button"
              onClick={() => {
                onOpenChange(false);
                onEdit(client);
              }}
            >
              تعديل بيانات العميل
            </Button>
          )}
          <Button type="button" variant="outline" onClick={() => onOpenChange(false)}>
            إغلاق
          </Button>
        </DrawerFooter>
      </DrawerContent>
    </Drawer>
  );
}
