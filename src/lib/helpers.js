const SCORE_DECIMAL_SEPARATOR = ',';
const ACADEMIC_YEAR_PATTERN = /^(\d{4})\s*\/\s*(\d{4})$/;
const ACADEMIC_YEAR_START_MONTH = 7;

export function sanitizeScoreInput(value) {
  const normalizedValue = String(value ?? '')
    .trim()
    .replace(/\s+/g, '')
    .replace(/\./g, SCORE_DECIMAL_SEPARATOR)
    .replace(/[^0-9,]/g, '');

  if (!normalizedValue) {
    return '';
  }

  const [integerPart, ...fractionSegments] = normalizedValue.split(SCORE_DECIMAL_SEPARATOR);
  if (!fractionSegments.length) {
    return integerPart;
  }

  const fractionPart = fractionSegments.join('').slice(0, 2);
  const safeIntegerPart = integerPart || (fractionPart ? '0' : '');
  return `${safeIntegerPart}${SCORE_DECIMAL_SEPARATOR}${fractionPart}`;
}

export function parseScoreValue(value, { allowTrailingSeparator = false } = {}) {
  if (value === null || value === undefined || value === '') {
    return null;
  }

  if (typeof value === 'number') {
    return Number.isFinite(value) ? value : Number.NaN;
  }

  let normalizedValue = sanitizeScoreInput(value);
  if (!normalizedValue) {
    return null;
  }

  if (allowTrailingSeparator && normalizedValue.endsWith(SCORE_DECIMAL_SEPARATOR)) {
    normalizedValue = normalizedValue.slice(0, -1);
  }

  if (!normalizedValue || normalizedValue.endsWith(SCORE_DECIMAL_SEPARATOR)) {
    return null;
  }

  const numericValue = Number(normalizedValue.replace(SCORE_DECIMAL_SEPARATOR, '.'));
  return Number.isFinite(numericValue) ? numericValue : Number.NaN;
}

function formatScoreWithSeparator(value, separator = '.') {
  if (value === null || value === undefined || value === '') {
    return separator === SCORE_DECIMAL_SEPARATOR ? '' : '-';
  }

  const numericValue = parseScoreValue(value, { allowTrailingSeparator: true });
  if (!Number.isFinite(numericValue)) {
    return separator === SCORE_DECIMAL_SEPARATOR ? '' : '-';
  }

  return numericValue.toFixed(2).replace('.', separator);
}

export function formatScore(value) {
  return formatScoreWithSeparator(value, '.');
}

export function formatScoreInput(value) {
  return formatScoreWithSeparator(value, SCORE_DECIMAL_SEPARATOR);
}

export function formatAcademicYear(startYear) {
  const numericStartYear = Number(startYear);
  if (!Number.isInteger(numericStartYear)) {
    return '';
  }

  return `${numericStartYear}/${numericStartYear + 1}`;
}

export function parseAcademicYearStart(value) {
  const normalizedValue = String(value || '').trim();
  const match = normalizedValue.match(ACADEMIC_YEAR_PATTERN);
  return match ? Number(match[1]) : null;
}

export function isValidAcademicYear(value) {
  const normalizedValue = String(value || '').trim();
  const match = normalizedValue.match(ACADEMIC_YEAR_PATTERN);

  if (!match) {
    return false;
  }

  return Number(match[2]) === Number(match[1]) + 1;
}

export function getCurrentAcademicYear(date = new Date()) {
  const currentDate = date instanceof Date ? date : new Date(date);
  const currentYear = currentDate.getFullYear();
  const startYear = currentDate.getMonth() >= ACADEMIC_YEAR_START_MONTH ? currentYear : currentYear - 1;
  return formatAcademicYear(startYear);
}

export function normalizeAcademicYear(value, fallback = getCurrentAcademicYear()) {
  const normalizedValue = String(value || '').trim();
  if (isValidAcademicYear(normalizedValue)) {
    return normalizedValue.replace(/\s+/g, '');
  }

  return String(fallback || '').trim();
}

export function shiftAcademicYear(value, offset) {
  const normalizedValue = normalizeAcademicYear(value, '');
  const startYear = parseAcademicYearStart(normalizedValue);

  if (startYear === null) {
    return normalizedValue;
  }

  return formatAcademicYear(startYear + Number(offset || 0));
}

export function buildAcademicYearOptions(baseValue = getCurrentAcademicYear(), span = 7) {
  if (typeof baseValue === 'number' && Number.isInteger(baseValue)) {
    return Array.from({ length: span }, (_, index) => formatAcademicYear((baseValue - 1) + index));
  }

  const normalizedBaseValue = normalizeAcademicYear(baseValue, getCurrentAcademicYear());
  const centerStartYear = parseAcademicYearStart(normalizedBaseValue) ?? parseAcademicYearStart(getCurrentAcademicYear()) ?? new Date().getFullYear();
  const normalizedSpan = Math.max(3, Number(span) || 7);
  const radius = Math.floor(normalizedSpan / 2);
  const startYear = centerStartYear - radius;

  return Array.from({ length: normalizedSpan }, (_, index) => formatAcademicYear(startYear + index));
}

export function filiereBadge(filiere) {
  const map = {
    polyvalent: 'Infirmier polyvalent',
    auxiliaire: 'Infirmier auxiliaire',
    aide_soignant: 'Aide-soignant'
  };
  return map[filiere] || filiere;
}

export function studyYearLabel(year) {
  const numericYear = Number(year);
  if (numericYear === 1) return '1re ann\u00E9e';
  return `${numericYear}\u00E8me ann\u00E9e`;
}

export function examTypeLabel(type) {
  return {
    controle_continu: 'Contr\u00F4les continus',
    examen_theorique: 'Examen th\u00E9orique',
    examen_pratique: 'Examen pratique',
    travail_individuel: 'Travail individuel'
  }[type] || type;
}

export function supportsIndividualWork(filiere, studyYear) {
  return filiere === 'polyvalent' && Number(studyYear) === 3;
}
