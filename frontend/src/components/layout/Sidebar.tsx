import * as React from 'react';
import { ChevronDown, Cloud, PanelRightClose, PanelRightOpen, X } from 'lucide-react';
import { Tooltip, TooltipContent, TooltipTrigger } from '@/components/ui/tooltip';
import { cn } from '@/lib/utils';

export interface NavItem {
  id: string;
  label: string;
  icon: React.ReactNode;
  section?: string;
  href?: string;
  badge?: string;
  children?: Omit<NavItem, 'children' | 'section'>[];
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

  const renderNavItems = (isMobile: boolean) => {
    const isMini = collapsed && !isMobile;

    return (
      <nav aria-label="القائمة الجانبية" className="flex-1 space-y-3 overflow-y-auto px-3 py-4">
        {items.map((item) => {
          const hasChildren = Boolean(item.children?.length);
          const isGroupExpanded =
            expandedGroups[item.id] ?? true;
          const isActive = item.id === activeId;

          if (hasChildren) {
            if (isMini) {
              return (
                <div key={item.id} className="space-y-2 border-t border-border/60 pt-2">
                  {item.children!.map((child) => {
                    const isChildActive = child.id === activeId;
                    return (
                      <Tooltip key={child.id}>
                        <TooltipTrigger asChild>
                          <button
                            type="button"
                            onClick={() => {
                              onSelect?.(child.id);
                              if (isMobile) onCloseMobile?.();
                            }}
                            aria-label={child.label}
                            className={cn(
                              'mx-auto flex h-10 w-10 items-center justify-center rounded-control transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-sidebar-ring',
                              isChildActive
                                ? 'bg-sidebar-primary text-sidebar-primary-foreground shadow-xs'
                                : 'text-sidebar-foreground hover:bg-foreground/[0.05] dark:hover:bg-white/[0.06]'
                            )}
                          >
                            {child.icon}
                          </button>
                        </TooltipTrigger>
                        <TooltipContent side="left">{child.label}</TooltipContent>
                      </Tooltip>
                    );
                  })}
                </div>
              );
            }

            return (
              <div
                key={item.id}
                className="rounded-control border border-border/75 bg-card/70 p-2 shadow-[inset_0_1px_0_0_rgba(255,255,255,0.65)] backdrop-blur-md dark:border-white/[0.09] dark:bg-card/55 dark:shadow-[inset_0_1px_0_0_rgba(255,255,255,0.06)]"
              >
                <button
                  type="button"
                  onClick={() => toggleGroup(item.id)}
                  aria-expanded={isGroupExpanded}
                  className="flex w-full items-center justify-between gap-2 rounded-control px-2.5 py-2 text-xs font-bold text-muted-foreground transition-colors hover:bg-foreground/[0.04] hover:text-foreground dark:hover:bg-white/[0.05] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-sidebar-ring"
                >
                  <span className="flex items-center gap-2">
                    <span className="shrink-0 opacity-80">{item.icon}</span>
                    <span>{item.label}</span>
                  </span>
                  <ChevronDown
                    className={cn(
                      'h-3.5 w-3.5 shrink-0 transition-transform duration-200',
                      !isGroupExpanded && 'rotate-90'
                    )}
                  />
                </button>

                <div
                  className={cn(
                    'grid transition-all duration-200 ease-out',
                    isGroupExpanded ? 'mt-1 grid-rows-[1fr] opacity-100' : 'grid-rows-[0fr] opacity-0'
                  )}
                >
                  <div className="space-y-1 overflow-hidden">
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
                            'flex w-full items-center justify-between gap-3 rounded-control px-3 py-2 text-sm transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-sidebar-ring',
                            isChildActive
                              ? 'bg-sidebar-primary font-semibold text-sidebar-primary-foreground shadow-xs'
                              : 'font-medium text-sidebar-foreground hover:bg-foreground/[0.05] dark:hover:bg-white/[0.06]'
                          )}
                        >
                          <span className="flex items-center gap-3">
                            <span className="shrink-0">{child.icon}</span>
                            <span>{child.label}</span>
                          </span>
                        </button>
                      );
                    })}
                  </div>
                </div>
              </div>
            );
          }

          const navButton = (
            <button
              type="button"
              onClick={() => {
                onSelect?.(item.id);
                if (isMobile) onCloseMobile?.();
              }}
              aria-label={isMini ? item.label : undefined}
              className={cn(
                'flex items-center gap-3 rounded-control text-sm transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-sidebar-ring',
                isMini
                  ? 'mx-auto h-10 w-10 justify-center px-0'
                  : 'w-full justify-between border border-border/70 bg-card/75 px-3.5 py-2.5 dark:bg-card/45',
                isActive
                  ? 'border-transparent bg-sidebar-primary font-semibold text-sidebar-primary-foreground shadow-xs'
                  : 'font-medium text-sidebar-foreground hover:bg-foreground/[0.05] dark:hover:bg-white/[0.06]'
              )}
            >
              <span className="flex items-center gap-3">
                <span className="shrink-0">{item.icon}</span>
                {!isMini && <span>{item.label}</span>}
              </span>
              {item.badge && !isMini && (
                <span
                  className={cn(
                    'rounded-badge px-2 py-0.5 text-xs font-semibold',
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

          return isMini ? (
            <Tooltip key={item.id}>
              <TooltipTrigger asChild>{navButton}</TooltipTrigger>
              <TooltipContent side="left">{item.label}</TooltipContent>
            </Tooltip>
          ) : (
            <React.Fragment key={item.id}>{navButton}</React.Fragment>
          );
        })}
      </nav>
    );
  };

  return (
    <>
      {/* Desktop Sidebar */}
      <aside
        className={cn(
          'hidden h-full shrink-0 flex-col bg-shell transition-all duration-200 lg:flex',
          collapsed ? 'w-[72px]' : 'w-60'
        )}
      >
        <div
          className={cn(
            'flex h-16 items-center px-4',
            collapsed ? 'justify-center px-2' : 'justify-between'
          )}
        >
          {!collapsed && (
            <div className="flex min-w-0 items-center gap-2.5">
              <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-control bg-primary text-primary-foreground shadow-xs">
                <Cloud className="h-5 w-5" />
              </div>
              <div className="min-w-0">
                <p className="truncate text-sm font-bold text-foreground">{brandName}</p>
                <p className="truncate text-xs text-muted-foreground">{brandSubtitle}</p>
              </div>
            </div>
          )}

          {onToggleCollapse && (
            <Tooltip>
              <TooltipTrigger asChild>
                <button
                  type="button"
                  onClick={onToggleCollapse}
                  aria-label={collapsed ? 'توسيع القائمة الجانبية' : 'طي القائمة الجانبية'}
                  className="flex h-9 w-9 shrink-0 items-center justify-center rounded-control text-muted-foreground transition-colors hover:bg-foreground/[0.06] hover:text-foreground dark:hover:bg-white/[0.08] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-sidebar-ring"
                >
                  {collapsed ? (
                    <PanelRightOpen className="h-4 w-4" />
                  ) : (
                    <PanelRightClose className="h-4 w-4" />
                  )}
                </button>
              </TooltipTrigger>
              <TooltipContent side="left">
                {collapsed ? 'توسيع القائمة' : 'طي القائمة'}
              </TooltipContent>
            </Tooltip>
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
            className="fixed inset-0 bg-overlay/55 backdrop-blur-[2px]"
          />
          <aside className="relative z-10 flex h-full w-72 max-w-[85vw] flex-col border-e border-sidebar-border bg-shell shadow-xl">
            <div className="flex h-16 items-center justify-between px-4">
              <div className="flex items-center gap-2.5">
                <div className="flex h-9 w-9 items-center justify-center rounded-control bg-primary text-primary-foreground">
                  <Cloud className="h-5 w-5" />
                </div>
                <div>
                  <p className="text-sm font-bold text-foreground">{brandName}</p>
                  <p className="text-xs text-muted-foreground">{brandSubtitle}</p>
                </div>
              </div>
              <button
                type="button"
                onClick={onCloseMobile}
                aria-label="إغلاق القائمة"
                className="flex h-8 w-8 items-center justify-center rounded-control text-muted-foreground hover:bg-muted hover:text-foreground"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
            {renderNavItems(true)}
          </aside>
        </div>
      )}
    </>
  );
}
