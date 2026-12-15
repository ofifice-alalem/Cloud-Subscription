import {
  Check,
  Layers,
  LayoutGrid,
  Moon,
  Palette,
  RotateCcw,
  Sparkles,
  Sun,
} from 'lucide-react';
import { AppLayout, PageHeader, type NavItem } from '@/components/layout';
import { ContentCard, StatCard } from '@/components/cards';
import { StatusBadge } from '@/components/data-display';
import { FormField, Input, Switch } from '@/components/forms';
import { Button } from '@/components/ui/button';
import { useTheme, type VisualTheme } from '@/hooks/use-theme';
import { ACCENT_PRESETS, DEFAULT_ACCENT, generateAccentPalette } from '@/lib/theme-colors';
import { cn } from '@/lib/utils';

const themeNavItems: NavItem[] = [
  { id: 'themes', section: 'المظهر', label: 'الثيمات والألوان', icon: <Palette className="h-4 w-4" /> },
  { id: 'components', section: 'المكتبة', label: 'معرض المكونات', icon: <LayoutGrid className="h-4 w-4" /> },
];

const visualThemes: {
  id: VisualTheme;
  title: string;
  subtitle: string;
  description: string;
  radiusPreview: string;
}[] = [
  {
    id: 'modern',
    title: 'النمط العصري الحاد (Modern)',
    subtitle: 'مستوحى من لوحات التحكم التحليلية الدقيقة',
    description: 'حواف منضبطة، أسطح واضحة، وكثافة بصرية مثالية لعرض الجداول والبيانات.',
    radiusPreview: 'rounded-md',
  },
  {
    id: 'legacy',
    title: 'النمط الزجاجي الناعم (Legacy Spatial)',
    subtitle: 'مستوحى من التصميم الزجاجي الشفاف في Perfumes_v2',
    description: 'زوايا دائرية ناعمة، ضبابية زجاجية متدرجة، وتباعد مريح للعين.',
    radiusPreview: 'rounded-3xl',
  },
];

