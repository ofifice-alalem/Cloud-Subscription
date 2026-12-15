import { Bell, ChevronDown, Cloud, LogOut, Menu, Moon, Search, Settings, Sun, User } from 'lucide-react';
import { IconButton } from '@/components/ui/icon-button';
import { useTheme } from '@/hooks/use-theme';
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu';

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
  userName?: string;
  userRole?: string;
  notifications?: NotificationItem[];
  onNotificationClick?: (id: string) => void;
  onProfileAction?: (action: 'profile' | 'settings' | 'logout') => void;
}

export function Header({
  onOpenMobileMenu,
  brandTitle = 'بوابة إدارة الاشتراكات',
  searchPlaceholder = 'بحث سريع...',
  onSearchChange,
  userName = 'أحمد المنصور',
  userRole = 'مدير النظام',
  notifications = [],
  onNotificationClick,
  onProfileAction,
}: HeaderProps) {
  const { theme, toggleTheme } = useTheme();
  const unreadCount = notifications.filter((n) => n.unread).length;

  return (
    <header className="z-30 flex h-16 shrink-0 items-center justify-between gap-4 bg-shell px-4 sm:px-6">
      <div className="flex flex-1 items-center gap-3">
        {onOpenMobileMenu && (
          <IconButton
            label="فتح القائمة الجانبية"
            variant="ghost"
            size="sm"
            onClick={onOpenMobileMenu}
            className="lg:hidden"
          >
            <Menu className="h-5 w-5" />
          </IconButton>
        )}

        <div className="flex items-center gap-2 lg:hidden">
          <div className="flex h-8 w-8 items-center justify-center rounded-md bg-primary text-primary-foreground">
            <Cloud className="h-4 w-4" />
          </div>
          <span className="text-sm font-bold text-foreground">{brandTitle}</span>
        </div>

        {/* Integrated Search Input */}
        <div className="relative hidden max-w-xs flex-1 sm:block">
          <Search className="pointer-events-none absolute start-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
          <input
            type="search"
            aria-label={searchPlaceholder}
            placeholder={searchPlaceholder}
            onChange={(e) => onSearchChange?.(e.target.value)}
            className="h-9 w-full rounded-md border border-input bg-background/70 pe-12 ps-9 text-sm text-foreground placeholder:text-muted-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
          />
          <kbd className="pointer-events-none absolute end-2.5 top-1/2 hidden -translate-y-1/2 rounded border bg-muted px-1.5 py-0.5 text-[11px] font-medium text-muted-foreground md:inline-block">
            ⌘K
          </kbd>
        </div>
      </div>

      <div className="flex items-center gap-2">
        {/* Theme Toggle */}
        <IconButton
          label={theme === 'dark' ? 'التبديل إلى الوضع الفاتح' : 'التبديل إلى الوضع الداكن'}
          tooltip={theme === 'dark' ? 'الوضع الفاتح' : 'الوضع الداكن'}
          variant="ghost"
          size="sm"
          onClick={toggleTheme}
        >
          {theme === 'dark' ? <Sun className="h-4 w-4" /> : <Moon className="h-4 w-4" />}
        </IconButton>

        {/* Notifications */}
        <DropdownMenu>
          <DropdownMenuTrigger asChild>
            <button
              type="button"
              aria-label="الإشعارات"
              className="relative inline-flex h-9 w-9 items-center justify-center rounded-md border border-transparent text-muted-foreground transition-colors hover:bg-accent hover:text-accent-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
            >
              <Bell className="h-4 w-4" />
              {unreadCount > 0 && (
                <span className="absolute end-2 top-2 flex h-2 w-2 rounded-full bg-primary" />
              )}
            </button>
          </DropdownMenuTrigger>
          <DropdownMenuContent align="end" className="w-72">
            <DropdownMenuLabel className="flex items-center justify-between">
              <span>الإشعارات</span>
              {unreadCount > 0 && (
                <span className="rounded-full bg-primary-subtle px-2 py-0.5 text-xs font-semibold text-primary-subtle-foreground">
                  {unreadCount} جديد
                </span>
              )}
            </DropdownMenuLabel>
            <DropdownMenuSeparator />
            {notifications.length === 0 ? (
              <div className="px-3 py-4 text-center text-xs text-muted-foreground">
                لا توجد إشعارات حالياً
              </div>
            ) : (
              notifications.map((n) => (
                <DropdownMenuItem
                  key={n.id}
                  onClick={() => onNotificationClick?.(n.id)}
                  className="flex flex-col items-start gap-0.5 py-2.5"
                >
                  <span className="text-xs font-semibold text-foreground">{n.title}</span>
                  <span className="text-xs text-muted-foreground">{n.time}</span>
                </DropdownMenuItem>
              ))
            )}
          </DropdownMenuContent>
        </DropdownMenu>

        {/* User Profile Menu */}
        <DropdownMenu>
          <DropdownMenuTrigger asChild>
            <button
              type="button"
              className="flex items-center gap-2.5 rounded-md border bg-card/80 px-2.5 py-1.5 text-start transition-colors hover:bg-accent focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
            >
              <div className="flex h-7 w-7 items-center justify-center rounded-full bg-primary text-xs font-bold text-primary-foreground">
                {userName.slice(0, 1)}
              </div>
              <div className="hidden text-start sm:block">
                <p className="text-xs font-bold leading-none text-foreground">{userName}</p>
                <p className="mt-1 text-xs leading-none text-muted-foreground">{userRole}</p>
              </div>
              <ChevronDown className="h-3.5 w-3.5 text-muted-foreground" />
            </button>
          </DropdownMenuTrigger>
          <DropdownMenuContent align="end" className="w-48">
            <DropdownMenuLabel>حساب المستخدم</DropdownMenuLabel>
            <DropdownMenuSeparator />
            <DropdownMenuItem onClick={() => onProfileAction?.('profile')}>
              <User className="h-4 w-4" />
              <span>الملف الشخصي</span>
            </DropdownMenuItem>
            <DropdownMenuItem onClick={() => onProfileAction?.('settings')}>
              <Settings className="h-4 w-4" />
              <span>إعدادات النظام</span>
            </DropdownMenuItem>
            <DropdownMenuSeparator />
            <DropdownMenuItem
              onClick={() => onProfileAction?.('logout')}
              className="text-destructive focus:bg-destructive-subtle focus:text-destructive-subtle-foreground"
            >
              <LogOut className="h-4 w-4" />
              <span>تسجيل الخروج</span>
            </DropdownMenuItem>
          </DropdownMenuContent>
        </DropdownMenu>
      </div>
    </header>
  );
}
