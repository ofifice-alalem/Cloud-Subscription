import {
  Cpu,
  CreditCard,
  KeyRound,
  Layers,
  LayoutGrid,
  Palette,
  Settings,
  Terminal,
  Users,
} from 'lucide-react';
import type { NavItem } from '@/components/layout';

export const APP_NAV_ITEMS: NavItem[] = [
  {
    id: 'management-group',
    label: 'الإدارة',
    icon: <LayoutGrid className="h-4 w-4" />,
    children: [
      { id: 'clients', label: 'العملاء', icon: <Users className="h-4 w-4" /> },
      { id: 'subscriptions', label: 'الاشتراكات', icon: <CreditCard className="h-4 w-4" /> },
      { id: 'activation-requests', label: 'طلبات التفعيل', icon: <KeyRound className="h-4 w-4" /> },
      { id: 'remote-commands', label: 'الأوامر عن بُعد', icon: <Terminal className="h-4 w-4" /> },
    ],
  },
  {
    id: 'dev-group',
    label: 'أدوات التطوير',
    icon: <Cpu className="h-4 w-4" />,
    children: [
      { id: 'local-simulator', label: 'محاكي المنظومة المحلية', icon: <Cpu className="h-4 w-4" /> },
    ],
  },
  {
    id: 'system-group',
    label: 'النظام والمظهر',
    icon: <Settings className="h-4 w-4" />,
    children: [
      { id: 'components', label: 'معرض المكونات', icon: <Layers className="h-4 w-4" /> },
      { id: 'themes', label: 'الثيمات والألوان', icon: <Palette className="h-4 w-4" /> },
    ],
  },
];

export const APP_ROUTE_BY_NAV_ID: Record<string, string> = {
  clients: '/clients',
  subscriptions: '/subscriptions',
  'activation-requests': '/activation-requests',
  'remote-commands': '/remote-commands',
  'local-simulator': '/local-simulator',
  components: '/components',
  themes: '/themes',
};

export function navigateByNavId(id: string): void {
  const href = APP_ROUTE_BY_NAV_ID[id];
  if (href && typeof window !== 'undefined' && window.location.pathname !== href) {
    window.location.assign(href);
  }
}
