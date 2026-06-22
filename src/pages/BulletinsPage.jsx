import { useEffect, useMemo, useRef, useState } from 'react';
import { ArrowLeft, FileDown, Printer } from 'lucide-react';
import { useSearchParams } from 'react-router-dom';
import bulletinHeaderLogo from '../assets/bulletin-header-logo.png';
import AppSelect from '../components/AppSelect';
import DataTable from '../components/DataTable';
import FilterBar, { buildDefaultFilters, normalizeFilters } from '../components/FilterBar';
import useSessionState from '../hooks/useSessionState';
import { filiereBadge, formatScore } from '../lib/helpers';
import {
  printAnnualBulletinDocument as openAnnualBulletinPrintPreview,
  printDiplomaBulletinDocument as openDiplomaBulletinPrintPreview
} from '../lib/printDocuments';

const BULLETINS_FILTERS_STORAGE_KEY = 'etiges:bulletins:filters';
const BULLETINS_VIEW_STORAGE_KEY = 'etiges:bulletins:view';

function normalizeBulletinType(value) {
  return value === 'diploma' ? 'diploma' : 'year';
}

function readBulletinQueryType(value) {
  return value === 'diploma' || value === 'year' ? value : '';
}

function formatStudyYearLabel(value) {
  const numericValue = Number(value);
  return numericValue === 1 ? '1re année' : `${numericValue}\u00E8me année`;
}

function buildStudyYearsList(yearDetails = []) {
  const labels = yearDetails
    .map((entry) => formatStudyYearLabel(entry?.year))
    .filter(Boolean);

  return labels.length ? labels : ['1re année', '2\u00E8me année', '3\u00E8me année'];
}

function buildStudyYearsSummaryLabel(yearDetails = []) {
  return buildStudyYearsList(yearDetails).join(' + ');
}

function buildStudyYearsReportLabel(yearDetails = []) {
  return `Report des notes obtenues en ${buildStudyYearsList(yearDetails).join(' - ')}`;
}

function getProgramLevelPrefix(level) {
  const normalizedLevel = String(level || '')
    .trim()
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/\s+/g, ' ');

  if (!normalizedLevel) {
    return '';
  }

  if (normalizedLevel.includes('qualification')) {
    return 'Q';
  }

  if (normalizedLevel.startsWith('technicien')) {
    return normalizedLevel === 'technicien' ? 'T' : 'TS';
  }

  return '';
}

function buildAnnualBulletinFiliereLabel(filiereLabel, programLevel) {
  const normalizedFiliereLabel = String(filiereLabel || '').trim();
  const levelPrefix = getProgramLevelPrefix(programLevel);

  if (!normalizedFiliereLabel) {
    return '-';
  }

  if (!levelPrefix) {
    return normalizedFiliereLabel;
  }

  return `${levelPrefix}. ${normalizedFiliereLabel}`;
}

function pluralize(value, singular, plural = `${singular}s`) {
  return Number(value) > 1 ? plural : singular;
}

function buildBulletinPdfFileName({ studentName, academicYear, bulletinType }) {
  const normalizedStudentName = String(studentName || '').trim() || 'etudiant';
  const normalizedAcademicYear = String(academicYear || '').trim() || 'annee';
  const normalizedBulletinType = bulletinType === 'diploma' ? 'bulletin_diplome' : 'bulletin_annuel';

  return `${normalizedStudentName}_${normalizedAcademicYear}_${normalizedBulletinType}.pdf`;
}

function EmptyBulletinState({ title, text }) {
  return (
    <article className="results-empty-state bulletin-empty-state">
      <h4>{title}</h4>
      <p className="muted">{text}</p>
    </article>
  );
}