export function ThemesPage() {
  const {
    theme,
    setTheme,
    visualTheme,
    setVisualTheme,
    accentColor,
    setAccentColor,
  } = useTheme();

  const generated = generateAccentPalette(accentColor, theme === 'dark');

  const handleNav = (id: string) => {
    if (id === 'components') {
      window.location.href = '/components';
    }
  };

  return (
    <AppLayout
      navItems={themeNavItems}
      activeNavId="themes"
      onSelectNav={handleNav}
      brandTitle="إعدادات المظهر والثيمات"
    >
      <PageHeader
        title="تخصيص المظهر واللون المميز"
        description="اختر بين نمطي التصميم (Modern / Legacy)، الوضع الفاتح أو الداكن، وحدد اللون المميز لتوليد التدرجات تلقائياً."
        actions={
          <>
            <Button
              variant="outline"
              startIcon={<RotateCcw className="h-4 w-4" />}
              onClick={() => {
                setVisualTheme('modern');
                setTheme('light');
                setAccentColor(DEFAULT_ACCENT);
              }}
            >
              إعادة الافتراضي
            </Button>
            <Button
              startIcon={<Layers className="h-4 w-4" />}
              onClick={() => {
                window.location.href = '/components';
              }}
            >
              معاينة كل المكونات
            </Button>
          </>
        }
      />

      {/* 1. Visual Theme Selector */}
      <section className="space-y-3">
        <h2 className="text-lg font-bold text-foreground">1. اختيار نمط التصميم (Visual Theme)</h2>
        <div className="grid gap-4 md:grid-cols-2">
          {visualThemes.map((item) => {
            const isSelected = visualTheme === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => setVisualTheme(item.id)}
                className={cn(
                  'theme-card flex flex-col items-start gap-3 p-5 text-start transition-all',
                  isSelected
                    ? 'border-primary ring-2 ring-primary/30'
                    : 'hover:border-foreground/25'
                )}
              >
                <div className="flex w-full items-center justify-between gap-2">
                  <div>
                    <p className="text-base font-bold text-foreground">{item.title}</p>
                    <p className="text-xs text-muted-foreground">{item.subtitle}</p>
                  </div>
                  {isSelected && (
                    <span className="flex h-6 w-6 items-center justify-center rounded-full bg-primary text-primary-foreground">
                      <Check className="h-3.5 w-3.5" />
                    </span>
                  )}
                </div>
                <p className="text-sm text-muted-foreground">{item.description}</p>
                <div className="mt-1 flex w-full items-center gap-2 rounded-control border bg-muted/40 p-3">
                  <span className={cn('h-8 w-16 border bg-card', item.radiusPreview)} />
                  <span className={cn('h-8 w-20 bg-primary', item.radiusPreview)} />
                  <span className="ms-auto text-xs font-medium text-muted-foreground">
                    معاينة الحواف
                  </span>
                </div>
              </button>
            );
          })}
        </div>
      </section>

      {/* 2. Color Mode & Accent Color Picker */}
      <div className="grid gap-4 lg:grid-cols-2">
        <ContentCard
          title="2. وضع الإضاءة (Color Mode)"
          description="التبديل الفوري بين الوضع الفاتح والوضع الداكن"
        >
          <div className="grid grid-cols-2 gap-3">
            <Button
              variant={theme === 'light' ? 'default' : 'outline'}
              startIcon={<Sun className="h-4 w-4" />}
              onClick={() => setTheme('light')}
              className="h-12"
            >
              الوضع الفاتح
            </Button>
            <Button
              variant={theme === 'dark' ? 'default' : 'outline'}
              startIcon={<Moon className="h-4 w-4" />}
              onClick={() => setTheme('dark')}
              className="h-12"
            >
              الوضع الداكن
            </Button>
          </div>
        </ContentCard>

        <ContentCard
          title="3. اختيار اللون المميز (Accent Color)"
          description="اختر لوناً جاهزاً أو مخصصاً وسيتم توليد الدرجات والتدرجات تلقائياً"
        >
          <div className="space-y-4">
            <div className="flex flex-wrap items-center gap-2.5">
              {ACCENT_PRESETS.map((preset) => {
                const active = accentColor.toLowerCase() === preset.hex.toLowerCase();
                return (
                  <button
                    key={preset.id}
                    type="button"
                    onClick={() => setAccentColor(preset.hex)}
                    title={preset.name}
                    aria-label={preset.name}
                    style={{ backgroundColor: preset.hex }}
                    className={cn(
                      'flex h-9 w-9 items-center justify-center rounded-full border-2 transition-transform hover:scale-105 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring',
                      active ? 'border-foreground ring-2 ring-ring ring-offset-2' : 'border-transparent'
                    )}
                  >
                    {active && <Check className="h-4 w-4 text-white" />}
                  </button>
                );
              })}

              <label className="flex cursor-pointer items-center gap-2 rounded-control border bg-muted/40 px-3 py-1.5 text-xs font-medium text-foreground hover:bg-accent">
                <input
                  type="color"
                  value={accentColor}
                  onChange={(e) => setAccentColor(e.target.value)}
                  className="h-6 w-6 cursor-pointer border-0 bg-transparent p-0"
                  aria-label="اختيار لون مخصص"
                />
                <span className="font-mono uppercase">{accentColor}</span>
              </label>
            </div>
          </div>
        </ContentCard>
      </div>

      {/* 3. Auto-Generated Gradient & Palette Preview */}
      <ContentCard
        title="4. التدرجات والدرجات المولدة تلقائياً"
        description="تتحدّث هذه الدرجات لحظياً بناءً على اللون المميز المختار"
        actions={<StatusBadge status="info" label="توليد تلقائي" />}
      >
        <div className="space-y-5">
          <div className="h-12 w-full rounded-control bg-gradient-to-l from-chart-1 via-chart-2 to-chart-3 shadow-sm" />

          <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
            {[
              { name: 'الأساسي (Primary)', hsl: generated.primary, bgClass: 'bg-primary' },
              { name: 'التدرج الثاني (Chart 2)', hsl: generated.chart2, bgClass: 'bg-chart-2' },
              { name: 'التدرج الثالث (Chart 3)', hsl: generated.chart3, bgClass: 'bg-chart-3' },
              { name: 'التباين المكمل (Chart 4)', hsl: generated.chart4, bgClass: 'bg-chart-4' },
            ].map((swatch) => (
              <div key={swatch.name} className="rounded-control border bg-muted/30 p-3">
                <div className={cn('h-10 w-full rounded-control', swatch.bgClass)} />
                <p className="mt-2 text-xs font-bold text-foreground">{swatch.name}</p>
                <p className="mt-0.5 font-mono text-[11px] text-muted-foreground">{swatch.hsl}</p>
              </div>
            ))}
          </div>
        </div>
      </ContentCard>

      {/* 4. Live Interactive Component Preview */}
      <section className="space-y-3">
        <h2 className="text-lg font-bold text-foreground">5. معاينة حية للمكونات</h2>
        <div className="grid gap-4 lg:grid-cols-2">
          <StatCard
            label="المعاينة التفاعلية"
            value="98,450"
            badge={<StatusBadge status="active" label="مباشر" />}
            trend={{ value: '+16.8%', tone: 'positive' }}
            description="يتفاعل مع الثيم واللون المختار"
            visual="wave"
            sparkline={[28, 46, 40, 65, 58, 82, 92]}
          />

          <ContentCard title="عناصر التحكم" description="تتحول الزوايا والألوان فوراً">
            <div className="space-y-4">
              <div className="flex flex-wrap gap-2">
                <Button startIcon={<Sparkles className="h-4 w-4" />}>زر أساسي</Button>
                <Button variant="soft">زر ناعم</Button>
                <Button variant="outline">زر محدد</Button>
              </div>
              <FormField id="preview-input" label="حقل نصي تجريبي">
                <Input id="preview-input" defaultValue="نظام إدارة الاشتراكات السحابية" />
              </FormField>
              <div className="flex items-center justify-between">
                <span className="text-sm text-foreground">تفعيل المزامنة التلقائية</span>
                <Switch defaultChecked />
              </div>
            </div>
          </ContentCard>
        </div>
      </section>
    </AppLayout>
  );
}
