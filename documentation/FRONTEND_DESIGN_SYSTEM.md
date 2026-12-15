# Frontend Design System

نظام التصميم الموحد للواجهة الأمامية في **نظام إدارة الاشتراكات السحابية** (Arabic-first, RTL, React 18 + TypeScript + Tailwind CSS 3 + shadcn/ui).

---

## 1. Design Tokens & Color Palette

جميع الألوان معرفة مركزياً كمتغيرات CSS (HSL) في [`frontend/src/styles/globals.css`](../frontend/src/styles/globals.css) ومربوطة بـ [`frontend/tailwind.config.js`](../frontend/tailwind.config.js).
تمت تهيئة بنية `.dark` أيضاً لاستخدامها مستقبلاً دون تفعيلها حالياً.

### Primary & Core Tokens
| Token | Light Value (HSL) | Usage |
| :--- | :--- | :--- |
| `--background` | `210 40% 98%` | الخلفية العامة للتطبيق |
| `--foreground` | `222 47% 11%` | لون النص الأساسي |
| `--card` / `--card-foreground` | `0 0% 100%` / `222 47% 11%` | خلفيات ونصوص البطاقات |
| `--primary` | `221 83% 53%` | الأزرق الرئيسي للأزرار والإجراءات |
| `--primary-hover` | `221 83% 45%` | حالة التمرير (Hover) |
| `--primary-subtle` / `--primary-border` | `214 95% 95%` / `214 82% 84%` | الخلفيات والحدود الخفيفة |
| `--secondary` / `--muted` / `--accent` | درجات رمادية-زرقاء محايدة | الأزرار الثانوية، النصوص المساعدة، التمييز |
| `--border` / `--input` / `--ring` | `214 25% 89%` / `214 25% 86%` / `221 83% 53%` | الحدود وحلقة التركيز |
| `--destructive` / `--success` / `--warning` / `--info` | ألوان دلالية مع نسخ `*-subtle` و`*-border` | شارات الحالة والتنبيهات |
| `--sidebar-*` | متغيرات مخصصة للقائمة الجانبية | خلفية، نص، عنصر نشط، حدود |

---

## 2. Typography

- **Font Family:** `Tajawal` عبر الحزمة المحلية `@fontsource/tajawal` (دون الاعتماد على CDN خارجي).
- **Loaded Weights:** `400` (Regular)، `500` (Medium)، `700` (Bold) — مع دعم تلقائي لـ `font-semibold` (`600`).
- **Configuration:** مستورد في [`frontend/src/main.tsx`](../frontend/src/main.tsx) ومضبوط كخط افتراضي في `globals.css` و`tailwind.config.js`.

---

## 3. Folder Structure

```text
frontend/src/
├── components/
│   ├── ui/             # Button, IconButton, Badge, Card, Input, Textarea, Label, Checkbox, Switch, Select, DropdownMenu, Tooltip, Alert, Toaster
│   ├── layout/         # AppLayout, Header, Sidebar, MainContent, PageHeader
│   ├── cards/          # StatCard, InfoCard, ContentCard, SummaryCard
│   ├── data-display/   # DataTable, StatusBadge, EmptyState, LoadingState, Pagination
│   ├── forms/          # FormField + تصدير موحد لعناصر النماذج
│   └── overlays/       # Dialog, ConfirmationDialog, Drawer
├── hooks/
│   └── use-toast.ts    # إدارة إشعارات Toast
├── lib/
│   └── utils.ts        # دالة cn()
├── pages/
│   └── ComponentsShowcase.tsx
└── styles/
    └── globals.css     # متغيرات الألوان والخطوط المركزية
```

---

## 4. Usage Examples

### StatCard & StatusBadge
```tsx
import { StatCard } from '@/components/cards';
import { StatusBadge } from '@/components/data-display';

<StatCard label="العقد النشطة" value="128" trend={{ value: '+12%', tone: 'positive' }} />
<StatusBadge status="active" label="متصل" />
```

### FormField
```tsx
import { FormField, Input } from '@/components/forms';

<FormField id="name" label="اسم الخدمة" required error={error}>
  <Input id="name" placeholder="أدخل الاسم" />
</FormField>
```

---

## 5. RTL Conventions & Future Rules

- **RTL-First:** استخدم خصائص CSS المنطقية في Tailwind (`ps-*`, `pe-*`, `ms-*`, `me-*`, `start-0`, `end-0`, `border-s`, `border-e`, `text-start`, `text-end`) بدلاً من `left`/`right`.
- **No Hardcoded Colors:** يُمنع استخدام أكواد HEX أو RGB مباشرة داخل المكونات؛ استخدم الرموز الدلالية (`bg-primary`, `text-muted-foreground`, `bg-success-subtle`, إلخ).
- **Accessibility:** التزم بعناصر HTML الدلالية، و`aria-label` لأزرار الأيقونات (`IconButton`)، وحالات التركيز `focus-visible:ring-2`.
- **Showcase Route:** يمكن معاينة كافة المكونات على المسار `/components`.