function BulletinInstitutionHeader() {
  return (
    <div className="bulletin-paper__institution-header">
      <div className="bulletin-paper__institution-shell">
        <div className="bulletin-paper__institution-logo-wrap" aria-hidden="true">
          <img
            className="bulletin-paper__institution-logo"
            src={bulletinHeaderLogo}
            alt="ETIGE"
          />
        </div>

        <table className="bulletin-paper__institution-table" aria-label="Informations de l'établissement">
          <tbody>
            <tr>
              <td rowSpan="2" className="bulletin-paper__institution-name-cell">
                <span className="bulletin-paper__institution-name-line">Ecole Technique D&apos;Informatique De Gestion</span>
                <span className="bulletin-paper__institution-name-line">et des Métiers de la Santé (ETIGE)</span>
              </td>
              <td className="bulletin-paper__institution-center-cell">
                5, Rue Abi Tayeb Al Moutanabi - Fes
              </td>
              <td className="bulletin-paper__institution-side-cell">
                <span className="bulletin-paper__institution-phone-line">Tel : 05 35 64 05 95 /</span>
                <span className="bulletin-paper__institution-phone-line">05 35 64 31 37</span>
              </td>
            </tr>
            <tr>
              <td className="bulletin-paper__institution-center-cell bulletin-paper__institution-center-cell--stacked">
                <span className="bulletin-paper__institution-contact-line">
                  Mail : contact@etigefes.ma
                </span>
                <span className="bulletin-paper__institution-contact-line bulletin-paper__institution-contact-line--compact">
                  WWW.etigefes.ma / www.facebook.com/etigefes
                </span>
              </td>
              <td className="bulletin-paper__institution-side-cell">
                <span className="bulletin-paper__institution-fax-line">Fax : 05 35 64 31 72</span>
              </td>
            </tr>
          </tbody>
        </table>
      </div>
    </div>
  );
}

function AnnualBulletinDocument({ row, details, filters, filiereLabel, studyYearLabel }) {
  const subjectResults = Array.isArray(details?.subjectResults) ? details.subjectResults : [];
  const usesIndividualWork = Boolean(details?.usesIndividualWork);

  return (
    <article className="bulletin-paper">
      <BulletinInstitutionHeader />

      <header className="bulletin-paper__title-block">
        <h2>Système d'évaluation en {studyYearLabel} de formation</h2>
        <p>La filière : {filiereLabel}</p>
      </header>

      <table className="bulletin-paper__table bulletin-paper__table--meta">
        <tbody>
          <tr>
            <th>Nom du stagiaire :</th>
            <td>{row?.fullName || '-'}</td>
          </tr>
          <tr>
            <th>Année de formation :</th>
            <td>{filters?.academicYear || '-'}</td>
          </tr>
        </tbody>
      </table>

      <table className="bulletin-paper__table bulletin-paper__table--annual">
        <thead>
          <tr>
            <th>Unité de formation</th>
            <th>Coefficient</th>
            <th>Contrôle continu</th>
            <th>EFCF Théorique</th>
            <th>EFCF Pratique</th>
          </tr>
        </thead>
        <tbody>
          {subjectResults.length === 0 ? (
            <tr>
              <td colSpan="5" className="empty-cell">Aucune donnée à afficher.</td>
            </tr>
          ) : subjectResults.map((subject) => (
            <tr key={subject.subjectId}>
              <td>{subject.subjectName}</td>
              <td className="bulletin-paper__numeric-cell">{subject.coefficient}</td>
              <td className="bulletin-paper__numeric-cell">{formatScore(subject.cc)}</td>
              <td className="bulletin-paper__numeric-cell">{formatScore(subject.theoreticalExam)}</td>
              <td className="bulletin-paper__numeric-cell">{formatScore(subject.practicalExam)}</td>
            </tr>
          ))}
          <tr className="bulletin-paper__summary-row">
            <th colSpan="2">Moyenne pondérée</th>
            <td className="bulletin-paper__numeric-cell">{formatScore(row?.controleContinu)}</td>
            <td className="bulletin-paper__numeric-cell">{formatScore(row?.examenTheorique)}</td>
            <td className="bulletin-paper__numeric-cell">{formatScore(row?.examenPratique)}</td>
          </tr>
          {usesIndividualWork && (
            <tr className="bulletin-paper__summary-row">
              <th colSpan="2">Soutenances des travaux individuels</th>
              <td colSpan="3" className="bulletin-paper__numeric-cell">{formatScore(row?.travailIndividuel)}</td>
            </tr>
          )}
          <tr className="bulletin-paper__summary-row bulletin-paper__summary-row--strong">
            <th colSpan="2">Moyenne générale</th>
            <td colSpan="3" className="bulletin-paper__numeric-cell"><strong>{formatScore(row?.yearAverage)}</strong></td>
          </tr>
          <tr className="bulletin-paper__comments-row">
            <th colSpan="2">Décision / Commentaires :</th>
            <td colSpan="3">{row?.status || '-'}</td>
          </tr>
          <tr className="bulletin-paper__sign-row bulletin-paper__sign-row--annual">
            <td colSpan="2" className="bulletin-paper__sign-cell">
              <div className="bulletin-paper__sign-content">
                <strong className="bulletin-paper__sign-label">Signature et cachet du président du jury d&apos;examen</strong>
                <div className="bulletin-paper__sign-space" aria-hidden="true" />
              </div>
            </td>
            <td colSpan="3" className="bulletin-paper__sign-cell">
              <div className="bulletin-paper__sign-content">
                <strong className="bulletin-paper__sign-label">Signature et cachet du directeur</strong>
                <div className="bulletin-paper__sign-space" aria-hidden="true" />
              </div>
            </td>
          </tr>
        </tbody>
      </table>

    </article>
  );
}

