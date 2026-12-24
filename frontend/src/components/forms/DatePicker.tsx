import * as React from 'react';
import { createPortal } from 'react-dom';
import { Calendar, ChevronLeft, ChevronRight } from 'lucide-react';
import { cn } from '@/lib/utils';

export interface DatePickerProps {
  id?: string;
  value: string; // YYYY-MM-DD or ''
  onChange: (value: string) => void;
  placeholder?: string;
  disabled?: boolean;
  className?: string;
  'aria-label'?: string;
}

const ARABIC_MONTHS = [
  'يناير',
  'فبراير',
  'مارس',
  'أبريل',
  'مايو',
  'يونيو',
  'يوليو',
  'أغسطس',
  'سبتمبر',
  'أكتوبر',
  'نوفمبر',
  'ديسمبر',
];

const WEEKDAYS_AR = ['أح', 'إث', 'ثل', 'أر', 'خم', 'جم', 'سب'];
const POPUP_WIDTH = 280;
const POPUP_ESTIMATED_HEIGHT = 344;
const POPUP_OFFSET = 8;

function parseIsoDate(raw: string): Date | null {
  if (!raw || !/^\d{4}-\d{2}-\d{2}$/.test(raw)) return null;
  const [y, m, d] = raw.split('-').map(Number);
  const date = new Date(y, m - 1, d);
  if (Number.isNaN(date.getTime())) return null;
  return date;
}

function toIsoDate(year: number, monthIndex: number, day: number): string {
  const m = String(monthIndex + 1).padStart(2, '0');
  const d = String(day).padStart(2, '0');
  return `${year}-${m}-${d}`;
}

function formatDisplayDate(raw: string): string {
  const parsed = parseIsoDate(raw);
  if (!parsed) return '';
  const y = parsed.getFullYear();
  const m = String(parsed.getMonth() + 1).padStart(2, '0');
  const d = String(parsed.getDate()).padStart(2, '0');
  return `${y}/${m}/${d}`;
}

interface PopupCoords {
  top?: number;
  bottom?: number;
  left: number;
}

