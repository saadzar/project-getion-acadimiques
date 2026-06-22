export const JURY_MEMBERS_TITLE = "Émargement des membres du jury d'examen";

export const JURY_MEMBER_COLUMNS = [
  {
    key: 'president_name',
    label: "Président du jury d'examen"
  },
  {
    key: 'state_representative_name',
    label: "Représentant de l'État"
  },
  {
    key: 'external_professional_member_name',
    label: 'Membre professionnel externe'
  },
  {
    key: 'internal_member_1_name',
    label: 'Membre interne'
  },
  {
    key: 'internal_member_2_name',
    label: 'Membre interne'
  }
];

export function buildEmptyJuryMembers(academicYear = '') {
  return {
    academic_year: String(academicYear || '').trim(),
    president_name: '',
    state_representative_name: '',
    external_professional_member_name: '',
    internal_member_1_name: '',
    internal_member_2_name: ''
  };
}

function normalizeFieldValue(value) {
  return String(value || '').trim().replace(/\s+/g, ' ');
}

export function normalizeJuryMembersRecord(value, fallbackAcademicYear = '') {
  const baseRecord = buildEmptyJuryMembers(fallbackAcademicYear);
  const source = value && typeof value === 'object' ? value : {};
  const normalizedRecord = {
    ...baseRecord,
    ...source,
    academic_year: normalizeFieldValue(source.academic_year || fallbackAcademicYear)
  };

  JURY_MEMBER_COLUMNS.forEach(({ key }) => {
    normalizedRecord[key] = normalizeFieldValue(source[key]);
  });

  return normalizedRecord;
}

export function hasJuryMembersData(members) {
  return JURY_MEMBER_COLUMNS.some(({ key }) => String(members?.[key] || '').trim());
}
