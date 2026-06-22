import { useEffect, useRef, useState } from 'react';
import { FileSpreadsheet, Printer } from 'lucide-react';
import JuryMembersTable from '../components/JuryMembersTable';
import logoBlanc from '../assets/logo-blanc.png';
import FilterBar, { buildDefaultFilters, normalizeFilters } from '../components/FilterBar';
import HorizontalScrollFrame from '../components/HorizontalScrollFrame';
import useAcademicYearJuryMembers from '../hooks/useAcademicYearJuryMembers';
import useSessionState from '../hooks/useSessionState';
import {
  printGradeMatrixDocument,
  printIndividualWorkDocument
} from '../lib/printDocuments';
import {
  examTypeLabel,
  filiereBadge,
  formatScore,
  formatScoreInput,
  parseScoreValue,
  sanitizeScoreInput,
  studyYearLabel,
  supportsIndividualWork
} from '../lib/helpers';

const INVALID_SCORE_MESSAGE = 'La note doit être comprise entre 0 et 20.';
const GRADES_FILTERS_STORAGE_KEY = 'etiges:grades:filters';
const AUTO_SAVE_DELAY_MS = 400;

function getScoreError(value) {
  const normalizedValue = sanitizeScoreInput(value);
  if (!normalizedValue || normalizedValue.endsWith(',')) {
    return '';
  }

  const numericValue = parseScoreValue(normalizedValue);
  if (!Number.isFinite(numericValue) || numericValue < 0 || numericValue > 20) {
    return INVALID_SCORE_MESSAGE;
  }

  return '';
}

function prepareScoreForSave(value, { allowTrailingSeparator = false } = {}) {
  const normalizedValue = sanitizeScoreInput(value);
  const error = getScoreError(normalizedValue);

  if (error) {
    return {
      normalizedValue,
      score: null,
      status: 'invalid',
      error
    };
  }

  if (!normalizedValue) {
    return {
      normalizedValue: '',
      score: null,
      status: 'empty',
      error: ''
    };
  }

  const numericValue = parseScoreValue(normalizedValue, { allowTrailingSeparator });
  if (numericValue === null) {
    return {
      normalizedValue,
      score: null,
      status: allowTrailingSeparator ? 'empty' : 'incomplete',
      error: ''
    };
  }

  if (!Number.isFinite(numericValue) || numericValue < 0 || numericValue > 20) {
    return {
      normalizedValue,
      score: null,
      status: 'invalid',
      error: INVALID_SCORE_MESSAGE
    };
  }

  return {
    normalizedValue,
    score: numericValue,
    status: 'valid',
    error: ''
  };
}

function roundScore(value) {
  return Math.round((Number(value) || 0) * 100) / 100;
}

function normalizeScoreValue(value) {
  const numericValue = parseScoreValue(value, { allowTrailingSeparator: true });
  if (!Number.isFinite(numericValue)) {
    return 0;
  }

  return numericValue;
}

function normalizeNullableScoreValue(value) {
  const numericValue = parseScoreValue(value, { allowTrailingSeparator: true });
  if (!Number.isFinite(numericValue)) {
    return null;
  }

  return numericValue;
}

function computeCoefficientAverage(items) {
  let total = 0;
  let coefficientTotal = 0;

  items.forEach((item) => {
    const coefficient = Number(item.coefficient || 0);
    total += normalizeScoreValue(item.value) * coefficient;
    coefficientTotal += coefficient;
  });

  return coefficientTotal ? roundScore(total / coefficientTotal) : 0;
}

function computeExamAverage(subjects, grades) {
  const bySubject = new Map(grades.map((grade) => [grade.subjectId, normalizeScoreValue(grade.value)]));
  return computeCoefficientAverage(
    subjects.map((subject) => ({
      coefficient: subject.coefficient,
      value: bySubject.get(subject.id) || 0
    }))
  );
}

