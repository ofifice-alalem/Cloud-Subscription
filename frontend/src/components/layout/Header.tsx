import * as React from 'react';
import {
  Bell,
  ChevronDown,
  LogOut,
  Menu,
  Moon,
  Palette,
  Settings,
  Sun,
  User,
} from 'lucide-react';
import { IconButton } from '@/components/ui/icon-button';
import { useTheme } from '@/hooks/use-theme';
import { cn } from '@/lib/utils';
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu';
import type { NavItem } from './Sidebar';

export interface NotificationItem {
  id: string;
  title: string;
  time: string;
  unread?: boolean;
}

export interface HeaderProps {
  onOpenMobileMenu?: () => void;
  brandTitle?: string;
  searchPlaceholder?: string;
  onSearchChange?: (value: string) => void;
  navItems?: NavItem[];
  activeNavId?: string;
  onSelectNav?: (id: string) => void;
  onOpenThemes?: () => void;
  userName?: string;
  userRole?: string;
  notifications?: NotificationItem[];
  onNotificationClick?: (id: string) => void;
  onProfileAction?: (action: 'profile' | 'settings' | 'logout') => void;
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

export function Header({
  onOpenMobileMenu,
  brandTitle = 'إدارة الاشتراكات',
  navItems = [],
  activeNavId,
  onSelectNav,
  onOpenThemes,
  userName = 'أحمد المنصور',
  userRole = 'مدير النظام',
  notifications = [],
  onNotificationClick,
  onProfileAction,
}: HeaderProps) {
  const { theme, toggleTheme } = useTheme();
  const unreadCount = notifications.filter((n) => n.unread).length;
  const flatItems = React.useMemo(() => flattenNavItems(navItems), [navItems]);

  const handleOpenThemes = () => {
    if (onOpenThemes) {
      onOpenThemes();
      return;
    }
    if (typeof window !== 'undefined' && window.location.pathname !== '/themes') {
      window.location.assign('/themes');
    }
  };

  return (
    <header className="z-30 h-16 shrink-0 border-b border-border bg-transparent">
      <div className="mx-auto flex h-full w-full max-w-[1440px] items-center justify-between gap-4 px-5 sm:px-8">
        {/* Start: Brand + Horizontal Top Navigation */}
        <div className="flex h-full min-w-0 items-center gap-4 lg:gap-6">
          {onOpenMobileMenu && (
            <IconButton
              label="فتح القائمة"
              variant="ghost"
              size="sm"
              onClick={onOpenMobileMenu}
              className="lg:hidden"
            >
              <Menu className="h-5 w-5" />
            </IconButton>
          )}

          <a
            href="/clients"
            className="flex shrink-0 items-center gap-2.5 text-foreground transition-opacity hover:opacity-85"
          >
            <img
              src={theme === 'dark' ? '/logo-dark.png' : '/logo-light.png'}
              alt={brandTitle}
              className="h-9 w-9 shrink-0 object-contain"
            />
            <span className="whitespace-nowrap text-sm font-bold tracking-tight">{brandTitle}</span>
          </a>

          {flatItems.length > 0 && (
            <>
              <span aria-hidden="true" className="hidden h-5 w-px bg-border lg:block" />
              <nav aria-label="التنقل الرئيسي" className="hidden h-full items-stretch gap-1 lg:flex">
                {flatItems.map((item) => {
                  const isActive = activeNavId === item.id;
                  const isUtility = item.id === 'local-simulator';
                  return (
                    <React.Fragment key={item.id}>
                      {isUtility && (
                        <span
                          aria-hidden="true"
                          className="mx-2 my-auto h-4 w-px bg-border"
                        />
                      )}
                      <button
                        type="button"
                        onClick={() => onSelectNav?.(item.id)}
                        className={cn(
                          'relative inline-flex h-full items-center gap-2 whitespace-nowrap px-3.5 text-[13px] transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-inset',
                          isActive
                            ? 'font-bold text-foreground'
                            : 'font-medium text-muted-foreground hover:text-foreground'
                        )}
                      >
                        <span
                          className={cn(
                            'transition-colors',
                            isActive ? 'text-primary' : 'text-muted-foreground'
                          )}
                        >
                          {item.icon}
                        </span>
                        <span>{item.label}</span>
                        {isActive && (
                          <span
                            aria-hidden="true"
                            className="absolute inset-x-0 bottom-0 h-[2px] bg-primary"
                          />
                        )}
                      </button>
                    </React.Fragment>
                  );
                })}
              </nav>
            </>
          )}
        </div>

        {/* End: Theme Toggle, Themes Link, Notifications, Profile */}
        <div className="flex shrink-0 items-center gap-1.5 sm:gap-2">
          {/* Theme Mode Toggle (Light / Dark) */}
          <IconButton
            label={theme === 'dark' ? 'التبديل إلى الوضع الفاتح' : 'التبديل إلى الوضع الداكن'}
            tooltip={theme === 'dark' ? 'الوضع الفاتح' : 'الوضع الداكن'}
            variant="ghost"
            size="sm"
            onClick={toggleTheme}
          >
            {theme === 'dark' ? <Sun className="h-4 w-4" /> : <Moon className="h-4 w-4" />}
          </IconButton>

          {/* Themes & Accent Colors */}
          <IconButton
            label="الثيمات والألوان"
            tooltip="الثيمات والألوان"
            variant="ghost"
            size="sm"
            onClick={handleOpenThemes}
            className={cn(activeNavId === 'themes' && 'border border-primary/50 text-primary')}
          >
            <Palette className="h-4 w-4" />
          </IconButton>

          {/* Notifications */}
          <DropdownMenu>
            <DropdownMenuTrigger asChild>
              <button
                type="button"
                aria-label="الإشعارات"
                className="relative inline-flex h-9 w-9 items-center justify-center rounded-control border border-transparent text-muted-foreground transition-colors hover:border-border hover:bg-primary/10 hover:text-primary focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
              >
                <Bell className="h-4 w-4" />
                {unreadCount > 0 && (
                  <span className="absolute end-2 top-2 flex h-2 w-2 rounded-badge bg-primary" />
                )}
              </button>
            </DropdownMenuTrigger>
            <DropdownMenuContent align="end" className="w-80 p-2">
              <div className="flex items-center justify-between px-2.5 py-2">
                <span className="text-sm font-bold text-foreground">الإشعارات</span>
                {unreadCount > 0 && (
                  <span className="rounded-badge bg-primary-subtle px-2 py-0.5 text-xs font-semibold text-primary-subtle-foreground">
                    {unreadCount} جديد
                  </span>
                )}
              </div>
              <DropdownMenuSeparator className="my-1 bg-border/60" />
              {notifications.length === 0 ? (
                <div className="px-4 py-8 text-center text-xs text-muted-foreground">
                  لا توجد إشعارات حالياً
                </div>
              ) : (
                <div className="space-y-1">
                  {notifications.map((n) => (
                    <DropdownMenuItem
                      key={n.id}
                      onClick={() => onNotificationClick?.(n.id)}
                      className="flex items-start gap-3 rounded-control px-2.5 py-2.5"
                    >
                      <span
                        className={`mt-1.5 h-2 w-2 shrink-0 rounded-badge ${
                          n.unread
                            ? 'bg-primary group-hover:bg-primary-foreground group-focus:bg-primary-foreground'
                            : 'bg-muted-foreground/30 group-hover:bg-primary-foreground/60 group-focus:bg-primary-foreground/60'
                        }`}
                      />
                      <div className="min-w-0 flex-1 space-y-0.5">
                        <p className="text-[13px] font-semibold leading-snug text-foreground group-hover:text-primary-foreground group-focus:text-primary-foreground">
                          {n.title}
                        </p>
                        <p className="text-xs text-muted-foreground group-hover:text-primary-foreground/80 group-focus:text-primary-foreground/80">
                          {n.time}
                        </p>
                      </div>
                    </DropdownMenuItem>
                  ))}
                </div>
              )}
            </DropdownMenuContent>
          </DropdownMenu>

          {/* User Profile Menu */}
          <DropdownMenu>
            <DropdownMenuTrigger asChild>
              <button
                type="button"
                className="flex items-center gap-2.5 rounded-control border border-border bg-transparent px-2.5 py-1.5 text-start transition-colors hover:border-primary/60 hover:bg-primary/5 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
              >
                <div className="flex h-7 w-7 items-center justify-center rounded-control bg-primary text-xs font-bold text-primary-foreground">
                  {userName.slice(0, 1)}
                </div>
                <div className="hidden text-start sm:block">
                  <p className="text-xs font-bold leading-none text-foreground">{userName}</p>
                  <p className="mt-1 text-xs leading-none text-muted-foreground">{userRole}</p>
                </div>
                <ChevronDown className="h-3.5 w-3.5 text-muted-foreground" />
              </button>
            </DropdownMenuTrigger>
            <DropdownMenuContent align="end" className="w-60 p-2">
              <div className="flex items-center gap-3 px-2.5 py-2.5">
                <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-control bg-primary text-sm font-bold text-primary-foreground">
                  {userName.slice(0, 1)}
                </div>
                <div className="min-w-0">
                  <p className="truncate text-sm font-bold text-foreground">{userName}</p>
                  <p className="truncate text-xs text-muted-foreground">{userRole}</p>
                </div>
              </div>
              <DropdownMenuSeparator className="my-1.5 bg-border/60" />
              <div className="space-y-0.5">
                <DropdownMenuItem
                  onClick={() => onProfileAction?.('profile')}
                  className="rounded-control px-2.5 py-2"
                >
                  <User className="h-4 w-4 text-muted-foreground group-hover:text-primary-foreground group-focus:text-primary-foreground" />
                  <span>الملف الشخصي</span>
                </DropdownMenuItem>
                <DropdownMenuItem
                  onClick={handleOpenThemes}
                  className="rounded-control px-2.5 py-2"
                >
                  <Palette className="h-4 w-4 text-muted-foreground group-hover:text-primary-foreground group-focus:text-primary-foreground" />
                  <span>الثيمات والألوان</span>
                </DropdownMenuItem>
                <DropdownMenuItem
                  onClick={() => onProfileAction?.('settings')}
                  className="rounded-control px-2.5 py-2"
                >
                  <Settings className="h-4 w-4 text-muted-foreground group-hover:text-primary-foreground group-focus:text-primary-foreground" />
                  <span>إعدادات النظام</span>
                </DropdownMenuItem>
              </div>
              <DropdownMenuSeparator className="my-1.5 bg-border/60" />
              <DropdownMenuItem
                onClick={() => onProfileAction?.('logout')}
                className="rounded-control px-2.5 py-2 text-[hsl(var(--status-error))] hover:bg-destructive hover:text-destructive-foreground focus:bg-destructive focus:text-destructive-foreground"
              >
                <LogOut className="h-4 w-4" />
                <span>تسجيل الخروج</span>
              </DropdownMenuItem>
            </DropdownMenuContent>
          </DropdownMenu>
        </div>
      </div>
    </header>
  );
}
