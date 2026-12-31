import type { ComponentType, ReactNode } from 'react';

interface Props {
  title: string;
  Icon: ComponentType<{ className?: string }>;
  /** Shown beside the title, such as a count. */
  badge?: string;
  /** Shown instead of the rows when there are none. */
  empty: string;
  columns: string[];
  rows: { key: string; label: ReactNode; values: string[] }[];
  note?: string;
}

/** A card with a table: a name, then one or more right-aligned numbers. */
export default function ActivityCard({ title, Icon, badge, empty, columns, rows, note }: Props) {
  return (
    <section className="bg-gunmetal-card border border-gunmetal-border rounded-lg shadow-sm p-4 sm:p-5 space-y-4 min-w-0">
      <div className="flex flex-wrap items-center gap-2.5">
        <Icon className="h-4 w-4 text-slate-300" />
        <h3 className="text-sm font-bold text-slate-100">{title}</h3>
        {badge && (
          <span className="inline-flex items-center px-2.5 py-0.5 rounded border text-xs font-semibold bg-gunmetal-canvas border-gunmetal-border text-slate-300">{badge}</span>
        )}
      </div>

      {rows.length === 0 ? (
        <div className="p-3.5 rounded-lg bg-gunmetal-canvas border border-gunmetal-border">
          <p className="text-sm text-gunmetal-muted">{empty}</p>
        </div>
      ) : (
        <div className="rounded-lg bg-gunmetal-canvas border border-gunmetal-border max-h-96 overflow-y-auto">
          <table className="w-full text-xs">
            <thead className="sticky top-0 bg-gunmetal-canvas">
              <tr className="text-[11px] uppercase tracking-wider text-slate-400">
                {columns.map((column, index) => (
                  <th key={column} scope="col" className={`px-3.5 py-2.5 font-bold ${index === 0 ? 'text-left' : 'text-right'}`}>
                    {column}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {rows.map((row) => (
                <tr key={row.key} className="border-t border-gunmetal-border">
                  <th scope="row" className="px-3.5 py-2 text-left font-normal text-slate-100 wrap-anywhere">
                    {row.label}
                  </th>
                  {row.values.map((value, index) => (
                    <td key={columns[index + 1]} className="px-3.5 py-2 text-right whitespace-nowrap text-slate-300">
                      {value}
                    </td>
                  ))}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      {note && <p className="text-xs text-gunmetal-muted leading-relaxed">{note}</p>}
    </section>
  );
}
