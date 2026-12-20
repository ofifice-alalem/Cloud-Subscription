import {
  Cpu,
  CreditCard,
  KeyRound,
  Terminal,
  Users,
} from 'lucide-react';
import type { NavItem } from '@/components/layout';

export const APP_NAV_ITEMS: NavItem[] = [
  { id: 'clients', label: 'العملاء', icon: <Users className="h-4 w-4" /> },
  { id: 'subscriptions', label: 'الاشتراكات', icon: <CreditCard className="h-4 w-4" /> },
  { id: 'activation-requests', label: 'طلبات التفعيل', icon: <KeyRound className="h-4 w-4" /> },
  { id: 'remote-commands', label: 'الأوامر عن بُعد', icon: <Terminal className="h-4 w-4" /> },
  { id: 'local-simulator', label: 'المحاكي', icon: <Cpu className="h-4 w-4" /> },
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
