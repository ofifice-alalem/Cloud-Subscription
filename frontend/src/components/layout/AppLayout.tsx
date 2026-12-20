import * as React from 'react';
import { Header, type NotificationItem } from './Header';
import { MainContent } from './MainContent';
import { Sidebar, type NavItem } from './Sidebar';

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
  const [collapsed, setCollapsed] = React.useState(false);
  const [mobileOpen, setMobileOpen] = React.useState(false);

  return (
    <div className="fixed inset-0 flex overflow-hidden bg-transparent text-foreground">
      <Sidebar
        items={navItems}
        activeId={activeNavId}
        onSelect={onSelectNav}
        collapsed={collapsed}
        onToggleCollapse={() => setCollapsed((prev) => !prev)}
        mobileOpen={mobileOpen}
        onCloseMobile={() => setMobileOpen(false)}
      />
      <div className="flex min-w-0 flex-1 flex-col overflow-hidden">
        <Header
          brandTitle={brandTitle}
          notifications={notifications}
          onNotificationClick={onNotificationClick}
          onProfileAction={onProfileAction}
          onOpenMobileMenu={() => setMobileOpen(true)}
        />
        <MainContent>{children}</MainContent>
      </div>
    </div>
  );
}
