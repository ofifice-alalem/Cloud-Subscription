import * as React from 'react';
import { Palette } from 'lucide-react';
import { Drawer, DrawerContent, DrawerHeader, DrawerTitle } from '@/components/overlays';
import { cn } from '@/lib/utils';
import { Header, type NotificationItem } from './Header';
import { MainContent } from './MainContent';
import type { NavItem } from './Sidebar';

export interface AppLayoutProps {
  navItems: NavItem[];
  activeNavId: string;
  onSelectNav?: (id: string) => void;
  notifications?: NotificationItem[];
  onNotificationClick?: (id: string) => void;
  onProfileAction?: (action: 'profile' | 'settings' | 'logout') => void;
  brandTitle?: string;
  children: React.ReactNode;
}

function flattenNavItems(items: NavItem[]): NavItem[] {
  const flat: NavItem[] = [];
  for (const item of items) {
    if (item.children && item.children.length > 0) {
      flat.push(...item.children);
    } else {
      flat.push(item);
    }
  }
  return flat;
}

export function AppLayout({
  navItems,
  activeNavId,
  onSelectNav,
  notifications,
  onNotificationClick,
  onProfileAction,
  brandTitle,
  children,
}: AppLayoutProps) {
  const [mobileOpen, setMobileOpen] = React.useState(false);
  const flatItems = React.useMemo(() => flattenNavItems(navItems), [navItems]);

  const handleOpenThemes = React.useCallback(() => {
    setMobileOpen(false);
    if (typeof window !== 'undefined' && window.location.pathname !== '/themes') {
      window.location.assign('/themes');
    }
  }, []);

  return (
    <div className="fixed inset-0 flex flex-col overflow-hidden bg-transparent text-foreground">
      <Header
        brandTitle={brandTitle}
        navItems={navItems}
        activeNavId={activeNavId}
        onSelectNav={onSelectNav}
        onOpenThemes={handleOpenThemes}
        notifications={notifications}
        onNotificationClick={onNotificationClick}
        onProfileAction={onProfileAction}
        onOpenMobileMenu={() => setMobileOpen(true)}
      />

      <MainContent brandTitle={brandTitle}>{children}</MainContent>

      {/* Mobile Navigation Drawer (< lg) */}
      <Drawer open={mobileOpen} onOpenChange={setMobileOpen}>
        <DrawerContent side="start" className="w-72 max-w-[85vw] p-0">
          <DrawerHeader className="border-b border-border px-5 py-4">
            <DrawerTitle className="text-base font-bold">
              {brandTitle ?? 'إدارة الاشتراكات السحابية'}
            </DrawerTitle>
          </DrawerHeader>
          <nav aria-label="قائمة الجوال" className="flex flex-col p-3">
            {flatItems.map((item) => {
              const isActive = activeNavId === item.id;
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => {
                    setMobileOpen(false);
                    onSelectNav?.(item.id);
                  }}
                  className={cn(
                    'flex items-center gap-3 border-s-2 px-4 py-3 text-start text-sm transition-colors',
                    isActive
                      ? 'border-s-primary bg-primary/10 font-bold text-foreground'
                      : 'border-s-transparent font-medium text-muted-foreground hover:bg-muted/40 hover:text-foreground'
                  )}
                >
                  <span className={cn(isActive ? 'text-primary' : 'text-muted-foreground')}>
                    {item.icon}
                  </span>
                  <span>{item.label}</span>
                </button>
              );
            })}
            <div className="my-2 border-t border-border" />
            <button
              type="button"
              onClick={handleOpenThemes}
              className={cn(
                'flex items-center gap-3 border-s-2 px-4 py-3 text-start text-sm transition-colors',
                activeNavId === 'themes'
                  ? 'border-s-primary bg-primary/10 font-bold text-foreground'
                  : 'border-s-transparent font-medium text-muted-foreground hover:bg-muted/40 hover:text-foreground'
              )}
            >
              <Palette
                className={cn(
                  'h-4 w-4',
                  activeNavId === 'themes' ? 'text-primary' : 'text-muted-foreground'
                )}
              />
              <span>الثيمات والألوان</span>
            </button>
          </nav>
        </DrawerContent>
      </Drawer>
    </div>
  );
}
