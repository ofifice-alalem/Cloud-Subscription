import * as React from 'react';
import {
  ArrowDown,
  ArrowLeft,
  Check,
  CheckCircle2,
  Clock,
  Copy,
  FileCode2,
  History,
  RefreshCw,
  Send,
  ShieldCheck,
} from 'lucide-react';
import '@/styles/cyber-preview.css';

interface PreviewDiffRow {
  label: string;
  previousValue: string;
  newValue: string;
  changed: boolean;
}

interface PreviewTimelineStep {
  id: string;
  code: string;
  title: string;
  time: string;
  state: 'done' | 'active' | 'pending';
  icon: React.ReactNode;
}

interface PreviewLogItem {
  id: number;
  eventKey: string;
  title: string;
  message: string;
  createdAt: string;
  accent: 'cyan' | 'magenta' | 'neutral';
}

const MOCK_COMMAND = {
  id: 1116,
  subscriptionId: 48,
  clientName: 'شركة النخبة للعطور',
  domain: 'elite-perfumes.ly',
  deviceId: 'POS-LY-4809-X2',
  commandTypeLabel: 'تحديث إعدادات الاشتراك',
  commandTypeCode: 'sync_package',
  statusLabel: 'تم التنفيذ بنجاح',
  statusCode: 'executed',
  algorithm: 'Ed25519',
  keyId: 'k1',
  signaturePreview: 'v9K3x...8mQ2pLwR4tY7==',
};

const MOCK_TIMELINE: PreviewTimelineStep[] = [
  {
    id: 'created',
    code: 'CREATED',
    title: 'إنشاء الأمر وإدراجه في قائمة الإرسال',
    time: '2026/12/20 · 11:42:08',
    state: 'done',
    icon: <Clock className="h-3.5 w-3.5" />,
  },
  {
    id: 'sent',
    code: 'DISPATCHED',
    title: 'إرسال الأمر الموقّع إلى الجهاز المحلي',
    time: '2026/12/20 · 11:42:11',
    state: 'done',
    icon: <Send className="h-3.5 w-3.5" />,
  },
  {
    id: 'delivered',
    code: 'DELIVERED',
    title: 'استلام الأمر وتأكيد التحقق من التوقيع',
    time: '2026/12/20 · 11:42:14',
    state: 'done',
    icon: <ShieldCheck className="h-3.5 w-3.5" />,
  },
  {
    id: 'executed',
    code: 'EXECUTED',
    title: 'تنفيذ الأمر واعتماد الإعدادات محلياً',
    time: '2026/12/20 · 11:42:16',
    state: 'active',
    icon: <CheckCircle2 className="h-3.5 w-3.5" />,
  },
];

const MOCK_DIFFS: PreviewDiffRow[] = [
  {
    label: 'حالة الاشتراك',
    previousValue: 'موقوف',
    newValue: 'نشط',
    changed: true,
  },
  {
    label: 'تاريخ انتهاء الاشتراك',
    previousValue: '2026/12/15',
    newValue: '2027/06/15',
    changed: true,
  },
  {
    label: 'خدمة الشبكة المحلية (LAN)',
    previousValue: 'مفعّلة',
    newValue: 'مفعّلة',
    changed: false,
  },
  {
    label: 'الحد الأقصى لأجهزة LAN',
    previousValue: '5 أجهزة',
    newValue: '11 جهازاً',
    changed: true,
  },
  {
    label: 'خدمة الربط الخارجي (WAN)',
    previousValue: 'معطّلة',
    newValue: 'مفعّلة',
    changed: true,
  },
  {
    label: 'فترة فحص WAN الدوري',
    previousValue: 'كل 60 دقيقة',
    newValue: 'كل 15 دقيقة',
    changed: true,
  },
];

