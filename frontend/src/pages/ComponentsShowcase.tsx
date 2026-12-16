import * as React from 'react';
import {
  Check,
  ChevronDown,
  CreditCard,
  Database,
  FileText,
  Layers,
  LayoutGrid,
  MoreHorizontal,
  Palette,
  Plus,
  RefreshCw,
  Settings,
  ShieldCheck,
  SlidersHorizontal,
  Trash2,
} from 'lucide-react';
import { AppLayout, PageHeader, type NavItem, type NotificationItem } from '@/components/layout';
import { ContentCard, InfoCard, ServiceStatusCard, SummaryCard } from '@/components/cards';
import {
  DataTable,
  EmptyState,
  LoadingState,
  Pagination,
  StatusBadge,
  type DataTableColumn,
  type StatusType,
} from '@/components/data-display';
import {
  Checkbox,
  FormField,
  Input,
  Label,
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
  Switch,
  Textarea,
} from '@/components/forms';
import {
  ConfirmationDialog,
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
  Drawer,
  DrawerContent,
  DrawerDescription,
  DrawerFooter,
  DrawerHeader,
  DrawerTitle,
} from '@/components/overlays';
import { Alert, AlertDescription, AlertTitle } from '@/components/ui/alert';
import { Button } from '@/components/ui/button';
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu';
import { IconButton } from '@/components/ui/icon-button';
import { useToast } from '@/hooks/use-toast';
import { cn } from '@/lib/utils';

interface SampleRecord {
  id: string;
  name: string;
  region: string;
  updatedAt: string;
  status: StatusType;
}

const sampleRows: SampleRecord[] = [
  { id: 'NODE-01', name: 'الخادم الرئيسي - طرابلس', region: 'المنطقة الغربية', updatedAt: 'منذ 5 دقائق', status: 'active' },
  { id: 'NODE-02', name: 'خادم النسخ الاحتياطي', region: 'المنطقة الشرقية', updatedAt: 'منذ ساعة', status: 'pending' },
  { id: 'NODE-03', name: 'بوابة التحقق الموحدة', region: 'السحابة المحلية', updatedAt: 'منذ 3 ساعات', status: 'warning' },
  { id: 'NODE-04', name: 'وحدة الأرشفة الباردة', region: 'المنطقة الجنوبية', updatedAt: 'أمس', status: 'inactive' },
];

const navItems: NavItem[] = [
  { id: 'overview', label: 'نظرة عامة', icon: <LayoutGrid className="h-4 w-4" /> },
  {
    id: 'ui-group',
    label: 'مكونات الواجهة',
    icon: <Layers className="h-4 w-4" />,
    children: [
      { id: 'cards', label: 'البطاقات والرسوم', icon: <CreditCard className="h-4 w-4" /> },
      { id: 'buttons', label: 'الأزرار والتنبيهات', icon: <SlidersHorizontal className="h-4 w-4" /> },
      { id: 'tables', label: 'الجداول والحالات', icon: <Database className="h-4 w-4" /> },
      { id: 'forms', label: 'النماذج والنوافذ', icon: <FileText className="h-4 w-4" /> },
    ],
  },
  {
    id: 'system-group',
    label: 'النظام والمظهر',
    icon: <Settings className="h-4 w-4" />,
    children: [
      { id: 'security', label: 'الأمان والصلاحيات', icon: <ShieldCheck className="h-4 w-4" /> },
      { id: 'themes', label: 'الثيمات والألوان', icon: <Palette className="h-4 w-4" /> },
      { id: 'settings', label: 'إعدادات النظام', icon: <Settings className="h-4 w-4" /> },
    ],
  },
];

const sampleNotifications: NotificationItem[] = [
  { id: '1', title: 'تم تحديث نظام التصميم بنجاح', time: 'منذ دقيقتين', unread: true },
  { id: '2', title: 'اكتمال فحص الجاهزية للواجهة', time: 'منذ ساعة', unread: false },
];

const kpiStrip = [
  { label: 'نمو الإيرادات', value: '12,220.64', delta: '+22.2%', positive: true, period: 'آخر 30 يوم' },
  { label: 'الرصيد الجاري', value: '52,340.64', delta: '+22.2%', positive: true, period: 'آخر 30 يوم' },
  { label: 'الرسوم المحصلة', value: '13,000.00', delta: '-12.2%', positive: false, period: 'آخر 30 يوم' },
  { label: 'معدل الاسترجاع', value: '27,650.00', delta: '+22.2%', positive: true, period: 'آخر 30 يوم' },
];

