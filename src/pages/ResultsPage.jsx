import { useEffect, useMemo, useState } from 'react';
import {
  FileSpreadsheet,
  FolderKanban,
  Printer,
  ShieldCheck,
  UsersRound
} from 'lucide-react';
import logoBlanc from '../assets/logo-blanc.png';
import AppSelect from '../components/AppSelect';
import FilterBar, { buildDefaultFilters, normalizeFilters } from '../components/FilterBar';
import DataTable from '../components/DataTable';
import DiplomaResultsTable from '../components/DiplomaResultsTable';
import JuryMembersTable from '../components/JuryMembersTable';
import useAcademicYearJuryMembers from '../hooks/useAcademicYearJuryMembers';
import useSessionState from '../hooks/useSessionState';
import {
  printAnnualResultsDocument,
  printDiplomaResultsDocument
} from '../lib/printDocuments';
import { filiereBadge, formatScore, supportsIndividualWork } from '../lib/helpers';

const RESULTS_FILTERS_STORAGE_KEY = 'etiges:results:filters';
const RESULTS_VIEW_STORAGE_KEY = 'etiges:results:view';

function normalizeResultType(value) {
  return value === 'diploma' ? 'diploma' : 'year';
}

function buildStackedHeader(...lines) {
  return (
    <span style={{ display: 'inline-flex', flexDirection: 'column', alignItems: 'flex-start', lineHeight: 1.15 }}>
      {lines.map((line) => (
        <span key={line}>{line}</span>
      ))}
    </span>
  );
}

function formatStudyYearLabel(value) {
  const numericValue = Number(value);
  return numericValue === 1 ? '1re année' : `${numericValue}\u00E8me année`;
}