const MOCK_LOGS: PreviewLogItem[] = [
  {
    id: 1,
    eventKey: 'command.created',
    title: 'إنشاء الأمر وإدراجه في قائمة الإرسال',
    message: 'تم تعديل باقة الاشتراك يدوياً من لوحة الإدارة وتوليد نسخة إعدادات كاملة.',
    createdAt: '2026/12/20 · 11:42:08',
    accent: 'neutral',
  },
  {
    id: 2,
    eventKey: 'command.sent',
    title: 'توقيع وتسليم الأمر للجهاز',
    message: 'تم التوقيع بخوارزمية Ed25519 (RFC 8785 JCS) باستخدام المفتاح k1.',
    createdAt: '2026/12/20 · 11:42:11',
    accent: 'cyan',
  },
  {
    id: 3,
    eventKey: 'command.delivered',
    title: 'تأكيد الاستلام من المنظومة المحلية',
    message: 'استقبل الجهاز POS-LY-4809-X2 الأمر وحفظه محلياً بنجاح.',
    createdAt: '2026/12/20 · 11:42:14',
    accent: 'cyan',
  },
  {
    id: 4,
    eventKey: 'command.executed',
    title: 'تنفيذ الأمر واعتماده في جهاز العميل',
    message: 'تم تطبيق التحديث وتفعيل خدمة WAN ورفع حد أجهزة LAN إلى 11 جهازاً.',
    createdAt: '2026/12/20 · 11:42:16',
    accent: 'magenta',
  },
];

const MOCK_PAYLOAD = {
  commandId: 1116,
  subscriptionId: 48,
  type: 'sync_package',
  algorithm: 'Ed25519',
  keyId: 'k1',
  serverTime: '2026-12-20T09:42:11.000Z',
  payload: {
    status: 'active',
    startsAt: '2026-01-01T00:00:00.000Z',
    expiresAt: '2027-06-15T23:59:59.000Z',
    lan: {
      enabled: true,
      maxDevices: 11,
    },
    wan: {
      enabled: true,
      checkIntervalMinutes: 15,
    },
  },
  signature: 'v9K3xZ7nP1cR8mQ2pLwR4tY7aB5eF0gH6jK9lM3nO4pQ==',
};

