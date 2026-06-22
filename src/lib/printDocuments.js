import bulletinHeaderLogo from '../assets/bulletin-header-logo.png';
import { filiereBadge, studyYearLabel } from './helpers';
import bulletinHeaderLogoInline from '../assets/bulletin-header-logo.png?inline';
import {
  JURY_MEMBER_COLUMNS,
  JURY_MEMBERS_TITLE,
  normalizeJuryMembersRecord
} from './juryMembers';

const INSTITUTION_NAME = "Ecole Technique d'Informatique de Gestion et des Métiers de la Santé (Établissement privé)";
const INSTITUTION_CODE = 'P0 103';
const EMPTY_SIGNATURE = '................................';
let cachedEmbeddedLogoUrlPromise = null;

function escapeHtml(value) {
  return String(value ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

function normalizeText(value, fallback = '-') {
  const normalizedValue = String(value ?? '').trim().replace(/\s+/g, ' ');
  return normalizedValue || fallback;
}

function sanitizeFileNameSegment(value, fallback = 'document') {
  const normalizedValue = String(value ?? '')
    .trim()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[<>:"/\\|?*\x00-\x1F]+/g, ' ')
    .replace(/[^A-Za-z0-9()\-_ ]+/g, ' ')
    .replace(/\s+/g, '_')
    .replace(/_+/g, '_')
    .replace(/^[_-]+|[_-]+$/g, '');

  return normalizedValue || fallback;
}

function normalizeNumericValue(value) {
  if (value === null || value === undefined || value === '') {
    return null;
  }

  const numericValue = Number(value);
  return Number.isFinite(numericValue) ? numericValue : null;
}

function formatPrintableScore(value, { emptyValue = '-' } = {}) {
  const numericValue = normalizeNumericValue(value);

  if (numericValue === null) {
    return emptyValue;
  }

  return numericValue.toFixed(2).replace('.', ',');
}

function computeCoefficientAverage(items = []) {
  let total = 0;
  let coefficientTotal = 0;

  items.forEach((item) => {
    const coefficient = Number(item?.coefficient || 0);
    const value = Number(item?.value || 0);

    total += value * coefficient;
    coefficientTotal += coefficient;
  });

  if (!coefficientTotal) {
    return 0;
  }

  return Number((total / coefficientTotal).toFixed(2));
}

function buildAbsoluteLogoUrl() {
  const sourceUrl = bulletinHeaderLogoInline || bulletinHeaderLogo;

  if (typeof window === 'undefined') {
    return sourceUrl;
  }

  try {
    return new URL(sourceUrl, window.location.href).href;
  } catch {
    return sourceUrl;
  }
}

function createLogoDataUrl(sourceUrl) {
  if (
    typeof window === 'undefined'
    || typeof document === 'undefined'
    || typeof Image === 'undefined'
  ) {
    return Promise.resolve(sourceUrl);
  }

  return new Promise((resolve) => {
    const image = new Image();

    image.decoding = 'async';
    image.onload = () => {
      try {
        const canvas = document.createElement('canvas');
        const width = image.naturalWidth || image.width;
        const height = image.naturalHeight || image.height;
        const context = canvas.getContext('2d');

        if (!context || !width || !height) {
          resolve(sourceUrl);
          return;
        }

        canvas.width = width;
        canvas.height = height;
        context.drawImage(image, 0, 0, width, height);
        resolve(canvas.toDataURL('image/png'));
      } catch {
        resolve(sourceUrl);
      }
    };
    image.onerror = () => resolve(sourceUrl);
    image.src = sourceUrl;
  });
}

async function resolveLogoUrl() {
  const sourceUrl = buildAbsoluteLogoUrl();

  if (sourceUrl.startsWith('data:image/')) {
    return sourceUrl;
  }

  if (!cachedEmbeddedLogoUrlPromise) {
    cachedEmbeddedLogoUrlPromise = createLogoDataUrl(sourceUrl);
  }

  return cachedEmbeddedLogoUrlPromise;
}

function formatAcademicYearForPrint(value) {
  return normalizeText(value, '-').replace(/\//g, '-');
}

function buildPdfBaseName(parts = [], fallback = 'document') {
  const segments = parts
    .map((part) => sanitizeFileNameSegment(part, ''))
    .filter(Boolean);

  return segments.length ? segments.join('_') : fallback;
}

function buildDiplomaCurriculumTitle(filiere) {
  if (filiere === 'polyvalent') {
    return 'Moyennes pond&eacute;r&eacute;es pour le cursus de formation (1&eacute;re, 2&egrave;me et 3&egrave;me ann&eacute;e)';
  }

  if (filiere === 'auxiliaire') {
    return 'Moyennes pond&eacute;r&eacute;es pour le cursus de formation (1&eacute;re et 2&egrave;me ann&eacute;e)';
  }

  return 'Moyennes pond&eacute;r&eacute;es pour le cursus de formation';
}

function buildMetadataHtml(items = []) {
  return items
    .filter((item) => item && String(item.value ?? '').trim())
    .map((item) => (
      `<p><strong>${escapeHtml(item.label)} :</strong> ${escapeHtml(item.value)}</p>`
    ))
    .join('');
}

function buildTitleLinesHtml(lines = []) {
  return lines
    .filter((line) => String(line || '').trim())
    .map((line, index) => (
      `<p class="print-title-line ${index === 0 ? 'print-title-line--primary' : 'print-title-line--secondary'}">${escapeHtml(line)}</p>`
    ))
    .join('');
}

function buildJuryMembersHtml(members, academicYear = '') {
  const normalizedMembers = normalizeJuryMembersRecord(members, academicYear);

  const headerHtml = JURY_MEMBER_COLUMNS
    .map((column) => `<th>${escapeHtml(column.label)}</th>`)
    .join('');

  const valuesHtml = JURY_MEMBER_COLUMNS
    .map((column) => {
      const rawValue = String(normalizedMembers?.[column.key] || '').trim();
      return `
        <td>
          <div class="jury-signature-field">
            <div class="jury-signature-name">${escapeHtml(rawValue || EMPTY_SIGNATURE)}</div>
          </div>
        </td>
      `;
    })
    .join('');

  return `
    <section class="jury-print">
      <div class="jury-print__title">${escapeHtml(JURY_MEMBERS_TITLE)}</div>
      <table class="print-table print-table--jury">
        <thead>
          <tr>${headerHtml}</tr>
        </thead>
        <tbody>
          <tr>${valuesHtml}</tr>
        </tbody>
      </table>
    </section>
  `;
}

function buildDocumentHtml({
  title = '',
  browserTitle = '',
  titleLines = [],
  metadataItems = [],
  tableHtml = '',
  juryMembers,
  academicYear = '',
  landscape = true,
  dense = false,
  previewMode = true,
  logoUrl = ''
}) {
  const safeLogoUrl = escapeHtml(logoUrl || buildAbsoluteLogoUrl());
  const previewTitle = escapeHtml(title || 'Document');
  const documentTitle = escapeHtml(browserTitle || title || 'document');
  const pageMarginPx = Math.round((9 / 25.4) * 96);
  const fullPageWidth = landscape ? Math.round(11.69 * 96) : Math.round(8.27 * 96);
  const fullPageHeight = landscape ? Math.round(8.27 * 96) : Math.round(11.69 * 96);
  const pageWidth = fullPageWidth - (pageMarginPx * 2);
  const pageMinHeight = fullPageHeight - (pageMarginPx * 2);
  const previewToolbarHtml = previewMode ? `
    <div class="preview-toolbar">
      <div class="preview-toolbar__title">${previewTitle}</div>
      <div class="preview-toolbar__actions">
        <button type="button" class="preview-toolbar__button" onclick="window.location.href='etiges-preview://save-pdf'">Enregistrer PDF</button>
        <button type="button" class="preview-toolbar__button preview-toolbar__button--primary" onclick="window.print()">Imprimer</button>
        <button type="button" class="preview-toolbar__button" onclick="window.close()">Fermer</button>
      </div>
    </div>
  ` : '';

  return `
    <!DOCTYPE html>
    <html lang="fr">
      <head>
        <meta charset="UTF-8" />
        <meta name="viewport" content="width=device-width, initial-scale=1.0" />
        <title>${documentTitle}</title>
        <style>
          @page {
            size: A4 ${landscape ? 'landscape' : 'portrait'};
            margin: 9mm;
          }

          * {
            box-sizing: border-box;
          }

          html,
          body {
            margin: 0;
            padding: 0;
            background: ${previewMode ? '#e5eaf4' : '#ffffff'};
            color: #111111;
            font-family: "Times New Roman", Georgia, serif;
            -webkit-print-color-adjust: exact;
            print-color-adjust: exact;
          }

          body {
            padding: 0;
          }

          .preview-toolbar {
            position: sticky;
            top: 0;
            z-index: 20;
            display: flex;
            align-items: center;
            justify-content: space-between;
            gap: 16px;
            padding: 14px 18px;
            background: #1f2d67;
            color: #ffffff;
            box-shadow: 0 10px 24px rgba(17, 31, 87, 0.24);
          }

          .preview-toolbar__title {
            font-size: 15px;
            font-weight: 700;
          }

          .preview-toolbar__actions {
            display: flex;
            align-items: center;
            gap: 10px;
          }

          .preview-toolbar__button {
            min-height: 40px;
            padding: 8px 16px;
            border: 1px solid rgba(255, 255, 255, 0.18);
            border-radius: 999px;
            background: rgba(255, 255, 255, 0.1);
            color: #ffffff;
            font-size: 14px;
            font-weight: 700;
            cursor: pointer;
          }

          .preview-toolbar__button--primary {
            background: #f08b39;
            border-color: #f08b39;
          }

          .preview-stage {
            padding: 26px;
            overflow: auto;
          }

          .preview-page {
            width: ${pageWidth}px;
            height: ${pageMinHeight}px;
            margin: 0 auto;
            padding: 18px 20px;
            background: #ffffff;
            box-shadow: 0 18px 44px rgba(31, 45, 103, 0.18);
          }

          .preview-page.preview-page--dense {
            padding: 16px 18px;
          }

          .print-sheet {
            width: 100%;
          }

          .print-sheet--dense {
            font-size: 0.95em;
          }

          .preview-page-fit {
            width: 100%;
            height: 100%;
            overflow: hidden;
          }

          .print-sheet-scale {
            width: 100%;
            height: auto;
            transform-origin: top left;
          }

          .print-header {
            margin-bottom: 10px;
          }

          .print-header__top {
            display: flex;
            align-items: flex-start;
            justify-content: flex-start;
            gap: 16px;
            margin-bottom: 8px;
          }

          .print-header__logo {
            width: 180px;
            max-width: 38%;
            height: auto;
            display: block;
          }

          .print-meta {
            display: grid;
            gap: 2px;
            margin-bottom: 8px;
            font-size: 12px;
            line-height: 1.2;
          }

          .print-meta p {
            margin: 0;
          }

          .print-title-block {
            margin-bottom: 10px;
            text-align: center;
          }

          .print-title-line {
            margin: 0;
            line-height: 1.25;
          }

          .print-title-line--primary {
            font-size: 18px;
            font-weight: 700;
          }

          .print-title-line--secondary {
            margin-top: 3px;
            font-size: 13px;
            font-weight: 700;
          }

          .print-head-note {
            display: inline-block;
            margin-top: 2px;
            font-size: 9px;
            font-weight: 700;
          }

          .print-table-wrap {
            width: 100%;
          }

          .print-table {
            width: 100%;
            border-collapse: collapse;
            table-layout: fixed;
          }

          .print-table th,
          .print-table td {
            border: 1px solid #4e4e4e;
            padding: 4px 5px;
            font-size: 10px;
            line-height: 1.15;
            vertical-align: middle;
            word-break: break-word;
          }

          .print-table thead th {
            background: #ececec;
            font-weight: 700;
          }

          .print-table tbody tr:nth-child(even) td {
            background: #fafafa;
          }

          .print-table tfoot td {
            background: #f0f0f0;
            font-weight: 700;
          }

          .print-table .text-left {
            text-align: left;
          }

          .print-table .text-center,
          .print-table .numeric {
            text-align: center;
          }

          .print-table .strong {
            font-weight: 700;
          }

          .print-table .score-cell {
            color: #000000;
            font-weight: 700;
          }

          .print-table--grades th,
          .print-table--grades td,
          .print-table--annual th,
          .print-table--annual td,
          .print-table--diploma th,
          .print-table--diploma td {
            font-size: 9.2px;
          }

          .print-table--grades.print-table--dense th,
          .print-table--grades.print-table--dense td,
          .print-table--diploma.print-table--dense th,
          .print-table--diploma.print-table--dense td {
            font-size: 8.1px;
            padding: 3px 4px;
          }

          .print-table--grades .name-cell {
            width: 170px;
          }

          .print-table--grades .registration-cell {
            width: 82px;
          }

          .print-table--grades .order-cell {
            width: 46px;
          }

          .print-table--annual .name-cell,
          .print-table--diploma .name-cell {
            width: 170px;
          }

          .print-table--annual .decision-cell,
          .print-table--diploma .decision-cell {
            width: 110px;
          }

          .print-table--diploma .code-cell {
            width: 132px;
          }

          .print-table--diploma thead .group-head {
            background: #dfdfdf;
          }

          .print-table--diploma thead .metric-head {
            background: #f4f4f4;
          }

          .print-table--jury th,
          .print-table--jury td {
            font-size: 9.6px;
          }

          .print-table--jury th {
            padding: 8px 6px;
            text-align: center;
          }

          .print-table--jury td {
            padding: 0;
            height: 76px;
            vertical-align: top;
          }

          .jury-print {
            margin-top: 14px;
          }

          .jury-print__title {
            margin-bottom: 6px;
            font-size: 11px;
            font-weight: 700;
          }

          .jury-signature-field {
            min-height: 76px;
            padding: 8px 6px 6px;
            display: flex;
            align-items: flex-start;
            justify-content: flex-start;
          }

          .jury-signature-name {
            font-size: 9.6px;
            font-weight: 700;
            line-height: 1.3;
          }

          @media (max-width: 1220px) {
            .preview-stage {
              padding: 16px;
            }

            .preview-page {
              width: max(${Math.min(pageWidth, 980)}px, calc(100vw - 32px));
            }
          }

          @media print {
            html,
            body {
              background: #ffffff !important;
            }

            .preview-toolbar {
              display: none !important;
            }

            .preview-stage {
              padding: 0 !important;
              overflow: visible !important;
            }

            .preview-page {
              width: 100% !important;
              height: ${pageMinHeight}px !important;
              padding: 18px 20px !important;
              box-shadow: none !important;
              margin: 0 !important;
            }

            .preview-page.preview-page--dense {
              padding: 16px 18px !important;
            }

            .preview-page-fit {
              overflow: visible !important;
            }
          }

          tr {
            page-break-inside: avoid;
          }

          thead {
            display: table-header-group;
          }

          tfoot {
            display: table-footer-group;
          }
        </style>
      </head>
      <body>
        ${previewToolbarHtml}
        <div class="preview-stage">
          <div class="preview-page ${dense ? 'preview-page--dense' : ''}">
            <div class="preview-page-fit">
              <div class="print-sheet-scale">
                <div class="print-sheet ${dense ? 'print-sheet--dense' : ''}">
                  <header class="print-header">
                    <div class="print-header__top">
                      <img class="print-header__logo" src="${safeLogoUrl}" alt="ETIGES" />
                    </div>
                    <div class="print-meta">
                      ${buildMetadataHtml(metadataItems)}
                    </div>
                    <div class="print-title-block">
                      ${buildTitleLinesHtml(titleLines)}
                    </div>
                  </header>

                  <section class="print-table-wrap">
                    ${tableHtml}
                  </section>

                  ${buildJuryMembersHtml(juryMembers, academicYear)}
                </div>
              </div>
            </div>
          </div>
        </div>
        <script>
          (() => {
            const fitPage = () => {
              const pageFitArea = document.querySelector('.preview-page-fit');
              const scaleShell = document.querySelector('.print-sheet-scale');
              const sheet = document.querySelector('.print-sheet');

              if (!pageFitArea || !scaleShell || !sheet) {
                return;
              }

              scaleShell.style.width = '100%';
              scaleShell.style.height = 'auto';
              sheet.style.width = 'auto';
              sheet.style.transform = 'none';
              sheet.style.transformOrigin = 'top left';

              const availableWidth = pageFitArea.clientWidth;
              const availableHeight = pageFitArea.clientHeight;
              const contentWidth = Math.ceil(sheet.scrollWidth);
              const contentHeight = Math.ceil(sheet.scrollHeight);

              if (!availableWidth || !availableHeight || !contentWidth || !contentHeight) {
                return;
              }

              const scale = Math.min(
                availableWidth / contentWidth,
                availableHeight / contentHeight
              );

              scaleShell.style.width = contentWidth * scale + 'px';
              scaleShell.style.height = contentHeight * scale + 'px';
              sheet.style.width = contentWidth + 'px';
              sheet.style.transform = 'scale(' + scale + ')';
            };

            const deferredFit = () => {
              window.requestAnimationFrame(() => {
                window.requestAnimationFrame(fitPage);
              });
            };

            window.addEventListener('load', deferredFit);
            window.addEventListener('resize', deferredFit);
            window.addEventListener('beforeprint', fitPage);
          })();
        </script>
      </body>
    </html>
  `;
}

function buildGradeRowsHtml(subjects = [], rows = []) {
  return rows.map((row, index) => {
    const gradesBySubject = new Map(
      Array.isArray(row?.grades)
        ? row.grades.map((grade) => [grade.subjectId, normalizeNumericValue(grade.value)])
        : []
    );

    const average = computeCoefficientAverage(
      subjects.map((subject) => ({
        coefficient: subject.coefficient,
        value: gradesBySubject.get(subject.id) || 0
      }))
    );

    const cellsHtml = subjects
      .map((subject) => (
        `<td class="numeric score-cell">${formatPrintableScore(gradesBySubject.get(subject.id), { emptyValue: '' })}</td>`
      ))
      .join('');

    return `
      <tr>
        <td class="text-center order-cell">${escapeHtml(String(row?.order || index + 1))}</td>
        <td class="text-center registration-cell">${escapeHtml(normalizeText(row?.student?.registration_number, '-'))}</td>
        <td class="text-left name-cell">${escapeHtml(normalizeText(row?.student?.full_name, '-'))}</td>
        ${cellsHtml}
        <td class="numeric score-cell strong">${formatPrintableScore(average, { emptyValue: '0,00' })}</td>
        <td class="text-center"></td>
      </tr>
    `;
  }).join('');
}

function buildGradeFooterHtml(subjects = [], rows = []) {
  const classAverages = subjects.map((subject) => {
    if (!rows.length) {
      return 0;
    }

    const total = rows.reduce((sum, row) => {
      const grade = Array.isArray(row?.grades)
        ? row.grades.find((entry) => entry.subjectId === subject.id)
        : null;

      return sum + Number(normalizeNumericValue(grade?.value) || 0);
    }, 0);

    return Number((total / rows.length).toFixed(2));
  });

  const classAverage = computeCoefficientAverage(
    subjects.map((subject, index) => ({
      coefficient: subject.coefficient,
      value: classAverages[index]
    }))
  );

  const averageCellsHtml = classAverages
    .map((value) => `<td class="numeric score-cell">${formatPrintableScore(value, { emptyValue: '0,00' })}</td>`)
    .join('');

  return `
    <tfoot>
      <tr>
        <td colspan="3" class="text-left strong">Moyenne de la classe</td>
        ${averageCellsHtml}
        <td class="numeric score-cell strong">${formatPrintableScore(classAverage, { emptyValue: '0,00' })}</td>
        <td></td>
      </tr>
    </tfoot>
  `;
}

function buildGradeTableHtml({ subjects = [], rows = [] }) {
  const subjectHeadersHtml = subjects
    .map((subject) => `<th>${escapeHtml(normalizeText(subject?.name, '-'))}</th>`)
    .join('');

  const subjectCoefficientsHtml = subjects
    .map((subject) => `<th>Coef. ${escapeHtml(String(subject?.coefficient ?? '-'))}</th>`)
    .join('');

  const denseClassName = subjects.length >= 8 ? 'print-table--dense' : '';

  return `
    <table class="print-table print-table--grades ${denseClassName}">
      <thead>
        <tr>
          <th rowspan="2" class="order-cell">N&deg; d'ordre</th>
          <th rowspan="2" class="registration-cell">N&deg; d'inscription</th>
          <th rowspan="2" class="name-cell">Nom et prénom</th>
          ${subjectHeadersHtml}
          <th rowspan="2">Moyenne générale</th>
          <th rowspan="2">Observation jury</th>
        </tr>
        <tr>
          ${subjectCoefficientsHtml}
        </tr>
      </thead>
      <tbody>
        ${rows.length > 0 ? buildGradeRowsHtml(subjects, rows) : `<tr><td colspan="${subjects.length + 5}" class="text-center">Aucune donnée à afficher.</td></tr>`}
      </tbody>
      ${rows.length > 0 ? buildGradeFooterHtml(subjects, rows) : ''}
    </table>
  `;
}

function buildIndividualWorkTableHtml(rows = []) {
  return `
    <table class="print-table print-table--grades">
      <thead>
        <tr>
          <th class="order-cell">N&deg; d'ordre</th>
          <th class="registration-cell">N&deg; d'inscription</th>
          <th class="name-cell">Nom et prénom</th>
          <th>TIFF / NSTI</th>
        </tr>
      </thead>
      <tbody>
        ${rows.length > 0 ? rows.map((row, index) => `
          <tr>
            <td class="text-center order-cell">${escapeHtml(String(row?.order || index + 1))}</td>
            <td class="text-center registration-cell">${escapeHtml(normalizeText(row?.registrationNumber, '-'))}</td>
            <td class="text-left name-cell">${escapeHtml(normalizeText(row?.fullName, '-'))}</td>
            <td class="numeric score-cell strong">${formatPrintableScore(row?.score, { emptyValue: '' })}</td>
          </tr>
        `).join('') : '<tr><td colspan="4" class="text-center">Aucune donnée à afficher.</td></tr>'}
      </tbody>
    </table>
  `;
}

function buildAnnualResultsTableHtml({ rows = [], showIndividualWork = false }) {
  const totalColumns = showIndividualWork ? 9 : 8;
  const annualPercentages = showIndividualWork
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

  return `
    <table class="print-table print-table--annual">
      <thead>
        <tr>
          <th class="order-cell">N&deg; d'ordre</th>
          <th class="registration-cell">N&deg; d'inscription</th>
          <th class="name-cell">Nom et prénom</th>
          <th>Contrôles continus<br><span class="print-head-note">${annualPercentages.controleContinu}</span></th>
          <th>Examen théorique<br><span class="print-head-note">${annualPercentages.examenTheorique}</span></th>
          <th>Examen pratique<br><span class="print-head-note">${annualPercentages.examenPratique}</span></th>
          ${showIndividualWork ? `<th>TIFF<br><span class="print-head-note">${annualPercentages.travailIndividuel}</span></th>` : ''}
          <th>Moyenne générale</th>
          <th class="decision-cell">Décision du jury</th>
        </tr>
      </thead>
      <tbody>
        ${rows.length > 0 ? rows.map((row, index) => `
          <tr>
            <td class="text-center order-cell">${escapeHtml(String(index + 1))}</td>
            <td class="text-center registration-cell">${escapeHtml(normalizeText(row?.registrationNumber, '-'))}</td>
            <td class="text-left name-cell">${escapeHtml(normalizeText(row?.fullName, '-'))}</td>
            <td class="numeric score-cell">${formatPrintableScore(row?.controleContinu)}</td>
            <td class="numeric score-cell">${formatPrintableScore(row?.examenTheorique)}</td>
            <td class="numeric score-cell">${formatPrintableScore(row?.examenPratique)}</td>
            ${showIndividualWork ? `<td class="numeric score-cell">${formatPrintableScore(row?.travailIndividuel)}</td>` : ''}
            <td class="numeric score-cell strong">${formatPrintableScore(row?.yearAverage)}</td>
            <td class="text-center decision-cell">${escapeHtml(normalizeText(row?.status, '-'))}</td>
          </tr>
        `).join('') : `<tr><td colspan="${totalColumns}" class="text-center">Aucune donnée à afficher.</td></tr>`}
      </tbody>
    </table>
  `;
}

function buildDiplomaResultsTableHtml({ rows = [], filiere = '', showIndividualWork = false }) {
  const metricsColSpan = showIndividualWork ? 8 : 6;
  const emptyColSpan = showIndividualWork ? 14 : 12;
  const denseClassName = showIndividualWork || rows.length >= 20 ? 'print-table--dense' : '';
  const curriculumHeading = buildDiplomaCurriculumTitle(filiere);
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

  return `
    <table class="print-table print-table--diploma ${denseClassName}">
      <thead>
        <tr>
          <th rowspan="3" class="order-cell">N&deg; d'ordre</th>
          <th rowspan="3" class="registration-cell">N&deg; d'inscription</th>
          <th rowspan="3" class="code-cell">Code lauréat</th>
          <th rowspan="3" class="name-cell">Nom et prénom</th>
          <th colspan="${metricsColSpan}">${curriculumHeading}</th>
          <th rowspan="3">Moyenne générale</th>
          <th rowspan="3" class="decision-cell">Décision des membres du jury</th>
        </tr>
        <tr>
          <th colspan="2" class="group-head">Contrôles continus</th>
          <th colspan="2" class="group-head">Examen théorique</th>
          <th colspan="2" class="group-head">Examen pratique</th>
          ${showIndividualWork ? '<th colspan="2" class="group-head">Travail individuel</th>' : ''}
        </tr>
        <tr>
          <th class="metric-head">MPCC</th>
          <th class="metric-head">${weightedLabels.controleContinu}</th>
          <th class="metric-head">MPEFCFT</th>
          <th class="metric-head">${weightedLabels.examenTheorique}</th>
          <th class="metric-head">MPEFCFP</th>
          <th class="metric-head">${weightedLabels.examenPratique}</th>
          ${showIndividualWork ? `<th class="metric-head">NSTI</th><th class="metric-head">${weightedLabels.travailIndividuel}</th>` : ''}
        </tr>
      </thead>
      <tbody>
        ${rows.length > 0 ? rows.map((row, index) => `
          <tr>
            <td class="text-center order-cell">${escapeHtml(String(row?.displayOrder || index + 1))}</td>
            <td class="text-center registration-cell">${escapeHtml(normalizeText(row?.registrationNumber, '-'))}</td>
            <td class="text-center code-cell">${escapeHtml(normalizeText(row?.laureateCode, '-'))}</td>
            <td class="text-left name-cell">${escapeHtml(normalizeText(row?.fullName, '-'))}</td>
            <td class="numeric score-cell">${formatPrintableScore(row?.controleContinu)}</td>
            <td class="numeric score-cell">${formatPrintableScore(row?.controleContinuWeighted)}</td>
            <td class="numeric score-cell">${formatPrintableScore(row?.examenTheorique)}</td>
            <td class="numeric score-cell">${formatPrintableScore(row?.examenTheoriqueWeighted)}</td>
            <td class="numeric score-cell">${formatPrintableScore(row?.examenPratique)}</td>
            <td class="numeric score-cell">${formatPrintableScore(row?.examenPratiqueWeighted)}</td>
            ${showIndividualWork ? `<td class="numeric score-cell">${formatPrintableScore(row?.travailIndividuel)}</td><td class="numeric score-cell">${formatPrintableScore(row?.travailIndividuelWeighted)}</td>` : ''}
            <td class="numeric score-cell strong">${formatPrintableScore(row?.diplomaAverage)}</td>
            <td class="text-center decision-cell">${escapeHtml(normalizeText(row?.decision, '-'))}</td>
          </tr>
        `).join('') : `<tr><td colspan="${emptyColSpan}" class="text-center">Aucune donnée à afficher.</td></tr>`}
      </tbody>
    </table>
  `;
}

function formatBulletinStudyYearLabel(value) {
  const numericValue = Number(value);
  return numericValue === 1 ? '1re année' : `${numericValue}ème année`;
}

function buildBulletinStudyYearsList(yearDetails = []) {
  const labels = yearDetails
    .map((entry) => formatBulletinStudyYearLabel(entry?.year))
    .filter(Boolean);

  return labels.length ? labels : ['1re année', '2eme année', '3eme année'];
}

function buildBulletinStudyYearsSummaryLabel(yearDetails = []) {
  return buildBulletinStudyYearsList(yearDetails).join(' + ');
}

function buildBulletinStudyYearsReportLabel(yearDetails = []) {
  return `Report des notes obtenues en ${buildBulletinStudyYearsList(yearDetails).join(' - ')}`;
}

function buildBulletinPdfBaseName({ studentName = '', academicYear = '', bulletinType = 'year' }) {
  return buildPdfBaseName([
    bulletinType === 'diploma' ? 'bulletin_diplome' : 'bulletin_annuel',
    studentName,
    formatAcademicYearForPrint(academicYear)
  ], bulletinType === 'diploma' ? 'bulletin_diplome' : 'bulletin_annuel');
}

function buildBulletinInstitutionHeaderHtml(logoUrl = '') {
  const safeLogoUrl = escapeHtml(logoUrl || buildAbsoluteLogoUrl());

  return `
    <div class="bulletin-paper__institution-header">
      <div class="bulletin-paper__institution-shell">
        <div class="bulletin-paper__institution-logo-wrap" aria-hidden="true">
          <img
            class="bulletin-paper__institution-logo"
            src="${safeLogoUrl}"
            alt="ETIGES"
          />
        </div>

        <table class="bulletin-paper__institution-table" aria-label="Informations de l'établissement">
          <tbody>
            <tr>
              <td rowspan="2" class="bulletin-paper__institution-name-cell">
                <span class="bulletin-paper__institution-name-line">Ecole Technique D'Informatique De Gestion</span>
                <span class="bulletin-paper__institution-name-line">et des Métiers de la Santé (ETIGE)</span>
              </td>
              <td class="bulletin-paper__institution-center-cell">
                5, Rue Abi Tayeb Al Moutanabi - Fes
              </td>
              <td class="bulletin-paper__institution-side-cell">
                <span class="bulletin-paper__institution-phone-line">Tel : 05 35 64 05 95 /</span>
                <span class="bulletin-paper__institution-phone-line">05 35 64 31 37</span>
              </td>
            </tr>
            <tr>
              <td class="bulletin-paper__institution-center-cell bulletin-paper__institution-center-cell--stacked">
                <span class="bulletin-paper__institution-contact-line">
                  Mail : contact@etigefes.ma
                </span>
                <span class="bulletin-paper__institution-contact-line bulletin-paper__institution-contact-line--compact">
                  WWW.etigefes.ma / www.facebook.com/etigefes
                </span>
              </td>
              <td class="bulletin-paper__institution-side-cell">
                <span class="bulletin-paper__institution-fax-line">Fax : 05 35 64 31 72</span>
              </td>
            </tr>
          </tbody>
        </table>
      </div>
    </div>
  `;
}

function buildAnnualBulletinArticleHtml({
  details,
  filiereLabel = '',
  studyYearLabel = '',
  academicYear = '',
  logoUrl = ''
}) {
  const subjectResults = Array.isArray(details?.subjectResults) ? details.subjectResults : [];
  const examAverages = details?.examAverages || {};
  const usesIndividualWork = Boolean(details?.usesIndividualWork);
  const studentName = details?.student?.fullName || '-';
  const effectiveAcademicYear = academicYear || details?.student?.academicYear || '-';

  return `
    <article class="bulletin-paper">
      ${buildBulletinInstitutionHeaderHtml(logoUrl)}

      <header class="bulletin-paper__title-block">
        <h2>Système d'évaluation en ${escapeHtml(normalizeText(studyYearLabel, '-'))} de formation</h2>
        <p>La filière : ${escapeHtml(normalizeText(filiereLabel, '-'))}</p>
      </header>

      <table class="bulletin-paper__table bulletin-paper__table--meta">
        <tbody>
          <tr>
            <th>Nom du stagiaire :</th>
            <td>${escapeHtml(normalizeText(studentName, '-'))}</td>
          </tr>
          <tr>
            <th>Année de formation :</th>
            <td>${escapeHtml(normalizeText(effectiveAcademicYear, '-'))}</td>
          </tr>
        </tbody>
      </table>

      <table class="bulletin-paper__table bulletin-paper__table--annual">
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
          ${subjectResults.length
            ? subjectResults.map((subject) => `
              <tr>
                <td>${escapeHtml(normalizeText(subject?.subjectName, '-'))}</td>
                <td class="bulletin-paper__numeric-cell">${escapeHtml(normalizeText(subject?.coefficient, '-'))}</td>
                <td class="bulletin-paper__numeric-cell"><strong>${formatPrintableScore(subject?.cc)}</strong></td>
                <td class="bulletin-paper__numeric-cell"><strong>${formatPrintableScore(subject?.theoreticalExam)}</strong></td>
                <td class="bulletin-paper__numeric-cell"><strong>${formatPrintableScore(subject?.practicalExam)}</strong></td>
              </tr>
            `).join('')
            : `
              <tr>
                <td colspan="5" class="bulletin-paper__empty-cell">Aucune donnée à afficher.</td>
              </tr>
            `}
          <tr class="bulletin-paper__summary-row">
            <th colspan="2">Moyenne pondérée</th>
            <td class="bulletin-paper__numeric-cell"><strong>${formatPrintableScore(examAverages?.controleContinu)}</strong></td>
            <td class="bulletin-paper__numeric-cell"><strong>${formatPrintableScore(examAverages?.examenTheorique)}</strong></td>
            <td class="bulletin-paper__numeric-cell"><strong>${formatPrintableScore(examAverages?.examenPratique)}</strong></td>
          </tr>
          ${usesIndividualWork ? `
            <tr class="bulletin-paper__summary-row">
              <th colspan="2">Soutenances des travaux individuels</th>
              <td colspan="3" class="bulletin-paper__numeric-cell"><strong>${formatPrintableScore(examAverages?.travailIndividuel)}</strong></td>
            </tr>
          ` : ''}
          <tr class="bulletin-paper__summary-row bulletin-paper__summary-row--strong">
            <th colspan="2">Moyenne générale</th>
            <td colspan="3" class="bulletin-paper__numeric-cell"><strong>${formatPrintableScore(details?.yearAverage)}</strong></td>
          </tr>
          <tr class="bulletin-paper__comments-row">
            <th colspan="2">Décision / Commentaires :</th>
            <td colspan="3">${escapeHtml(normalizeText(details?.status, '-'))}</td>
          </tr>
          <tr class="bulletin-paper__sign-row bulletin-paper__sign-row--annual">
            <td colspan="2" class="bulletin-paper__sign-cell">
              <div class="bulletin-paper__sign-content">
                <strong class="bulletin-paper__sign-label">Signature et cachet du président du jury d'examen</strong>
                <div class="bulletin-paper__sign-space" aria-hidden="true"></div>
              </div>
            </td>
            <td colspan="3" class="bulletin-paper__sign-cell">
              <div class="bulletin-paper__sign-content">
                <strong class="bulletin-paper__sign-label">Signature et cachet du directeur</strong>
                <div class="bulletin-paper__sign-space" aria-hidden="true"></div>
              </div>
            </td>
          </tr>
        </tbody>
      </table>
    </article>
  `;
}

function buildDiplomaBulletinArticleHtml({ details, filiereLabel = '', logoUrl = '' }) {
  const yearDetails = Array.isArray(details?.yearDetails) ? details.yearDetails : [];
  const includeIndividualWork = Boolean(details?.includeIndividualWork);
  const totalColumns = includeIndividualWork ? 5 : 4;
  const diplomaMetrics = details?.diplomaMetrics || {};
  const studyYearsSummaryLabel = buildBulletinStudyYearsSummaryLabel(yearDetails);
  const studyYearsReportLabel = buildBulletinStudyYearsReportLabel(yearDetails);

  return `
    <article class="bulletin-paper bulletin-paper--diploma">
      ${buildBulletinInstitutionHeaderHtml(logoUrl)}

      <header class="bulletin-paper__title-block bulletin-paper__title-block--center">
        <h2>Modalités d'obtention du diplôme</h2>
        <p>Certificat sanctionnant la formation</p>
      </header>

      <table class="bulletin-paper__table bulletin-paper__table--meta">
        <tbody>
          <tr>
            <th>NOM/PRENOM</th>
            <td>${escapeHtml(normalizeText(details?.student?.fullName, '-'))}</td>
          </tr>
          <tr>
            <th>FILIERE</th>
            <td>${escapeHtml(normalizeText(filiereLabel, '-'))}</td>
          </tr>
        </tbody>
      </table>

      <table class="bulletin-paper__table bulletin-paper__table--diploma">
        <colgroup>
          <col class="bulletin-paper__col-label" />
          <col class="bulletin-paper__col-score" />
          <col class="bulletin-paper__col-score" />
          <col class="bulletin-paper__col-score" />
          ${includeIndividualWork ? '<col class="bulletin-paper__col-nsti" />' : ''}
        </colgroup>
        <thead>
          <tr>
            <th>${escapeHtml(studyYearsReportLabel)}</th>
            <th>Contrôles continus</th>
            <th>EFCF Théorique</th>
            <th>EFCF pratique</th>
            ${includeIndividualWork ? '<th class="bulletin-paper__nsti-heading-cell"></th>' : ''}
          </tr>
        </thead>
        <tbody>
          ${yearDetails.map((entry, index) => `
            <tr>
              <th>
                <span class="bulletin-paper__stacked-label">Moyenne des notes obtenue en ${escapeHtml(formatBulletinStudyYearLabel(entry?.year))}</span>
              </th>
              <td class="bulletin-paper__numeric-cell"><strong>${formatPrintableScore(entry?.examAverages?.controleContinu)}</strong></td>
              <td class="bulletin-paper__numeric-cell"><strong>${formatPrintableScore(entry?.examAverages?.examenTheorique)}</strong></td>
              <td class="bulletin-paper__numeric-cell"><strong>${formatPrintableScore(entry?.examAverages?.examenPratique)}</strong></td>
              ${includeIndividualWork && index === 0 ? `
                <td rowspan="${Math.max(yearDetails.length, 1)}" class="bulletin-paper__nsti-side-cell">
                  <div class="bulletin-paper__nsti-side">
                    <span>Note globale attribuée à la soutenance des travaux individuels de formation</span>
                  </div>
                </td>
              ` : ''}
            </tr>
          `).join('')}
          <tr>
            <th>
              <span class="bulletin-paper__stacked-label">Moyenne des notes ${escapeHtml(studyYearsSummaryLabel)}</span>
            </th>
            <td class="bulletin-paper__merged-cell bulletin-paper__numeric-cell"><strong>${formatPrintableScore(diplomaMetrics?.controleContinu)}</strong></td>
            <td class="bulletin-paper__merged-cell bulletin-paper__numeric-cell"><strong>${formatPrintableScore(diplomaMetrics?.examenTheorique)}</strong></td>
            <td class="bulletin-paper__merged-cell bulletin-paper__numeric-cell"><strong>${formatPrintableScore(diplomaMetrics?.examenPratique)}</strong></td>
            ${includeIndividualWork ? `
              <td class="bulletin-paper__nsti-footer-cell bulletin-paper__numeric-cell">
                <span>NSTI</span>
                <strong>${formatPrintableScore(diplomaMetrics?.travailIndividuel)}</strong>
              </td>
            ` : ''}
          </tr>
          <tr class="bulletin-paper__summary-row bulletin-paper__summary-row--strong">
            <th>NOTE FINALE</th>
            <td colspan="${totalColumns - 1}" class="bulletin-paper__numeric-cell"><strong>${formatPrintableScore(diplomaMetrics?.diplomaAverage)}</strong></td>
          </tr>
        </tbody>
      </table>

      <table class="bulletin-paper__table bulletin-paper__table--diploma-footer">
        <tbody>
          <tr class="bulletin-paper__footer-row bulletin-paper__footer-row--label bulletin-paper__footer-row--label-center">
            <th>
              <span class="bulletin-paper__footer-text bulletin-paper__footer-text--italic">
                Observations et commentaires du jury d'examens :
              </span>
            </th>
          </tr>
          <tr class="bulletin-paper__footer-row bulletin-paper__footer-row--blank bulletin-paper__footer-row--blank-observations">
            <td></td>
          </tr>
          <tr class="bulletin-paper__footer-row bulletin-paper__footer-row--label bulletin-paper__footer-row--label-center">
            <th>
              <span class="bulletin-paper__footer-text bulletin-paper__footer-text--italic">
                Décision du jury d'examens :
              </span>
            </th>
          </tr>
          <tr class="bulletin-paper__footer-row bulletin-paper__footer-row--blank bulletin-paper__footer-row--blank-decision">
            <td></td>
          </tr>
          <tr class="bulletin-paper__footer-row bulletin-paper__footer-row--label bulletin-paper__footer-row--label-center">
            <th>
              <span class="bulletin-paper__footer-signature-label">
                Signature et cachet du président du jury d'examen :
              </span>
            </th>
          </tr>
          <tr class="bulletin-paper__footer-row bulletin-paper__footer-row--blank bulletin-paper__footer-row--blank-signature">
            <td></td>
          </tr>
        </tbody>
      </table>
    </article>
  `;
}

function buildBulletinPreviewHtml({
  title = '',
  browserTitle = '',
  bulletinHtml = '',
  landscape = false
}) {
  const previewTitle = escapeHtml(title || 'Bulletin');
  const documentTitle = escapeHtml(browserTitle || title || 'bulletin');
  const pageMarginPx = Math.round((9 / 25.4) * 96);
  const fullPageWidth = landscape ? Math.round(11.69 * 96) : Math.round(8.27 * 96);
  const fullPageHeight = landscape ? Math.round(8.27 * 96) : Math.round(11.69 * 96);
  const pageWidth = fullPageWidth - (pageMarginPx * 2);
  const pageMinHeight = fullPageHeight - (pageMarginPx * 2);
  const screenPaperWidth = landscape ? 980 : 920;
  const screenPreviewPageWidth = landscape ? 1040 : 980;

  return `
    <!DOCTYPE html>
    <html lang="fr">
      <head>
        <meta charset="UTF-8" />
        <meta name="viewport" content="width=device-width, initial-scale=1.0" />
        <title>${documentTitle}</title>
        <style>
          @page {
            size: A4 ${landscape ? 'landscape' : 'portrait'};
            margin: 9mm;
          }

          * {
            box-sizing: border-box;
          }

          html,
          body {
            margin: 0;
            padding: 0;
            background: #e5eaf4;
            color: #111111;
            font-family: "Aptos", "Segoe UI Variable Text", "Trebuchet MS", "Gill Sans", sans-serif;
            -webkit-print-color-adjust: exact;
            print-color-adjust: exact;
          }

          .preview-toolbar {
            position: sticky;
            top: 0;
            z-index: 20;
            display: flex;
            align-items: center;
            justify-content: space-between;
            gap: 16px;
            padding: 14px 18px;
            background: #1f2d67;
            color: #ffffff;
            box-shadow: 0 10px 24px rgba(17, 31, 87, 0.24);
          }

          .preview-toolbar__title {
            font-size: 15px;
            font-weight: 700;
          }

          .preview-toolbar__actions {
            display: flex;
            align-items: center;
            gap: 10px;
          }

          .preview-toolbar__button {
            min-height: 40px;
            padding: 8px 16px;
            border: 1px solid rgba(255, 255, 255, 0.18);
            border-radius: 999px;
            background: rgba(255, 255, 255, 0.1);
            color: #ffffff;
            font-size: 14px;
            font-weight: 700;
            cursor: pointer;
          }

          .preview-toolbar__button--primary {
            background: #f08b39;
            border-color: #f08b39;
          }

          .preview-stage {
            padding: 26px;
            overflow: auto;
          }

          .preview-page {
            width: ${screenPreviewPageWidth}px;
            min-height: ${pageMinHeight}px;
            margin: 0 auto;
            padding: 0;
            background: transparent;
            box-shadow: none;
          }

          .preview-page-fit {
            width: 100%;
            height: 100%;
            overflow: hidden;
          }

          .print-sheet-scale {
            width: 100%;
            height: auto;
            transform-origin: top left;
          }

          .print-sheet {
            width: 100%;
          }

          .bulletin-paper {
            width: min(100%, ${screenPaperWidth}px);
            margin: 0 auto;
            padding: 24px 26px 28px;
            border: 1px solid #8e8e8e;
            border-radius: 6px;
            background: #ffffff;
            color: #1e1e1e;
            font-family: "Aptos", "Segoe UI Variable Text", "Trebuchet MS", "Gill Sans", sans-serif;
            box-shadow: 0 18px 38px rgba(24, 37, 92, 0.08);
          }

          .bulletin-paper--diploma {
            width: min(100%, 980px);
            padding: 20px 22px 24px;
          }

          .bulletin-paper__institution-header {
            margin-bottom: 16px;
          }

          .bulletin-paper__institution-shell {
            display: flex;
            align-items: stretch;
            gap: 10px;
          }

          .bulletin-paper__institution-logo-wrap {
            flex: 0 0 auto;
            display: flex;
            align-items: center;
            justify-content: center;
          }

          .bulletin-paper__institution-table {
            width: auto;
            flex: 1 1 auto;
            border-collapse: collapse;
            table-layout: auto;
          }

          .bulletin-paper__institution-table td {
            border: 1px solid #8f8f8f;
            padding: 6px 7px;
            vertical-align: middle;
            color: #1e1e1e;
            font-size: 0.69rem;
            line-height: 1.18;
            word-break: normal;
            overflow-wrap: break-word;
          }

          .bulletin-paper__institution-name-cell {
            width: 44%;
            background: #ffffff;
            color: #1f2d67;
            font-size: 0.69rem;
            font-weight: 700;
            line-height: 1.25;
          }

          .bulletin-paper__institution-center-cell {
            width: 34%;
            text-align: center;
            font-weight: 700;
          }

          .bulletin-paper__institution-side-cell {
            width: 22%;
            text-align: center;
            font-weight: 700;
            font-size: 0.66rem;
          }

          .bulletin-paper__institution-name-line,
          .bulletin-paper__institution-center-cell--stacked span,
          .bulletin-paper__institution-side-cell span {
            display: block;
          }

          .bulletin-paper__institution-contact-line,
          .bulletin-paper__institution-phone-line,
          .bulletin-paper__institution-fax-line {
            white-space: nowrap;
            word-break: normal;
            overflow-wrap: normal;
          }

          .bulletin-paper__institution-contact-line--compact {
            font-size: 0.6rem;
            letter-spacing: -0.01em;
          }

          .bulletin-paper__institution-name-line + .bulletin-paper__institution-name-line,
          .bulletin-paper__institution-center-cell--stacked span + span,
          .bulletin-paper__institution-side-cell span + span {
            margin-top: 4px;
          }

          .bulletin-paper__institution-logo {
            width: auto;
            height: 58px;
            display: block;
          }

          .bulletin-paper__title-block {
            margin-bottom: 16px;
            text-align: center;
          }

          .bulletin-paper__title-block h2 {
            margin: 0 0 4px;
            color: #111111;
            font-size: 17px;
            font-weight: 800;
            letter-spacing: 0.02em;
            text-transform: uppercase;
          }

          .bulletin-paper__title-block p {
            margin: 0;
            color: #222222;
            font-size: 14px;
            font-weight: 700;
          }

          .bulletin-paper__title-block--center h2,
          .bulletin-paper__title-block--center p {
            text-transform: uppercase;
          }

          .bulletin-paper__table {
            width: 100%;
            border-collapse: collapse;
            table-layout: fixed;
          }

          .bulletin-paper__table + .bulletin-paper__table {
            margin-top: 16px;
          }

          .bulletin-paper__col-label {
            width: 33%;
          }

          .bulletin-paper__col-score {
            width: 17%;
          }

          .bulletin-paper__col-nsti {
            width: 16%;
          }

          .bulletin-paper__table th,
          .bulletin-paper__table td {
            border: 1px solid #8f8f8f;
            padding: 8px 7px;
            color: #1e1e1e;
            font-size: 12px;
            line-height: 1.2;
            vertical-align: middle;
          }

          .bulletin-paper__table th {
            font-weight: 700;
          }

          .bulletin-paper__table--meta th {
            width: 34%;
            text-align: left;
            background: #fafafa;
          }

          .bulletin-paper__table--meta td {
            background: #ffffff;
          }

          .bulletin-paper__table--annual thead th,
          .bulletin-paper__table--diploma thead th {
            background: #ececec;
            text-align: center;
          }

          .bulletin-paper__table--annual tbody td,
          .bulletin-paper__table--annual tbody th,
          .bulletin-paper__table--diploma tbody td,
          .bulletin-paper__table--diploma tbody th {
            background: #ffffff;
          }

          .bulletin-paper__table--annual tbody td strong,
          .bulletin-paper__table--diploma tbody td strong {
            color: #000000;
            font-weight: 700;
          }

          .bulletin-paper__summary-row th,
          .bulletin-paper__summary-row td {
            background: #f1f1f1;
          }

          .bulletin-paper__summary-row--strong th,
          .bulletin-paper__summary-row--strong td {
            background: #e4e4e4;
          }

          .bulletin-paper__summary-row--strong strong {
            font-size: 13px;
          }

          .bulletin-paper__comments-row td,
          .bulletin-paper__comments-row th {
            background: #fbfbfb;
          }

          .bulletin-paper__comments-row td {
            height: 58px;
          }

          .bulletin-paper__sign-row td {
            height: 86px;
            vertical-align: top;
            font-weight: 700;
          }

          .bulletin-paper__sign-cell {
            padding: 8px 10px;
            background: #ffffff;
          }

          .bulletin-paper__sign-content {
            min-height: 112px;
            display: flex;
            flex-direction: column;
            align-items: stretch;
          }

          .bulletin-paper__sign-label {
            display: block;
            font-size: 11px;
            line-height: 1.25;
          }

          .bulletin-paper__sign-space {
            flex: 1 1 auto;
            min-height: 68px;
          }

          .bulletin-paper__merged-cell {
            text-align: center;
          }

          .bulletin-paper__numeric-cell {
            text-align: center;
            vertical-align: middle;
          }

          .bulletin-paper__stacked-label {
            display: block;
            line-height: 1.28;
          }

          .bulletin-paper__nsti-heading-cell {
            background: #ffffff;
          }

          .bulletin-paper__nsti-side-cell {
            padding: 0;
            background: #ffffff;
          }

          .bulletin-paper__nsti-side {
            min-height: 100%;
            height: 100%;
            display: flex;
            flex-direction: column;
            justify-content: center;
            padding: 10px 8px;
            text-align: left;
          }

          .bulletin-paper__nsti-side span {
            font-weight: 700;
            line-height: 1.35;
          }

          .bulletin-paper__nsti-footer-cell {
            text-align: center;
            background: #ffffff;
          }

          .bulletin-paper__nsti-footer-cell span {
            display: block;
            margin-bottom: 8px;
            font-weight: 700;
          }

          .bulletin-paper__nsti-footer-cell strong {
            display: block;
            font-size: 13px;
          }

          .bulletin-paper__table--diploma th,
          .bulletin-paper__table--diploma td {
            padding: 7px 6px;
            font-size: 11px;
          }

          .bulletin-paper__table--diploma tbody th {
            text-align: left;
          }

          .bulletin-paper__table--diploma .bulletin-paper__summary-row th,
          .bulletin-paper__table--diploma .bulletin-paper__summary-row td {
            background: #f6f6f6;
          }

          .bulletin-paper__table--diploma .bulletin-paper__summary-row--strong th,
          .bulletin-paper__table--diploma .bulletin-paper__summary-row--strong td {
            background: #ececec;
          }

          .bulletin-paper__table--diploma .bulletin-paper__merged-cell strong,
          .bulletin-paper__table--diploma .bulletin-paper__nsti-footer-cell strong,
          .bulletin-paper__table--diploma .bulletin-paper__summary-row--strong strong {
            font-size: 13px;
          }

          .bulletin-paper__table--diploma-footer {
            margin-top: 22px;
          }

          .bulletin-paper__table--diploma-footer th,
          .bulletin-paper__table--diploma-footer td {
            background: #ffffff;
          }

          .bulletin-paper__table--diploma-footer th {
            padding: 7px 10px;
            text-align: center;
          }

          .bulletin-paper__footer-text {
            display: block;
            color: #111111;
            font-size: 12px;
            font-weight: 700;
            line-height: 1.2;
          }

          .bulletin-paper__footer-text--italic {
            font-style: italic;
          }

          .bulletin-paper__footer-row--blank td {
            background: #ffffff;
            padding: 0;
          }

          .bulletin-paper__footer-row--blank-observations td {
            height: 80px;
          }

          .bulletin-paper__footer-row--blank-decision td {
            height: 48px;
          }

          .bulletin-paper__footer-row--blank-signature td {
            height: 100px;
          }

          .bulletin-paper__footer-signature-label {
            display: block;
            color: #111111;
            font-size: 12px;
            font-style: italic;
            font-weight: 700;
            line-height: 1.2;
          }

          .bulletin-paper__empty-cell {
            text-align: center;
          }

          @media (max-width: 1220px) {
            .preview-stage {
              padding: 16px;
            }

            .preview-page {
              width: min(100%, ${screenPreviewPageWidth}px);
            }
          }

          @media print {
            html,
            body {
              background: #ffffff !important;
            }

            .preview-toolbar {
              display: none !important;
            }

            .preview-stage {
              padding: 0 !important;
              overflow: visible !important;
            }

            .preview-page {
              width: 100% !important;
              height: ${pageMinHeight}px !important;
              min-height: 0 !important;
              padding: 0 !important;
              background: #ffffff !important;
              box-shadow: none !important;
              margin: 0 !important;
            }

            .preview-page-fit {
              overflow: visible !important;
            }

            .bulletin-paper,
            .bulletin-paper--diploma {
              width: 100% !important;
              max-width: none !important;
              margin: 0 !important;
              border-radius: 0 !important;
              box-shadow: none !important;
            }
          }

          tr {
            page-break-inside: avoid;
          }
        </style>
      </head>
      <body>
        <div class="preview-toolbar">
          <div class="preview-toolbar__title">${previewTitle}</div>
          <div class="preview-toolbar__actions">
            <button type="button" class="preview-toolbar__button" onclick="window.location.href='etiges-preview://save-pdf'">Enregistrer PDF</button>
            <button type="button" class="preview-toolbar__button preview-toolbar__button--primary" onclick="window.print()">Imprimer</button>
            <button type="button" class="preview-toolbar__button" onclick="window.close()">Fermer</button>
          </div>
        </div>
        <div class="preview-stage">
          <div class="preview-page">
            <div class="preview-page-fit">
              <div class="print-sheet-scale">
                <div class="print-sheet">
                  ${bulletinHtml}
                </div>
              </div>
            </div>
          </div>
        </div>
        <script>
          (() => {
            const fitPage = () => {
              const pageFitArea = document.querySelector('.preview-page-fit');
              const scaleShell = document.querySelector('.print-sheet-scale');
              const sheet = document.querySelector('.print-sheet');

              if (!pageFitArea || !scaleShell || !sheet) {
                return;
              }

              scaleShell.style.width = '100%';
              scaleShell.style.height = 'auto';
              sheet.style.width = 'auto';
              sheet.style.transform = 'none';
              sheet.style.transformOrigin = 'top left';

              const availableWidth = pageFitArea.clientWidth;
              const availableHeight = pageFitArea.clientHeight;
              const contentWidth = Math.ceil(sheet.scrollWidth);
              const contentHeight = Math.ceil(sheet.scrollHeight);

              if (!availableWidth || !availableHeight || !contentWidth || !contentHeight) {
                return;
              }

              const scale = Math.min(
                availableWidth / contentWidth,
                availableHeight / contentHeight
              );

              scaleShell.style.width = contentWidth * scale + 'px';
              scaleShell.style.height = contentHeight * scale + 'px';
              sheet.style.width = contentWidth + 'px';
              sheet.style.transform = 'scale(' + scale + ')';
            };

            const deferredFit = () => {
              window.requestAnimationFrame(() => {
                window.requestAnimationFrame(fitPage);
              });
            };

            window.addEventListener('load', deferredFit);
            window.addEventListener('resize', deferredFit);
            window.addEventListener('beforeprint', fitPage);
          })();
        </script>
      </body>
    </html>
  `;
}

async function runPreviewJob({ title, html, landscape = true, defaultFileName = '', fullScreen = false }) {
  if (!window?.etigesApi?.previewDocument) {
    throw new Error("Le service d'aperçu est indisponible.");
  }

  return window.etigesApi.previewDocument({
    title,
    html,
    landscape,
    defaultFileName,
    fullScreen
  });
}

export async function printGradeMatrixDocument({
  group,
  subjects = [],
  rows = [],
  juryMembers,
  examTypeLabel = ''
}) {
  const academicYear = group?.academic_year;
  const logoUrl = await resolveLogoUrl();
  const browserTitle = buildPdfBaseName([
    'tableau_notes',
    examTypeLabel,
    group?.name,
    formatAcademicYearForPrint(academicYear)
  ], 'tableau_notes');
  const titleLines = [
    `TABLEAU RÉCAPITULATIF DES ${String(examTypeLabel || '').trim().toUpperCase()} DE FIN DE CURSUS DE FORMATION`,
    `${String(studyYearLabel(group?.study_year) || '').toUpperCase()} - ${String(filiereBadge(group?.filiere) || '').toUpperCase()} - ${String(group?.name || '').toUpperCase()}`
  ];
  const metadataItems = [
    { label: 'Établissement', value: INSTITUTION_NAME },
    { label: "Code de l'établissement", value: INSTITUTION_CODE },
    { label: 'Filière', value: filiereBadge(group?.filiere) },
    { label: "Niveau d'études", value: studyYearLabel(group?.study_year) },
    { label: 'Groupe', value: normalizeText(group?.name, '-') },
    { label: 'Année académique', value: formatAcademicYearForPrint(academicYear) },
    { label: "Type d'évaluation", value: normalizeText(examTypeLabel, '-') }
  ];

  return runPreviewJob({
    title: `Notes ${group?.name || 'groupe'}`,
    defaultFileName: browserTitle,
    landscape: true,
    html: buildDocumentHtml({
      title: `Notes ${group?.name || 'groupe'}`,
      browserTitle,
      titleLines,
      metadataItems,
      tableHtml: buildGradeTableHtml({ subjects, rows }),
      juryMembers,
      academicYear,
      landscape: true,
      dense: subjects.length >= 8,
      logoUrl
    })
  });
}

export async function printIndividualWorkDocument({
  group,
  rows = [],
  juryMembers
}) {
  const academicYear = group?.academic_year;
  const logoUrl = await resolveLogoUrl();
  const browserTitle = buildPdfBaseName([
    'tableau_travail_individuel',
    group?.name,
    formatAcademicYearForPrint(academicYear)
  ], 'tableau_travail_individuel');
  const titleLines = [
    'TABLEAU DU TRAVAIL INDIVIDUEL / TIFF',
    `${String(studyYearLabel(group?.study_year) || '').toUpperCase()} - ${String(filiereBadge(group?.filiere) || '').toUpperCase()} - ${String(group?.name || '').toUpperCase()}`
  ];
  const metadataItems = [
    { label: 'Établissement', value: INSTITUTION_NAME },
    { label: "Code de l'établissement", value: INSTITUTION_CODE },
    { label: 'Filière', value: filiereBadge(group?.filiere) },
    { label: "Niveau d'études", value: studyYearLabel(group?.study_year) },
    { label: 'Groupe', value: normalizeText(group?.name, '-') },
    { label: 'Année académique', value: formatAcademicYearForPrint(academicYear) }
  ];

  return runPreviewJob({
    title: `Travail individuel ${group?.name || 'groupe'}`,
    defaultFileName: browserTitle,
    landscape: true,
    html: buildDocumentHtml({
      title: `Travail individuel ${group?.name || 'groupe'}`,
      browserTitle,
      titleLines,
      metadataItems,
      tableHtml: buildIndividualWorkTableHtml(rows),
      juryMembers,
      academicYear,
      landscape: true,
      logoUrl
    })
  });
}

export async function printAnnualResultsDocument({
  groupName = '',
  rows = [],
  juryMembers,
  currentProgramLabel = '',
  currentStudyYearLabel = '',
  currentProgramLevel = '',
  currentAcademicYearLabel = '',
  documentTitleLines = [],
  showIndividualWork = false
}) {
  const logoUrl = await resolveLogoUrl();
  const browserTitle = buildPdfBaseName([
    'resultats_annuels',
    groupName,
    formatAcademicYearForPrint(currentAcademicYearLabel)
  ], 'resultats_annuels');

  return runPreviewJob({
    title: `Résultats annuels ${groupName || 'groupe'}`,
    defaultFileName: browserTitle,
    landscape: true,
    html: buildDocumentHtml({
      title: `Résultats annuels ${groupName || 'groupe'}`,
      browserTitle,
      titleLines: documentTitleLines,
      metadataItems: [
        { label: 'Établissement', value: INSTITUTION_NAME },
        { label: "Code de l'établissement", value: INSTITUTION_CODE },
        { label: 'Filière', value: `${normalizeText(currentProgramLabel, '-')} - ${normalizeText(currentStudyYearLabel, '-')}` },
        { label: 'Niveau de formation', value: normalizeText(currentProgramLevel, '-') },
        { label: 'Année de formation', value: normalizeText(currentAcademicYearLabel, '-') },
        { label: 'Groupe', value: normalizeText(groupName, '-') }
      ],
      tableHtml: buildAnnualResultsTableHtml({ rows, showIndividualWork }),
      juryMembers,
      academicYear: currentAcademicYearLabel,
      landscape: true,
      logoUrl
    })
  });
}

export async function printDiplomaResultsDocument({
  groupName = '',
  rows = [],
  filiere = '',
  juryMembers,
  currentProgramLabel = '',
  currentStudyYearLabel = '',
  currentProgramLevel = '',
  currentAcademicYearLabel = '',
  documentTitleLines = [],
  showIndividualWork = false
}) {
  const logoUrl = await resolveLogoUrl();
  const browserTitle = buildPdfBaseName([
    'tableau_diplome',
    groupName,
    formatAcademicYearForPrint(currentAcademicYearLabel)
  ], 'tableau_diplome');

  return runPreviewJob({
    title: `Tableau du diplôme ${groupName || 'groupe'}`,
    defaultFileName: browserTitle,
    landscape: true,
    html: buildDocumentHtml({
      title: `Résultats du diplôme ${groupName || 'groupe'}`,
      browserTitle,
      titleLines: documentTitleLines,
      metadataItems: [
        { label: 'Établissement', value: INSTITUTION_NAME },
        { label: "Code de l'établissement", value: INSTITUTION_CODE },
        { label: 'Filière', value: `${normalizeText(currentProgramLabel, '-')} ${normalizeText(currentStudyYearLabel, '-')}` },
        { label: 'Niveau de formation', value: normalizeText(currentProgramLevel, '-') },
        { label: 'Année de formation', value: normalizeText(currentAcademicYearLabel, '-') },
        { label: 'Groupe', value: normalizeText(groupName, '-') }
      ],
      tableHtml: buildDiplomaResultsTableHtml({ rows, filiere, showIndividualWork }),
      juryMembers,
      academicYear: currentAcademicYearLabel,
      landscape: true,
      dense: showIndividualWork || rows.length >= 20,
      logoUrl
    })
  });
}

export async function printAnnualBulletinDocument({
  details,
  filiereLabel = '',
  studyYearLabel = '',
  academicYear = ''
}) {
  const studentName = details?.student?.fullName || 'etudiant';
  const effectiveAcademicYear = academicYear || details?.student?.academicYear || '';
  const logoUrl = await resolveLogoUrl();
  const browserTitle = buildBulletinPdfBaseName({
    studentName,
    academicYear: effectiveAcademicYear,
    bulletinType: 'year'
  });

  return runPreviewJob({
    title: `Bulletin annuel ${studentName}`,
    defaultFileName: browserTitle,
    landscape: false,
    html: buildBulletinPreviewHtml({
      title: `Bulletin annuel ${studentName}`,
      browserTitle,
      landscape: false,
      bulletinHtml: buildAnnualBulletinArticleHtml({
        details,
        filiereLabel,
        studyYearLabel,
        academicYear: effectiveAcademicYear,
        logoUrl
      })
    })
  });
}

export async function printDiplomaBulletinDocument({
  details,
  filiereLabel = ''
}) {
  const studentName = details?.student?.fullName || 'etudiant';
  const academicYear = details?.student?.academicYear || '';
  const logoUrl = await resolveLogoUrl();
  const browserTitle = buildBulletinPdfBaseName({
    studentName,
    academicYear,
    bulletinType: 'diploma'
  });

  return runPreviewJob({
    title: `Bulletin de diplôme ${studentName}`,
    defaultFileName: browserTitle,
    landscape: true,
    html: buildBulletinPreviewHtml({
      title: `Bulletin de diplôme ${studentName}`,
      browserTitle,
      landscape: true,
      bulletinHtml: buildDiplomaBulletinArticleHtml({
        details,
        filiereLabel,
        logoUrl
      })
    })
  });
}


