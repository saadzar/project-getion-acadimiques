import { useEffect, useMemo, useState } from 'react';
import AcademicYearInput from '../components/AcademicYearInput';
import AppSelect from '../components/AppSelect';
import DataTable from '../components/DataTable';
import useSessionState from '../hooks/useSessionState';
import { filiereBadge, getCurrentAcademicYear, studyYearLabel } from '../lib/helpers';

const GROUPS_TABLE_FILTERS_STORAGE_KEY = 'etiges:groups:tableFilters';
const DEFAULT_TABLE_FILTERS = { filiere: '', study_year: '', academic_year: '' };

function normalizeTableFilters(value) {
  const normalized = {
    ...DEFAULT_TABLE_FILTERS,
    ...(value && typeof value === 'object' ? value : {})
  };

  return {
    filiere: String(normalized.filiere || ''),
    study_year: String(normalized.study_year || ''),
    academic_year: String(normalized.academic_year || '')
  };
}

export default function GroupsPage() {
  const [programs, setPrograms] = useState({});
  const [groups, setGroups] = useState([]);
  const [form, setForm] = useState({
    name: '',
    filiere: 'polyvalent',
    study_year: 1,
    academic_year: getCurrentAcademicYear()
  });
  const [tableFilters, setTableFilters] = useSessionState(
    GROUPS_TABLE_FILTERS_STORAGE_KEY,
    DEFAULT_TABLE_FILTERS,
    { normalize: normalizeTableFilters }
  );
  const [message, setMessage] = useState('');

  const years = useMemo(() => {
    const duration = programs[form.filiere]?.duration || 1;
    return Array.from({ length: duration }, (_, index) => index + 1);
  }, [programs, form.filiere]);

  const filterYears = useMemo(() => {
    const selectedDuration = programs[tableFilters.filiere]?.duration;
    const maxDuration = Math.max(
      1,
      ...Object.values(programs).map((program) => Number(program?.duration) || 1)
    );
    const duration = selectedDuration || maxDuration;
    return Array.from({ length: duration }, (_, index) => index + 1);
  }, [programs, tableFilters.filiere]);

  const filteredGroups = useMemo(() => (
    groups.filter((group) => {
      if (tableFilters.filiere && group.filiere !== tableFilters.filiere) {
        return false;
      }

      if (tableFilters.study_year && String(group.study_year) !== String(tableFilters.study_year)) {
        return false;
      }

      if (tableFilters.academic_year && group.academic_year !== tableFilters.academic_year) {
        return false;
      }

      return true;
    })
  ), [groups, tableFilters]);

  const refresh = async () => {
    setGroups(await window.etigesApi.listGroups({}));
  };

  useEffect(() => {
    window.etigesApi.listPrograms().then(setPrograms);
    refresh();
  }, []);

  useEffect(() => {
    if (!tableFilters.filiere || !tableFilters.study_year) {
      return;
    }

    const duration = programs[tableFilters.filiere]?.duration;
    if (duration && Number(tableFilters.study_year) > Number(duration)) {
      setTableFilters((prev) => ({ ...prev, study_year: '' }));
    }
  }, [programs, tableFilters.filiere, tableFilters.study_year, setTableFilters]);

  const submit = async (event) => {
    event.preventDefault();
    setMessage('');

    try {
      await window.etigesApi.createGroup(form);
      setForm((prev) => ({ ...prev, name: '' }));
      setMessage('Le groupe a été enregistré avec succès.');
      refresh();
    } catch (error) {
      setMessage(error?.message || "Impossible d'enregistrer ce groupe. Veuillez vérifier les informations saisies.");
    }
  };

  return (
    <section>
      <div className="page-header">
        <div>
          <p className="eyebrow">Administration</p>
          <h2>Gestion des groupes</h2>
        </div>
      </div>

      <div className="stacked-sections">
        <form className="panel form-panel group-form-panel" onSubmit={submit}>
          <div className="group-form-grid">
            <label className="field-box">
              <span className="friendly-field-label">Intitulé du groupe</span>
              <input
                value={form.name}
                onChange={(event) => setForm({ ...form, name: event.target.value })}
                placeholder="Ex. : Groupe A"
              />
            </label>

            <label className="field-box">
              <span className="friendly-field-label">Filière</span>
              <AppSelect
                value={form.filiere}
                onChange={(event) => setForm({ ...form, filiere: event.target.value, study_year: 1 })}
              >
                <option value="polyvalent">{filiereBadge('polyvalent')}</option>
                <option value="auxiliaire">{filiereBadge('auxiliaire')}</option>
                <option value="aide_soignant">{filiereBadge('aide_soignant')}</option>
              </AppSelect>
            </label>

            <label className="field-box">
              <span className="friendly-field-label">Niveau d'études</span>
              <AppSelect
                value={form.study_year}
                onChange={(event) => setForm({ ...form, study_year: Number(event.target.value) })}
              >
                {years.map((year) => <option key={year} value={year}>{studyYearLabel(year)}</option>)}
              </AppSelect>
            </label>

            <label className="field-box">
              <span className="friendly-field-label">Année académique</span>
              <AcademicYearInput
                value={form.academic_year}
                onChange={(academicYear) => setForm({ ...form, academic_year: academicYear })}
              />
            </label>
          </div>

          {message && <div className="alert info">{message}</div>}

          <div className="form-actions">
            <button className="primary-button">Enregistrer</button>
          </div>
        </form>

        <div className="panel">
          <div>
            <h3>Liste des groupes</h3>
            <p className="muted">
              {filteredGroups.length === groups.length
                ? `${groups.length} groupe${groups.length > 1 ? 's' : ''} enregistré${groups.length > 1 ? 's' : ''}.`
                : `${filteredGroups.length} groupe${filteredGroups.length > 1 ? 's' : ''} correspond${filteredGroups.length > 1 ? 'ent' : ''} à cette sélection.`}
            </p>
          </div>

          <div className="filter-grid" style={{ marginTop: 18, marginBottom: 18 }}>
            <label className="field-box">
              <span className="friendly-field-label">Filière</span>
              <AppSelect
                value={tableFilters.filiere}
                onChange={(event) => setTableFilters((prev) => ({ ...prev, filiere: event.target.value, study_year: '' }))}
              >
                <option value="">Toutes les filières</option>
                {Object.keys(programs).map((key) => (
                  <option key={key} value={key}>{filiereBadge(key)}</option>
                ))}
              </AppSelect>
            </label>

            <label className="field-box">
              <span className="friendly-field-label">Niveau d'études</span>
              <AppSelect
                value={String(tableFilters.study_year || '')}
                onChange={(event) => setTableFilters((prev) => ({ ...prev, study_year: event.target.value }))}
              >
                <option value="">Tous les niveaux</option>
                {filterYears.map((year) => (
                  <option key={year} value={year}>{studyYearLabel(year)}</option>
                ))}
              </AppSelect>
            </label>

            <label className="field-box">
              <span className="friendly-field-label">Année académique</span>
              <AcademicYearInput
                value={tableFilters.academic_year}
                onChange={(academicYear) => setTableFilters((prev) => ({ ...prev, academic_year: academicYear }))}
                allowEmpty
                emptyLabel="Toutes les années"
              />
            </label>
          </div>

          <DataTable
            compact
            columns={[
              { key: 'name', title: 'Groupe', render: (row) => row.name },
              { key: 'filiere', title: 'Filière', render: (row) => filiereBadge(row.filiere) },
              { key: 'study_year', title: "Niveau d'études", render: (row) => studyYearLabel(row.study_year) },
              { key: 'academic_year', title: 'Année académique', render: (row) => row.academic_year }
            ]}
            rows={filteredGroups}
          />
        </div>
      </div>
    </section>
  );
}
