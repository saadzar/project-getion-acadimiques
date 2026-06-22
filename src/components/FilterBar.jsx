import { useEffect, useMemo, useState } from 'react';
import AcademicYearInput from './AcademicYearInput';
import AppSelect from './AppSelect';
import SearchableSelect from './SearchableSelect';
import { examTypeLabel, filiereBadge, getCurrentAcademicYear, studyYearLabel } from '../lib/helpers';

const DEFAULT_EXAM_TYPE = 'controle_continu';
const EXAM_TYPE_OPTIONS = [DEFAULT_EXAM_TYPE, 'examen_theorique', 'examen_pratique'];

export function buildDefaultFilters(includeExamType = false) {
  return {
    groupId: '',
    filiere: 'polyvalent',
    studyYear: 1,
    academicYear: getCurrentAcademicYear(),
    ...(includeExamType ? { examType: DEFAULT_EXAM_TYPE } : {})
  };
}

export function normalizeFilters(value, includeExamType = false) {
  const defaults = buildDefaultFilters(includeExamType);
  const normalized = {
    ...defaults,
    ...(value && typeof value === 'object' ? value : {})
  };

  if (!includeExamType) {
    delete normalized.examType;
  }

  return normalized;
}

export function readStoredFilters(storageKey, includeExamType = false) {
  const defaults = buildDefaultFilters(includeExamType);
  if (!storageKey || typeof window === 'undefined') {
    return defaults;
  }

  try {
    const rawValue = window.sessionStorage.getItem(storageKey);
    if (!rawValue) {
      return defaults;
    }

    return normalizeFilters(JSON.parse(rawValue), includeExamType);
  } catch {
    return defaults;
  }
}

function formatGroupOptionLabel(group) {
  return `${group.name} - ${filiereBadge(group.filiere)} / ${studyYearLabel(group.study_year)} / ${group.academic_year}`;
}

