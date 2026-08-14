import { Fragment, type ReactNode } from 'react';
import type { ReactTable, Row, RowData, TableFeatures } from '@tanstack/react-table';

type DataTableProps<TFeatures extends TableFeatures, TData extends RowData> = {
  table: ReactTable<TFeatures, TData>;
  ariaLabel: string;
  emptyMessage: string;
  tableClassName?: string;
  expandedRowId?: string | null;
  renderExpandedRow?: (row: Row<TFeatures, TData>) => ReactNode;
};

export function DataTable<TFeatures extends TableFeatures, TData extends RowData>({ table, ariaLabel, emptyMessage, tableClassName, expandedRowId, renderExpandedRow }: DataTableProps<TFeatures, TData>) {
  const rows = table.getRowModel().rows;
  const columns = table.getAllLeafColumns();

  return (
    <div className="data-table-shell">
      <table className={`table w-full ${tableClassName ?? ''}`} aria-label={ariaLabel}>
        <thead>
          {table.getHeaderGroups().map((headerGroup) => (
            <tr key={headerGroup.id} className="border-b border-border bg-muted/40">
              {headerGroup.headers.map((header) => (
                <th key={header.id} scope="col">
                  {header.isPlaceholder ? null : <table.FlexRender header={header} />}
                </th>
              ))}
            </tr>
          ))}
        </thead>
        <tbody>
          {rows.length > 0 ? rows.map((row) => (
            <Fragment key={row.id}>
              <tr className="transition-colors">
                {row.getAllCells().map((cell) => (
                  <td key={cell.id}>
                    <table.FlexRender cell={cell} />
                  </td>
                ))}
              </tr>
              {expandedRowId === row.id && renderExpandedRow && (
                <tr className="border-b border-border bg-muted/10">
                  <td colSpan={columns.length} className="p-0">
                    {renderExpandedRow(row)}
                  </td>
                </tr>
              )}
            </Fragment>
          )) : (
            <tr>
              <td colSpan={columns.length} className="px-5 py-10 text-center text-sm text-muted-foreground">
                {emptyMessage}
              </td>
            </tr>
          )}
        </tbody>
      </table>
    </div>
  );
}