function clearPendingTimers(timersRef) {
  timersRef.current.forEach((timeoutId) => clearTimeout(timeoutId));
  timersRef.current.clear();
}

function formatAcademicYearForReport(value) {
  return String(value || '').trim().replace(/\//g, '-');
}

function buildStudyYearReportLabel(year) {
  const numericYear = Number(year);

  if (!Number.isFinite(numericYear) || numericYear < 1) {
    return String(studyYearLabel(year) || '').trim().toUpperCase();
  }

  if (numericYear === 1) {
    return '1RE ANNÉE';
  }

  return `${numericYear}ÈME ANNÉE`;
}

function buildGradeReportTitle(examType) {
  return `TABLEAU RÉCAPITULATIF DES ${String(examTypeLabel(examType) || '').trim().toUpperCase()} DE FIN DE CURSUS DE FORMATION`;
}

function buildGradeReportSubtitle(group) {
  const studyYearText = buildStudyYearReportLabel(group?.study_year);
  const filiereText = String(filiereBadge(group?.filiere) || '').trim().toUpperCase();
  const groupNameText = String(group?.name || '').trim().toUpperCase();
  const academicYearText = formatAcademicYearForReport(group?.academic_year);

  return [studyYearText, filiereText, groupNameText ? `/${groupNameText}` : '', academicYearText]
    .filter(Boolean)
    .join(' ')
    .replace(/\s+/g, ' ')
    .trim();
}

function GradeMatrixHeader({ group, examType }) {
  return (
    <div className="section-title-row grade-panel__heading">
      <div className="grade-panel__brand">
        <img
          className="grade-panel__logo"
          src={logoBlanc}
          alt="ETIGES"
        />
        <div>
          <h3>{buildGradeReportTitle(examType)}</h3>
          <p className="grade-report-title__subtitle">{buildGradeReportSubtitle(group)}</p>
          <p className="muted">Les notes saisies dans ce tableau alimentent les résultats semestriels, annuels et le relevé final du diplôme. Le travail individuel est saisi dans un bloc distinct.</p>
        </div>
      </div>
    </div>
  );
}

function IndividualWorkHeader({ group }) {
  return (
    <div className="section-title-row">
      <div className="grade-panel__brand">
        <img
          className="grade-panel__logo"
          src={logoBlanc}
          alt="ETIGES"
        />
        <div>
          <h3>Travail individuel / TIFF - {group.name}</h3>
        </div>
      </div>
    </div>
  );
}

function ScoreField({ value, error, onChange, onBlur }) {
  return (
    <div className="grade-score-field">
      <input
        className={error ? 'grade-score-field__input grade-score-field__input--error' : 'grade-score-field__input'}
        type="text"
        inputMode="decimal"
        autoComplete="off"
        placeholder="0,00"
        aria-invalid={Boolean(error)}
        value={value}
        onChange={onChange}
        onBlur={onBlur}
      />
      {error && <div className="grade-score-field__error">{error}</div>}
    </div>
  );
}

function GradeMatrix({ group, subjects, rows, examType, onSave, juryMembers, onPrint }) {
  const [draft, setDraft] = useState({});
  const [errors, setErrors] = useState({});
  const pendingSavesRef = useRef(new Map());

  useEffect(() => {
    setDraft({});
    setErrors({});
    return () => {
      clearPendingTimers(pendingSavesRef);
    };
  }, [group.id, examType]);

  const setFieldError = (key, error) => {
    setErrors((prev) => {
      if (!error) {
        if (!prev[key]) {
          return prev;
        }

        const next = { ...prev };
        delete next[key];
        return next;
      }

      if (prev[key] === error) {
        return prev;
      }

      return { ...prev, [key]: error };
    });
  };

  const clearPendingSave = (key) => {
    const timeoutId = pendingSavesRef.current.get(key);
    if (timeoutId !== undefined) {
      clearTimeout(timeoutId);
      pendingSavesRef.current.delete(key);
    }
  };

  const persistField = async ({ studentId, subjectId, value, key }) => {
    try {
      await onSave({
        studentId,
        subjectId,
        examType,
        score: value
      });
      return true;
    } catch (saveError) {
      setFieldError(key, saveError?.message || "Impossible d'enregistrer cette note.");
      return false;
    }
  };

  const scheduleSave = ({ studentId, subjectId, value, key }) => {
    clearPendingSave(key);
    pendingSavesRef.current.set(
      key,
      window.setTimeout(() => {
        pendingSavesRef.current.delete(key);
        void persistField({ studentId, subjectId, value, key });
      }, AUTO_SAVE_DELAY_MS)
    );
  };

  const flushSave = async ({ studentId, subjectId, value, key }) => {
    clearPendingSave(key);
    return persistField({ studentId, subjectId, value, key });
  };

  const updateField = (studentId, subjectId, value) => {
    const key = `${studentId}_${subjectId}`;
    const normalizedValue = sanitizeScoreInput(value);
    const preparedValue = prepareScoreForSave(normalizedValue);
    setDraft((prev) => ({ ...prev, [key]: normalizedValue }));
    setFieldError(key, preparedValue.error);

    if (preparedValue.status === 'invalid' || preparedValue.status === 'incomplete') {
      clearPendingSave(key);
      return;
    }

    scheduleSave({ studentId, subjectId, value: preparedValue.score, key });
  };

  const resolveValue = (row, subjectId) => {
    const key = `${row.student.id}_${subjectId}`;
    if (draft[key] !== undefined) {
      return draft[key];
    }
    return formatScoreInput(row.grades.find((grade) => grade.subjectId === subjectId)?.value ?? '');
  };

  const resolveNumericValue = (row, subjectId) => normalizeScoreValue(resolveValue(row, subjectId));

  const resolveAverage = (row) => computeCoefficientAverage(
    subjects.map((subject) => ({
      coefficient: subject.coefficient,
      value: resolveNumericValue(row, subject.id)
    }))
  );

  const buildPrintableRows = () => rows.map((row) => ({
    ...row,
    grades: subjects.map((subject) => ({
      subjectId: subject.id,
      value: normalizeNullableScoreValue(resolveValue(row, subject.id))
    }))
  }));

  const classSubjectAverages = subjects.map((subject) => {
    if (!rows.length) {
      return 0;
    }

    const total = rows.reduce((sum, row) => sum + resolveNumericValue(row, subject.id), 0);
    return roundScore(total / rows.length);
  });

  const classAverage = computeCoefficientAverage(
    subjects.map((subject, index) => ({
      coefficient: subject.coefficient,
      value: classSubjectAverages[index]
    }))
  );

  const minTableWidth = 72 + 120 + 320 + (subjects.length * 148) + 120 + 160;

  return (
    <section className="panel grade-panel">
      <GradeMatrixHeader group={group} examType={examType} />

      <div className="grade-panel__toolbar">
        <div className="grade-panel__toolbar-copy">
          <strong>{group.name}</strong>
          <span>{examTypeLabel(examType)} / {rows.length} étudiant(s)</span>
        </div>
        <button
          type="button"
          className="secondary-button secondary-button--panel table-print-button"
          onClick={() => onPrint?.(buildPrintableRows())}
        >
          <Printer size={18} strokeWidth={2.2} />
          Imprimer
        </button>
      </div>

      <HorizontalScrollFrame
        viewportClassName="matrix-scroll"
        fullscreenBeforeContent={<GradeMatrixHeader group={group} examType={examType} />}
        fullscreenAfterContent={<JuryMembersTable members={juryMembers} academicYear={group?.academic_year} />}
      >
        <table className="grade-entry-table" style={{ minWidth: `${minTableWidth}px` }}>
          <thead>
            <tr>
              <th rowSpan="2" className="grade-entry-table__fixed grade-entry-table__order">N° d'ordre</th>
              <th rowSpan="2" className="grade-entry-table__fixed grade-entry-table__registration">N° d'inscription</th>
              <th rowSpan="2" className="grade-entry-table__fixed grade-entry-table__name">Nom et prénom</th>
              {subjects.map((subject) => (
                <th key={subject.id} className="grade-entry-table__subject">
                  <span>{subject.name}</span>
                </th>
              ))}
              <th rowSpan="2" className="grade-entry-table__average-heading">Moyenne Générale</th>
              <th rowSpan="2" className="grade-entry-table__jury-observation">Observation Jury</th>
            </tr>
            <tr>
              {subjects.map((subject) => (
                <th key={`${subject.id}_coef`} className="grade-entry-table__coef">
                  Coef. {subject.coefficient}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {rows.map((row, index) => (
              <tr key={row.student.id}>
                <td className="grade-entry-table__order">{row.order || index + 1}</td>
                <td className="grade-entry-table__registration">{row.student.registration_number}</td>
                <td className="grade-entry-table__student-name">{row.student.full_name}</td>
                {subjects.map((subject) => (
                  <td key={`${row.student.id}_${subject.id}`} className="grade-entry-table__input-cell">
                    <ScoreField
                      value={resolveValue(row, subject.id)}
                      error={errors[`${row.student.id}_${subject.id}`]}
                      onChange={(event) => updateField(row.student.id, subject.id, event.target.value)}
                      onBlur={async (event) => {
                        const key = `${row.student.id}_${subject.id}`;
                        const preparedValue = prepareScoreForSave(event.target.value, { allowTrailingSeparator: true });

                        if (preparedValue.status === 'invalid') {
                          setFieldError(key, preparedValue.error);
                          clearPendingSave(key);
                          return;
                        }

                        setFieldError(key, '');
                        const didSave = await flushSave({
                          studentId: row.student.id,
                          subjectId: subject.id,
                          value: preparedValue.score,
                          key
                        });

                        if (didSave) {
                          setDraft((prev) => ({
                            ...prev,
                            [key]: preparedValue.status === 'empty' ? '' : formatScoreInput(preparedValue.score)
                          }));
                        }
                      }}
                    />
                  </td>
                ))}
                <td className="grade-entry-table__average">{formatScore(resolveAverage(row))}</td>
                <td className="grade-entry-table__jury-observation" />
              </tr>
            ))}
          </tbody>
          <tfoot>
            <tr className="grade-entry-table__class-average-row">
              <td colSpan="3" className="grade-entry-table__class-average-label">Moyenne de la classe</td>
              {classSubjectAverages.map((average, index) => (
                <td key={`class_average_${subjects[index]?.id || index}`} className="grade-entry-table__class-average-value">
                  {formatScore(average)}
                </td>
              ))}
              <td className="grade-entry-table__average grade-entry-table__class-average-value">{formatScore(classAverage)}</td>
              <td className="grade-entry-table__jury-observation grade-entry-table__class-average-observation" />
            </tr>
          </tfoot>
        </table>
      </HorizontalScrollFrame>

      <JuryMembersTable members={juryMembers} academicYear={group?.academic_year} />
    </section>
  );
}

function IndividualWorkMatrix({ group, rows, onSave, juryMembers, onPrint }) {
  const [draft, setDraft] = useState({});
  const [errors, setErrors] = useState({});
  const pendingSavesRef = useRef(new Map());

  useEffect(() => {
    setDraft({});
    setErrors({});
    return () => {
      clearPendingTimers(pendingSavesRef);
    };
  }, [group.id]);

  const setFieldError = (key, error) => {
    setErrors((prev) => {
      if (!error) {
        if (!prev[key]) {
          return prev;
        }

        const next = { ...prev };
        delete next[key];
        return next;
      }

      if (prev[key] === error) {
        return prev;
      }

      return { ...prev, [key]: error };
    });
  };

  const clearPendingSave = (key) => {
    const timeoutId = pendingSavesRef.current.get(key);
    if (timeoutId !== undefined) {
      clearTimeout(timeoutId);
      pendingSavesRef.current.delete(key);
    }
  };

  const persistField = async ({ studentId, value }) => {
    try {
      await onSave({
        studentId,
        score: value
      });
      return true;
    } catch (saveError) {
      setFieldError(studentId, saveError?.message || "Impossible d'enregistrer cette note.");
      return false;
    }
  };

  const scheduleSave = ({ studentId, value }) => {
    clearPendingSave(studentId);
    pendingSavesRef.current.set(
      studentId,
      window.setTimeout(() => {
        pendingSavesRef.current.delete(studentId);
        void persistField({ studentId, value });
      }, AUTO_SAVE_DELAY_MS)
    );
  };

  const flushSave = async ({ studentId, value }) => {
    clearPendingSave(studentId);
    return persistField({ studentId, value });
  };

  const resolveValue = (row) => {
    if (draft[row.studentId] !== undefined) {
      return draft[row.studentId];
    }
    return formatScoreInput(row.score ?? '');
  };

  const buildPrintableRows = () => rows.map((row) => ({
    ...row,
    score: normalizeNullableScoreValue(resolveValue(row))
  }));

  const minTableWidth = 72 + 110 + 320 + 150;

  return (
    <section className="panel grade-panel">
      <div className="section-title-row">
        <div className="grade-panel__brand">
          <img
            className="grade-panel__logo"
            src={logoBlanc}
            alt="ETIGES"
          />
          <div>
          <h3>Travail individuel / TIFF - {group.name}</h3>
          </div>
        </div>
      </div>

      <div className="grade-panel__toolbar">
        <div className="grade-panel__toolbar-copy">
          <strong>{group.name}</strong>
          <span>Travail individuel / TIFF / {rows.length} étudiant(s)</span>
        </div>
        <button
          type="button"
          className="secondary-button secondary-button--panel table-print-button"
          onClick={() => onPrint?.(buildPrintableRows())}
        >
          <Printer size={18} strokeWidth={2.2} />
          Imprimer
        </button>
      </div>

      <HorizontalScrollFrame
        viewportClassName="matrix-scroll"
        fullscreenBeforeContent={<IndividualWorkHeader group={group} />}
      >
        <table className="grade-entry-table grade-entry-table--simple" style={{ minWidth: `${minTableWidth}px` }}>
          <thead>
            <tr>
              <th className="grade-entry-table__fixed grade-entry-table__order">N° d'ordre</th>
              <th className="grade-entry-table__fixed grade-entry-table__registration">N° d'inscription</th>
              <th className="grade-entry-table__fixed grade-entry-table__name">Nom et prénom</th>
              <th>TIFF / NSTI</th>
            </tr>
          </thead>
          <tbody>
            {rows.map((row, index) => (
              <tr key={row.studentId}>
                <td className="grade-entry-table__order">{row.order || index + 1}</td>
                <td className="grade-entry-table__registration">{row.registrationNumber}</td>
                <td className="grade-entry-table__student-name">{row.fullName}</td>
                <td className="grade-entry-table__input-cell">
                  <ScoreField
                    value={resolveValue(row)}
                    error={errors[row.studentId]}
                    onChange={(event) => {
                      const nextValue = sanitizeScoreInput(event.target.value);
                      const preparedValue = prepareScoreForSave(nextValue);
                      setDraft((prev) => ({ ...prev, [row.studentId]: nextValue }));
                      setFieldError(row.studentId, preparedValue.error);

                      if (preparedValue.status === 'invalid' || preparedValue.status === 'incomplete') {
                        clearPendingSave(row.studentId);
                        return;
                      }

                      scheduleSave({ studentId: row.studentId, value: preparedValue.score });
                    }}
                    onBlur={async (event) => {
                      const preparedValue = prepareScoreForSave(event.target.value, { allowTrailingSeparator: true });

                      if (preparedValue.status === 'invalid') {
                        setFieldError(row.studentId, preparedValue.error);
                        clearPendingSave(row.studentId);
                        return;
                      }

                      setFieldError(row.studentId, '');
                      const didSave = await flushSave({
                        studentId: row.studentId,
                        value: preparedValue.score
                      });

                      if (didSave) {
                        setDraft((prev) => ({
                          ...prev,
                          [row.studentId]: preparedValue.status === 'empty' ? '' : formatScoreInput(preparedValue.score)
                        }));
                      }
                    }}
                  />
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </HorizontalScrollFrame>

      <JuryMembersTable members={juryMembers} academicYear={group?.academic_year} />
    </section>
  );
}

export default function GradesPage() {
  const [filters, setFilters] = useSessionState(
    GRADES_FILTERS_STORAGE_KEY,
    () => buildDefaultFilters(true),
    { normalize: (value) => normalizeFilters(value, true) }
  );
  const [groups, setGroups] = useState([]);
  const [groupTables, setGroupTables] = useState([]);
  const [individualWorkTables, setIndividualWorkTables] = useState([]);
  const [message, setMessage] = useState('');
  const [error, setError] = useState('');
  const juryMembers = useAcademicYearJuryMembers(filters?.academicYear);

  const loadData = async (nextFilters) => {
    if (!nextFilters) return;

    const groupsList = (await window.etigesApi.listGroups({
      groupId: nextFilters.groupId,
      filiere: nextFilters.filiere,
      studyYear: nextFilters.studyYear,
      academicYear: nextFilters.academicYear
    })).filter((group) => String(group?.name || '').trim());

    setGroups(groupsList);

    const tables = await Promise.all(
      groupsList.map(async (group) => ({
        group,
        ...(await window.etigesApi.getGroupGrades({ groupId: group.id, examType: nextFilters.examType }))
      }))
    );

    setGroupTables(tables);

    const shouldLoadIndividualWork = supportsIndividualWork(nextFilters.filiere, nextFilters.studyYear);
    if (shouldLoadIndividualWork) {
      const workTables = await Promise.all(
        groupsList.map(async (group) => ({
          group,
          ...(await window.etigesApi.getGroupIndividualWorkScores({ groupId: group.id }))
        }))
      );
      setIndividualWorkTables(workTables);
    } else {
      setIndividualWorkTables([]);
    }
  };

  useEffect(() => {
    loadData(filters);
  }, [filters]);

  const save = async (payload) => {
    await window.etigesApi.saveGrade(payload);
    const nextValue = normalizeNullableScoreValue(payload.score);

    setGroupTables((prev) => prev.map((table) => {
      const hasStudent = table.rows.some((row) => row.student.id === payload.studentId);
      if (!hasStudent) {
        return table;
      }

      return {
        ...table,
        rows: table.rows.map((row) => {
          if (row.student.id !== payload.studentId) {
            return row;
          }

          const hasGrade = row.grades.some((grade) => grade.subjectId === payload.subjectId);
          const nextGrades = hasGrade
            ? row.grades.map((grade) => (
                grade.subjectId === payload.subjectId
                  ? { ...grade, value: nextValue }
                  : grade
              ))
            : [...row.grades, { subjectId: payload.subjectId, value: nextValue }];

          return {
            ...row,
            grades: nextGrades,
            average: computeExamAverage(table.subjects, nextGrades)
          };
        })
      };
    }));

    setMessage('Enregistrement automatique effectué avec succès.');
  };

  const saveIndividualWork = async (payload) => {
    await window.etigesApi.saveIndividualWorkScore(payload);
    const nextValue = normalizeNullableScoreValue(payload.score);

    setIndividualWorkTables((prev) => prev.map((table) => ({
      ...table,
      rows: table.rows.map((row) => (
        row.studentId === payload.studentId
          ? { ...row, score: nextValue }
          : row
      ))
    })));

    setMessage('La note de travail individuel a été enregistrée avec succès.');
  };

  const showIndividualWork = filters ? supportsIndividualWork(filters.filiere, filters.studyYear) : false;
  const canExport = groupTables.length > 0 || (showIndividualWork && individualWorkTables.length > 0);

  const exportGrades = async () => {
    if (!filters || !canExport) {
      return;
    }

    setError('');
    setMessage('');

    try {
      const result = await window.etigesApi.exportGradesWorkbook({
        filters,
        examTypeLabel: examTypeLabel(filters.examType),
        filiereLabel: filiereBadge(filters.filiere),
        studyYearLabel: studyYearLabel(filters.studyYear),
        gradeTables: groupTables,
        juryMembers,
        showIndividualWork,
        individualWorkTables
      });

      if (result?.canceled) {
        return;
      }

      setMessage(`Export Excel terminé : ${result?.filePath || 'fichier enregistré'}`);
    } catch (exportError) {
      setError(exportError?.message || "Impossible d'exporter les notes vers Excel.");
    }
  };

  const handlePrintGradeTable = async (table, printableRows) => {
    setError('');
    setMessage('');

    try {
      const result = await printGradeMatrixDocument({
        group: table.group,
        subjects: table.subjects,
        rows: printableRows,
        juryMembers,
        examTypeLabel: examTypeLabel(filters?.examType)
      });

      if (result?.canceled) {
        return;
      }

      setMessage(`Aperçu ouvert pour le groupe ${table.group?.name || '-'}.`);
    } catch (printError) {
      setError(printError?.message || "Impossible d'imprimer ce tableau de notes.");
    }
  };

  const handlePrintIndividualWorkTable = async (table, printableRows) => {
    setError('');
    setMessage('');

    try {
      const result = await printIndividualWorkDocument({
        group: table.group,
        rows: printableRows,
        juryMembers
      });

      if (result?.canceled) {
        return;
      }

      setMessage(`Aperçu ouvert pour le travail individuel du groupe ${table.group?.name || '-'}.`);
    } catch (printError) {
      setError(printError?.message || "Impossible d'imprimer ce tableau du travail individuel.");
    }
  };

  return (
    <section>
      <div className="page-header">
        <div className="section-title-row">
          <div>
            <p className="eyebrow">Notes</p>
            <h2>Saisie des notes par groupe</h2>
            {filters && (
              <p className="muted">{filiereBadge(filters.filiere)} / {studyYearLabel(filters.studyYear)} / {filters.academicYear}</p>
            )}
          </div>
        </div>
      </div>

      <div className="panel">
        <FilterBar includeExamType value={filters} onChange={setFilters} />
        <div className="section-title-row section-title-row--end">
          <button
            type="button"
            className="secondary-button secondary-button--panel"
            onClick={exportGrades}
            disabled={!canExport}
          >
            <FileSpreadsheet size={18} strokeWidth={2.2} />
            Exporter vers Excel
          </button>
        </div>
        {message && <div className="alert info">{message}</div>}
        {error && <div className="alert error">{error}</div>}
      </div>

      <div className="stacked-sections">
        {groups.length === 0 ? (
          <div className="panel">
            <p className="muted">Aucun groupe n'a été trouvé pour cette sélection.</p>
          </div>
        ) : (
          <>
            {groupTables.map((table) => (
              <GradeMatrix
                key={`${table.group.id}_${filters.examType}`}
                {...table}
                examType={filters.examType}
                onSave={save}
                juryMembers={juryMembers}
                onPrint={(printableRows) => handlePrintGradeTable(table, printableRows)}
              />
            ))}
            {showIndividualWork && individualWorkTables.map((table) => (
              <IndividualWorkMatrix
                key={`individual_work_${table.group.id}`}
                {...table}
                onSave={saveIndividualWork}
                juryMembers={juryMembers}
                onPrint={(printableRows) => handlePrintIndividualWorkTable(table, printableRows)}
              />
            ))}
          </>
        )}
      </div>
    </section>
  );
}

