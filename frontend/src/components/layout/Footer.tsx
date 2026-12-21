import { useTheme } from '@/hooks/use-theme';
import { cn } from '@/lib/utils';

export interface FooterLink {
  label: string;
  href: string;
}

export interface FooterProps {
  brandTitle?: string;
  links?: FooterLink[];
  version?: string;
  className?: string;
}

const DEFAULT_LINKS: FooterLink[] = [
  { label: 'العملاء', href: '/clients' },
  { label: 'الاشتراكات', href: '/subscriptions' },
  { label: 'طلبات التفعيل', href: '/activation-requests' },
  { label: 'الأوامر عن بُعد', href: '/remote-commands' },
  { label: 'المحاكي', href: '/local-simulator' },
  { label: 'الثيمات', href: '/themes' },
];

export function Footer({
  brandTitle = 'إدارة الاشتراكات السحابية',
  links = DEFAULT_LINKS,
  version = 'v1.0',
  className,
}: FooterProps) {
  const { theme } = useTheme();
  const year = new Date().getFullYear();

  return (
    <footer className={cn('mt-auto w-full border-t border-border bg-transparent pt-6', className)}>
      <div className="mx-auto flex w-full max-w-[1440px] flex-col items-center gap-4 pb-6 text-xs text-muted-foreground md:flex-row md:justify-between md:gap-6">
        {/* Start: Brand Logo + Copyright */}
        <div className="flex items-center gap-2.5">
          <img
            src={theme === 'dark' ? '/logo-dark.png' : '/logo-light.png'}
            alt={brandTitle}
            className="h-6 w-6 shrink-0 object-contain"
          />
          <span className="font-semibold text-foreground">{brandTitle}</span>
          <span aria-hidden="true" className="text-border">
            /
          </span>
          <span dir="ltr" className="font-mono text-[11px] tabular-nums">
            © {year}
          </span>
        </div>

        {/* Center: Minimal Navigation Links */}
        <nav aria-label="روابط التذييل" className="flex flex-wrap items-center justify-center gap-x-5 gap-y-2">
          {links.map((link) => (
            <a
              key={link.href}
              href={link.href}
              className="whitespace-nowrap font-medium text-muted-foreground transition-colors hover:text-primary"
            >
              {link.label}
            </a>
          ))}
        </nav>

        {/* End: System Version & Status Dot */}
        <div className="flex items-center gap-2">
          <span
            aria-hidden="true"
            className="h-1.5 w-1.5 shrink-0 bg-[hsl(var(--status-active))]"
          />
          <span className="text-[11px] font-medium text-muted-foreground">النظام يعمل</span>
          <span aria-hidden="true" className="text-border">
            ·
          </span>
          <span
            dir="ltr"
            className="font-numeral text-xs tracking-[0.12em] text-muted-foreground"
          >
            {version}
          </span>
        </div>
      </div>
    </footer>
  );
}
