import { useEffect, useMemo, useState } from 'react';
import { LayoutList, Search, SlidersHorizontal, UsersRound } from 'lucide-react';
import AcademicYearInput from '../components/AcademicYearInput';
import AppSelect from '../components/AppSelect';
import DataTable from '../components/DataTable';
import useSessionState from '../hooks/useSessionState';
import { filiereBadge, getCurrentAcademicYear, studyYearLabel } from '../lib/helpers';
const STUDENTS_TABLE_FILTERS_STORAGE_KEY = 'etiges:students:tableFilters';
const DEFAULT_TABLE_FILTERS = {
  query: '',
  filiere: '',
  study_year: '',
  academic_year: '',
  group_id: ''
};

function normalizeTableFilters(value) {
  const normalized = {
    ...DEFAULT_TABLE_FILTERS,
    ...(value && typeof value === 'object' ? value : {})
  };

  return {
    query: String(normalized.query || ''),
    filiere: String(normalized.filiere || ''),
    study_year: normalized.study_year === '' ? '' : Number(normalized.study_year) || '',
    academic_year: String(normalized.academic_year || ''),
    group_id: String(normalized.group_id || '')
  };
}

function formatCount(count, singular, plural) {
  return `${count} ${count > 1 ? plural : singular}`;
}

export default function StudentsPage() {
  const [programs, setPrograms] = useState({});
  const [allGroups, setAllGroups] = useState([]);
  const [students, setStudents] = useState([]);
  const [progressionCandidates, setProgressionCandidates] = useState([]);
  const [selectedProgressionStudent, setSelectedProgressionStudent] = useState('');
  const [registrationSuggestion, setRegistrationSuggestion] = useState({
    registrationNumber: '1',
    isExistingStudent: false,
    isAmbiguous: false
  });
  const [form, setForm] = useState({
    last_name: '',
    first_name: '',
    registration_number: '',
    filiere: 'polyvalent',
    study_year: 1,
    academic_year: getCurrentAcademicYear(),
    group_id: '',
    source_student_id: ''
  });
  const [tableFilters, setTableFilters] = useSessionState(
    STUDENTS_TABLE_FILTERS_STORAGE_KEY,
    DEFAULT_TABLE_FILTERS,
    { normalize: normalizeTableFilters }
  );
  const [message, setMessage] = useState('');

  const years = useMemo(
    () => Array.from({ length: programs[form.filiere]?.duration || 1 }, (_, index) => index + 1),
    [programs, form.filiere]
  );
  const formGroups = useMemo(
    () => allGroups.filter((group) => (
      group.filiere === form.filiere
      && Number(group.study_year) === Number(form.study_year)
      && group.academic_year === form.academic_year
    )),
    [allGroups, form.filiere, form.study_year, form.academic_year]
  );
  const tableYears = useMemo(() => {
    const selectedDuration = programs[tableFilters.filiere]?.duration;
    const maxDuration = Math.max(
      1,
      ...Object.values(programs).map((program) => Number(program?.duration) || 1)
    );
    const duration = selectedDuration || maxDuration;
    return Array.from({ length: duration }, (_, index) => index + 1);
  }, [programs, tableFilters.filiere]);
  const filteredGroupOptions = useMemo(
    () => allGroups.filter((group) => {
      if (tableFilters.filiere && group.filiere !== tableFilters.filiere) {
        return false;
      }
      if (tableFilters.study_year && Number(group.study_year) !== Number(tableFilters.study_year)) {
        return false;
      }
      if (tableFilters.academic_year && group.academic_year !== tableFilters.academic_year) {
        return false;
      }
      return true;
    }),
    [allGroups, tableFilters.filiere, tableFilters.study_year, tableFilters.academic_year]
  );
  const filteredStudents = useMemo(() => {
    const normalizedQuery = String(tableFilters.query || '').trim().toLowerCase();

    return students.filter((student) => {
      if (normalizedQuery) {
        const matchesName = [
          student.last_name,
          student.first_name,
          student.full_name
        ].some((value) => String(value || '').toLowerCase().includes(normalizedQuery));
        const matchesRegistration = String(student.registration_number || '').toLowerCase().includes(normalizedQuery);

        if (!matchesName && !matchesRegistration) {
          return false;
        }
      }

      if (tableFilters.filiere && student.filiere !== tableFilters.filiere) {
        return false;
      }
      if (tableFilters.study_year && Number(student.study_year) !== Number(tableFilters.study_year)) {
        return false;
      }
      if (tableFilters.academic_year && student.academic_year !== tableFilters.academic_year) {
        return false;
      }
      if (tableFilters.group_id && String(student.group_id) !== String(tableFilters.group_id)) {
        return false;
      }

      return true;
    });
  }, [students, tableFilters]);
  const groupedStudents = useMemo(() => {
    const groupedMap = new Map();

    filteredStudents.forEach((student) => {
      const key = String(student.group_id || student.group_name || 'group_without_name');

      if (!groupedMap.has(key)) {
        groupedMap.set(key, {
          key,
          groupName: student.group_name || 'Groupe non renseigné',
          filiere: student.filiere,
          study_year: student.study_year,
          academic_year: student.academic_year,
          rows: []
        });
      }

      groupedMap.get(key).rows.push(student);
    });

    return Array.from(groupedMap.values()).sort((left, right) => {
      if (left.academic_year !== right.academic_year) {
        return String(right.academic_year || '').localeCompare(String(left.academic_year || ''));
      }

      if (Number(left.study_year) !== Number(right.study_year)) {
        return Number(left.study_year) - Number(right.study_year);
      }

      if (left.filiere !== right.filiere) {
        return String(filiereBadge(left.filiere)).localeCompare(String(filiereBadge(right.filiere)));
      }

      return String(left.groupName || '').localeCompare(String(right.groupName || ''));
    });
  }, [filteredStudents]);
  const hasTableFilters = useMemo(
    () => Object.values(tableFilters).some((value) => String(value || '').trim() !== ''),
    [tableFilters]
  );
  const activeFilterCount = useMemo(
    () => Object.values(tableFilters).filter((value) => String(value || '').trim() !== '').length,
    [tableFilters]
  );
  const shouldShowStudentsTable = students.length > 0;
  const sectionSummary = useMemo(() => {
    if (!students.length) {
      return "Aucun étudiant n'est encore enregistré. Ajoutez des étudiants pour alimenter les tableaux par groupe.";
    }

    if (!filteredStudents.length) {
      return "Aucun étudiant ne correspond à cette recherche. Modifiez les filtres pour afficher d'autres groupes.";
    }

    if (hasTableFilters) {
      return `${formatCount(groupedStudents.length, 'groupe visible', 'groupes visibles')} et ${formatCount(filteredStudents.length, 'étudiant visible', 'étudiants visibles')} avec mise à jour instantanée des tableaux.`;
    }

    return `Vue complète de ${formatCount(groupedStudents.length, 'groupe', 'groupes')} et ${formatCount(filteredStudents.length, 'étudiant', 'étudiants')} organisée automatiquement par groupe.`;
  }, [filteredStudents.length, groupedStudents.length, hasTableFilters, students.length]);
  const groupTableColumns = useMemo(() => ([
    {
      key: 'order',
      title: "N° d'ordre",
      headerClassName: 'table-col-order',
      cellClassName: 'table-col-order',
      render: (_row, index) => index + 1
    },
    {
      key: 'registration_number',
      title: "Numéro d'étudiant",
      headerClassName: 'table-col-registration',
      cellClassName: 'table-col-registration',
      render: (row) => row.registration_number
    },
    {
      key: 'full_name',
      title: 'Nom et prénom',
      headerClassName: 'table-col-name',
      cellClassName: 'table-col-name',
      render: (row) => row.full_name
    },
    {
      key: 'filiere',
      title: 'Filière',
      render: (row) => filiereBadge(row.filiere)
    },
    {
      key: 'study_year',
      title: "Niveau d'études",
      render: (row) => studyYearLabel(row.study_year)
    },
    {
      key: 'academic_year',
      title: 'Année académique',
      render: (row) => row.academic_year
    }
  ]), []);
  const shouldShowProgressionSelect = Number(form.study_year) > 1 || progressionCandidates.length > 0;

  const refreshStudents = async () => {
    const data = await window.etigesApi.listStudents({});
    setStudents(Array.isArray(data) ? data : []);
  };

  useEffect(() => {
    Promise.all([
      window.etigesApi.listPrograms(),
      window.etigesApi.listGroups({}),
      window.etigesApi.listStudents({})
    ]).then(([programData, groupsData, studentsData]) => {
      setPrograms(programData);
      setAllGroups(Array.isArray(groupsData) ? groupsData : []);
      setStudents(Array.isArray(studentsData) ? studentsData : []);
    });
  }, []);

  useEffect(() => {
    let isActive = true;

    window.etigesApi.listStudentProgressionCandidates({
      filiere: form.filiere,
      studyYear: Number(form.study_year),
      academicYear: form.academic_year
    }).then((candidates) => {
      if (!isActive) {
        return;
      }

      setProgressionCandidates(Array.isArray(candidates) ? candidates : []);
    }).catch(() => {
      if (!isActive) {
        return;
      }

      setProgressionCandidates([]);
    });

    return () => {
      isActive = false;
    };
  }, [form.filiere, form.study_year, form.academic_year]);

  useEffect(() => {
    if (!tableFilters.group_id) {
      return;
    }

    const selectedGroup = allGroups.find((group) => String(group.id) === String(tableFilters.group_id));
    if (!selectedGroup) {
      setTableFilters((prev) => ({ ...prev, group_id: '' }));
      return;
    }

    const nextFilters = {
      ...tableFilters,
      group_id: String(selectedGroup.id),
      filiere: selectedGroup.filiere,
      study_year: Number(selectedGroup.study_year),
      academic_year: selectedGroup.academic_year
    };

    if (
      nextFilters.filiere !== tableFilters.filiere
      || Number(nextFilters.study_year) !== Number(tableFilters.study_year)
      || nextFilters.academic_year !== tableFilters.academic_year
    ) {
      setTableFilters(nextFilters);
    }
  }, [allGroups, tableFilters, setTableFilters]);

  useEffect(() => {
    if (tableFilters.group_id || !tableFilters.filiere || !tableFilters.study_year) {
      return;
    }

    const duration = programs[tableFilters.filiere]?.duration;
    if (duration && Number(tableFilters.study_year) > Number(duration)) {
      setTableFilters((prev) => ({ ...prev, study_year: '' }));
    }
  }, [programs, tableFilters.filiere, tableFilters.group_id, tableFilters.study_year, setTableFilters]);

  useEffect(() => {
    setForm((prev) => {
      const selectedGroupExists = formGroups.some((group) => String(group.id) === String(prev.group_id));
      const nextGroupId = selectedGroupExists ? prev.group_id : (formGroups[0]?.id || '');

      if (String(nextGroupId) === String(prev.group_id)) {
        return prev;
      }

      return { ...prev, group_id: nextGroupId };
    });
  }, [formGroups]);

  useEffect(() => {
    setSelectedProgressionStudent('');
    setForm((prev) => ({ ...prev, source_student_id: '' }));
  }, [form.filiere, form.study_year, form.academic_year]);

  useEffect(() => {
    if (!selectedProgressionStudent) {
      return;
    }

    const selectedCandidateStillExists = progressionCandidates.some(
      (student) => String(student.id) === String(selectedProgressionStudent)
    );

    if (selectedCandidateStillExists) {
      return;
    }

    setSelectedProgressionStudent('');
    setForm((prev) => ({ ...prev, source_student_id: '' }));
  }, [progressionCandidates, selectedProgressionStudent]);

  useEffect(() => {
    let isActive = true;

    window.etigesApi.getStudentRegistrationSuggestion({
      lastName: form.last_name,
      firstName: form.first_name,
      filiere: form.filiere
    }).then((suggestion) => {
      if (!isActive || !suggestion) return;
      setRegistrationSuggestion({
        registrationNumber: suggestion.registrationNumber || '1',
        isExistingStudent: Boolean(suggestion.isExistingStudent),
        isAmbiguous: Boolean(suggestion.isAmbiguous)
      });
    });

    return () => {
      isActive = false;
    };
  }, [form.last_name, form.first_name, form.filiere]);

  const updateTableFilters = (nextPartial) => {
    const nextFilters = {
      ...tableFilters,
      ...nextPartial
    };

    if (Object.prototype.hasOwnProperty.call(nextPartial, 'group_id')) {
      const nextGroupId = String(nextPartial.group_id || '');

      if (!nextGroupId) {
        setTableFilters({
          ...nextFilters,
          group_id: ''
        });
        return;
      }

      const selectedGroup = allGroups.find((group) => String(group.id) === nextGroupId);
      if (selectedGroup) {
        setTableFilters({
          ...nextFilters,
          group_id: nextGroupId,
          filiere: selectedGroup.filiere,
          study_year: Number(selectedGroup.study_year),
          academic_year: selectedGroup.academic_year
        });
        return;
      }
    }

    let syncedFilters = { ...nextFilters };

    if (syncedFilters.filiere && syncedFilters.study_year) {
      const duration = programs[syncedFilters.filiere]?.duration || 1;
      if (Number(syncedFilters.study_year) > duration) {
        syncedFilters.study_year = '';
      }
    }

    if (syncedFilters.group_id) {
      const selectedGroup = allGroups.find((group) => String(group.id) === String(syncedFilters.group_id));
      const matchesSelectedGroup = selectedGroup
        && selectedGroup.filiere === syncedFilters.filiere
        && Number(selectedGroup.study_year) === Number(syncedFilters.study_year)
        && selectedGroup.academic_year === syncedFilters.academic_year;

      if (!matchesSelectedGroup) {
        syncedFilters.group_id = '';
      }
    }

    setTableFilters(syncedFilters);
  };

  const submit = async (event) => {
    event.preventDefault();
    setMessage('');

    try {
      await window.etigesApi.createStudent({
        ...form,
        registration_number: form.registration_number || registrationSuggestion.registrationNumber,
        study_year: Number(form.study_year),
        group_id: Number(form.group_id),
        source_student_id: form.source_student_id ? Number(form.source_student_id) : null
      });
      setMessage("L'étudiant a été enregistré avec succès.");
      setSelectedProgressionStudent('');
      setForm((prev) => ({
        ...prev,
        last_name: '',
        first_name: '',
        registration_number: '',
        source_student_id: ''
      }));
      refreshStudents();
    } catch (error) {
      setMessage(error?.message || "Impossible d'enregistrer cet étudiant.");
    }
  };

  return (
    <section>
      <div className="page-header">
        <div>
          <p className="eyebrow">Étudiants</p>
          <h2>Gestion des étudiants</h2>
        </div>
      </div>

      <div className="stacked-sections">
        <form className="panel form-panel student-form-panel" onSubmit={submit}>
          <div className="student-form-grid">
            <label className="field-box">
              <span className="friendly-field-label">Nom</span>
              <input
                value={form.last_name}
                onChange={(event) => {
                  setSelectedProgressionStudent('');
                  setForm({ ...form, last_name: event.target.value, source_student_id: '' });
                }}
              />
            </label>
            <label className="field-box">
              <span className="friendly-field-label">Prénom</span>
              <input
                value={form.first_name}
                onChange={(event) => {
                  setSelectedProgressionStudent('');
                  setForm({ ...form, first_name: event.target.value, source_student_id: '' });
                }}
              />
            </label>
            {shouldShowProgressionSelect && (
              <label className="field-box field-box--wide">
                <span className="friendly-field-label">Étudiant éligible pour {studyYearLabel(Number(form.study_year))}</span>
                <AppSelect
                  value={selectedProgressionStudent}
                  onChange={(event) => {
                    const selectedStudent = progressionCandidates.find(
                      (student) => String(student.id) === String(event.target.value)
                    );

                    setSelectedProgressionStudent(event.target.value);

                    if (!selectedStudent) {
                      setForm((prev) => ({ ...prev, source_student_id: '' }));
                      return;
                    }

                    setForm((prev) => ({
                      ...prev,
                      last_name: selectedStudent.lastName || '',
                      first_name: selectedStudent.firstName || '',
                      registration_number: selectedStudent.registrationNumber,
                      source_student_id: selectedStudent.id
                    }));
                  }}
                >
                  <option value="">Sélectionner un étudiant compatible</option>
                  {progressionCandidates.map((student) => (
                    <option key={student.id} value={student.id}>
                      {`${student.registrationNumber} - ${student.fullName} (${student.status}${student.progressionType === 'repeat' ? ' / redoublement' : ' / passage'})`}
                    </option>
                  ))}
                </AppSelect>
                <small>
                  {progressionCandidates.length
                    ? `${progressionCandidates.length} étudiant${progressionCandidates.length > 1 ? 's' : ''} respectent déjà la progression logique pour ${form.academic_year}.`
                    : "Aucun étudiant éligible n'a été trouvé pour cette combinaison niveau / année académique."}
                </small>
              </label>
            )}
            <label className="field-box field-box--wide">
              <span className="friendly-field-label">Numéro d'inscription</span>
              <input
                value={form.registration_number}
                placeholder={registrationSuggestion.registrationNumber}
                onChange={(event) => {
                  setSelectedProgressionStudent('');
                  setForm({ ...form, registration_number: event.target.value, source_student_id: '' });
                }}
              />
              <small>
                {registrationSuggestion.isAmbiguous
                  ? "Plusieurs étudiants portent le même nom dans cette filière. Veuillez saisir le numéro manuellement ou sélectionner l'étudiant de l'année précédente."
                  : registrationSuggestion.isExistingStudent
                  ? `Numéro d'inscription existant : ${registrationSuggestion.registrationNumber}`
                  : `Numéro d'inscription proposé : ${registrationSuggestion.registrationNumber}`}
              </small>
            </label>
            <label className="field-box">
              <span className="friendly-field-label">Filière</span>
              <AppSelect
                value={form.filiere}
                onChange={(event) => setForm((prev) => ({
                  ...prev,
                  filiere: event.target.value,
                  study_year: 1,
                  source_student_id: ''
                }))}
              >
                <option value="polyvalent">{filiereBadge('polyvalent')}</option>
                <option value="auxiliaire">{filiereBadge('auxiliaire')}</option>
                <option value="aide_soignant">{filiereBadge('aide_soignant')}</option>
              </AppSelect>
            </label>
            <label className="field-box">
              <span className="friendly-field-label">Niveau d'études</span>
              <AppSelect value={form.study_year} onChange={(event) => setForm({ ...form, study_year: Number(event.target.value) })}>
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
            <label className="field-box">
              <span className="friendly-field-label">Groupe</span>
              <AppSelect value={form.group_id} onChange={(event) => setForm({ ...form, group_id: event.target.value })}>
                {!formGroups.length && <option value="">Aucun groupe disponible</option>}
                {formGroups.map((group) => <option key={group.id} value={group.id}>{group.name}</option>)}
              </AppSelect>
            </label>
          </div>
          {message && <div className="alert info">{message}</div>}
          <div className="form-actions">
            <button className="primary-button" disabled={!form.group_id}>Enregistrer</button>
          </div>
        </form>

        <div className="panel student-directory-panel">
          <div className="student-directory-hero">
            <div className="student-directory-hero__copy">
              <span className="student-directory-badge">
                <LayoutList size={16} strokeWidth={2.4} />
                Liste des groupes et étudiants
              </span>
              <h3>Tableaux des groupes</h3>
              <p className="muted">{sectionSummary}</p>
            </div>

            <div className="student-directory-stats">
              <article className="student-directory-stat">
                <span className="student-directory-stat__icon">
                  <LayoutList size={18} strokeWidth={2.4} />
                </span>
                <div>
                  <strong>{groupedStudents.length}</strong>
                  <p>Groupes visibles</p>
                  <small>{allGroups.length} groupe{allGroups.length > 1 ? 's' : ''} au total</small>
                </div>
              </article>

              <article className="student-directory-stat">
                <span className="student-directory-stat__icon">
                  <UsersRound size={18} strokeWidth={2.4} />
                </span>
                <div>
                  <strong>{filteredStudents.length}</strong>
                  <p>Étudiants visibles</p>
                  <small>{students.length} étudiant{students.length > 1 ? 's' : ''} enregistré{students.length > 1 ? 's' : ''}</small>
                </div>
              </article>

              <article className="student-directory-stat">
                <span className="student-directory-stat__icon">
                  <SlidersHorizontal size={18} strokeWidth={2.4} />
                </span>
                <div>
                  <strong>{activeFilterCount}</strong>
                  <p>Filtres actifs</p>
                  <small>Recherche, filière, niveau, année ou groupe</small>
                </div>
              </article>
            </div>
          </div>

          <div className="student-directory-toolbar">
            <div className="student-directory-toolbar__head">
              <div className="student-directory-toolbar__title">
                <span className="student-directory-toolbar__icon">
                  <SlidersHorizontal size={18} strokeWidth={2.4} />
                </span>
                <div>
                  <h4>Recherche et filtres</h4>
                  <p className="muted">Affinez la liste par filière, niveau, année académique, groupe ou numéro d'étudiant.</p>
                </div>
              </div>
            </div>

            <div className="student-directory-filter-grid">
              <label className="field-box student-directory-filter student-directory-filter--search">
                <span className="friendly-field-label">Recherche rapide</span>
                <div className="input-with-icon">
                  <Search size={18} strokeWidth={2.3} />
                  <input
                    value={tableFilters.query}
                    placeholder="Nom, prénom ou numéro d'étudiant"
                    onChange={(event) => updateTableFilters({ query: event.target.value })}
                  />
                </div>
              </label>

              <label className="field-box student-directory-filter">
                <span className="friendly-field-label">Filière</span>
                <AppSelect
                  value={tableFilters.filiere}
                  onChange={(event) => updateTableFilters({ filiere: event.target.value })}
                >
                  <option value="">Toutes les filières</option>
                  {Object.keys(programs).map((key) => (
                    <option key={key} value={key}>{filiereBadge(key)}</option>
                  ))}
                </AppSelect>
              </label>

              <label className="field-box student-directory-filter">
                <span className="friendly-field-label">Niveau d'études</span>
                <AppSelect
                  value={String(tableFilters.study_year || '')}
                  onChange={(event) => updateTableFilters({ study_year: event.target.value ? Number(event.target.value) : '' })}
                >
                  <option value="">Tous les niveaux</option>
                  {tableYears.map((year) => (
                    <option key={year} value={year}>{studyYearLabel(year)}</option>
                  ))}
                </AppSelect>
              </label>

              <label className="field-box student-directory-filter">
                <span className="friendly-field-label">Année académique</span>
                <AcademicYearInput
                  value={tableFilters.academic_year}
                  onChange={(academicYear) => updateTableFilters({ academic_year: academicYear })}
                  allowEmpty
                  emptyLabel="Toutes les années"
                />
              </label>

              <label className="field-box student-directory-filter">
                <span className="friendly-field-label">Groupe</span>
                <AppSelect
                  value={String(tableFilters.group_id || '')}
                  onChange={(event) => updateTableFilters({ group_id: event.target.value })}
                >
                  <option value="">Tous les groupes</option>
                  {filteredGroupOptions.map((group) => (
                    <option key={group.id} value={group.id}>
                      {`${group.name} - ${filiereBadge(group.filiere)} / ${studyYearLabel(group.study_year)} / ${group.academic_year}`}
                    </option>
                  ))}
                </AppSelect>
              </label>
            </div>
          </div>

          {shouldShowStudentsTable ? (
            groupedStudents.length > 0 ? (
              <div className="student-group-list">
                {groupedStudents.map((group) => (
                  <section key={group.key} className="student-group-card">
                    <div className="student-group-card__header">
                      <div className="student-group-card__title-block">
                        <p className="student-group-card__eyebrow">Groupe</p>
                        <h4>{group.groupName}</h4>
                      </div>
                      <div className="student-group-card__meta">
                        <span className="student-group-card__pill">
                          {group.rows.length} étudiant{group.rows.length > 1 ? 's' : ''}
                        </span>
                        <span className="student-group-card__pill">{filiereBadge(group.filiere)}</span>
                        <span className="student-group-card__pill">{studyYearLabel(group.study_year)}</span>
                        <span className="student-group-card__pill">{group.academic_year}</span>
                      </div>
                    </div>
                    <DataTable compact columns={groupTableColumns} rows={group.rows} />
                  </section>
                ))}
              </div>
            ) : (
              <div className="student-directory-empty">
                <h4>Aucun résultat pour cette recherche</h4>
                <p className="muted">
                  Aucun groupe avec étudiants n'a été trouvé pour les filtres sélectionnés.
                  Essayez de vider un critère ou de changer la recherche.
                </p>
              </div>
            )
          ) : (
            <div className="student-directory-empty">
              <h4>Aucun étudiant disponible</h4>
              <p className="muted">
                Commencez par enregistrer des étudiants et les affecter à des groupes pour afficher les tableaux.
              </p>
            </div>
          )}
        </div>
      </div>
    </section>
  );
}
