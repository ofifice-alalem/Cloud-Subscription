import * as React from 'react';
import { ChevronDown, ChevronLeft, Cloud, PanelRightClose, PanelRightOpen, X } from 'lucide-react';
import { cn } from '@/lib/utils';

export interface NavItem {
  id: string;
  label: string;
  icon: React.ReactNode;
  href?: string;
  badge?: string;
  children?: Omit<NavItem, 'children'>[];
}

export interface SidebarProps {
  items: NavItem[];
  activeId: string;
  onSelect?: (id: string) => void;
  collapsed?: boolean;
  onToggleCollapse?: () => void;
  mobileOpen?: boolean;
  onCloseMobile?: () => void;
  brandName?: string;
  brandSubtitle?: string;
}

export function Sidebar({
  items,
  activeId,
  onSelect,
  collapsed = false,
  onToggleCollapse,
  mobileOpen = false,
  onCloseMobile,
  brandName = 'الاشتراكات السحابية',
  brandSubtitle = 'نظام التصميم الإداري',
}: SidebarProps) {
  const [expandedGroups, setExpandedGroups] = React.useState<Record<string, boolean>>({});

  const toggleGroup = (id: string) => {
    setExpandedGroups((prev) => ({ ...prev, [id]: !prev[id] }));
  };

  const renderNavItems = (isMobile: boolean) => (
    <nav aria-label="القائمة الجانبية" className="flex-1 space-y-1 overflow-y-auto px-3 py-4">
      {items.map((item) => {
        const hasChildren = Boolean(item.children?.length);
        const isGroupExpanded = expandedGroups[item.id] ?? item.children?.some((c) => c.id === activeId);
        const isActive = item.id === activeId;

        if (hasChildren) {
          return (
            <div key={item.id} className="space-y-1">
              <button
                type="button"
                onClick={() => toggleGroup(item.id)}
                aria-expanded={isGroupExpanded}
                className={cn(
                  'flex w-full items-center justify-between gap-2 rounded-md px-3 py-2 text-sm font-medium text-sidebar-foreground transition-colors hover:bg-sidebar-accent hover:text-sidebar-accent-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-sidebar-ring',
                  collapsed && !isMobile && 'justify-center px-2'
                )}
              >
                <span className="flex items-center gap-2.5">
                  <span className="shrink-0">{item.icon}</span>
                  {(!collapsed || isMobile) && <span>{item.label}</span>}
                </span>
                {(!collapsed || isMobile) &&
                  (isGroupExpanded ? (
                    <ChevronDown className="h-4 w-4 shrink-0 text-muted-foreground" />
                  ) : (
                    <ChevronLeft className="h-4 w-4 shrink-0 text-muted-foreground" />
                  ))}
              </button>

              {isGroupExpanded && (!collapsed || isMobile) && (
                <div className="space-y-1 border-s border-sidebar-border ps-3 ms-4">
                  {item.children!.map((child) => {
                    const isChildActive = child.id === activeId;
                    return (
                      <button
                        key={child.id}
                        type="button"
                        onClick={() => {
                          onSelect?.(child.id);
                          if (isMobile) onCloseMobile?.();
                        }}
                        className={cn(
                          'flex w-full items-center justify-between gap-2 rounded-md px-3 py-1.5 text-sm transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-sidebar-ring',
                          isChildActive
                            ? 'bg-sidebar-accent font-semibold text-sidebar-accent-foreground'
                            : 'text-sidebar-foreground/80 hover:bg-sidebar-accent/60 hover:text-sidebar-accent-foreground'
                        )}
                      >
                        <span className="flex items-center gap-2">
                          {child.icon}
                          <span>{child.label}</span>
                        </span>
                      </button>
                    );
                  })}
                </div>
              )}
            </div>
          );
        }

        return (
          <button
            key={item.id}
            type="button"
            onClick={() => {
              onSelect?.(item.id);
              if (isMobile) onCloseMobile?.();
            }}
            title={collapsed && !isMobile ? item.label : undefined}
            className={cn(
              'flex w-full items-center justify-between gap-2 rounded-md px-3 py-2 text-sm transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-sidebar-ring',
              isActive
                ? 'bg-sidebar-primary font-semibold text-sidebar-primary-foreground shadow-sm'
                : 'font-medium text-sidebar-foreground hover:bg-sidebar-accent hover:text-sidebar-accent-foreground',
              collapsed && !isMobile && 'justify-center px-2'
            )}
          >
            <span className="flex items-center gap-2.5">
              <span className="shrink-0">{item.icon}</span>
              {(!collapsed || isMobile) && <span>{item.label}</span>}
            </span>
            {item.badge && (!collapsed || isMobile) && (
              <span
                className={cn(
                  'rounded-full px-2 py-0.5 text-[11px] font-semibold',
                  isActive
                    ? 'bg-primary-foreground/20 text-primary-foreground'
                    : 'bg-primary-subtle text-primary-subtle-foreground'
                )}
              >
                {item.badge}
              </span>
            )}
          </button>
        );
      })}
    </nav>
  );

  return (
    <>
      {/* Desktop Sidebar */}
      <aside
        className={cn(
          'hidden h-screen shrink-0 flex-col border-e border-sidebar-border bg-sidebar transition-all duration-200 lg:sticky lg:top-0 lg:flex',
          collapsed ? 'w-[72px]' : 'w-64'
        )}
      >
        <div className="flex h-16 items-center justify-between border-b border-sidebar-border px-4">
          <div className={cn('flex items-center gap-2.5 overflow-hidden', collapsed && 'justify-center')}>
            <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-primary text-primary-foreground shadow-sm">
              <Cloud className="h-5 w-5" />
            </div>
            {!collapsed && (
              <div className="min-w-0">
                <p className="truncate text-sm font-bold text-foreground">{brandName}</p>
                <p className="truncate text-[11px] text-muted-foreground">{brandSubtitle}</p>
              </div>
            )}
          </div>
          {onToggleCollapse && (
            <button
              type="button"
              onClick={onToggleCollapse}
              aria-label={collapsed ? 'توسيع القائمة الجانبية' : 'طي القائمة الجانبية'}
              className="rounded-md p-1.5 text-muted-foreground transition-colors hover:bg-sidebar-accent hover:text-sidebar-accent-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-sidebar-ring"
            >
              {collapsed ? (
                <PanelRightOpen className="h-4 w-4" />
              ) : (
                <PanelRightClose className="h-4 w-4" />
              )}
            </button>
          )}
        </div>
        {renderNavItems(false)}
      </aside>

      {/* Mobile Drawer Sidebar */}
      {mobileOpen && (
        <div className="fixed inset-0 z-50 flex lg:hidden">
          <div
            aria-hidden="true"
            onClick={onCloseMobile}
            className="fixed inset-0 bg-foreground/40 backdrop-blur-[1px]"
          />
          <aside className="relative z-10 flex h-full w-72 max-w-[85vw] flex-col border-e border-sidebar-border bg-sidebar shadow-xl">
            <div className="flex h-16 items-center justify-between border-b border-sidebar-border px-4">
              <div className="flex items-center gap-2.5">
                <div className="flex h-9 w-9 items-center justify-center rounded-lg bg-primary text-primary-foreground">
                  <Cloud className="h-5 w-5" />
                </div>
                <div>
                  <p className="text-sm font-bold text-foreground">{brandName}</p>
                  <p className="text-[11px] text-muted-foreground">{brandSubtitle}</p>
                </div>
              </div>
              <button
                type="button"
                onClick={onCloseMobile}
                aria-label="إغلاق القائمة"
                className="rounded-md p-1.5 text-muted-foreground hover:bg-muted hover:text-foreground"
              >
                <X className="h-5 w-5" />
              </button>
            </div>
            {renderNavItems(true)}
          </aside>
        </div>
      )}
    </>
  );
}