function DiplomaBulletinDocument({ details, filiereLabel }) {
  const yearDetails = Array.isArray(details?.yearDetails) ? details.yearDetails : [];
  const includeIndividualWork = Boolean(details?.includeIndividualWork);
  const totalColumns = includeIndividualWork ? 5 : 4;
  const diplomaMetrics = details?.diplomaMetrics || {};
  const studyYearsSummaryLabel = buildStudyYearsSummaryLabel(yearDetails);
  const studyYearsReportLabel = buildStudyYearsReportLabel(yearDetails);

  return (
    <article className="bulletin-paper bulletin-paper--diploma">
      <BulletinInstitutionHeader />

      <header className="bulletin-paper__title-block bulletin-paper__title-block--center">
        <h2>Modalités d'obtention du diplôme</h2>
        <p>Certificat sanctionnant la formation</p>
      </header>

      <table className="bulletin-paper__table bulletin-paper__table--meta">
        <tbody>
          <tr>
            <th>NOM/PRÉNOM</th>
            <td>{details?.student?.fullName || '-'}</td>
          </tr>
          <tr>
            <th>FILIÈRE</th>
            <td>{filiereLabel}</td>
          </tr>
        </tbody>
      </table>

      <table className="bulletin-paper__table bulletin-paper__table--diploma">
        <colgroup>
          <col className="bulletin-paper__col-label" />
          <col className="bulletin-paper__col-score" />
          <col className="bulletin-paper__col-score" />
          <col className="bulletin-paper__col-score" />
          {includeIndividualWork && <col className="bulletin-paper__col-nsti" />}
        </colgroup>
        <thead>
          <tr>
            <th>{studyYearsReportLabel}</th>
            <th>Contrôles continus</th>
            <th>EFCF Théorique</th>
            <th>EFCF pratique</th>
            {includeIndividualWork && <th className="bulletin-paper__nsti-heading-cell" />}
          </tr>
        </thead>
        <tbody>
          {yearDetails.map((entry, index) => (
            <tr key={entry.year}>
              <th>
                <span className="bulletin-paper__stacked-label">{`Moyenne des notes obtenue en ${formatStudyYearLabel(entry.year)}`}</span>
              </th>
              <td className="bulletin-paper__numeric-cell">{formatScore(entry?.examAverages?.controleContinu)}</td>
              <td className="bulletin-paper__numeric-cell">{formatScore(entry?.examAverages?.examenTheorique)}</td>
              <td className="bulletin-paper__numeric-cell">{formatScore(entry?.examAverages?.examenPratique)}</td>
              {includeIndividualWork && index === 0 && (
                <td rowSpan={yearDetails.length} className="bulletin-paper__nsti-side-cell">
                  <div className="bulletin-paper__nsti-side">
                    <span>Note globale attribuée à la soutenance des travaux individuels de formation</span>
                  </div>
                </td>
              )}
            </tr>
          ))}
          <tr>
            <th>
              <span className="bulletin-paper__stacked-label">{`Moyenne des notes ${studyYearsSummaryLabel}`}</span>
            </th>
            <td className="bulletin-paper__merged-cell bulletin-paper__numeric-cell"><strong>{formatScore(diplomaMetrics?.controleContinu)}</strong></td>
            <td className="bulletin-paper__merged-cell bulletin-paper__numeric-cell"><strong>{formatScore(diplomaMetrics?.examenTheorique)}</strong></td>
            <td className="bulletin-paper__merged-cell bulletin-paper__numeric-cell"><strong>{formatScore(diplomaMetrics?.examenPratique)}</strong></td>
            {includeIndividualWork && (
              <td className="bulletin-paper__nsti-footer-cell bulletin-paper__numeric-cell">
                <span>NSTI</span>
                <strong>{formatScore(diplomaMetrics?.travailIndividuel)}</strong>
              </td>
            )}
          </tr>
          <tr className="bulletin-paper__summary-row bulletin-paper__summary-row--strong">
            <th>NOTE FINALE</th>
            <td colSpan={totalColumns - 1} className="bulletin-paper__numeric-cell"><strong>{formatScore(diplomaMetrics?.diplomaAverage)}</strong></td>
          </tr>
        </tbody>
      </table>

      <table className="bulletin-paper__table bulletin-paper__table--diploma-footer">
        <tbody>
          <tr className="bulletin-paper__footer-row bulletin-paper__footer-row--label bulletin-paper__footer-row--label-center">
            <th>
              <span className="bulletin-paper__footer-text bulletin-paper__footer-text--italic">
                Observations et commentaires du jury d&apos;examens :
              </span>
            </th>
          </tr>
          <tr className="bulletin-paper__footer-row bulletin-paper__footer-row--blank bulletin-paper__footer-row--blank-observations">
            <td />
          </tr>
          <tr className="bulletin-paper__footer-row bulletin-paper__footer-row--label bulletin-paper__footer-row--label-center">
            <th>
              <span className="bulletin-paper__footer-text bulletin-paper__footer-text--italic">
                Décision du jury d&apos;examens :
              </span>
            </th>
          </tr>
          <tr className="bulletin-paper__footer-row bulletin-paper__footer-row--blank bulletin-paper__footer-row--blank-decision">
            <td />
          </tr>
          <tr className="bulletin-paper__footer-row bulletin-paper__footer-row--label bulletin-paper__footer-row--label-center">
            <th>
              <span className="bulletin-paper__footer-signature-label">
                Signature et cachet du président du jury d&apos;examen :
              </span>
            </th>
          </tr>
          <tr className="bulletin-paper__footer-row bulletin-paper__footer-row--blank bulletin-paper__footer-row--blank-signature">
            <td>
              
            </td>
          </tr>
        </tbody>
      </table>

    </article>
  );
}