export default function FilterBar({ includeExamType = false, enableGroupSearch = false, value, onChange }) {
  const [programs, setPrograms] = useState({});
  const [groups, setGroups] = useState([]);
  const filters = useMemo(() => normalizeFilters(value, includeExamType), [value, includeExamType]);
  const filteredGroups = useMemo(
    () => groups.filter((group) => {
      if (!String(group?.name || '').trim()) {
        return false;
      }
      if (filters.filiere && group.filiere !== filters.filiere) {
        return false;
      }
      if (filters.studyYear && Number(group.study_year) !== Number(filters.studyYear)) {
        return false;
      }
      if (filters.academicYear && group.academic_year !== filters.academicYear) {
        return false;
      }
      return true;
    }),
    [groups, filters.filiere, filters.studyYear, filters.academicYear]
  );
  const filteredGroupOptions = useMemo(
    () => filteredGroups.map((group) => ({
      value: String(group.id),
      label: formatGroupOptionLabel(group),
      searchText: [
        group.name,
        filiereBadge(group.filiere),
        studyYearLabel(group.study_year),
        group.academic_year
      ].join(' ')
    })),
    [filteredGroups]
  );

  const shouldResetExamType = (nextPartial) => {
    if (!includeExamType) {
      return false;
    }

    return (
      (Object.prototype.hasOwnProperty.call(nextPartial, 'groupId')
        && String(nextPartial.groupId || '') !== String(filters.groupId || ''))
      || (Object.prototype.hasOwnProperty.call(nextPartial, 'filiere')
        && String(nextPartial.filiere || '') !== String(filters.filiere || ''))
      || (Object.prototype.hasOwnProperty.call(nextPartial, 'studyYear')
        && Number(nextPartial.studyYear || 0) !== Number(filters.studyYear || 0))
      || (Object.prototype.hasOwnProperty.call(nextPartial, 'academicYear')
        && String(nextPartial.academicYear || '') !== String(filters.academicYear || ''))
    );
  };

  useEffect(() => {
    window.etigesApi.listPrograms().then((data) => {
      setPrograms(data);
    });
    window.etigesApi.listGroups({}).then((data) => {
      setGroups(Array.isArray(data) ? data : []);
    });
  }, []);

  useEffect(() => {
    const programKeys = Object.keys(programs);
    if (!programKeys.length && !groups.length) {
      return;
    }

    const selectedGroup = groups.find((group) => String(group.id) === String(filters.groupId));
    if (selectedGroup) {
      const syncedFilters = {
        ...filters,
        groupId: String(selectedGroup.id),
        filiere: selectedGroup.filiere,
        studyYear: Number(selectedGroup.study_year),
        academicYear: selectedGroup.academic_year
      };

      if (
        syncedFilters.groupId !== String(filters.groupId || '')
        || syncedFilters.filiere !== filters.filiere
        || syncedFilters.studyYear !== Number(filters.studyYear)
        || syncedFilters.academicYear !== filters.academicYear
      ) {
        onChange?.(syncedFilters);
      }

      return;
    }

    if (!programKeys.length) {
      return;
    }

    const nextFiliere = programs[filters.filiere] ? filters.filiere : programKeys[0];
    const duration = programs[nextFiliere]?.duration || 1;
    const nextStudyYear = Math.min(Math.max(Number(filters.studyYear) || 1, 1), duration);

    if (nextFiliere !== filters.filiere || nextStudyYear !== Number(filters.studyYear) || filters.groupId) {
      onChange?.({
        ...filters,
        groupId: '',
        filiere: nextFiliere,
        studyYear: nextStudyYear
      });
    }
  }, [filters, programs, groups, onChange]);

  const updateFilters = (nextPartial) => {
    const nextFilters = {
      ...filters,
      ...nextPartial,
      ...(shouldResetExamType(nextPartial) ? { examType: DEFAULT_EXAM_TYPE } : {})
    };

    if (Object.prototype.hasOwnProperty.call(nextPartial, 'groupId')) {
      const nextGroupId = String(nextPartial.groupId || '');
      if (!nextGroupId) {
        onChange?.({
          ...nextFilters,
          groupId: ''
        });
        return;
      }

      const selectedGroup = groups.find((group) => String(group.id) === nextGroupId);
      if (selectedGroup) {
        onChange?.({
          ...nextFilters,
          groupId: nextGroupId,
          filiere: selectedGroup.filiere,
          studyYear: Number(selectedGroup.study_year),
          academicYear: selectedGroup.academic_year
        });
        return;
      }
    }

    if (nextFilters.groupId) {
      const selectedGroup = groups.find((group) => String(group.id) === String(nextFilters.groupId));
      const matchesSelectedGroup = selectedGroup
        && selectedGroup.filiere === nextFilters.filiere
        && Number(selectedGroup.study_year) === Number(nextFilters.studyYear)
        && selectedGroup.academic_year === nextFilters.academicYear;

      if (!matchesSelectedGroup) {
        nextFilters.groupId = '';
      }
    }

    onChange?.(nextFilters);
  };

  const current = programs[filters.filiere];
  const years = current ? Array.from({ length: current.duration }, (_, index) => index + 1) : [1];

  return (
    <div className={`filter-grid ${includeExamType ? 'filter-grid--five' : ''}`.trim()}>
      <label className="field-box">
        <span className="friendly-field-label">Filière</span>
        <AppSelect value={filters.filiere} onChange={(event) => updateFilters({ filiere: event.target.value, studyYear: 1 })}>
          {Object.keys(programs).map((key) => (
            <option key={key} value={key}>{filiereBadge(key)}</option>
          ))}
        </AppSelect>
      </label>

      <label className="field-box">
        <span className="friendly-field-label">Niveau d'études</span>
        <AppSelect value={filters.studyYear} onChange={(event) => updateFilters({ studyYear: Number(event.target.value) })}>
          {years.map((year) => (
            <option key={year} value={year}>{studyYearLabel(year)}</option>
          ))}
        </AppSelect>
      </label>

      <label className="field-box field-box--academic-year">
        <span className="friendly-field-label">Année académique</span>
        <AcademicYearInput
          value={filters.academicYear}
          onChange={(academicYear) => updateFilters({ academicYear })}
        />
      </label>

      {includeExamType && (
          <label className="field-box">
            <span className="friendly-field-label">Type d'évaluation</span>
            <AppSelect value={filters.examType} onChange={(event) => updateFilters({ examType: event.target.value })}>
              {EXAM_TYPE_OPTIONS.map((type) => (
                <option key={type} value={type}>{examTypeLabel(type)}</option>
              ))}
            </AppSelect>
          </label>
      )}

      <label className={`field-box ${enableGroupSearch ? 'field-box--group-search' : ''}`.trim()}>
        <span className="friendly-field-label">Groupe</span>
        {enableGroupSearch ? (
          <SearchableSelect
            value={String(filters.groupId || '')}
            options={filteredGroupOptions}
            clearLabel="Tous les groupes"
            searchPlaceholder="Rechercher un groupe compatible"
            emptyLabel="Aucun groupe ne correspond a cette combinaison."
            onChange={(event) => updateFilters({ groupId: event.target.value })}
          />
        ) : (
          <AppSelect value={String(filters.groupId || '')} onChange={(event) => updateFilters({ groupId: event.target.value })}>
            <option value="">Tous les groupes</option>
            {filteredGroups.map((group) => (
              <option key={group.id} value={group.id}>
                {formatGroupOptionLabel(group)}
              </option>
            ))}
          </AppSelect>
        )}
      </label>
    </div>
  );
}
