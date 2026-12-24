import { Globe, Network, ShieldCheck, Sparkles, User } from 'lucide-react';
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
import type {
  BindingStatus,
  Subscription,
  SubscriptionStatus,
} from '@/types/subscription';

export interface SubscriptionDetailsDrawerProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  subscription: Subscription | null;
  onEdit?: (subscription: Subscription) => void;
}

const subscriptionStatusMap: Record<SubscriptionStatus, { status: StatusType; label: string }> = {
  active: { status: 'active', label: 'نشط' },
  expired: { status: 'warning', label: 'منتهي' },
  suspended: { status: 'error', label: 'موقوف' },
};

const bindingStatusMap: Record<BindingStatus, { status: StatusType; label: string }> = {
  unbound: { status: 'inactive', label: 'غير مربوط' },
  bound: { status: 'active', label: 'مربوط' },
  mismatch: { status: 'error', label: 'غير متطابق' },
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

export function SubscriptionDetailsDrawer({
  open,
  onOpenChange,
  subscription,
  onEdit,
}: SubscriptionDetailsDrawerProps) {
  if (!subscription) {
    return (
      <Drawer open={open} onOpenChange={onOpenChange}>
        <DrawerContent side="end" className="max-w-lg overflow-y-auto">
          <DrawerHeader>
            <DrawerTitle>تفاصيل الاشتراك</DrawerTitle>
            <DrawerDescription>لم يتم تحديد اشتراك لعرض بياناته.</DrawerDescription>
          </DrawerHeader>
          <EmptyState
            title="لا توجد بيانات اشتراك"
            description="اختر اشتراكاً من الجدول لعرض تفاصيل العميل وخدمتي LAN وWAN."
          />
        </DrawerContent>
      </Drawer>
    );
  }

  const subBadge = subscriptionStatusMap[subscription.status];
  const bindBadge = bindingStatusMap[subscription.bindingStatus];

  return (
    <Drawer open={open} onOpenChange={onOpenChange}>
      <DrawerContent side="end" className="max-w-lg overflow-y-auto">
        <DrawerHeader>
          <DrawerTitle>{subscription.clientName || `اشتراك #${subscription.id}`}</DrawerTitle>
          <DrawerDescription>{subscription.domain}</DrawerDescription>
        </DrawerHeader>

        <div className="flex-1 space-y-4 overflow-y-auto py-2">
          <InfoCard
            title="معلومات العميل"
            icon={<User className="h-4 w-4" />}
            items={[
              {
                label: 'العميل',
                value: subscription.clientName || `عميل رقم ${subscription.clientId}`,
              },
              ...(subscription.clientStatus
                ? [
                    {
                      label: 'حالة العميل',
                      value: (
                        <StatusBadge
                          status={subscription.clientStatus === 'active' ? 'active' : 'error'}
                          label={subscription.clientStatus === 'active' ? 'نشط' : 'موقوف'}
                        />
                      ),
                    },
                  ]
                : []),
            ]}
          />

          <InfoCard
            title="بيانات الاشتراك والربط"
            icon={<ShieldCheck className="h-4 w-4" />}
            status={<StatusBadge status={subBadge.status} label={subBadge.label} />}
            items={[
              {
                label: 'حالة الاشتراك',
                value: <StatusBadge status={subBadge.status} label={subBadge.label} />,
              },
              {
                label: 'الدومين',
                value: (
                  <span dir="ltr" className="inline-block">
                    {subscription.domain}
                  </span>
                ),
              },
              {
                label: 'كود التفعيل',
                value: (
                  <span dir="ltr" className="inline-block">
                    {subscription.activationCode}
                  </span>
                ),
              },
              {
                label: 'معرّف الجهاز',
                value: (
                  <span dir="ltr" className="inline-block">
                    {subscription.deviceId || '—'}
                  </span>
                ),
              },
              {
                label: 'حالة ربط الجهاز',
                value: <StatusBadge status={bindBadge.status} label={bindBadge.label} />,
              },
              { label: 'تاريخ البداية', value: formatDate(subscription.startsAt) },
              { label: 'تاريخ الانتهاء', value: formatDate(subscription.expiresAt) },
            ]}
          />

          <InfoCard
            title="خدمة الشبكة المحلية (LAN)"
            icon={<Network className="h-4 w-4" />}
            status={
              <StatusBadge
                status={subscription.lanEnabled ? 'active' : 'inactive'}
                label={subscription.lanEnabled ? 'مفعّلة' : 'معطّلة'}
              />
            }
            items={[
              {
                label: 'حالة الخدمة',
                value: (
                  <StatusBadge
                    status={subscription.lanEnabled ? 'active' : 'inactive'}
                    label={subscription.lanEnabled ? 'مفعّلة' : 'معطّلة'}
                  />
                ),
              },
              {
                label: 'الحد الأقصى لأجهزة LAN',
                value: `${subscription.maxLanDevices} أجهزة`,
              },
            ]}
          />

          <InfoCard
            title="خدمة الربط الخارجي (WAN)"
            icon={<Globe className="h-4 w-4" />}
            status={
              <StatusBadge
                status={subscription.wanEnabled ? 'active' : 'inactive'}
                label={subscription.wanEnabled ? 'مفعّلة' : 'معطّلة'}
              />
            }
            items={[
              {
                label: 'حالة الخدمة',
                value: (
                  <StatusBadge
                    status={subscription.wanEnabled ? 'active' : 'inactive'}
                    label={subscription.wanEnabled ? 'مفعّلة' : 'معطّلة'}
                  />
                ),
              },
              {
                label: 'مدة الفحص الدوري',
                value: `${subscription.checkIntervalMinutes} دقيقة`,
              },
            ]}
          />

          <InfoCard
            title="خدمة المساعد الذكي (AI Assistant)"
            icon={<Sparkles className="h-4 w-4" />}
            status={
              <StatusBadge
                status={subscription.aiAssistantEnabled ? 'active' : 'inactive'}
                label={subscription.aiAssistantEnabled ? 'مفعّلة' : 'معطّلة'}
              />
            }
            items={[
              {
                label: 'حالة الخدمة',
                value: (
                  <StatusBadge
                    status={subscription.aiAssistantEnabled ? 'active' : 'inactive'}
                    label={subscription.aiAssistantEnabled ? 'مفعّلة' : 'معطّلة'}
                  />
                ),
              },
              {
                label: 'تاريخ انتهاء المساعد',
                value: formatDate(subscription.aiAssistantExpiresAt),
              },
            ]}
          />
        </div>

        <DrawerFooter className="border-t pt-4">
          {onEdit && (
            <Button
              type="button"
              onClick={() => {
                onOpenChange(false);
                onEdit(subscription);
              }}
            >
              تعديل الاشتراك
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
