import * as React from 'react';
import {
  Activity,
  Bell,
  Check,
  Database,
  FileText,
  FolderKanban,
  Layers,
  LayoutGrid,
  MoreHorizontal,
  Plus,
  RefreshCw,
  Server,
  Settings,
  ShieldCheck,
  SlidersHorizontal,
  Trash2,
} from 'lucide-react';
import { AppLayout, PageHeader, type NavItem, type NotificationItem } from '@/components/layout';
import { ContentCard, InfoCard, StatCard, SummaryCard } from '@/components/cards';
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
    id: 'ui-groups',
    label: 'مكونات الواجهة',
    icon: <Layers className="h-4 w-4" />,
    children: [
      { id: 'buttons', label: 'الأزرار والتنبيهات', icon: <SlidersHorizontal className="h-3.5 w-3.5" /> },
      { id: 'cards', label: 'البطاقات', icon: <FolderKanban className="h-3.5 w-3.5" /> },
      { id: 'tables', label: 'الجداول والحالات', icon: <Database className="h-3.5 w-3.5" /> },
      { id: 'forms', label: 'النماذج والنوافذ', icon: <FileText className="h-3.5 w-3.5" /> },
    ],
  },
  { id: 'security', label: 'الأمان والصلاحيات', icon: <ShieldCheck className="h-4 w-4" /> },
  { id: 'settings', label: 'إعدادات النظام', icon: <Settings className="h-4 w-4" /> },
];

const sampleNotifications: NotificationItem[] = [
  { id: '1', title: 'تم تحديث نظام التصميم بنجاح', time: 'منذ دقيقتين', unread: true },
  { id: '2', title: 'اكتمال فحص الجاهزية للواجهة', time: 'منذ ساعة', unread: false },
];

export function ComponentsShowcase() {
  const { toast } = useToast();
  const [activeNav, setActiveNav] = React.useState('overview');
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
          <DropdownMenuContent align="end">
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
        setActiveNav(id);
        const el = document.getElementById(id);
        if (el) el.scrollIntoView({ behavior: 'smooth' });
      }}
      notifications={sampleNotifications}
      onNotificationClick={() => toast({ title: 'تم فتح الإشعار', variant: 'info' })}
      onProfileAction={(action) =>
        toast({ title: `تم اختيار: ${action}`, variant: 'default' })
      }
      brandTitle="معرض مكونات نظام التصميم"
    >
      <PageHeader
        title="مكتبة مكونات الواجهة (Design System)"
        description="معرض تفاعلي للمكونات المعيارية القابلة لإعادة الاستخدام مع دعم كامل للغة العربية والاتجاه RTL."
        actions={
          <>
            <Button
              variant="soft"
              startIcon={<Layers className="h-4 w-4" />}
              onClick={() => setDrawerOpen(true)}
            >
              فتح اللوحة الجانبية (Drawer)
            </Button>
            <Button startIcon={<Plus className="h-4 w-4" />} onClick={() => setModalOpen(true)}>
              فتح نافذة حوار
            </Button>
          </>
        }
      />

      {/* 1. Cards */}
      <section id="cards" className="space-y-4">
        <h2 className="text-lg font-bold text-foreground">1. البطاقات (Cards)</h2>
        <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
          <StatCard
            label="العقد النشطة"
            value="128"
            icon={<Server className="h-5 w-5" />}
            trend={{ value: '+12%', tone: 'positive' }}
            description="مقارنة بالشهر الماضي"
          />
          <StatCard
            label="معدل الاستجابة"
            value="99.9%"
            icon={<Activity className="h-5 w-5" />}
            trend={{ value: 'مستقر', tone: 'neutral' }}
            description="آخر 24 ساعة"
          />
          <StatCard
            label="تنبيهات النظام"
            value="3"
            icon={<Bell className="h-5 w-5" />}
            trend={{ value: '-2', tone: 'positive' }}
            description="بانتظار المراجعة"
          />
          <StatCard
            label="أخطاء حرجة"
            value="0"
            icon={<ShieldCheck className="h-5 w-5" />}
            trend={{ value: 'آمن', tone: 'positive' }}
            description="جميع الخدمات تعمل"
          />
        </div>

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
                جميع الألوان تعتمد على متغيرات CSS الدلالية المركزية.
              </p>
            }
          />
        </div>
      </section>

      {/* 2. Buttons, Badges & Alerts */}
      <section id="buttons" className="space-y-4">
        <h2 className="text-lg font-bold text-foreground">2. الأزرار، الشارات، والتنبيهات</h2>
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

      {/* 3. Data Table, Loading & Empty States */}
      <section id="tables" className="space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <h2 className="text-lg font-bold text-foreground">3. جدول البيانات وحالات العرض</h2>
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

      {/* 4. Forms & Overlays */}
      <section id="forms" className="space-y-4">
        <h2 className="text-lg font-bold text-foreground">4. عناصر النماذج والنوافذ المنبثقة</h2>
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

              <div className="flex flex-wrap items-center justify-between gap-4 rounded-md border bg-muted/30 p-3">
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
                <Button type="submit">
                  <Check className="h-4 w-4" />
                  <span>حفظ التجربة</span>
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
