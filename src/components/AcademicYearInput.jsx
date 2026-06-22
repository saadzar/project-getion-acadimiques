import { Minus, Plus } from 'lucide-react';
import AppSelect from './AppSelect';
import { buildAcademicYearOptions, getCurrentAcademicYear, normalizeAcademicYear, shiftAcademicYear } from '../lib/helpers';

export default function AcademicYearInput({
  value,
  onChange,
  allowEmpty = false,
  emptyLabel = 'Toutes les années',
  span = 7,
  fallbackValue,
  disabled = false,
  className = '',
  shellClassName = '',
  ...selectProps
}) {
  const resolvedFallback = normalizeAcademicYear(fallbackValue, getCurrentAcademicYear());
  const normalizedValue = String(value || '').trim();
  const activeValue = normalizedValue || resolvedFallback;
  const options = buildAcademicYearOptions(activeValue, span);
  const selectClassName = ['academic-year-input__select', className].filter(Boolean).join(' ');
  const selectShellClassName = ['academic-year-input__select-shell', shellClassName].filter(Boolean).join(' ');

  const updateValue = (nextValue) => {
    if (disabled) {
      return;
    }

    onChange?.(nextValue);
  };

  const stepAcademicYear = (offset) => {
    const nextAcademicYear = shiftAcademicYear(activeValue || resolvedFallback, offset);
    if (nextAcademicYear) {
      updateValue(nextAcademicYear);
    }
  };

  const handleStepClick = (offset) => (event) => {
    event.preventDefault();
    event.stopPropagation();
    stepAcademicYear(offset);
  };

  return (
    <div className={`academic-year-input ${disabled ? 'is-disabled' : ''}`.trim()}>
      <AppSelect
        {...selectProps}
        className={selectClassName}
        shellClassName={selectShellClassName}
        value={normalizedValue}
        onChange={(event) => updateValue(event.target.value)}
        disabled={disabled}
      >
        {allowEmpty && <option value="">{emptyLabel}</option>}
        {options.map((academicYear) => (
          <option key={academicYear} value={academicYear}>{academicYear}</option>
        ))}
      </AppSelect>

      <button
        type="button"
        className="academic-year-input__step academic-year-input__step--decrement"
        onClick={handleStepClick(-1)}
        disabled={disabled}
        aria-label="Année académique précédente"
      >
        <Minus size={14} strokeWidth={2.6} />
      </button>

      <button
        type="button"
        className="academic-year-input__step academic-year-input__step--increment"
        onClick={handleStepClick(1)}
        disabled={disabled}
        aria-label="Année académique suivante"
      >
        <Plus size={14} strokeWidth={2.6} />
      </button>
    </div>
  );
}