export default function BulletinsPage() {
  const [filters, setFilters] = useSessionState(
    BULLETINS_FILTERS_STORAGE_KEY,
    () => buildDefaultFilters(),
    { normalize: (value) => normalizeFilters(value) }
  );
  const [annual, setAnnual] = useState({ rows: [] });
  const [diploma, setDiploma] = useState({ rows: [], includeIndividualWork: false });
  const [programs, setPrograms] = useState({});
  const [error, setError] = useState('');
  const [annualLoading, setAnnualLoading] = useState(false);
  const [diplomaLoading, setDiplomaLoading] = useState(false);
  const [annualDetailLoading, setAnnualDetailLoading] = useState(false);
  const [diplomaDetailLoading, setDiplomaDetailLoading] = useState(false);
  const [annualBulletinDetails, setAnnualBulletinDetails] = useState(null);
  const [diplomaBulletinDetails, setDiplomaBulletinDetails] = useState(null);
  const [pdfExportLoading, setPdfExportLoading] = useState(false);
  const [pdfExportMessage, setPdfExportMessage] = useState('');
  const [previewLoading, setPreviewLoading] = useState(false);
  const [previewMessage, setPreviewMessage] = useState('');
  const [preferredBulletinType, setPreferredBulletinType] = useSessionState(
    BULLETINS_VIEW_STORAGE_KEY,
    'year',
    { normalize: normalizeBulletinType }
  );
  const [searchParams, setSearchParams] = useSearchParams();
  const annualRequestRef = useRef(0);

  useEffect(() => {
    window.etigesApi.listPrograms()
      .then(setPrograms)
      .catch((err) => setError(err?.message || 'Impossible de charger les filières.'));
  }, []);

  const duration = filters ? programs?.[filters.filiere]?.duration || 1 : 1;
  const isFinalYear = Boolean(filters && duration === Number(filters.studyYear));
  const canShowDiploma = Boolean(isFinalYear);
  const availableBulletinTypes = canShowDiploma
    ? [
        { value: 'year', label: "Bulletins d'année" },
        { value: 'diploma', label: 'Bulletins de diplôme' }
      ]
    : [{ value: 'year', label: "Bulletins d'année" }];
  const safeBulletinType = availableBulletinTypes.some((item) => item.value === preferredBulletinType)
    ? preferredBulletinType
    : 'year';
  const openedBulletinType = readBulletinQueryType(searchParams.get('bulletin'));
  const openedStudentId = String(searchParams.get('student') || '');
  const isDetailView = Boolean(openedBulletinType && openedStudentId);

  useEffect(() => {
    if (!filters) {
      return;
    }

    setError('');
    setAnnualLoading(true);

    window.etigesApi.getAnnualResults(filters)
      .then((result) => {
        setAnnual({
          rows: Array.isArray(result?.rows) ? result.rows : []
        });
      })
      .catch((err) => {
        setAnnual({ rows: [] });
        setError(err?.message || "Impossible de charger les bulletins d'année.");
      })
      .finally(() => setAnnualLoading(false));
  }, [filters]);

  useEffect(() => {
    if (!filters || !canShowDiploma) {
      setDiploma({ rows: [], includeIndividualWork: false });
      setDiplomaLoading(false);
      return;
    }

    setDiplomaLoading(true);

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
        setError(err?.message || 'Impossible de charger les bulletins de diplôme.');
      })
      .finally(() => setDiplomaLoading(false));
  }, [filters, canShowDiploma]);

  const annualRows = useMemo(() => (Array.isArray(annual?.rows) ? annual.rows : []), [annual]);
  const diplomaRows = useMemo(() => (Array.isArray(diploma?.rows) ? diploma.rows : []), [diploma]);
  const currentProgramLabel = filters ? filiereBadge(filters.filiere) : 'Filière non définie';
  const currentAnnualBulletinFiliereLabel = filters
    ? buildAnnualBulletinFiliereLabel(currentProgramLabel, programs?.[filters.filiere]?.level)
    : 'Filière non définie';
  const currentStudyYearLabel = filters ? formatStudyYearLabel(filters.studyYear) : 'Année non définie';
  const openedAnnualRow = annualRows.find((row) => String(row.id) === openedStudentId) || null;
  const openedDiplomaRow = diplomaRows.find((row) => String(row.id) === openedStudentId) || null;

  useEffect(() => {
    annualRequestRef.current += 1;

    if (openedBulletinType !== 'year' || !openedStudentId) {
      setAnnualBulletinDetails(null);
      setAnnualDetailLoading(false);
      return;
    }

    if (!openedAnnualRow) {
      setAnnualBulletinDetails(null);
      return;
    }

    const requestId = annualRequestRef.current;
    setError('');
    setAnnualDetailLoading(true);

    window.etigesApi.getAnnualBulletinDetails({
      studentId: openedAnnualRow.id,
      studyYear: filters.studyYear,
      filiere: filters.filiere
    })
      .then((details) => {
        if (annualRequestRef.current !== requestId) {
          return;
        }

        setAnnualBulletinDetails(details);
      })
      .catch((err) => {
        if (annualRequestRef.current !== requestId) {
          return;
        }

        setAnnualBulletinDetails(null);
        setError(err?.message || "Impossible d'ouvrir ce bulletin annuel.");
      })
      .finally(() => {
        if (annualRequestRef.current === requestId) {
          setAnnualDetailLoading(false);
        }
      });
  }, [openedBulletinType, openedStudentId, openedAnnualRow, filters?.studyYear, filters?.filiere]);

  useEffect(() => {
    if (openedBulletinType !== 'diploma' || !openedStudentId) {
      setDiplomaBulletinDetails(null);
      setDiplomaDetailLoading(false);
      return;
    }

    if (!openedDiplomaRow) {
      setDiplomaBulletinDetails(null);
      return;
    }

    setError('');
    setDiplomaDetailLoading(true);

    window.etigesApi.getDiplomaBulletinDetails({
      studentId: openedDiplomaRow.id,
      academicYear: filters?.academicYear
    })
      .then((details) => {
        setDiplomaBulletinDetails(details);
      })
      .catch((err) => {
        setDiplomaBulletinDetails(null);
        setError(err?.message || "Impossible d'ouvrir ce bulletin de diplôme.");
      })
      .finally(() => setDiplomaDetailLoading(false));
  }, [openedBulletinType, openedStudentId, openedDiplomaRow, filters?.academicYear]);

  const openBulletin = (type, studentId) => {
    setPreviewMessage('');
    setPdfExportMessage('');
    setPreferredBulletinType(type);
    setSearchParams({
      bulletin: type,
      student: String(studentId)
    });
  };

  const closeBulletin = () => {
    setPreviewMessage('');
    setPdfExportMessage('');
    setSearchParams({});
  };

  const canExportPdf = openedBulletinType === 'year'
    ? Boolean(openedAnnualRow && annualBulletinDetails && !annualLoading && !annualDetailLoading)
    : Boolean(canShowDiploma && openedDiplomaRow && diplomaBulletinDetails && !diplomaLoading && !diplomaDetailLoading);
  const canPreviewBulletin = canExportPdf;

  const handlePrintPreview = async () => {
    if (!canPreviewBulletin || previewLoading) {
      return;
    }

    const activeStudentName = openedBulletinType === 'diploma'
      ? diplomaBulletinDetails?.student?.fullName || openedDiplomaRow?.fullName
      : annualBulletinDetails?.student?.fullName || openedAnnualRow?.fullName;

    setError('');
    setPdfExportMessage('');
    setPreviewMessage('');
    setPreviewLoading(true);

    try {
      if (openedBulletinType === 'diploma') {
        await openDiplomaBulletinPrintPreview({
          details: diplomaBulletinDetails,
          filiereLabel: currentProgramLabel
        });
      } else {
        await openAnnualBulletinPrintPreview({
          details: annualBulletinDetails,
          filiereLabel: currentAnnualBulletinFiliereLabel,
          studyYearLabel: currentStudyYearLabel,
          academicYear: filters?.academicYear
        });
      }

      setPreviewMessage(`Aperçu ouvert pour le bulletin de ${activeStudentName || '-'}.`);
    } catch (err) {
      setError(err?.message || "Impossible d'ouvrir l'aperçu du bulletin.");
    } finally {
      setPreviewLoading(false);
    }
  };

  const handleExportPdf = async () => {
    if (!canExportPdf || pdfExportLoading) {
      return;
    }

    const activeStudentName = openedBulletinType === 'diploma'
      ? diplomaBulletinDetails?.student?.fullName || openedDiplomaRow?.fullName
      : openedAnnualRow?.fullName;

    setError('');
    setPreviewMessage('');
    setPdfExportMessage('');
    setPdfExportLoading(true);

    try {
      const result = await window.etigesApi.exportBulletinPdf({
        defaultFileName: buildBulletinPdfFileName({
          studentName: activeStudentName,
          academicYear: filters?.academicYear,
          bulletinType: openedBulletinType
        }),
        landscape: openedBulletinType === 'diploma'
      });

      if (result?.canceled) {
        return;
      }

      setPdfExportMessage(`Export PDF terminé : ${result?.filePath || 'fichier enregistré'}`);
    } catch (err) {
      setError(err?.message || "Impossible d'exporter le bulletin en PDF.");
    } finally {
      setPdfExportLoading(false);
    }
  };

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
      headerClassName: 'table-col-name',
      cellClassName: 'table-col-name',
      render: (row) => row?.fullName || '-'
    },
    {
      key: 'yearAverage',
      title: "Moyenne d'année",
      render: (row) => <strong className="score-number score-number--strong">{formatScore(row?.yearAverage)}</strong>
    },
    {
      key: 'action',
      title: 'Bulletin',
      cellClassName: 'bulletin-action-cell',
      render: (row) => (
        <button
          type="button"
          className={`secondary-button secondary-button--panel bulletin-action-button ${openedBulletinType === 'year' && openedStudentId === String(row?.id) ? 'is-active' : ''}`.trim()}
          onClick={() => openBulletin('year', row?.id)}
        >
          Voir bulletin
        </button>
      )
    }
  ]), [openedBulletinType, openedStudentId]);

  const diplomaColumns = useMemo(() => ([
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
      headerClassName: 'table-col-name',
      cellClassName: 'table-col-name',
      render: (row) => row?.fullName || '-'
    },
    {
      key: 'diplomaAverage',
      title: 'Note finale',
      render: (row) => <strong className="score-number score-number--strong">{formatScore(row?.diplomaAverage)}</strong>
    },
    {
      key: 'action',
      title: 'Bulletin',
      cellClassName: 'bulletin-action-cell',
      render: (row) => (
        <button
          type="button"
          className={`secondary-button secondary-button--panel bulletin-action-button ${openedBulletinType === 'diploma' && openedStudentId === String(row?.id) ? 'is-active' : ''}`.trim()}
          onClick={() => openBulletin('diploma', row?.id)}
        >
          Voir bulletin
        </button>
      )
    }
  ]), [openedBulletinType, openedStudentId]);

  if (isDetailView) {
    return (
      <section className="bulletins-page bulletin-detail-page">
        <article className="panel bulletin-detail-panel">
          <div className="bulletin-detail-toolbar">
            <button
              type="button"
              className="secondary-button secondary-button--panel bulletin-back-button"
              onClick={closeBulletin}
            >
              <ArrowLeft size={18} strokeWidth={2.2} />
              Retour à la liste
            </button>

            <div className="bulletin-detail-toolbar__actions">
              <button
                type="button"
                className="secondary-button secondary-button--panel bulletin-print-button"
                onClick={handlePrintPreview}
                disabled={!canPreviewBulletin || previewLoading}
              >
                <Printer size={18} strokeWidth={2.2} />
                {previewLoading ? 'Ouverture...' : 'Imprimer'}
              </button>

              <button
                type="button"
                className="secondary-button secondary-button--panel bulletin-export-button"
                onClick={handleExportPdf}
                disabled={!canExportPdf || pdfExportLoading}
              >
                <FileDown size={18} strokeWidth={2.2} />
                {pdfExportLoading ? 'Export PDF...' : 'Export PDF'}
              </button>
            </div>
          </div>

          {previewMessage && <div className="alert info">{previewMessage}</div>}
          {pdfExportMessage && <div className="alert info">{pdfExportMessage}</div>}
          {error && <div className="alert error">{error}</div>}

          {openedBulletinType === 'year' && (
            <>
              {(annualLoading || annualDetailLoading) && (
                <EmptyBulletinState
                  title="Chargement du bulletin"
                  text="Le bulletin annuel est en cours de préparation."
                />
              )}

              {!annualLoading && !annualDetailLoading && openedAnnualRow && annualBulletinDetails && (
                <AnnualBulletinDocument
                  row={openedAnnualRow}
                  details={annualBulletinDetails}
                  filters={filters}
                  filiereLabel={currentAnnualBulletinFiliereLabel}
                  studyYearLabel={currentStudyYearLabel}
                />
              )}

              {!annualLoading && !annualDetailLoading && (!openedAnnualRow || !annualBulletinDetails) && (
                <EmptyBulletinState
                  title="Bulletin annuel introuvable"
                  text="Cet étudiant n'a pas été retrouvé dans la sélection actuelle."
                />
              )}
            </>
          )}

          {openedBulletinType === 'diploma' && (
            <>
              {(diplomaLoading || diplomaDetailLoading) && (
                <EmptyBulletinState
                  title="Chargement du bulletin"
                  text="Le bulletin de diplôme est en cours de préparation."
                />
              )}

              {!diplomaLoading && !diplomaDetailLoading && canShowDiploma && openedDiplomaRow && diplomaBulletinDetails && (
                <DiplomaBulletinDocument
                  details={diplomaBulletinDetails}
                  filiereLabel={currentProgramLabel}
                />
              )}

              {!diplomaLoading && !diplomaDetailLoading && (!canShowDiploma || !openedDiplomaRow || !diplomaBulletinDetails) && (
                <EmptyBulletinState
                  title="Bulletin de diplôme introuvable"
                  text="Le bulletin de diplôme n'est pas disponible pour cette sélection."
                />
              )}
            </>
          )}
        </article>
      </section>
    );
  }

  return (
    <section className="bulletins-page">
      <article className="panel results-filter-panel">
        <div className="results-panel-head">
          <div>
            <p className="eyebrow">Bulletins</p>
            <h3>Consultation des bulletins</h3>
            <p className="muted">
              Choisissez une vue, filtrez les étudiants puis ouvrez le bulletin complet depuis la colonne dédiée.
            </p>
          </div>
        </div>

        <FilterBar value={filters} onChange={setFilters} />

        <div className="filter-grid results-filter-grid">
          {availableBulletinTypes.length > 1 && (
            <label className="field-box results-view-field">
              <span className="friendly-field-label">Type de bulletin</span>
              <AppSelect
                key={`${filters?.filiere || 'none'}-${filters?.studyYear || 0}-${isFinalYear ? 'final' : 'not-final'}`}
                value={safeBulletinType}
                onChange={(event) => setPreferredBulletinType(event.target.value)}
              >
                {availableBulletinTypes.map((item) => (
                  <option key={item.value} value={item.value}>{item.label}</option>
                ))}
              </AppSelect>
            </label>
          )}
        </div>

        {error && <div className="alert error">{error}</div>}
      </article>

      {safeBulletinType === 'year' && (
        <article className="panel bulletins-workspace">
          <div className="section-title-row">
            <div>
              <p className="eyebrow">Liste annuelle</p>
              <h3>Bulletins d'année - {currentProgramLabel} / {currentStudyYearLabel}</h3>
              <p className="muted">
                {annualLoading
                  ? 'Chargement des étudiants...'
                  : `${annualRows.length} ${pluralize(annualRows.length, 'étudiant')} disponible${annualRows.length > 1 ? 's' : ''}.`}
              </p>
            </div>
          </div>

          <DataTable columns={yearColumns} rows={annualRows} />
        </article>
      )}

      {safeBulletinType === 'diploma' && (
        <article className="panel bulletins-workspace">
          {canShowDiploma ? (
            <>
              <div className="section-title-row">
                <div>
                  <p className="eyebrow">Liste diplôme</p>
                  <h3>Bulletins de diplôme - {currentProgramLabel}</h3>
                  <p className="muted">
                    {diplomaLoading
                      ? 'Chargement des étudiants...'
                      : `${diplomaRows.length} ${pluralize(diplomaRows.length, 'étudiant')} disponible${diplomaRows.length > 1 ? 's' : ''}.`}
                  </p>
                </div>
              </div>

              <DataTable columns={diplomaColumns} rows={diplomaRows} />
            </>
          ) : (
            <EmptyBulletinState
              title="Vue diplôme indisponible"
              text="Le bulletin de diplôme est réservé à la dernière année de la filière sélectionnée."
            />
          )}
        </article>
      )}
    </section>
  );
}