export function RemoteCommandCyberPreviewPage() {
  const [showJson, setShowJson] = React.useState(true);
  const [copied, setCopied] = React.useState(false);
  const [resyncNotice, setResyncNotice] = React.useState(false);
  const jsonSectionRef = React.useRef<HTMLElement | null>(null);

  const jsonString = React.useMemo(() => JSON.stringify(MOCK_PAYLOAD, null, 2), []);

  const handleCopyJson = async () => {
    try {
      await navigator.clipboard.writeText(jsonString);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 1800);
    } catch {
      setCopied(false);
    }
  };

  const handleScrollToJson = () => {
    setShowJson(true);
    jsonSectionRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' });
  };

  const handleMockResync = () => {
    setResyncNotice(true);
    window.setTimeout(() => setResyncNotice(false), 2600);
  };

  return (
    <div dir="rtl" className="rc-cyber-preview relative overflow-x-hidden">
      {/* Monumental ultra-light background watermark — mirrors the MIRAGE architectural layer */}
      <div
        aria-hidden="true"
        className="rc-cyber-watermark pointer-events-none fixed inset-x-0 top-12 z-0 overflow-hidden whitespace-nowrap text-center font-sans text-[clamp(6rem,20vw,16rem)] uppercase"
      >
        COMMAND 1116
      </div>

      {/* Top minimal transparent navigation bar */}
      <header className="relative z-20 w-full border-b rc-cyber-hairline">
        <div className="mx-auto flex h-[72px] max-w-[1440px] items-center justify-between px-6 lg:px-14">
          <div className="flex items-center gap-4">
            <a
              href="/remote-commands"
              className="text-xs font-normal uppercase tracking-[0.26em] rc-cyber-secondary transition-opacity hover:opacity-80"
              dir="ltr"
            >
              CLOUD // SUB
            </a>
            <span className="hidden h-3 w-px bg-white/20 sm:inline-block" aria-hidden="true" />
            <span className="hidden text-[10px] font-medium uppercase tracking-[0.18em] rc-cyber-subtle sm:inline">
              معاينة الهوية البصرية · بيانات افتراضية
            </span>
          </div>

          <nav className="flex items-center gap-6 lg:gap-8">
            <a
              href="/clients"
              className="hidden text-[11px] font-medium tracking-[0.06em] rc-cyber-muted transition-colors hover:text-white md:inline"
            >
              العملاء
            </a>
            <a
              href="/subscriptions"
              className="hidden text-[11px] font-medium tracking-[0.06em] rc-cyber-muted transition-colors hover:text-white md:inline"
            >
              الاشتراكات
            </a>
            <a
              href="/remote-commands"
              className="hidden text-[11px] font-medium tracking-[0.06em] rc-cyber-primary-text md:inline"
            >
              الأوامر عن بُعد
            </a>
            <a
              href="/remote-commands/1116"
              className="rc-cyber-outline-btn inline-flex h-8 items-center gap-2 px-4 text-[10px] font-medium tracking-[0.12em]"
            >
              <span>الصفحة الحالية</span>
            </a>
          </nav>
        </div>
      </header>

      {/* Main content container */}
      <main className="relative z-10 mx-auto max-w-[1440px] px-6 pb-16 pt-12 lg:px-14 lg:pt-16">
        {/* Hero Band — bold headline + dual-tone status + signature hot-pink CTA */}
        <section className="relative pb-12">
          <div className="flex flex-wrap items-center gap-3">
            <span className="rc-cyber-status-pill inline-flex items-center gap-2 px-3 py-1 text-[10px] font-medium tracking-[0.16em]">
              <span className="h-1.5 w-1.5 bg-[#ff167b]" aria-hidden="true" />
              <span>{MOCK_COMMAND.statusLabel}</span>
            </span>
            <span
              dir="ltr"
              className="rc-cyber-cyan-tag inline-flex items-center gap-1.5 px-3 py-1 font-mono text-[10px] tracking-[0.14em]"
            >
              {MOCK_COMMAND.commandTypeCode}
            </span>
            <span className="font-mono text-[10px] uppercase tracking-[0.18em] rc-cyber-subtle" dir="ltr">
              {MOCK_COMMAND.algorithm} · KEY:{MOCK_COMMAND.keyId}
            </span>
          </div>

          <h1 className="mt-6 text-[clamp(2.4rem,4.5vw,3.6rem)] font-semibold leading-[1.06] tracking-[-0.03em] rc-cyber-primary-text">
            الأمر عن بُعد
            <span className="ms-3 font-mono font-light tabular-nums rc-cyber-secondary" dir="ltr">
              #{MOCK_COMMAND.id}
            </span>
          </h1>

          <p className="mt-4 max-w-xl text-sm leading-relaxed rc-cyber-muted">
            تحديث كامل لإعدادات اشتراك العميل، تم توقيعه رقمياً وإرساله واستلامه واعتماده بنجاح داخل المنظومة المحلية مع حفظ السجل الزمني الكامل للتعديلات.
          </p>

          {/* Action Row */}
          <div className="mt-8 flex flex-wrap items-center gap-6">
            <button
              type="button"
              onClick={handleMockResync}
              className="rc-cyber-primary-btn inline-flex h-12 items-center gap-2.5 px-7 text-[13px] font-semibold"
            >
              <RefreshCw className="h-3.5 w-3.5" />
              <span>إعادة إرسال المزامنة (تجريبي)</span>
            </button>

            <button
              type="button"
              onClick={handleScrollToJson}
              className="inline-flex items-center gap-2 text-[11px] font-medium tracking-[0.12em] rc-cyber-muted transition-colors hover:text-white"
            >
              <span>عرض البيانات التقنية (JSON)</span>
              <ArrowDown className="h-3.5 w-3.5" strokeWidth={1.5} />
            </button>

            {resyncNotice ? (
              <span className="text-xs font-medium text-[#2ab4f5]">
                تمت المحاكاة البصرية فقط — هذه الصفحة غير مربوطة بالخادم.
              </span>
            ) : null}
          </div>

          {/* Scoped 1px Hairline Divider + 4-Column Inline Metadata Strip */}
          <div className="mt-12 border-t rc-cyber-hairline pt-6">
            <div className="flex flex-col gap-6 lg:flex-row lg:items-end lg:justify-between">
              <dl className="grid grid-cols-2 gap-x-10 gap-y-5 sm:grid-cols-4">
                <div>
                  <dt className="font-mono text-[9px] uppercase tracking-[0.2em] rc-cyber-subtle">
                    العميل
                  </dt>
                  <dd className="mt-1.5 text-[13px] font-medium rc-cyber-primary-text">
                    {MOCK_COMMAND.clientName}
                  </dd>
                </div>
                <div>
                  <dt className="font-mono text-[9px] uppercase tracking-[0.2em] rc-cyber-subtle">
                    الدومين المرتبط
                  </dt>
                  <dd
                    dir="ltr"
                    className="mt-1.5 text-start font-mono text-[13px] font-medium rc-cyber-secondary"
                  >
                    {MOCK_COMMAND.domain}
                  </dd>
                </div>
                <div>
                  <dt className="font-mono text-[9px] uppercase tracking-[0.2em] rc-cyber-subtle">
                    رقم الاشتراك
                  </dt>
                  <dd className="mt-1.5 font-mono text-[13px] font-medium tabular-nums rc-cyber-primary-text">
                    #{MOCK_COMMAND.subscriptionId}
                  </dd>
                </div>
                <div>
                  <dt className="font-mono text-[9px] uppercase tracking-[0.2em] rc-cyber-subtle">
                    الجهاز المستهدف
                  </dt>
                  <dd
                    dir="ltr"
                    className="mt-1.5 text-start font-mono text-[13px] font-medium rc-cyber-secondary"
                  >
                    {MOCK_COMMAND.deviceId}
                  </dd>
                </div>
              </dl>

              <p
                dir="ltr"
                className="font-mono text-[10px] uppercase tracking-[0.16em] rc-cyber-subtle"
              >
                CMD · {MOCK_COMMAND.id} — SUB · {MOCK_COMMAND.subscriptionId} — {MOCK_COMMAND.algorithm}
              </p>
            </div>
          </div>
        </section>

        {/* Dual Column Editorial Section: Client/Crypto Specs + Execution Timeline */}
        <section className="grid gap-12 border-t rc-cyber-hairline py-12 lg:grid-cols-12">
          {/* Right Column in RTL: Timeline */}
          <div className="lg:col-span-7">
            <div className="flex items-center justify-between gap-4">
              <div>
                <p className="font-mono text-[9px] uppercase tracking-[0.22em] rc-cyber-subtle">
                  EXECUTION LIFECYCLE
                </p>
                <h2 className="mt-1.5 text-lg font-medium tracking-[-0.01em] rc-cyber-primary-text">
                  الخط الزمني للأمر
                </h2>
              </div>
              <span className="font-mono text-[10px] uppercase tracking-[0.16em] text-[#2ab4f5]" dir="ltr">
                4 / 4 COMPLETE
              </span>
            </div>

            <ol className="relative mt-8 space-y-7 border-s rc-cyber-hairline ps-8">
              {MOCK_TIMELINE.map((step) => (
                <li key={step.id} className="relative">
                  <span
                    className={`absolute -start-[45px] top-0 flex h-6 w-6 items-center justify-center ${
                      step.state === 'active'
                        ? 'rc-cyber-node-active'
                        : step.state === 'done'
                          ? 'rc-cyber-node-done'
                          : 'rc-cyber-node-pending'
                    }`}
                  >
                    {step.icon}
                  </span>
                  <div className="flex flex-col gap-1 sm:flex-row sm:items-baseline sm:justify-between">
                    <div>
                      <span
                        dir="ltr"
                        className="inline-block font-mono text-[9px] uppercase tracking-[0.18em] rc-cyber-subtle"
                      >
                        {step.code}
                      </span>
                      <p
                        className={`mt-0.5 text-sm font-medium ${
                          step.state === 'active'
                            ? 'text-white'
                            : step.state === 'done'
                              ? 'rc-cyber-secondary'
                              : 'rc-cyber-muted'
                        }`}
                      >
                        {step.title}
                      </p>
                    </div>
                    <span
                      dir="ltr"
                      className="shrink-0 font-mono text-[11px] tabular-nums rc-cyber-muted"
                    >
                      {step.time}
                    </span>
                  </div>
                </li>
              ))}
            </ol>
          </div>

          {/* Left Column in RTL: Verification & Binding Summary */}
          <div className="lg:col-span-5 lg:border-s lg:border-white/15 lg:ps-10">
            <p className="font-mono text-[9px] uppercase tracking-[0.22em] rc-cyber-subtle">
              IDENTITY & SIGNATURE
            </p>
            <h2 className="mt-1.5 text-lg font-medium tracking-[-0.01em] rc-cyber-primary-text">
              بيانات الربط والتوقيع
            </h2>

            <dl className="mt-6 divide-y divide-white/15 text-sm">
              <div className="flex items-center justify-between gap-4 py-3.5">
                <dt className="text-xs rc-cyber-subtle">نوع الأمر</dt>
                <dd className="font-medium rc-cyber-primary-text">{MOCK_COMMAND.commandTypeLabel}</dd>
              </div>
              <div className="flex items-center justify-between gap-4 py-3.5">
                <dt className="text-xs rc-cyber-subtle">خوارزمية التوقيع</dt>
                <dd dir="ltr" className="font-mono text-xs font-medium text-[#2ab4f5]">
                  {MOCK_COMMAND.algorithm} · RFC 8785
                </dd>
              </div>
              <div className="flex items-center justify-between gap-4 py-3.5">
                <dt className="text-xs rc-cyber-subtle">معرّف المفتاح السحابي</dt>
                <dd dir="ltr" className="font-mono text-xs rc-cyber-secondary">
                  {MOCK_COMMAND.keyId}
                </dd>
              </div>
              <div className="flex items-center justify-between gap-4 py-3.5">
                <dt className="text-xs rc-cyber-subtle">بصمة التوقيع</dt>
                <dd dir="ltr" className="font-mono text-xs rc-cyber-muted">
                  {MOCK_COMMAND.signaturePreview}
                </dd>
              </div>
              <div className="flex items-center justify-between gap-4 py-3.5">
                <dt className="text-xs rc-cyber-subtle">المدة الكلية للتنفيذ</dt>
                <dd dir="ltr" className="font-mono text-xs tabular-nums rc-cyber-primary-text">
                  8.0s
                </dd>
              </div>
            </dl>
          </div>
        </section>

        {/* Configuration Diff Table — crisp hairline rules, zero box soup */}
        <section className="border-t rc-cyber-hairline py-12">
          <div className="flex flex-col gap-2 sm:flex-row sm:items-end sm:justify-between">
            <div>
              <p className="font-mono text-[9px] uppercase tracking-[0.22em] rc-cyber-subtle">
                CONFIGURATION DELTA
              </p>
              <h2 className="mt-1.5 text-lg font-medium tracking-[-0.01em] rc-cyber-primary-text">
                التعديلات المطبّقة في هذا الأمر
              </h2>
            </div>
            <p className="text-xs rc-cyber-muted">
              مقارنة بين آخر لقطة معتمدة على الجهاز والقيم الجديدة المطبّقة.
            </p>
          </div>

          <div className="mt-6 overflow-x-auto">
            <table className="w-full text-start text-sm">
              <thead>
                <tr className="border-b rc-cyber-hairline">
                  <th className="py-3 pe-6 text-start font-mono text-[10px] font-medium uppercase tracking-[0.18em] rc-cyber-subtle">
                    البند
                  </th>
                  <th className="px-6 py-3 text-start font-mono text-[10px] font-medium uppercase tracking-[0.18em] rc-cyber-subtle">
                    القيمة السابقة
                  </th>
                  <th className="py-3 ps-6 text-start font-mono text-[10px] font-medium uppercase tracking-[0.18em] rc-cyber-subtle">
                    القيمة الجديدة
                  </th>
                </tr>
              </thead>
              <tbody className="divide-y divide-white/15">
                {MOCK_DIFFS.map((row) => (
                  <tr key={row.label} className="rc-cyber-row transition-colors">
                    <td className="py-4 pe-6 font-medium rc-cyber-primary-text">{row.label}</td>
                    <td className="px-6 py-4 tabular-nums rc-cyber-muted">{row.previousValue}</td>
                    <td className="py-4 ps-6 font-medium tabular-nums">
                      <span
                        className={`inline-flex items-center gap-2 ${
                          row.changed ? 'rc-cyber-primary-text' : 'rc-cyber-muted'
                        }`}
                      >
                        {row.changed ? (
                          <ArrowLeft className="h-3.5 w-3.5 text-[#ff167b]" strokeWidth={1.75} />
                        ) : null}
                        <span>{row.newValue}</span>
                      </span>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </section>

        {/* Workflow Event Logs */}
        <section className="border-t rc-cyber-hairline py-12">
          <div className="flex items-center gap-3">
            <History className="h-4 w-4 rc-cyber-subtle" strokeWidth={1.5} />
            <div>
              <p className="font-mono text-[9px] uppercase tracking-[0.22em] rc-cyber-subtle">
                EVENT STREAM
              </p>
              <h2 className="mt-1 text-lg font-medium tracking-[-0.01em] rc-cyber-primary-text">
                سجل الأحداث المرتبطة
              </h2>
            </div>
          </div>

          <ol className="mt-6 divide-y divide-white/15 border-t rc-cyber-hairline">
            {MOCK_LOGS.map((log) => (
              <li
                key={log.id}
                className="rc-cyber-row flex flex-col gap-2 py-4 transition-colors sm:flex-row sm:items-center sm:justify-between"
              >
                <div className="flex items-start gap-3">
                  <span
                    aria-hidden="true"
                    className={`mt-2 h-1.5 w-1.5 shrink-0 ${
                      log.accent === 'magenta'
                        ? 'bg-[#ff167b]'
                        : log.accent === 'cyan'
                          ? 'bg-[#2ab4f5]'
                          : 'bg-white/45'
                    }`}
                  />
                  <div>
                    <p className="text-sm font-medium rc-cyber-primary-text">{log.title}</p>
                    <p className="mt-0.5 text-xs rc-cyber-muted">{log.message}</p>
                  </div>
                </div>
                <div className="flex items-center gap-4 ps-4 sm:ps-0">
                  <span dir="ltr" className="font-mono text-[10px] tracking-[0.08em] rc-cyber-secondary">
                    {log.eventKey}
                  </span>
                  <span
                    dir="ltr"
                    className="shrink-0 font-mono text-[11px] tabular-nums rc-cyber-muted"
                  >
                    {log.createdAt}
                  </span>
                </div>
              </li>
            ))}
          </ol>
        </section>

        {/* Technical JSON Payload Section */}
        <section ref={jsonSectionRef} className="border-t rc-cyber-hairline pt-12">
          <div className="flex flex-wrap items-center justify-between gap-4">
            <div className="flex items-center gap-3">
              <FileCode2 className="h-4 w-4 rc-cyber-subtle" strokeWidth={1.5} />
              <div>
                <p className="font-mono text-[9px] uppercase tracking-[0.22em] rc-cyber-subtle">
                  SIGNED PAYLOAD
                </p>
                <h2 className="mt-1 text-lg font-medium tracking-[-0.01em] rc-cyber-primary-text">
                  البيانات التقنية (JSON)
                </h2>
              </div>
            </div>

            <div className="flex items-center gap-3">
              <button
                type="button"
                onClick={() => void handleCopyJson()}
                className="rc-cyber-outline-btn inline-flex h-8 items-center gap-1.5 px-3 text-[10px] font-medium tracking-[0.1em]"
              >
                {copied ? <Check className="h-3.5 w-3.5" /> : <Copy className="h-3.5 w-3.5" />}
                <span>{copied ? 'تم النسخ' : 'نسخ JSON'}</span>
              </button>
              <button
                type="button"
                onClick={() => setShowJson((prev) => !prev)}
                className="inline-flex h-8 items-center px-2 text-[11px] rc-cyber-muted transition-colors hover:text-white"
              >
                {showJson ? 'إخفاء' : 'عرض'}
              </button>
            </div>
          </div>

          {showJson ? (
            <pre
              dir="ltr"
              className="rc-cyber-terminal mt-6 max-h-96 overflow-auto p-6 font-mono text-xs leading-relaxed rc-cyber-secondary"
            >
              {jsonString}
            </pre>
          ) : null}
        </section>
      </main>
    </div>
  );
}
