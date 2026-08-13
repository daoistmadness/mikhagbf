import { ChevronLeft, ChevronRight } from 'lucide-react';
import { Button } from '@/components/ui/button';

export const ROSTER_PAGE_SIZE = 50;

type RosterPaginationProps = {
  itemLabel: string;
  totalRows: number;
  pageIndex: number;
  pageSize?: number;
  onPageChange: (pageIndex: number) => void;
};

export function RosterPagination({ itemLabel, totalRows, pageIndex, pageSize = ROSTER_PAGE_SIZE, onPageChange }: RosterPaginationProps) {
  const pageCount = Math.max(1, Math.ceil(totalRows / pageSize));
  const safePageIndex = Math.min(Math.max(pageIndex, 0), pageCount - 1);
  const firstRow = totalRows === 0 ? 0 : safePageIndex * pageSize + 1;
  const lastRow = Math.min((safePageIndex + 1) * pageSize, totalRows);

  return (
    <nav className="flex flex-col gap-3 border-t border-border px-4 py-3 text-sm sm:flex-row sm:items-center sm:justify-between" aria-label={`${itemLabel} pagination`}>
      <p className="text-muted-foreground" aria-live="polite">
        {totalRows === 0 ? `No ${itemLabel} match the current filters.` : `Showing ${firstRow}–${lastRow} of ${totalRows} ${itemLabel}`}
      </p>
      <div className="flex items-center gap-2">
        <Button
          type="button"
          variant="outline"
          size="sm"
          className="min-h-10"
          aria-label={`Previous ${itemLabel} page`}
          disabled={safePageIndex === 0}
          onClick={() => onPageChange(safePageIndex - 1)}
        >
          <ChevronLeft aria-hidden="true" />
          <span className="sr-only sm:not-sr-only">Previous</span>
        </Button>
        <span className="min-w-24 text-center font-mono text-xs text-muted-foreground" aria-current="page">
          Page {safePageIndex + 1} of {pageCount}
        </span>
        <Button
          type="button"
          variant="outline"
          size="sm"
          className="min-h-10"
          aria-label={`Next ${itemLabel} page`}
          disabled={safePageIndex >= pageCount - 1}
          onClick={() => onPageChange(safePageIndex + 1)}
        >
          <span className="sr-only sm:not-sr-only">Next</span>
          <ChevronRight aria-hidden="true" />
        </Button>
      </div>
    </nav>
  );
}
