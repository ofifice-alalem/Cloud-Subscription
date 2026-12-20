import * as React from 'react';
import { EmptyState } from './EmptyState';
import { LoadingState } from './LoadingState';
import { cn } from '@/lib/utils';

export interface DataTableColumn<T> {
  key: string;
  header: string;
  align?: 'start' | 'center' | 'end';
  cell: (row: T) => React.ReactNode;
  className?: string;
}

export interface DataTableProps<T> {
  columns: DataTableColumn<T>[];
  data: T[];
  rowKey: (row: T, index: number) => string;
  isLoading?: boolean;
  emptyTitle?: string;
  emptyDescription?: string;
  rowClassName?: (row: T) => string | undefined;
  className?: string;
}

const alignClass = {
  start: 'text-start',
  center: 'text-center',
  end: 'text-end',
} as const;

export function DataTable<T>({
  columns,
  data,
  rowKey,
  isLoading = false,
  emptyTitle = 'لا توجد بيانات',
  emptyDescription = 'لم يتم العثور على سجلات مطابقة في الوقت الحالي.',
  rowClassName,
  className,
}: DataTableProps<T>) {
  if (isLoading) {
    return <LoadingState variant="skeleton" rows={4} className={className} />;
  }

  if (data.length === 0) {
    return <EmptyState title={emptyTitle} description={emptyDescription} className={className} />;
  }

  return (
    <div className={cn('overflow-hidden rounded-control border border-border bg-transparent p-3 sm:p-4', className)}>
      <div className="overflow-x-auto">
        <table className="w-full border-collapse text-sm">
          <thead className="border-b border-border bg-transparent">
            <tr>
              {columns.map((col, colIdx) => (
                <th
                  key={col.key}
                  scope="col"
                  className={cn(
                    'whitespace-nowrap px-5 py-3 text-xs font-semibold uppercase tracking-[0.04em] text-muted-foreground',
                    colIdx === 0 && 'ps-4',
                    colIdx === columns.length - 1 && 'pe-4',
                    alignClass[col.align ?? 'start'],
                    col.className
                  )}
                >
                  {col.header}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {data.map((row, idx) => (
              <tr
                key={rowKey(row, idx)}
                className={cn(
                  'table-row-hover transition-colors',
                  idx % 2 === 1 && 'table-row-alt',
                  rowClassName?.(row)
                )}
              >
                {columns.map((col, colIdx) => (
                  <td
                    key={col.key}
                    className={cn(
                      'px-5 py-3.5 text-foreground',
                      colIdx === 0 && 'ps-4',
                      colIdx === columns.length - 1 && 'pe-4',
                      alignClass[col.align ?? 'start'],
                      col.className
                    )}
                  >
                    {col.cell(row)}
                  </td>
                ))}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}
