import HorizontalScrollFrame from './HorizontalScrollFrame';
import { formatScore } from '../lib/helpers';

export default function DataTable({
  columns,
  rows,
  compact = false,
  headerGroups = [],
  fullscreenBeforeContent = null,
  fullscreenAfterContent = null,
  fullscreenClassName = '',
  fullscreenFluid = false
}) {
  const minTableWidth = compact
    ? '100%'
    : `${Math.max(columns.length * 128, 640)}px`;
  const tableStyle = compact
    ? { width: '100%', minWidth: minTableWidth, tableLayout: 'auto' }
    : { width: '100%', minWidth: minTableWidth };

  return (
    <HorizontalScrollFrame
      viewportClassName={`table-card table-scroll ${compact ? 'compact' : ''}`.trim()}
      fullscreenBeforeContent={fullscreenBeforeContent}
      fullscreenAfterContent={fullscreenAfterContent}
      fullscreenClassName={fullscreenClassName}
      fullscreenFluid={fullscreenFluid}
    >
      <table style={tableStyle}>
        <thead>
          {headerGroups.length > 0 && (
            <tr>
              {headerGroups.map((group, index) => (
                <th key={`${group.title || 'group'}_${index}`} colSpan={group.colSpan || 1}>
                  {group.title}
                </th>
              ))}
            </tr>
          )}
          <tr>
            {columns.map((column) => (
              <th key={column.key} className={column.headerClassName || ''}>{column.title}</th>
            ))}
          </tr>
        </thead>
        <tbody>
          {rows.length === 0 ? (
            <tr>
              <td colSpan={columns.length} className="empty-cell">Aucune donnée à afficher.</td>
            </tr>
          ) : rows.map((row, index) => (
            <tr key={row.id || row.registrationNumber || index}>
              {columns.map((column) => (
                <td key={column.key} className={column.cellClassName || ''}>
                  {column.render ? column.render(row, index) : formatScore(row[column.key])}
                </td>
              ))}
            </tr>
          ))}
        </tbody>
      </table>
    </HorizontalScrollFrame>
  );
}