export function DatePicker({
  id,
  value,
  onChange,
  placeholder = 'YYYY / MM / DD',
  disabled = false,
  className,
  'aria-label': ariaLabel,
}: DatePickerProps) {
  const triggerRef = React.useRef<HTMLButtonElement | null>(null);
  const popupRef = React.useRef<HTMLDivElement | null>(null);
  const [open, setOpen] = React.useState(false);
  const [coords, setCoords] = React.useState<PopupCoords | null>(null);

  const selectedDate = React.useMemo(() => parseIsoDate(value), [value]);
  const today = React.useMemo(() => new Date(), []);
  const todayIso = toIsoDate(today.getFullYear(), today.getMonth(), today.getDate());

  const [viewYear, setViewYear] = React.useState<number>(
    () => selectedDate?.getFullYear() ?? today.getFullYear()
  );
  const [viewMonth, setViewMonth] = React.useState<number>(
    () => selectedDate?.getMonth() ?? today.getMonth()
  );

  const updatePosition = React.useCallback(() => {
    const el = triggerRef.current;
    if (!el) return;
    const rect = el.getBoundingClientRect();
    const spaceBelow = window.innerHeight - rect.bottom;
    const spaceAbove = rect.top;
    const openUp = spaceBelow < POPUP_ESTIMATED_HEIGHT + POPUP_OFFSET && spaceAbove > spaceBelow;

    // Align popup inside viewport horizontally (prefer aligning with end/left edge in RTL)
    const minLeft = 12;
    const maxLeft = Math.max(minLeft, window.innerWidth - POPUP_WIDTH - 12);
    const left = Math.min(Math.max(rect.left, minLeft), maxLeft);

    if (openUp) {
      setCoords({
        bottom: window.innerHeight - rect.top + POPUP_OFFSET,
        left,
      });
    } else {
      setCoords({
        top: rect.bottom + POPUP_OFFSET,
        left,
      });
    }
  }, []);

  React.useEffect(() => {
    if (open) {
      if (selectedDate) {
        setViewYear(selectedDate.getFullYear());
        setViewMonth(selectedDate.getMonth());
      }
      updatePosition();
    }
  }, [open, selectedDate, updatePosition]);

  React.useEffect(() => {
    if (!open) return;

    const handlePointerDown = (e: MouseEvent) => {
      const target = e.target as Node;
      if (
        triggerRef.current?.contains(target) ||
        popupRef.current?.contains(target)
      ) {
        return;
      }
      setOpen(false);
    };
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setOpen(false);
    };
    const handleReposition = () => updatePosition();

    document.addEventListener('mousedown', handlePointerDown);
    document.addEventListener('keydown', handleKeyDown);
    window.addEventListener('resize', handleReposition);
    window.addEventListener('scroll', handleReposition, true);
    return () => {
      document.removeEventListener('mousedown', handlePointerDown);
      document.removeEventListener('keydown', handleKeyDown);
      window.removeEventListener('resize', handleReposition);
      window.removeEventListener('scroll', handleReposition, true);
    };
  }, [open, updatePosition]);

  const calendarCells = React.useMemo(() => {
    const firstDayOfWeek = new Date(viewYear, viewMonth, 1).getDay();
    const daysInMonth = new Date(viewYear, viewMonth + 1, 0).getDate();
    const daysInPrevMonth = new Date(viewYear, viewMonth, 0).getDate();

    const cells: Array<{
      year: number;
      month: number;
      day: number;
      inCurrentMonth: boolean;
      iso: string;
    }> = [];

    for (let i = firstDayOfWeek - 1; i >= 0; i--) {
      const day = daysInPrevMonth - i;
      const m = viewMonth === 0 ? 11 : viewMonth - 1;
      const y = viewMonth === 0 ? viewYear - 1 : viewYear;
      cells.push({ year: y, month: m, day, inCurrentMonth: false, iso: toIsoDate(y, m, day) });
    }

    for (let day = 1; day <= daysInMonth; day++) {
      cells.push({
        year: viewYear,
        month: viewMonth,
        day,
        inCurrentMonth: true,
        iso: toIsoDate(viewYear, viewMonth, day),
      });
    }

    const remaining = 42 - cells.length;
    for (let day = 1; day <= remaining; day++) {
      const m = viewMonth === 11 ? 0 : viewMonth + 1;
      const y = viewMonth === 11 ? viewYear + 1 : viewYear;
      cells.push({ year: y, month: m, day, inCurrentMonth: false, iso: toIsoDate(y, m, day) });
    }

    return cells;
  }, [viewYear, viewMonth]);

  const goPrevMonth = () => {
    if (viewMonth === 0) {
      setViewMonth(11);
      setViewYear((y) => y - 1);
    } else {
      setViewMonth((m) => m - 1);
    }
  };

  const goNextMonth = () => {
    if (viewMonth === 11) {
      setViewMonth(0);
      setViewYear((y) => y + 1);
    } else {
      setViewMonth((m) => m + 1);
    }
  };

  const popup =
    open && coords
      ? createPortal(
          <div
            ref={popupRef}
            role="dialog"
            data-datepicker-popup="true"
            dir="rtl"
            style={{
              position: 'fixed',
              width: `${POPUP_WIDTH}px`,
              left: `${coords.left}px`,
              ...(coords.top !== undefined ? { top: `${coords.top}px` } : {}),
              ...(coords.bottom !== undefined ? { bottom: `${coords.bottom}px` } : {}),
            }}
            className="glass-modal pointer-events-auto z-[60] border-t-2 border-t-primary p-4 animate-in fade-in-0 zoom-in-95 duration-150"
          >
            {/* Month / Year Navigation */}
            <div className="mb-3 flex items-center justify-between gap-2 border-b border-border pb-3">
              <div className="flex items-baseline gap-1.5">
                <span className="text-sm font-semibold text-foreground">
                  {ARABIC_MONTHS[viewMonth]}
                </span>
                <span className="font-numeral text-sm tabular-nums text-muted-foreground">
                  {viewYear}
                </span>
              </div>
              <div className="flex items-center gap-1">
                <button
                  type="button"
                  aria-label="الشهر السابق"
                  onClick={goPrevMonth}
                  className="flex h-7 w-7 items-center justify-center rounded-control border border-border text-muted-foreground transition-colors hover:border-primary hover:text-primary"
                >
                  <ChevronRight className="h-3.5 w-3.5" strokeWidth={1.75} />
                </button>
                <button
                  type="button"
                  aria-label="الشهر التالي"
                  onClick={goNextMonth}
                  className="flex h-7 w-7 items-center justify-center rounded-control border border-border text-muted-foreground transition-colors hover:border-primary hover:text-primary"
                >
                  <ChevronLeft className="h-3.5 w-3.5" strokeWidth={1.75} />
                </button>
              </div>
            </div>

            {/* Weekday Headers */}
            <div className="mb-1 grid grid-cols-7 gap-1 text-center">
              {WEEKDAYS_AR.map((day) => (
                <span
                  key={day}
                  className="py-1 font-mono text-[10px] font-medium text-muted-foreground"
                >
                  {day}
                </span>
              ))}
            </div>

            {/* Day Grid */}
            <div className="grid grid-cols-7 gap-1">
              {calendarCells.map((cell) => {
                const isSelected = cell.iso === value;
                const isToday = cell.iso === todayIso;
                return (
                  <button
                    key={cell.iso}
                    type="button"
                    onClick={() => {
                      onChange(cell.iso);
                      setOpen(false);
                    }}
                    className={cn(
                      'font-numeral flex h-8 w-full items-center justify-center rounded-control text-xs tabular-nums transition-colors',
                      isSelected
                        ? 'bg-primary font-semibold text-primary-foreground'
                        : isToday
                          ? 'border border-primary/70 text-foreground hover:bg-primary/15'
                          : cell.inCurrentMonth
                            ? 'text-foreground hover:bg-secondary/80'
                            : 'text-muted-foreground/45 hover:bg-secondary/40 hover:text-muted-foreground'
                    )}
                  >
                    {cell.day}
                  </button>
                );
              })}
            </div>

            {/* Quick Actions Footer */}
            <div className="mt-3 grid grid-cols-2 gap-2 border-t border-border pt-3">
              <button
                type="button"
                onClick={() => {
                  onChange(todayIso);
                  setOpen(false);
                }}
                className="h-8 rounded-control border border-primary-border text-xs font-medium text-primary transition-colors hover:border-primary hover:bg-primary-subtle/50"
              >
                اليوم
              </button>
              <button
                type="button"
                onClick={() => {
                  onChange('');
                  setOpen(false);
                }}
                className="h-8 rounded-control border border-border text-xs font-medium text-muted-foreground transition-colors hover:border-foreground/40 hover:text-foreground"
              >
                مسح
              </button>
            </div>
          </div>,
          document.body
        )
      : null;

  return (
    <div className={cn('relative w-full', className)}>
      <button
        ref={triggerRef}
        id={id}
        type="button"
        disabled={disabled}
        aria-label={ariaLabel}
        aria-haspopup="dialog"
        aria-expanded={open}
        onClick={() => setOpen((prev) => !prev)}
        className={cn(
          'flex h-10 w-full items-center justify-between gap-2 rounded-control border border-border/60 border-b-input bg-transparent px-3 py-2 text-sm text-foreground transition-colors hover:border-border/85 hover:border-b-foreground/55 focus-visible:border-primary/50 focus-visible:border-b-primary focus-visible:bg-primary/[0.03] focus-visible:outline-none disabled:cursor-not-allowed disabled:opacity-50',
          open && 'border-primary/50 border-b-primary bg-primary/[0.03]'
        )}
      >
        <span
          dir="ltr"
          className={cn(
            'font-mono text-xs tabular-nums',
            value ? 'text-foreground' : 'text-muted-foreground/75'
          )}
        >
          {value ? formatDisplayDate(value) : placeholder}
        </span>
        <Calendar className="h-4 w-4 shrink-0 text-muted-foreground" strokeWidth={1.6} />
      </button>
      {popup}
    </div>
  );
}