const weeklyBars = [
  { day: 'السبت', value: 26 },
  { day: 'الأحد', value: 58 },
  { day: 'الإثنين', value: 84, active: true, badge: '15K' },
  { day: 'الثلاثاء', value: 44 },
  { day: 'الأربعاء', value: 30 },
  { day: 'الخميس', value: 58 },
  { day: 'الجمعة', value: 94 },
];

const topUnits = [
  { name: 'مركز البيانات الرئيسي', email: 'core@cloud.example', amount: '430,871', initials: 'م ر', tone: 'bg-primary-subtle text-primary-subtle-foreground' },
  { name: 'بوابة الخدمات الموحدة', email: 'gateway@cloud.example', amount: '361,253', initials: 'ب خ', tone: 'bg-info-subtle text-info-subtle-foreground' },
  { name: 'منصة الفوترة الذكية', email: 'billing@cloud.example', amount: '297,105', initials: 'م ف', tone: 'bg-success-subtle text-success-subtle-foreground' },
  { name: 'وحدة التحقق السحابية', email: 'auth@cloud.example', amount: '12,893', initials: 'و ت', tone: 'bg-warning-subtle text-warning-subtle-foreground' },
];

const currencyRows = [
  { code: 'USD', amount: '$10,180.00' },
  { code: 'EUR', amount: '€59,609.00' },
  { code: 'GBP', amount: '£15,043.00' },
  { code: 'LYD', amount: '33,180.00 د.ل' },
  { code: 'SAR', amount: '98,110.00 ر.س' },
];

const viewTabs = [
  { id: 'overview', label: 'نظرة عامة', icon: <LayoutGrid className="h-3.5 w-3.5" /> },
  { id: 'cards', label: 'البطاقات', icon: <CreditCard className="h-3.5 w-3.5" /> },
  { id: 'buttons', label: 'الأزرار والتنبيهات', icon: <SlidersHorizontal className="h-3.5 w-3.5" /> },
  { id: 'tables', label: 'الجداول والنماذج', icon: <Database className="h-3.5 w-3.5" /> },
] as const;