function formatAcademicYearLabel(value) {
  return String(value || '').trim().replace(/\//g, '-');
}

function buildAnnualDeliberationTitleLines(studyYear, duration) {
  const numericStudyYear = Number(studyYear);
  const numericDuration = Number(duration);

  if (!Number.isFinite(numericStudyYear) || numericStudyYear < 1) {
    return ['Procès-verbal de délibération'];
  }

  const currentStudyYearLabel = formatStudyYearLabel(numericStudyYear);

  if (numericDuration && numericStudyYear >= numericDuration) {
    return [
      'Procès-verbal de délibération',
      `Modalité de passage de la ${currentStudyYearLabel}`
    ];
  }

  return [
    'Procès-verbal de délibération',
    `Modalité de passage de la ${currentStudyYearLabel} en ${formatStudyYearLabel(numericStudyYear + 1)}`
  ];
}

function buildDiplomaDeliberationTitleLines() {
  return ["Procès-verbal de délibération et modalité pour l'obtention du diplôme"];
}

function pluralize(value, singular, plural = `${singular}s`) {
  return Number(value) > 1 ? plural : singular;
}

function ResultsGroupMeta({
  currentProgramLabel,
  currentStudyYearLabel,
  currentProgramLevel,
  currentAcademicYearLabel,
  documentTitleLines = []
}) {
  return (
    <div className="results-group-card__header results-group-card__header--meta-only">
      <div className="results-group-card__brand-mark">
        <img
          className="results-group-card__logo"
          src={logoBlanc}
          alt="ETIGES"
        />
        <div className="results-group-card__institution">
          <p>
            <strong>Établissement :</strong> Ecole Technique d'Informatique de Gestion et des métiers de la Santé (Établissement privé)
          </p>
          <p>
            <strong>Code de l'établissement :</strong> P0 103
          </p>
          <p>
            <strong>Filière :</strong> {currentProgramLabel} - {currentStudyYearLabel}
          </p>
          <p>
            <strong>Niveau de formation :</strong> {currentProgramLevel}
          </p>
          <p>
            <strong>Année de formation :</strong> {currentAcademicYearLabel}
          </p>
        </div>
        {documentTitleLines.length > 0 && (
          <div className="results-group-card__document-title">
            {documentTitleLines.map((line, index) => (
              <p
                key={`${line}_${index}`}
                className={`results-group-card__document-title-line ${index === 0 ? 'results-group-card__document-title-line--primary' : 'results-group-card__document-title-line--secondary'}`.trim()}
              >
                {line}
              </p>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}

export default function ResultsPage() {
  const [filters, setFilters] = useSessionState(
    RESULTS_FILTERS_STORAGE_KEY,
    () => buildDefaultFilters(),
    { normalize: (value) => normalizeFilters(value) }
  );
  const [annual, setAnnual] = useState({ rows: [] });
  const [diploma, setDiploma] = useState({ rows: [], includeIndividualWork: false });
  const [programs, setPrograms] = useState({});
  const [error, setError] = useState('');
  const [message, setMessage] = useState('');
  const [preferredResultType, setPreferredResultType] = useSessionState(
    RESULTS_VIEW_STORAGE_KEY,
    'year',
    { normalize: normalizeResultType }
  );
  const juryMembers = useAcademicYearJuryMembers(filters?.academicYear);

  useEffect(() => {
    window.etigesApi.listPrograms()
      .then(setPrograms)
      .catch((err) => setError(err?.message || 'Impossible de charger les filières.'));
  }, []);

  const duration = filters ? programs?.[filters.filiere]?.duration || 1 : 1;
  const isFinalYear = Boolean(filters && duration === Number(filters.studyYear));
  const showAnnualIndividualWork = Boolean(filters && supportsIndividualWork(filters.filiere, filters.studyYear));
  const canShowDiploma = Boolean(isFinalYear);
  const availableResultTypes = canShowDiploma
    ? [
        { value: 'year', label: 'Résultats annuels' },
        { value: 'diploma', label: 'Diplôme final' }
      ]
    : [{ value: 'year', label: 'Résultats annuels' }];
  const safeResultType = availableResultTypes.some((item) => item.value === preferredResultType)
    ? preferredResultType
    : 'year';

  useEffect(() => {
    if (!filters) return;

    setError('');
    window.etigesApi.getAnnualResults(filters)
      .then((result) => {
        setAnnual({
          rows: Array.isArray(result?.rows) ? result.rows : []
        });
      })
      .catch((err) => {
        setAnnual({ rows: [] });
        setError(err?.message || 'Erreur lors du calcul des résultats annuels.');
      });
  }, [filters]);

  useEffect(() => {
    if (!filters || !canShowDiploma) {
      setDiploma({ rows: [], includeIndividualWork: false });
      return;
    }

    window.etigesApi.getDiplomaResults({
      ...filters,
      finalStudyYear: filters.studyYear,
      finalAcademicYear: filters.academicYear
    })
      .then((result) => {
        setDiploma({
          rows: Array.isArray(result?.rows) ? result.rows : [],
          includeIndividualWork: Boolean(result?.includeIndividualWork)
        });
      })
      .catch((err) => {
        setDiploma({ rows: [], includeIndividualWork: false });
        setError(err?.message || 'Erreur lors du calcul du diplôme.');
      });
  }, [filters, canShowDiploma]);

  const annualRows = useMemo(() => (Array.isArray(annual?.rows) ? annual.rows : []), [annual]);
  const diplomaRows = useMemo(() => (Array.isArray(diploma?.rows) ? diploma.rows : []), [diploma]);

  const diplomaGroups = useMemo(() => {
    const groups = new Map();

    diplomaRows.forEach((row) => {
      const groupName = row.groupName || 'Groupe non renseigné';
      const current = groups.get(groupName) || [];
      current.push(row);
      groups.set(groupName, current);
    });

    return Array.from(groups.entries()).map(([groupName, rows]) => ({ groupName, rows }));
  }, [diplomaRows]);

  const annualGroups = useMemo(() => {
    const groups = new Map();

    annualRows.forEach((row) => {
      const groupName = row.groupName || 'Groupe non renseigné';
      const current = groups.get(groupName) || [];
      current.push(row);
      groups.set(groupName, current);
    });

    return Array.from(groups.entries()).map(([groupName, rows]) => ({ groupName, rows }));
  }, [annualRows]);

  const annualPercentages = showAnnualIndividualWork
    ? {
        controleContinu: '30%',
        examenTheorique: '20%',
        examenPratique: '30%',
        travailIndividuel: '20%'
      }
    : {
        controleContinu: '37.5%',
        examenTheorique: '25%',
        examenPratique: '37.5%'
      };

  const controleContinuHeader = buildStackedHeader('Contrôles', 'continus', annualPercentages.controleContinu);
  const examenTheoriqueHeader = buildStackedHeader('Examen', 'théorique', annualPercentages.examenTheorique);
  const examenPratiqueHeader = buildStackedHeader('Examen', 'pratique', annualPercentages.examenPratique);

  const yearColumns = useMemo(() => ([
    {
      key: 'order',
      title: "N° d'ordre",
      headerClassName: 'table-col-order',
      cellClassName: 'table-col-order',
      render: (_row, index) => index + 1
    },
    {
      key: 'registrationNumber',
      title: "N° d'inscription",
      headerClassName: 'table-col-registration',
      cellClassName: 'table-col-registration',
      render: (row) => row?.registrationNumber || '-'
    },
    {
      key: 'fullName',
      title: 'Nom et prénom',
      headerClassName: 'table-col-name results-table__name',
      cellClassName: 'table-col-name results-table__name',
      render: (row) => row?.fullName || '-'
    },
    {
      key: 'controleContinu',
      title: controleContinuHeader,
      render: (row) => <span className="score-number">{formatScore(row?.controleContinu)}</span>
    },
    {
      key: 'examenTheorique',
      title: examenTheoriqueHeader,
      render: (row) => <span className="score-number">{formatScore(row?.examenTheorique)}</span>
    },
    {
      key: 'examenPratique',
      title: examenPratiqueHeader,
      render: (row) => <span className="score-number">{formatScore(row?.examenPratique)}</span>
    },
    ...(showAnnualIndividualWork ? [
      {
        key: 'travailIndividuel',
        title: buildStackedHeader('TIFF', annualPercentages.travailIndividuel),
        render: (row) => <span className="score-number">{formatScore(row?.travailIndividuel)}</span>
      }
    ] : []),
    {
      key: 'yearAverage',
      title: 'Moyenne générale',
      render: (row) => <strong className="score-number score-number--strong">{formatScore(row?.yearAverage)}</strong>
    },
    { key: 'status', title: 'Décision des membres du jury', render: (row) => row?.status || '-' }
  ]), [annualPercentages.travailIndividuel, controleContinuHeader, examenPratiqueHeader, examenTheoriqueHeader, showAnnualIndividualWork]);

  const currentProgramLabel = filters ? filiereBadge(filters.filiere) : 'Filière non définie';
  const currentProgramLevel = filters ? programs?.[filters.filiere]?.level || 'Niveau non défini' : 'Niveau non défini';
  const currentStudyYearLabel = filters ? formatStudyYearLabel(filters.studyYear) : 'Année non définie';
  const currentAcademicYearLabel = filters ? formatAcademicYearLabel(filters.academicYear) : 'Année non définie';
  const annualDocumentTitleLines = buildAnnualDeliberationTitleLines(filters?.studyYear, duration);
  const diplomaDocumentTitleLines = buildDiplomaDeliberationTitleLines();
  const activeRows = safeResultType === 'diploma' ? diplomaRows : annualRows;
  const activeGroups = safeResultType === 'diploma' ? diplomaGroups : annualGroups;
  const activeIndividualWork = safeResultType === 'diploma' ? diploma.includeIndividualWork : showAnnualIndividualWork;
  const activeFormula = activeIndividualWork
    ? '((CCx3)+(ETx2)+(EPx3)+(TIFFx2))/10'
    : '((CCx3)+(ETx2)+(EPx3))/8';

  const workspaceCards = [
    {
      title: 'Étudiants analysés',
      value: String(activeRows.length),
      hint: `${activeRows.length} ${pluralize(activeRows.length, 'profil', 'profils')} dans cette vue`,
      icon: UsersRound
    },
    {
      title: 'Groupes affichés',
      value: String(activeGroups.length),
      hint: activeGroups.length > 0 ? 'Regroupement automatique par promotion' : 'Aucun groupe visible',
      icon: FolderKanban
    },
    {
      title: 'Mode de calcul',
      value: activeIndividualWork ? 'Calcul adapté' : 'Formule standard',
      hint: activeFormula,
      icon: ShieldCheck
    },
    {
      title: 'Export',
      value: activeGroups.length > 0 ? 'Prêt' : 'En attente',
      hint: activeGroups.length > 0 ? 'Génération Excel disponible' : 'Aucune donnée à exporter',
      icon: FileSpreadsheet
    }
  ];

  const exportAnnualResults = async () => {
    if (!filters || annualGroups.length === 0) {
      return;
    }

    setError('');
    setMessage('');

    try {
      const result = await window.etigesApi.exportAnnualResults({
        filters,
        groups: annualGroups,
        showIndividualWork: showAnnualIndividualWork,
        filiereLabel: currentProgramLabel,
        studyYearLabel: currentStudyYearLabel,
        juryMembers
      });

      if (result?.canceled) {
        return;
      }

      setMessage(`Export Excel terminé : ${result?.filePath || 'fichier enregistré'}`);
    } catch (exportError) {
      setError(exportError?.message || "Impossible d'exporter les résultats annuels vers Excel.");
    }
  };

  const exportDiplomaResults = async () => {
    if (!filters || diplomaGroups.length === 0) {
      return;
    }

    setError('');
    setMessage('');

    try {
      const result = await window.etigesApi.exportDiplomaResults({
        filters,
        groups: diplomaGroups,
        showIndividualWork: diploma.includeIndividualWork,
        filiereLabel: currentProgramLabel,
        studyYearLabel: currentStudyYearLabel,
        juryMembers
      });

      if (result?.canceled) {
        return;
      }

      setMessage(`Export Excel terminé : ${result?.filePath || 'fichier enregistré'}`);
    } catch (exportError) {
      setError(exportError?.message || "Impossible d'exporter le tableau du diplôme vers Excel.");
    }
  };

  const handlePrintAnnualGroup = async (group) => {
    setError('');
    setMessage('');

    try {
      const result = await printAnnualResultsDocument({
        groupName: group.groupName,
        rows: group.rows,
        juryMembers,
        currentProgramLabel,
        currentStudyYearLabel,
        currentProgramLevel,
        currentAcademicYearLabel,
        documentTitleLines: annualDocumentTitleLines,
        showIndividualWork: showAnnualIndividualWork
      });

      if (result?.canceled) {
        return;
      }

      setMessage(`Aperçu ouvert pour les résultats annuels du groupe ${group.groupName || '-'}.`);
    } catch (printError) {
      setError(printError?.message || "Impossible d'imprimer ce tableau annuel.");
    }
  };

  const handlePrintDiplomaGroup = async (group) => {
    setError('');
    setMessage('');

    try {
      const result = await printDiplomaResultsDocument({
        groupName: group.groupName,
        rows: group.rows,
        filiere: filters?.filiere,
        juryMembers,
        currentProgramLabel,
        currentStudyYearLabel,
        currentProgramLevel,
        currentAcademicYearLabel,
        documentTitleLines: diplomaDocumentTitleLines,
        showIndividualWork: diploma.includeIndividualWork
      });

      if (result?.canceled) {
        return;
      }

      setMessage(`Aperçu ouvert pour le tableau du diplôme du groupe ${group.groupName || '-'}.`);
    } catch (printError) {
      setError(printError?.message || "Impossible d'imprimer ce tableau du diplôme.");
    }
  };

  const renderGroupCards = ({
    groups,
    includeIndividualWork,
    tableRenderer,
    emptyTitle,
    emptyText,
    documentTitleLines,
    tableLabel,
    onPrint
  }) => {
    if (groups.length === 0) {
      return (
        <article className="results-empty-state">
          <h4>{emptyTitle}</h4>
          <p className="muted">{emptyText}</p>
        </article>
      );
    }

    return (
      <div className="stacked-sections results-group-stack">
        {groups.map((group) => (
          <article key={group.groupName} className="results-group-card">
            <ResultsGroupMeta
              currentProgramLabel={currentProgramLabel}
              currentStudyYearLabel={currentStudyYearLabel}
              currentProgramLevel={currentProgramLevel}
              currentAcademicYearLabel={currentAcademicYearLabel}
              documentTitleLines={documentTitleLines}
            />
            <div className="results-group-card__table-toolbar">
              <div className="results-group-card__table-copy">
                <strong>{group.groupName || 'Groupe non renseigné'}</strong>
                <span>{tableLabel}</span>
              </div>
              <button
                type="button"
                className="secondary-button secondary-button--panel table-print-button"
                onClick={() => onPrint?.(group)}
              >
                <Printer size={18} strokeWidth={2.2} />
                Imprimer
              </button>
            </div>
            {tableRenderer({
              group,
              rows: group.rows,
              fullscreenBeforeContent: (
                <ResultsGroupMeta
                  currentProgramLabel={currentProgramLabel}
                  currentStudyYearLabel={currentStudyYearLabel}
                  currentProgramLevel={currentProgramLevel}
                  currentAcademicYearLabel={currentAcademicYearLabel}
                  documentTitleLines={documentTitleLines}
                />
              ),
              fullscreenAfterContent: (
                <JuryMembersTable members={juryMembers} academicYear={filters?.academicYear} />
              )
            })}
            <JuryMembersTable members={juryMembers} academicYear={filters?.academicYear} />
          </article>
        ))}
      </div>
    );
  };

  return (
    <section className="results-page">
      <article className="panel results-filter-panel">
        <FilterBar value={filters} onChange={setFilters} />

        <div className="filter-grid results-filter-grid">
          {availableResultTypes.length > 1 && (
            <label className="field-box results-view-field">
              <span className="friendly-field-label">Type de résultat</span>
              <AppSelect
                key={`${filters?.filiere || 'none'}-${filters?.studyYear || 0}-${isFinalYear ? 'final' : 'not-final'}`}
                value={safeResultType}
                onChange={(event) => setPreferredResultType(event.target.value)}
              >
                {availableResultTypes.map((item) => (
                  <option key={item.value} value={item.value}>{item.label}</option>
                ))}
              </AppSelect>
            </label>
          )}
        </div>

        {message && <div className="alert info">{message}</div>}
        {error && <div className="alert error">{error}</div>}
      </article>

      {safeResultType === 'year' && (
        <article className="panel results-workspace">
          <div className="section-title-row results-workspace__head">
            <div>
              <p className="eyebrow">Vue annuelle</p>
              <h3>Résultats annuels - {currentProgramLabel} / {currentStudyYearLabel}</h3>
              <p className="muted">
                {showAnnualIndividualWork
                  ? "Le résultat annuel tient compte du contrôle continu, des examens et du travail individuel."
                  : "Le résultat annuel consolide le contrôle continu, l'examen théorique et l'examen pratique."}
              </p>
            </div>
            <div className="results-workspace__actions">
              <div className="results-formula-badge">
                <span>Formule active</span>
                <strong>{activeFormula}</strong>
              </div>
              <button
                type="button"
                className="secondary-button secondary-button--panel"
                onClick={exportAnnualResults}
                disabled={annualGroups.length === 0}
              >
                <FileSpreadsheet size={18} strokeWidth={2.2} />
                Exporter vers Excel
              </button>
            </div>
          </div>

          <div className="results-summary-grid">
            {workspaceCards.map(({ title, value, hint, icon: Icon }) => (
              <article key={title} className="results-summary-card">
                <span className="results-summary-card__icon" aria-hidden="true">
                  <Icon size={18} strokeWidth={2.2} />
                </span>
                <span className="results-summary-card__label">{title}</span>
                <strong>{value}</strong>
                <small>{hint}</small>
              </article>
            ))}
          </div>

          {renderGroupCards({
            groups: annualGroups,
            includeIndividualWork: showAnnualIndividualWork,
            emptyTitle: 'Aucun résultat annuel disponible',
            emptyText: "Aucun étudiant n'a été trouvé pour cette sélection.",
            documentTitleLines: annualDocumentTitleLines,
            tableLabel: showAnnualIndividualWork ? 'Tableau annuel avec travail individuel' : 'Tableau annuel',
            onPrint: handlePrintAnnualGroup,
            tableRenderer: ({ rows, fullscreenBeforeContent, fullscreenAfterContent }) => (
              <DataTable
                columns={yearColumns}
                rows={rows}
                fullscreenBeforeContent={fullscreenBeforeContent}
                fullscreenAfterContent={fullscreenAfterContent}
                fullscreenClassName="results-paper-fullscreen"
                fullscreenFluid
              />
            )
          })}
        </article>
      )}

      {safeResultType === 'diploma' && (
        <article className="panel results-workspace">
          {isFinalYear ? (
            <>
            <div className="section-title-row results-workspace__head">
                <div className="results-workspace__brand">
                  <img
                    className="results-workspace__logo"
                    src={logoBlanc}
                    alt="ETIGES"
                  />
                  <div>
                  <p className="eyebrow">Vue diplôme</p>
                  <h3>Tableau final du diplôme</h3>
                  <p className="muted">
                    {diploma.includeIndividualWork
                      ? 'Le calcul final du diplôme intègre toutes les évaluations du cursus, y compris le travail individuel.'
                      : "Le calcul final du diplôme consolide l'ensemble du cursus sur la formule standard."}
                  </p>
                  </div>
                </div>
                <div className="results-workspace__actions">
                  <div className="results-formula-badge">
                    <span>Formule active</span>
                    <strong>{activeFormula}</strong>
                  </div>
                  <button
                    type="button"
                    className="secondary-button secondary-button--panel"
                    onClick={exportDiplomaResults}
                    disabled={diplomaGroups.length === 0}
                  >
                    <FileSpreadsheet size={18} strokeWidth={2.2} />
                    Exporter vers Excel
                  </button>
                </div>
              </div>

              <div className="results-summary-grid">
                {workspaceCards.map(({ title, value, hint, icon: Icon }) => (
                  <article key={title} className="results-summary-card">
                    <span className="results-summary-card__icon" aria-hidden="true">
                      <Icon size={18} strokeWidth={2.2} />
                    </span>
                    <span className="results-summary-card__label">{title}</span>
                    <strong>{value}</strong>
                    <small>{hint}</small>
                  </article>
                ))}
              </div>

              {renderGroupCards({
                groups: diplomaGroups,
                includeIndividualWork: diploma.includeIndividualWork,
                emptyTitle: 'Aucun tableau de diplôme disponible',
                emptyText: "Aucun étudiant de dernière année n'a été trouvé pour cette sélection.",
                documentTitleLines: diplomaDocumentTitleLines,
                tableLabel: 'Tableau final du diplôme',
                onPrint: handlePrintDiplomaGroup,
                tableRenderer: ({ rows, fullscreenBeforeContent, fullscreenAfterContent }) => (
                  <DiplomaResultsTable
                    rows={rows}
                    filiere={filters?.filiere}
                    showIndividualWork={diploma.includeIndividualWork}
                    fullscreenBeforeContent={fullscreenBeforeContent}
                    fullscreenAfterContent={fullscreenAfterContent}
                  />
                )
              })}
            </>
          ) : (
            <article className="results-empty-state">
              <h4>Vue diplôme indisponible</h4>
              <p className="muted">
                Le tableau du diplôme est réservé à la dernière année de la filière sélectionnée.
              </p>
            </article>
          )}
        </article>
      )}
    </section>
  );
}


