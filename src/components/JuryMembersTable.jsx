import {
  JURY_MEMBER_COLUMNS,
  JURY_MEMBERS_TITLE,
  normalizeJuryMembersRecord
} from '../lib/juryMembers';

function resolveCellValue(value, variant) {
  const normalizedValue = String(value || '').trim();

  if (normalizedValue) {
    return normalizedValue;
  }

  return variant === 'paper' ? '................................' : 'À renseigner';
}

export default function JuryMembersTable({
  members,
  academicYear = '',
  variant = 'panel'
}) {
  const normalizedMembers = normalizeJuryMembersRecord(members, academicYear);

  return (
    <section className={`jury-members jury-members--${variant}`.trim()}>
      <div className="jury-members__title-row">
        <strong className="jury-members__title">{JURY_MEMBERS_TITLE}</strong>
      </div>

      <div className="jury-members__table-wrap">
        <table className="jury-members__table">
          <thead>
            <tr>
              {JURY_MEMBER_COLUMNS.map((column) => (
                <th key={column.key}>{column.label}</th>
              ))}
            </tr>
          </thead>
          <tbody>
            <tr>
              {JURY_MEMBER_COLUMNS.map((column) => {
                const cellValue = resolveCellValue(normalizedMembers[column.key], variant);
                const isEmpty = !String(normalizedMembers[column.key] || '').trim();

                return (
                  <td
                    key={`${column.key}_value`}
                    className={isEmpty ? 'jury-members__value jury-members__value--empty' : 'jury-members__value'}
                  >
                    {cellValue}
                  </td>
                );
              })}
            </tr>
          </tbody>
        </table>
      </div>
    </section>
  );
}