export function ComponentsShowcase() {
  const { toast } = useToast();
  const [activeNav, setActiveNav] = React.useState('overview');
  const [activeTab, setActiveTab] = React.useState<(typeof viewTabs)[number]['id']>('overview');
  const [page, setPage] = React.useState(1);
  const [tableView, setTableView] = React.useState<'data' | 'loading' | 'empty'>('data');
  const [confirmOpen, setConfirmOpen] = React.useState(false);
  const [modalOpen, setModalOpen] = React.useState(false);
  const [drawerOpen, setDrawerOpen] = React.useState(false);
  const [switchEnabled, setSwitchEnabled] = React.useState(true);
  const [checkboxChecked, setCheckboxChecked] = React.useState(true);
  const [selectedEnv, setSelectedEnv] = React.useState('production');

  const columns: DataTableColumn<SampleRecord>[] = [
    { key: 'id', header: 'المعرف', cell: (row) => <span className="font-mono text-xs">{row.id}</span> },
    { key: 'name', header: 'اسم الوحدة', cell: (row) => <span className="font-medium">{row.name}</span> },
    { key: 'region', header: 'النطاق', cell: (row) => row.region },
    { key: 'updatedAt', header: 'آخر تحديث', cell: (row) => <span className="text-muted-foreground">{row.updatedAt}</span> },
    { key: 'status', header: 'الحالة', cell: (row) => <StatusBadge status={row.status} /> },
    {
      key: 'actions',
      header: 'إجراءات',
      align: 'end',
      cell: (row) => (
        <DropdownMenu>
          <DropdownMenuTrigger asChild>
            <IconButton label={`خيارات ${row.name}`} variant="ghost" size="sm">
              <MoreHorizontal className="h-4 w-4" />
            </IconButton>
          </DropdownMenuTrigger>
          <DropdownMenuContent align="end" sideOffset={6}>
            <DropdownMenuLabel>خيارات السجل</DropdownMenuLabel>
            <DropdownMenuSeparator />
            <DropdownMenuItem onClick={() => toast({ title: `معاينة ${row.name}`, variant: 'info' })}>
              عرض التفاصيل
            </DropdownMenuItem>
            <DropdownMenuItem
              onClick={() => setConfirmOpen(true)}
              className="text-destructive focus:bg-destructive-subtle focus:text-destructive-subtle-foreground"
            >
              إيقاف مؤقت
            </DropdownMenuItem>
          </DropdownMenuContent>
        </DropdownMenu>
      ),
    },
  ];

  return (
    <AppLayout
      navItems={navItems}
      activeNavId={activeNav}
      onSelectNav={(id) => {
        if (id === 'themes') {
          window.location.href = '/themes';
          return;
        }
        setActiveNav(id);
        const target = document.getElementById(id);
        if (target) {
          target.scrollIntoView({ behavior: 'smooth' });
        } else {
          toast({ title: `تم تحديد القسم: ${id}`, variant: 'info' });
        }
      }}
      notifications={sampleNotifications}
      onNotificationClick={() => toast({ title: 'تم فتح الإشعار', variant: 'info' })}
      onProfileAction={(action) => toast({ title: `تم اختيار: ${action}`, variant: 'default' })}
      brandTitle="معرض مكونات نظام التصميم"
    >
      <PageHeader
        title="مكتبة مكونات الواجهة"
        description="توزيع معياري نظيف مستوحى من لوحات التحكم الحديثة مع دعم RTL والثيمات المتعددة."
        actions={
          <>
            <Button
              variant="soft"
              startIcon={<Layers className="h-4 w-4" />}
              onClick={() => setDrawerOpen(true)}
            >
              اللوحة الجانبية
            </Button>
            <Button startIcon={<Plus className="h-4 w-4" />} onClick={() => setModalOpen(true)}>
              نافذة حوار
            </Button>
          </>
        }
      />

      {/* Sub-navigation Tab Strip (20% supporting surface + 10% active accent) */}
      <div className="inline-flex flex-wrap items-center gap-1 rounded-control border border-border/80 bg-secondary/70 p-1">
        {viewTabs.map((tab) => (
          <button
            key={tab.id}
            type="button"
            onClick={() => {
              setActiveTab(tab.id);
              document.getElementById(tab.id)?.scrollIntoView({ behavior: 'smooth' });
            }}
            className={cn(
              'inline-flex items-center gap-1.5 rounded-control px-3.5 py-1.5 text-[13px] font-medium transition-all',
              activeTab === tab.id
                ? 'bg-primary text-primary-foreground shadow-xs'
                : 'text-muted-foreground hover:bg-card/60 hover:text-foreground'
            )}
          >
            {tab.icon}
            <span>{tab.label}</span>
          </button>
        ))}
      </div>

      {/* Unified MonRize-style 3-Row Bento Grid (sits directly on the unified MainContent surface) */}
      <section id="overview" className="scroll-mt-20 overflow-hidden rounded-control border border-border">
        {/* Row 1: 4-Column Hairline KPI Strip */}
        <div className="grid grid-cols-1 divide-y divide-border sm:grid-cols-2 sm:divide-x sm:divide-x-reverse lg:grid-cols-4 lg:divide-y-0">
          {kpiStrip.map((kpi) => (
            <div key={kpi.label} className="p-6">
              <p className="text-sm font-medium text-muted-foreground">{kpi.label}</p>
              <p className="mt-2.5 text-3xl font-bold tracking-tight text-foreground tabular-nums">
                {kpi.value}
              </p>
              <div className="mt-3 flex items-center gap-2 text-xs">
                <span
                  className={cn(
                    'rounded-badge px-2 py-0.5 font-semibold tabular-nums',
                    kpi.positive
                      ? 'bg-success-subtle text-success-subtle-foreground'
                      : 'bg-destructive-subtle text-destructive-subtle-foreground'
                  )}
                >
                  {kpi.delta}
                </span>
                <span className="text-muted-foreground">{kpi.period}</span>
              </div>
            </div>
          ))}
        </div>

        {/* Row 2: 2-Column Equal Chart Row */}
        <div className="grid divide-y divide-border border-t border-border lg:grid-cols-2 lg:divide-x lg:divide-x-reverse lg:divide-y-0">
          {/* Dual-Line Chart */}
          <div className="p-5">
            <div className="flex items-start justify-between gap-3">
              <div>
                <p className="text-[13px] font-medium text-muted-foreground">إجمالي المعاملات</p>
                <p className="mt-1 text-2xl font-bold tabular-nums text-foreground">7,720.64</p>
              </div>
              <span className="inline-flex items-center gap-1.5 rounded-control border bg-background/70 px-2.5 py-1 text-xs font-medium text-muted-foreground">
                آخر 7 أيام
                <ChevronDown className="h-3.5 w-3.5" />
              </span>
            </div>

            <div className="mt-5 flex gap-3">
              <div className="flex flex-col justify-between pb-6 text-[11px] tabular-nums text-muted-foreground">
                <span>20k</span>
                <span>15k</span>
                <span>10k</span>
                <span>5k</span>
                <span>0</span>
              </div>
              <div className="flex-1">
                <svg viewBox="0 0 360 140" className="h-40 w-full overflow-visible">
                  <defs>
                    <linearGradient id="txAreaFill" x1="0" y1="0" x2="0" y2="1">
                      <stop offset="0%" stopColor="hsl(var(--primary))" stopOpacity="0.22" />
                      <stop offset="100%" stopColor="hsl(var(--primary))" stopOpacity="0" />
                    </linearGradient>
                  </defs>
                  {[12, 42, 72, 102, 132].map((y) => (
                    <line
                      key={y}
                      x1="0"
                      y1={y}
                      x2="360"
                      y2={y}
                      stroke="hsl(var(--border))"
                      strokeDasharray="3 3"
                    />
                  ))}
                  <path
                    d="M0,122 L60,114 L120,62 L180,65 L240,46 L300,72 L360,34 L360,132 L0,132 Z"
                    fill="url(#txAreaFill)"
                  />
                  <polyline
                    fill="none"
                    stroke="hsl(var(--chart-4))"
                    strokeWidth="1.5"
                    strokeDasharray="3 3"
                    strokeOpacity="0.75"
                    points="0,108 60,56 120,76 180,88 240,56 300,98 360,24"
                  />
                  <polyline
                    fill="none"
                    stroke="hsl(var(--primary))"
                    strokeWidth="2.2"
                    strokeLinecap="round"
                    strokeLinejoin="round"
                    points="0,122 60,114 120,62 180,65 240,46 300,72 360,34"
                  />
                  <circle cx="360" cy="34" r="4" fill="hsl(var(--primary))" />
                </svg>
                <div className="mt-2 flex justify-between text-xs text-muted-foreground">
                  {weeklyBars.map((b) => (
                    <span key={b.day}>{b.day}</span>
                  ))}
                </div>
              </div>
            </div>
          </div>

          {/* Highlighted Bar Chart */}
          <div className="p-5">
            <div className="flex items-start justify-between gap-3">
              <div>
                <p className="text-[13px] font-medium text-muted-foreground">نمو الإيرادات</p>
                <p className="mt-1 text-2xl font-bold tabular-nums text-foreground">12,220.64</p>
              </div>
              <span className="inline-flex items-center gap-1.5 rounded-control border bg-background/70 px-2.5 py-1 text-xs font-medium text-muted-foreground">
                آخر 7 أيام
                <ChevronDown className="h-3.5 w-3.5" />
              </span>
            </div>

            <div className="mt-5 flex gap-3">
              <div className="flex flex-col justify-between pb-6 text-[11px] tabular-nums text-muted-foreground">
                <span>20k</span>
                <span>15k</span>
                <span>10k</span>
                <span>5k</span>
                <span>0</span>
              </div>
              <div className="flex flex-1 flex-col justify-end">
                <div className="flex h-40 items-end justify-between gap-2.5 border-b border-dashed border-border pb-0">
                  {weeklyBars.map((bar) => (
                    <div key={bar.day} className="relative flex h-full flex-1 flex-col items-center justify-end">
                      {bar.active && (
                        <div className="mb-1.5 rounded-control border bg-card px-2 py-0.5 text-center shadow-sm">
                          <p className="text-[10px] text-muted-foreground">{bar.day}</p>
                          <p className="text-xs font-bold tabular-nums text-foreground">{bar.badge}</p>
                        </div>
                      )}
                      <div
                        style={{ height: `${bar.value}%` }}
                        className={cn(
                          'w-full rounded-t-md transition-colors',
                          bar.active
                            ? 'bg-gradient-to-t from-primary to-chart-2 shadow-xs'
                            : 'bg-secondary hover:bg-primary/40'
                        )}
                      />
                    </div>
                  ))}
                </div>
                <div className="mt-2 flex justify-between text-xs text-muted-foreground">
                  {weeklyBars.map((b) => (
                    <span key={b.day} className={b.active ? 'font-bold text-foreground' : undefined}>
                      {b.day}
                    </span>
                  ))}
                </div>
              </div>
            </div>
          </div>
        </div>

        {/* Row 3: 3-Column Bottom Grid (Payouts/Status | Top Units | Currency Breakdown) */}
        <div className="grid divide-y divide-border border-t border-border lg:grid-cols-12 lg:divide-x lg:divide-x-reverse lg:divide-y-0">
          {/* Column 1: Planned & Segmented Count */}
          <div className="flex flex-col justify-between divide-y divide-border lg:col-span-4">
            <div className="p-5">
              <p className="text-[13px] font-medium text-muted-foreground">الدفعات المجدولة</p>
              <p className="mt-2 text-2xl font-bold tabular-nums text-foreground">56,980.00</p>
              <p className="mt-1 text-xs text-muted-foreground">إجمالي الدفعات المستقبلية المخططة</p>
            </div>

            <div className="p-5">
              <p className="text-[13px] font-medium text-muted-foreground">توزيع العمليات</p>
              <div className="mt-3 flex h-3.5 w-full overflow-hidden rounded-full bg-muted">
                <div className="h-full w-[72%] bg-success" />
                <div className="h-full w-[28%] bg-destructive" />
              </div>
              <div className="mt-4 grid grid-cols-2 divide-x divide-x-reverse divide-border text-xs">
                <div className="pe-3">
                  <div className="flex items-center gap-1.5 text-muted-foreground">
                    <span className="h-2.5 w-1.5 rounded-full bg-success" />
                    <span>ناجحة</span>
                  </div>
                  <p className="mt-1 text-sm font-bold tabular-nums text-foreground">19,465.00</p>
                </div>
                <div className="ps-3">
                  <div className="flex items-center gap-1.5 text-muted-foreground">
                    <span className="h-2.5 w-1.5 rounded-full bg-destructive" />
                    <span>متعثرة</span>
                  </div>
                  <p className="mt-1 text-sm font-bold tabular-nums text-foreground">946.00</p>
                </div>
              </div>
            </div>
          </div>

          {/* Column 2: Top Units List */}
          <div className="p-5 lg:col-span-4">
            <p className="text-[13px] font-medium text-muted-foreground">أبرز الوحدات النشطة</p>
            <div className="mt-4 space-y-3.5">
              {topUnits.map((unit) => (
                <div key={unit.email} className="flex items-center justify-between gap-3">
                  <div className="flex min-w-0 items-center gap-2.5">
                    <div className={cn('flex h-9 w-9 shrink-0 items-center justify-center rounded-full text-xs font-bold', unit.tone)}>
                      {unit.initials}
                    </div>
                    <div className="min-w-0">
                      <p className="truncate text-sm font-semibold text-foreground">{unit.name}</p>
                      <p className="truncate text-xs text-muted-foreground">{unit.email}</p>
                    </div>
                  </div>
                  <span className="shrink-0 text-sm font-bold tabular-nums text-foreground">
                    {unit.amount}
                  </span>
                </div>
              ))}
            </div>
          </div>

          {/* Column 3: Currency / Balance Table */}
          <div className="p-5 lg:col-span-4">
            <p className="text-[13px] font-medium text-muted-foreground">الأرصدة الحالية</p>
            <div className="mt-4 space-y-2.5 text-sm">
              <div className="flex items-center justify-between text-xs font-medium text-muted-foreground">
                <span>العملة</span>
                <span>المبلغ</span>
              </div>
              <div className="divide-y divide-border">
                {currencyRows.map((row) => (
                  <div key={row.code} className="flex items-center justify-between py-2">
                    <span className="font-semibold text-foreground">{row.code}</span>
                    <span className="font-bold tabular-nums text-foreground">{row.amount}</span>
                  </div>
                ))}
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* Secondary Design System Inventory: Cards */}
      <section id="cards" className="scroll-mt-20 space-y-4">
        <h2 className="text-lg font-bold text-foreground">بطاقات المعلومات والملخص</h2>
        <div className="grid gap-4 lg:grid-cols-2">
          <InfoCard
            title="معلومات البيئة المحلية"
            description="بيانات تقنية عامة لبيئة التشغيل الحالية"
            icon={<Database className="h-4 w-4" />}
            status={<StatusBadge status="active" label="متصل" />}
            items={[
              { label: 'إطار الواجهة', value: 'React 18 + Vite' },
              { label: 'الخط الافتراضي', value: 'Tajawal (Local)' },
              { label: 'الاتجاه', value: 'RTL (من اليمين إلى اليسار)' },
            ]}
          />
          <SummaryCard
            title="ملخص الجاهزية"
            subtitle="توزيع المكونات الأساسية في النظام"
            badge={<StatusBadge status="info" label="الإصدار 1.0" />}
            metrics={[
              { label: 'مكونات التخطيط', value: 5 },
              { label: 'مكونات النماذج', value: 7 },
              { label: 'النوافذ المنبثقة', value: 3 },
            ]}
            footer={
              <p className="text-xs text-muted-foreground">
                جميع الألوان والحواف تعتمد على متغيرات CSS المركزية.
              </p>
            }
          />
        </div>

        <div className="grid gap-4 lg:grid-cols-2">
          <ServiceStatusCard
            title="بطاقة خدمة مفعّلة (ServiceStatusCard)"
            description="تُستخدم لعرض حالة خدمة مستقلة ومقاييسها"
            icon={<ShieldCheck className="h-4 w-4" />}
            enabled
            metrics={[
              { label: 'السعة المعتمدة', value: '5 وحدات' },
              { label: 'زمن الاستجابة', value: 'كل 60 دقيقة' },
            ]}
            footer={
              <p className="text-xs text-muted-foreground">
                مثال على عرض خدمة نشطة ضمن تفاصيل الاشتراك.
              </p>
            }
          />
          <ServiceStatusCard
            title="بطاقة خدمة معطّلة (ServiceStatusCard)"
            description="تُظهر الحالة غير المفعّلة بوضوح بصري هادئ"
            icon={<Database className="h-4 w-4" />}
            enabled={false}
            metrics={[
              { label: 'الوضع الحالي', value: 'متوقف' },
              { label: 'آخر فحص', value: '—' },
            ]}
          />
        </div>
      </section>

      {/* Buttons, Badges & Alerts */}
      <section id="buttons" className="scroll-mt-20 space-y-4">
        <h2 className="text-lg font-bold text-foreground">الأزرار، الشارات، والتنبيهات</h2>
        <div className="grid gap-4 lg:grid-cols-2">
          <ContentCard
            title="الأزرار والأيقونات"
            description="أنماط وأحجام الأزرار المعتمدة في النظام مع دعم الأيقونات وحالة التحميل"
          >
            <div className="space-y-4">
              <div className="flex flex-wrap items-center gap-2">
                <Button>أساسي</Button>
                <Button variant="soft">ناعم</Button>
                <Button variant="success">نجاح</Button>
                <Button variant="secondary">ثانوي</Button>
                <Button variant="outline">محدد</Button>
                <Button variant="ghost">شفاف</Button>
                <Button variant="destructive">حذف</Button>
                <Button variant="link">رابط</Button>
              </div>
              <div className="flex flex-wrap items-center gap-2">
                <Button startIcon={<Plus className="h-4 w-4" />}>إضافة عنصر</Button>
                <Button variant="soft" endIcon={<RefreshCw className="h-4 w-4" />}>
                  مزامنة
                </Button>
                <Button variant="outline" isLoading>
                  جاري الحفظ
                </Button>
                <Button size="sm">صغير</Button>
                <Button size="lg">كبير</Button>
                <IconButton label="تحديث" variant="outline" tooltip="تحديث البيانات">
                  <RefreshCw className="h-4 w-4" />
                </IconButton>
                <IconButton label="حذف" variant="destructive" tooltip="إجراء حذف">
                  <Trash2 className="h-4 w-4" />
                </IconButton>
              </div>
              <div className="flex flex-wrap items-center gap-2 pt-2">
                <StatusBadge status="active" />
                <StatusBadge status="pending" />
                <StatusBadge status="warning" />
                <StatusBadge status="error" />
                <StatusBadge status="inactive" />
                <StatusBadge status="info" />
              </div>
            </div>
          </ContentCard>

          <ContentCard
            title="التنبيهات والإشعارات (Alerts & Toasts)"
            description="رسائل الحالة الموحدة وإشعارات التوست التفاعلية"
            actions={
              <Button
                size="sm"
                variant="outline"
                onClick={() =>
                  toast({
                    title: 'تم تنفيذ الإجراء بنجاح',
                    description: 'هذا مثال لإشعار Toast يظهر في الزاوية السفلية.',
                    variant: 'success',
                  })
                }
              >
                تجربة Toast
              </Button>
            }
          >
            <div className="space-y-3">
              <Alert variant="info">
                <AlertTitle>معلومة نظام</AlertTitle>
                <AlertDescription>يتم دعم الاتجاه العربي RTL في جميع العناصر تلقائياً.</AlertDescription>
              </Alert>
              <Alert variant="success">
                <AlertTitle>عملية ناجحة</AlertTitle>
                <AlertDescription>تم حفظ التغييرات وتطبيق متغيرات التصميم.</AlertDescription>
              </Alert>
              <Alert variant="warning">
                <AlertTitle>تنبيه</AlertTitle>
                <AlertDescription>تأكد من مراجعة الحقول المطلوبة قبل الإرسال.</AlertDescription>
              </Alert>
              <Alert variant="destructive">
                <AlertTitle>خطأ</AlertTitle>
                <AlertDescription>تعذر إتمام الإجراء المطلوب، يرجى المحاولة لاحقاً.</AlertDescription>
              </Alert>
            </div>
          </ContentCard>
        </div>
      </section>

      {/* Data Table, Loading & Empty States */}
      <section id="tables" className="scroll-mt-20 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <h2 className="text-lg font-bold text-foreground">جدول البيانات وحالات العرض</h2>
          <div className="flex items-center gap-2">
            <Button
              size="sm"
              variant={tableView === 'data' ? 'default' : 'outline'}
              onClick={() => setTableView('data')}
            >
              عرض البيانات
            </Button>
            <Button
              size="sm"
              variant={tableView === 'loading' ? 'default' : 'outline'}
              onClick={() => setTableView('loading')}
            >
              حالة التحميل
            </Button>
            <Button
              size="sm"
              variant={tableView === 'empty' ? 'default' : 'outline'}
              onClick={() => setTableView('empty')}
            >
              حالة الفراغ
            </Button>
          </div>
        </div>

        <DataTable
          columns={columns}
          data={tableView === 'data' ? sampleRows : []}
          rowKey={(row) => row.id}
          isLoading={tableView === 'loading'}
        />

        {tableView === 'loading' && (
          <LoadingState label="مثال لحالة التحميل الدائرية (Spinner)..." />
        )}

        {tableView === 'empty' && (
          <EmptyState
            title="قائمة فارغة مخصصة"
            description="يمكنك استخدام هذا المكون عند عدم وجود نتائج بحث أو بيانات أولية."
            action={
              <Button size="sm" onClick={() => setTableView('data')}>
                إعادة عرض البيانات
              </Button>
            }
          />
        )}

        <Pagination currentPage={page} totalPages={4} onPageChange={setPage} />
      </section>

      {/* Forms & Overlays */}
      <section id="forms" className="scroll-mt-20 space-y-4">
        <h2 className="text-lg font-bold text-foreground">عناصر النماذج والنوافذ المنبثقة</h2>
        <div className="grid gap-4 lg:grid-cols-2">
          <ContentCard
            title="عناصر الإدخال (Form Controls)"
            description="حقول معيارية مع دعم التسميات والأخطاء والوصف"
          >
            <form
              className="space-y-4"
              onSubmit={(e) => {
                e.preventDefault();
                toast({ title: 'تم إرسال النموذج التجريبي', variant: 'success' });
              }}
            >
              <FormField
                id="service-name"
                label="اسم الخدمة"
                required
                description="أدخل اسماً واضحاً باللغة العربية أو الإنجليزية."
              >
                <Input id="service-name" placeholder="مثال: البوابة السحابية الأولى" />
              </FormField>

              <FormField id="env-select" label="بيئة التشغيل">
                <Select value={selectedEnv} onValueChange={setSelectedEnv}>
                  <SelectTrigger id="env-select">
                    <SelectValue placeholder="اختر البيئة" />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="production">الإنتاج (Production)</SelectItem>
                    <SelectItem value="staging">الاختبار (Staging)</SelectItem>
                    <SelectItem value="development">التطوير (Development)</SelectItem>
                  </SelectContent>
                </Select>
              </FormField>

              <FormField id="notes" label="ملاحظات إضافية" error="مثال رسالة خطأ: هذا الحقل اختياري لكن تم إظهاره للتوضيح.">
                <Textarea id="notes" placeholder="اكتب وصفاً مختصراً..." />
              </FormField>

              <div className="flex flex-wrap items-center justify-between gap-4 rounded-control border bg-muted/30 p-3">
                <div className="flex items-center gap-2">
                  <Checkbox
                    id="terms-check"
                    checked={checkboxChecked}
                    onCheckedChange={(v) => setCheckboxChecked(Boolean(v))}
                  />
                  <Label htmlFor="terms-check">تفعيل التحقق التلقائي</Label>
                </div>

                <div className="flex items-center gap-2">
                  <Label htmlFor="alerts-switch">الإشعارات الفورية</Label>
                  <Switch
                    id="alerts-switch"
                    checked={switchEnabled}
                    onCheckedChange={setSwitchEnabled}
                  />
                </div>
              </div>

              <div className="flex justify-end gap-2">
                <Button type="submit" startIcon={<Check className="h-4 w-4" />}>
                  حفظ التجربة
                </Button>
              </div>
            </form>
          </ContentCard>

          <ContentCard
            title="النوافذ واللوحات الجانبية (Modal & Drawer)"
            description="نماذج تفاعلية للنوافذ المنبثقة وتأكيد الإجراءات واللوحة الجانبية RTL"
          >
            <div className="flex flex-wrap gap-3">
              <Button variant="outline" onClick={() => setModalOpen(true)}>
                عرض نافذة حوار (Dialog)
              </Button>

              <Button variant="destructive" onClick={() => setConfirmOpen(true)}>
                نافذة تأكيد (Confirmation)
              </Button>

              <Button
                startIcon={<Layers className="h-4 w-4" />}
                onClick={() => setDrawerOpen(true)}
              >
                عرض اللوحة الجانبية (Drawer RTL)
              </Button>
            </div>
          </ContentCard>

          <Dialog open={modalOpen} onOpenChange={setModalOpen}>
            <DialogContent onCloseAutoFocus={(e) => e.preventDefault()}>
              <DialogHeader>
                <DialogTitle>تفاصيل الإعداد العام</DialogTitle>
                <DialogDescription>
                  هذه نافذة حوار معيارية تدعم الإغلاق بزر Escape والاتجاه RTL.
                </DialogDescription>
              </DialogHeader>
              <div className="space-y-3 py-2">
                <FormField id="modal-input" label="عنوان تجريبي">
                  <Input id="modal-input" defaultValue="نظام إدارة الاشتراكات" />
                </FormField>
              </div>
              <DialogFooter>
                <Button variant="outline" onClick={() => setModalOpen(false)}>
                  إلغاء
                </Button>
                <Button
                  onClick={() => {
                    setModalOpen(false);
                    toast({ title: 'تم الحفظ من النافذة', variant: 'success' });
                  }}
                >
                  حفظ
                </Button>
              </DialogFooter>
            </DialogContent>
          </Dialog>

          <Drawer open={drawerOpen} onOpenChange={setDrawerOpen}>
            <DrawerContent side="start" onCloseAutoFocus={(e) => e.preventDefault()}>
              <DrawerHeader>
                <DrawerTitle>لوحة تفاصيل سريعة</DrawerTitle>
                <DrawerDescription>
                  تفتح هذه اللوحة بسلاسة من الجهة اليمنى (بداية الاتجاه RTL) بشكل متجاوب.
                </DrawerDescription>
              </DrawerHeader>
              <div className="space-y-4 py-2">
                <Alert variant="info">
                  <AlertTitle>توافق RTL</AlertTitle>
                  <AlertDescription>
                    يتموضع زر الإغلاق والمحاذاة تلقائياً وفق الاتجاه العربي.
                  </AlertDescription>
                </Alert>
                <FormField id="drawer-field" label="معرف المعاينة">
                  <Input id="drawer-field" defaultValue="DS-2026-AR" />
                </FormField>
              </div>
              <DrawerFooter>
                <Button variant="outline" onClick={() => setDrawerOpen(false)}>
                  إغلاق
                </Button>
                <Button
                  onClick={() => {
                    setDrawerOpen(false);
                    toast({ title: 'تم تطبيق الإعدادات', variant: 'success' });
                  }}
                >
                  تطبيق
                </Button>
              </DrawerFooter>
            </DrawerContent>
          </Drawer>
        </div>
      </section>

      <ConfirmationDialog
        open={confirmOpen}
        onOpenChange={setConfirmOpen}
        title="تأكيد تنفيذ الإجراء"
        description="هل أنت متأكد من رغبتك في متابعة هذا الإجراء التجريبي؟"
        confirmLabel="نعم، متابعة"
        cancelLabel="تراجع"
        variant="destructive"
        onConfirm={() => toast({ title: 'تم تأكيد الإجراء', variant: 'warning' })}
      />
    </AppLayout>
  );
}
