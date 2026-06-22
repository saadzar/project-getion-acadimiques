import { formatScore } from '../lib/helpers';
import HorizontalScrollFrame from './HorizontalScrollFrame';

function buildCurriculumHeading(filiere) {
  if (filiere === 'polyvalent') {
    return 'Moyennes pondérées pour le cursus de formation (1ère, 2ème et 3ème année)';
  }

  if (filiere === 'auxiliaire') {
    return 'Moyennes pondérées pour le cursus de formation (1ère et 2ème année)';
  }

  return 'Moyennes pondérées pour le cursus de formation';
}

function getDecisionTone(decision) {
  const normalizedDecision = String(decision || '')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase();

  if (
    normalizedDecision.includes('admis')
    || normalizedDecision.includes('valide')
    || normalizedDecision.includes('laureat')
  ) {
    return 'report-decision-badge--positive';
  }

  if (
    normalizedDecision.includes('reserve')
    || normalizedDecision.includes('attente')
    || normalizedDecision.includes('rattrap')
  ) {
    return 'report-decision-badge--warning';
  }

  if (
    normalizedDecision.includes('ajour')
    || normalizedDecision.includes('echec')
    || normalizedDecision.includes('non')
    || normalizedDecision.includes('redoubl')
  ) {
    return 'report-decision-badge--negative';
  }

  return '';
}

export default function DiplomaResultsTable({
  rows,
  filiere = '',
  showIndividualWork = false,
  fullscreenBeforeContent = null,
  fullscreenAfterContent = null
}) {
  const metricsColSpan = showIndividualWork ? 8 : 6;
  const emptyColSpan = showIndividualWork ? 14 : 12;
  const tableMinWidth = showIndividualWork ? 1520 : 1360;
  const curriculumHeading = buildCurriculumHeading(filiere);
  const weightedLabels = showIndividualWork
    ? {
        controleContinu: 'MPCC *30%',
        examenTheorique: 'MPEFCFT *20%',
        examenPratique: 'MPEFCFP *30%',
        travailIndividuel: 'NSTI *20%'
      }
    : {
        controleContinu: 'MPCC x3 / 8',
        examenTheorique: 'MPEFCFT x2 / 8',
        examenPratique: 'MPEFCFP x3 / 8'
      };

  return (
    <HorizontalScrollFrame
      frameClassName="report-table-frame"
      viewportClassName="report-table-card"
      fullscreenBeforeContent={fullscreenBeforeContent}
      fullscreenAfterContent={fullscreenAfterContent}
    >
      <table className="report-table report-table--diploma" style={{ minWidth: `${tableMinWidth}px` }}>
        <thead>
          <tr className="report-table__head-row report-table__head-row--main">
            <th rowSpan="3" className="report-table__order">
              <span className="report-table__heading">N° d'ordre</span>
            </th>
            <th rowSpan="3" className="report-table__registration">
              <span className="report-table__heading">N° d'inscription</span>
            </th>
            <th rowSpan="3" className="report-table__code">
              <span className="report-table__heading">Code lauréat</span>
            </th>
            <th rowSpan="3" className="report-table__name">
              <span className="report-table__heading">Nom et prénom</span>
            </th>
            <th colSpan={metricsColSpan} className="report-table__curriculum-title">
              <span className="report-table__heading">{curriculumHeading}</span>
            </th>
            <th rowSpan="3" className="report-table__general-average">
              <span className="report-table__heading">Moyenne générale</span>
            </th>
            <th rowSpan="3" className="report-table__decision">
              <span className="report-table__heading">Décision du jury</span>
            </th>
          </tr>
          <tr className="report-table__head-row report-table__head-row--groups">
            <th colSpan="2">Contrôles continus</th>
            <th colSpan="2">Examen théorique</th>
            <th colSpan="2">Examen pratique</th>
            {showIndividualWork && <th colSpan="2">Travail individuel</th>}
          </tr>
          <tr className="report-table__head-row report-table__head-row--metrics">
            <th className="report-table__metric report-table__metric-code">MPCC</th>
            <th className="report-table__metric report-table__metric-code">{weightedLabels.controleContinu}</th>
            <th className="report-table__metric report-table__metric-code">MPEFCFT</th>
            <th className="report-table__metric report-table__metric-code">{weightedLabels.examenTheorique}</th>
            <th className="report-table__metric report-table__metric-code">MPEFCFP</th>
            <th className="report-table__metric report-table__metric-code">{weightedLabels.examenPratique}</th>
            {showIndividualWork && (
              <>
                <th className="report-table__metric report-table__metric-code">NSTI</th>
                <th className="report-table__metric report-table__metric-code">{weightedLabels.travailIndividuel}</th>
              </>
            )}
          </tr>
        </thead>
        <tbody>
          {rows.length === 0 ? (
            <tr>
              <td colSpan={emptyColSpan} className="empty-cell">Aucune donnée à afficher.</td>
            </tr>
          ) : rows.map((row, index) => {
            const decisionTone = getDecisionTone(row.decision);

            return (
              <tr key={row.id || row.registrationNumber || index}>
                <td className="report-table__order">{row.displayOrder || index + 1}</td>
                <td className="report-table__registration">{row.registrationNumber || '-'}</td>
                <td className="report-table__code">
                  <span className="report-code-chip">{row.laureateCode || '-'}</span>
                </td>
                <td className="report-table__name">
                  <div className="report-table__name-cell">
                    <strong>{row.fullName || '-'}</strong>
                    <small>{row.groupName || 'Cursus ETIGES'}</small>
                  </div>
                </td>
                <td className="report-table__metric"><span className="score-number">{formatScore(row.controleContinu)}</span></td>
                <td className="report-table__metric"><span className="score-number">{formatScore(row.controleContinuWeighted)}</span></td>
                <td className="report-table__metric"><span className="score-number">{formatScore(row.examenTheorique)}</span></td>
                <td className="report-table__metric"><span className="score-number">{formatScore(row.examenTheoriqueWeighted)}</span></td>
                <td className="report-table__metric"><span className="score-number">{formatScore(row.examenPratique)}</span></td>
                <td className="report-table__metric"><span className="score-number">{formatScore(row.examenPratiqueWeighted)}</span></td>
                {showIndividualWork && (
                  <>
                    <td className="report-table__metric"><span className="score-number">{formatScore(row.travailIndividuel)}</span></td>
                    <td className="report-table__metric"><span className="score-number">{formatScore(row.travailIndividuelWeighted)}</span></td>
                  </>
                )}
                <td className="report-table__general-average-value">
                  <span className="report-average-badge">
                    <strong className="score-number score-number--strong">{formatScore(row.diplomaAverage)}</strong>
                  </span>
                </td>
                <td className="report-table__decision">
                  <span className={`report-decision-badge ${decisionTone}`.trim()}>{row.decision || '-'}</span>
                </td>
              </tr>
            );
          })}
        </tbody>
      </table>
    </HorizontalScrollFrame>
  );
}
