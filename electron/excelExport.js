const fs = require('fs');
const path = require('path');
const { execFileSync } = require('child_process');
const { app, BrowserWindow, dialog } = require('electron');
const XLSX = require('xlsx');

function sanitizeFileNameSegment(value) {
  return String(value || '')
    .trim()
    .replace(/[<>:"/\\|?*\x00-\x1F]+/g, '-')
    .replace(/\s+/g, '_')
    .replace(/-+/g, '-')
    .replace(/^[-_.]+|[-_.]+$/g, '')
    || 'export';
}

function safeSheetName(value, fallback) {
  const normalizedValue = String(value || fallback || 'Sheet')
    .replace(/[:\\/?*\[\]]/g, ' ')
    .trim();

  return (normalizedValue || fallback || 'Sheet').slice(0, 31);
}

function pushRows(sheet, rows, startRow) {
  XLSX.utils.sheet_add_aoa(sheet, rows, { origin: { r: startRow, c: 0 } });
  return startRow + rows.length;
}

function ensureMerges(sheet) {
  if (!sheet['!merges']) {
    sheet['!merges'] = [];
  }

  return sheet['!merges'];
}

function buildFileName(prefix, filters = {}) {
  const filiere = sanitizeFileNameSegment(filters.filiere || 'resultats');
  const studyYear = sanitizeFileNameSegment(filters.studyYear || '');
  const academicYear = sanitizeFileNameSegment(String(filters.academicYear || '').replace('/', '-'));
  const parts = [prefix, filiere, studyYear, academicYear].filter(Boolean);
  return `${parts.join('_')}.xlsx`;
}

function createWorkbook() {
  return XLSX.utils.book_new();
}

const JURY_MEMBERS_TITLE = "Émargement des membres du jury d'examen";
const JURY_MEMBER_COLUMNS = [
  {
    key: 'president_name',
    label: "Président du jury d'examen"
  },
  {
    key: 'state_representative_name',
    label: "Représentant de l'État"
  },
  {
    key: 'external_professional_member_name',
    label: 'Membre professionnel externe'
  },
  {
    key: 'internal_member_1_name',
    label: 'Membre interne'
  },
  {
    key: 'internal_member_2_name',
    label: 'Membre interne'
  }
];

function normalizeJuryMemberCellValue(value) {
  return String(value || '').trim();
}

function appendJuryMembersSection({
  sheet,
  merges,
  currentRow,
  totalColumns,
  juryMembers
}) {
  const effectiveColumnCount = Math.max(5, Number(totalColumns) || 0);

  currentRow = pushRows(sheet, [[JURY_MEMBERS_TITLE]], currentRow);
  merges.push({
    s: { r: currentRow - 1, c: 0 },
    e: { r: currentRow - 1, c: effectiveColumnCount - 1 }
  });
  currentRow = pushRows(sheet, [JURY_MEMBER_COLUMNS.map((column) => column.label)], currentRow);
  currentRow = pushRows(sheet, [JURY_MEMBER_COLUMNS.map((column) => normalizeJuryMemberCellValue(juryMembers?.[column.key]))], currentRow);

  return currentRow;
}

function findHashedAsset(directory, prefixes) {
  if (!fs.existsSync(directory)) return null;

  const assetName = fs.readdirSync(directory).find((entry) => {
    const lowerEntry = entry.toLowerCase();

    return (
      prefixes.some((prefix) => lowerEntry.startsWith(prefix)) &&
      /\.(png|jpg|jpeg)$/i.test(entry)
    );
  });

  return assetName ? path.join(directory, assetName) : null;
}

function resolveExcelLogoPath() {
  const candidates = [
    path.join(__dirname, '..', 'src', 'assets', 'logo-blanc.png'),
    path.join(__dirname, '..', 'dist', 'assets', 'logo-blanc.png')
  ];

  const directMatch = candidates.find((candidate) => fs.existsSync(candidate));
  if (directMatch) return directMatch;

  return findHashedAsset(path.join(__dirname, '..', 'dist', 'assets'), [
    'logo-blanc'
  ]);
}

function escapePowerShellLiteral(value) {
  return String(value || '').replace(/'/g, "''");
}

function injectLogoIntoWorkbook(filePath, sheetCount = 1) {
  if (process.platform !== 'win32') return;

  const imagePath = resolveExcelLogoPath();
  if (!filePath || !imagePath || !fs.existsSync(filePath) || !fs.existsSync(imagePath)) {
    return;
  }

  const normalizedSheetCount = Math.max(1, Number(sheetCount) || 1);
  const sheetIndexes = Array.from({ length: normalizedSheetCount }, (_, index) => index + 1).join(',');
  const workbookLiteral = escapePowerShellLiteral(path.resolve(filePath));
  const imageLiteral = escapePowerShellLiteral(path.resolve(imagePath));
  const powerShellScript = `
Add-Type -AssemblyName System.IO.Compression
Add-Type -AssemblyName System.IO.Compression.FileSystem

$workbookPath = '${workbookLiteral}'
$imagePath = '${imageLiteral}'
$sheetIndexes = @(${sheetIndexes})
$imageEntryPath = 'xl/media/logo-blanc.png'
$drawingRelType = 'http://schemas.openxmlformats.org/officeDocument/2006/relationships/drawing'
$imageRelType = 'http://schemas.openxmlformats.org/officeDocument/2006/relationships/image'
$contentTypesNs = 'http://schemas.openxmlformats.org/package/2006/content-types'
$worksheetNs = 'http://schemas.openxmlformats.org/spreadsheetml/2006/main'
$relsNs = 'http://schemas.openxmlformats.org/package/2006/relationships'
$officeRelNs = 'http://schemas.openxmlformats.org/officeDocument/2006/relationships'

function Remove-ArchiveEntry {
  param($Archive, [string]$EntryPath)
  $entry = $Archive.GetEntry($EntryPath)
  if ($entry) {
    $entry.Delete()
  }
}

function Write-ArchiveText {
  param($Archive, [string]$EntryPath, [string]$Content)
  Remove-ArchiveEntry -Archive $Archive -EntryPath $EntryPath
  $entry = $Archive.CreateEntry($EntryPath)
  $stream = $entry.Open()
  $writer = New-Object System.IO.StreamWriter($stream, (New-Object System.Text.UTF8Encoding($false)))
  try {
    $writer.Write($Content)
  } finally {
    $writer.Dispose()
    $stream.Dispose()
  }
}

function Write-ArchiveBytes {
  param($Archive, [string]$EntryPath, [byte[]]$Bytes)
  Remove-ArchiveEntry -Archive $Archive -EntryPath $EntryPath
  $entry = $Archive.CreateEntry($EntryPath)
  $stream = $entry.Open()
  try {
    $stream.Write($Bytes, 0, $Bytes.Length)
  } finally {
    $stream.Dispose()
  }
}

$archive = [System.IO.Compression.ZipFile]::Open($workbookPath, [System.IO.Compression.ZipArchiveMode]::Update)

try {
  $imageBytes = [System.IO.File]::ReadAllBytes($imagePath)
  Write-ArchiveBytes -Archive $archive -EntryPath $imageEntryPath -Bytes $imageBytes

  $contentTypesEntry = $archive.GetEntry('[Content_Types].xml')
  $contentTypesReader = New-Object System.IO.StreamReader($contentTypesEntry.Open())
  try {
    [xml]$contentTypesXml = $contentTypesReader.ReadToEnd()
  } finally {
    $contentTypesReader.Dispose()
  }

  if (-not ($contentTypesXml.Types.Default | Where-Object { $_.Extension -eq 'png' })) {
    $pngDefault = $contentTypesXml.CreateElement('Default', $contentTypesNs)
    $pngDefault.SetAttribute('Extension', 'png')
    $pngDefault.SetAttribute('ContentType', 'image/png')
    [void]$contentTypesXml.Types.AppendChild($pngDefault)
  }

  foreach ($sheetIndex in $sheetIndexes) {
    $drawingPartName = "/xl/drawings/drawing$sheetIndex.xml"
    if (-not ($contentTypesXml.Types.Override | Where-Object { $_.PartName -eq $drawingPartName })) {
      $drawingOverride = $contentTypesXml.CreateElement('Override', $contentTypesNs)
      $drawingOverride.SetAttribute('PartName', $drawingPartName)
      $drawingOverride.SetAttribute('ContentType', 'application/vnd.openxmlformats-officedocument.drawing+xml')
      [void]$contentTypesXml.Types.AppendChild($drawingOverride)
    }
  }

  Write-ArchiveText -Archive $archive -EntryPath '[Content_Types].xml' -Content $contentTypesXml.OuterXml

  foreach ($sheetIndex in $sheetIndexes) {
    $sheetPath = "xl/worksheets/sheet$sheetIndex.xml"
    $sheetEntry = $archive.GetEntry($sheetPath)
    if (-not $sheetEntry) { continue }

    $sheetReader = New-Object System.IO.StreamReader($sheetEntry.Open())
    try {
      [xml]$sheetXml = $sheetReader.ReadToEnd()
    } finally {
      $sheetReader.Dispose()
    }

    $drawingNode = $sheetXml.SelectSingleNode('/*[local-name()="worksheet"]/*[local-name()="drawing"]')
    if ($drawingNode -eq $null) {
      $drawingNode = $sheetXml.CreateElement('drawing', $worksheetNs)
      [void]$sheetXml.DocumentElement.AppendChild($drawingNode)
    }
    $drawingNode.SetAttribute('id', $officeRelNs, 'rIdLogo')

    $sheetRelsPath = "xl/worksheets/_rels/sheet$sheetIndex.xml.rels"
    $sheetRelsEntry = $archive.GetEntry($sheetRelsPath)
    if ($sheetRelsEntry) {
      $sheetRelsReader = New-Object System.IO.StreamReader($sheetRelsEntry.Open())
      try {
        [xml]$sheetRelsXml = $sheetRelsReader.ReadToEnd()
      } finally {
        $sheetRelsReader.Dispose()
      }
    } else {
      [xml]$sheetRelsXml = '<?xml version="1.0" encoding="UTF-8" standalone="yes"?><Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"></Relationships>'
    }

    $existingDrawingRel = $sheetRelsXml.Relationships.Relationship | Where-Object { $_.Type -eq $drawingRelType -or $_.Id -eq 'rIdLogo' }
    foreach ($rel in @($existingDrawingRel)) {
      if ($rel -and $rel.ParentNode) {
        [void]$rel.ParentNode.RemoveChild($rel)
      }
    }

    $sheetDrawingRel = $sheetRelsXml.CreateElement('Relationship', $relsNs)
    $sheetDrawingRel.SetAttribute('Id', 'rIdLogo')
    $sheetDrawingRel.SetAttribute('Type', $drawingRelType)
    $sheetDrawingRel.SetAttribute('Target', "../drawings/drawing$sheetIndex.xml")
    [void]$sheetRelsXml.Relationships.AppendChild($sheetDrawingRel)

    $drawingXml = @"
<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<xdr:wsDr xmlns:xdr="http://schemas.openxmlformats.org/drawingml/2006/spreadsheetDrawing" xmlns:a="http://schemas.openxmlformats.org/drawingml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships">
  <xdr:twoCellAnchor editAs="oneCell">
    <xdr:from>
      <xdr:col>0</xdr:col>
      <xdr:colOff>0</xdr:colOff>
      <xdr:row>0</xdr:row>
      <xdr:rowOff>0</xdr:rowOff>
    </xdr:from>
    <xdr:to>
      <xdr:col>2</xdr:col>
      <xdr:colOff>0</xdr:colOff>
      <xdr:row>2</xdr:row>
      <xdr:rowOff>0</xdr:rowOff>
    </xdr:to>
    <xdr:pic>
      <xdr:nvPicPr>
        <xdr:cNvPr id="1" name="ETIGES Logo"/>
        <xdr:cNvPicPr/>
      </xdr:nvPicPr>
      <xdr:blipFill>
        <a:blip r:embed="rId1"/>
        <a:stretch>
          <a:fillRect/>
        </a:stretch>
      </xdr:blipFill>
      <xdr:spPr>
        <a:xfrm>
          <a:off x="0" y="0"/>
          <a:ext cx="2057400" cy="635000"/>
        </a:xfrm>
        <a:prstGeom prst="rect">
          <a:avLst/>
        </a:prstGeom>
      </xdr:spPr>
    </xdr:pic>
    <xdr:clientData/>
  </xdr:twoCellAnchor>
</xdr:wsDr>
"@

    $drawingRelsXml = '<?xml version="1.0" encoding="UTF-8" standalone="yes"?><Relationships xmlns="' + $relsNs + '"><Relationship Id="rId1" Type="' + $imageRelType + '" Target="../media/logo-blanc.png"/></Relationships>'

    Write-ArchiveText -Archive $archive -EntryPath $sheetPath -Content $sheetXml.OuterXml
    Write-ArchiveText -Archive $archive -EntryPath $sheetRelsPath -Content $sheetRelsXml.OuterXml
    Write-ArchiveText -Archive $archive -EntryPath "xl/drawings/drawing$sheetIndex.xml" -Content $drawingXml
    Write-ArchiveText -Archive $archive -EntryPath "xl/drawings/_rels/drawing$sheetIndex.xml.rels" -Content $drawingRelsXml
  }
} finally {
  $archive.Dispose()
}
`;

  execFileSync(
    'C:\\Windows\\System32\\WindowsPowerShell\\v1.0\\powershell.exe',
    ['-NoProfile', '-NonInteractive', '-Command', powerShellScript],
    { windowsHide: true }
  );
}

function saveWorkbook(workbook, defaultFileName) {
  const window = BrowserWindow.getFocusedWindow();
  const defaultPath = path.join(app.getPath('documents'), defaultFileName);
  const result = dialog.showSaveDialogSync(window, {
    title: 'Exporter vers Excel',
    defaultPath,
    filters: [
      { name: 'Excel', extensions: ['xlsx'] }
    ]
  });

  if (!result) {
    return { canceled: true };
  }

  XLSX.writeFile(workbook, result);
  return { canceled: false, filePath: result };
}

function normalizeExcelNumber(value) {
  if (value === null || value === undefined || value === '') {
    return '';
  }

  const numericValue = Number(value);
  return Number.isFinite(numericValue) ? numericValue : '';
}

function roundScore(value) {
  return Math.round((Number(value) || 0) * 100) / 100;
}

function normalizeScoreValue(value) {
  const numericValue = Number(value);
  return Number.isFinite(numericValue) ? numericValue : 0;
}

function computeCoefficientAverage(items = []) {
  let total = 0;
  let coefficientTotal = 0;

  items.forEach((item) => {
    const coefficient = Number(item?.coefficient || 0);
    total += normalizeScoreValue(item?.value) * coefficient;
    coefficientTotal += coefficient;
  });

  return coefficientTotal ? roundScore(total / coefficientTotal) : 0;
}

function buildGradesColumnCount(subjects = []) {
  return 5 + (Array.isArray(subjects) ? subjects.length : 0);
}

function formatAcademicYearForReportTitle(value) {
  return String(value || '').trim().replace(/\//g, '-');
}

function buildStudyYearReportLabel(studyYear, fallback = '') {
  const numericStudyYear = Number(studyYear);

  if (!Number.isFinite(numericStudyYear) || numericStudyYear < 1) {
    return String(fallback || '').trim().toUpperCase();
  }

  if (numericStudyYear === 1) {
    return '1RE ANNÉE';
  }

  return `${numericStudyYear}ÈME ANNÉE`;
}

function buildFiliereReportLabel(filiere, fallback = '') {
  const map = {
    polyvalent: 'Infirmier polyvalent',
    auxiliaire: 'Infirmier auxiliaire',
    aide_soignant: 'Aide-soignant'
  };

  return String(map[filiere] || fallback || filiere || '').trim().toUpperCase();
}

function buildGradesReportTitle(examTypeLabel = '') {
  return `TABLEAU RÉCAPITULATIF DES ${String(examTypeLabel || 'Évaluation').trim().toUpperCase()} DE FIN DE CURSUS DE FORMATION`;
}

function buildGradesReportSubtitle({
  group = {},
  filiereLabel = '',
  studyYearLabel = '',
  academicYear = ''
} = {}) {
  const studyYearText = buildStudyYearReportLabel(group?.study_year, studyYearLabel);
  const filiereText = buildFiliereReportLabel(group?.filiere, filiereLabel);
  const groupNameText = String(group?.name || '').trim().toUpperCase();
  const academicYearText = formatAcademicYearForReportTitle(group?.academic_year || academicYear);

  return [studyYearText, filiereText, groupNameText ? `/${groupNameText}` : '', academicYearText]
    .filter(Boolean)
    .join(' ')
    .replace(/\s+/g, ' ')
    .trim();
}

function buildGradesWorksheet(payload = {}) {
  const {
    filters = {},
    gradeTables = [],
    juryMembers = {},
    examTypeLabel = '',
    filiereLabel = '',
    studyYearLabel = ''
  } = payload;

  const tables = Array.isArray(gradeTables) ? gradeTables : [];
  const maxColumns = Math.max(5, ...tables.map((table) => buildGradesColumnCount(table?.subjects)));
  const sheet = XLSX.utils.aoa_to_sheet([]);
  const merges = ensureMerges(sheet);
  const firstTable = tables[0] || null;
  const sheetTitle = firstTable
    ? buildGradesReportTitle(examTypeLabel)
    : `Saisie des notes - ${examTypeLabel || 'Évaluation'}`;
  const sheetSubtitle = firstTable
    ? buildGradesReportSubtitle({
        group: firstTable?.group,
        filiereLabel,
        studyYearLabel,
        academicYear: filters.academicYear
      })
    : `${filiereLabel} / ${studyYearLabel} / ${filters.academicYear || ''}`;
  let currentRow = 0;

  currentRow = pushRows(sheet, [[sheetTitle]], currentRow);
  merges.push({ s: { r: 0, c: 0 }, e: { r: 0, c: maxColumns - 1 } });
  currentRow = pushRows(sheet, [[sheetSubtitle]], currentRow);
  merges.push({ s: { r: 1, c: 0 }, e: { r: 1, c: maxColumns - 1 } });
  currentRow += 1;

  if (!tables.length) {
    pushRows(sheet, [['Aucune donnée à afficher.']], currentRow);
    sheet['!cols'] = [
      { wch: 10 },
      { wch: 18 },
      { wch: 32 },
      { wch: 18 },
      { wch: 22 }
    ];
    return sheet;
  }

  tables.forEach((table, tableIndex) => {
    const subjects = Array.isArray(table?.subjects) ? table.subjects : [];
    const rows = Array.isArray(table?.rows) ? table.rows : [];
    const gradesByRow = rows.map((row) => new Map(
      (Array.isArray(row?.grades) ? row.grades : []).map((grade) => [String(grade.subjectId), normalizeScoreValue(grade.value)])
    ));
    const classSubjectAverages = subjects.map((subject) => {
      if (!rows.length) {
        return 0;
      }

      const total = gradesByRow.reduce(
        (sum, gradesBySubject) => sum + (gradesBySubject.get(String(subject.id)) ?? 0),
        0
      );

      return roundScore(total / rows.length);
    });
    const classAverage = computeCoefficientAverage(
      subjects.map((subject, index) => ({
        coefficient: subject?.coefficient,
        value: classSubjectAverages[index]
      }))
    );
    const columnCount = buildGradesColumnCount(subjects);
    const averageColumnIndex = 3 + subjects.length;
    const observationColumnIndex = averageColumnIndex + 1;
    const reportTitle = buildGradesReportTitle(examTypeLabel);
    const reportSubtitle = buildGradesReportSubtitle({
      group: table?.group,
      filiereLabel,
      studyYearLabel,
      academicYear: filters.academicYear
    });

    if (tableIndex > 0) {
      currentRow += 1;
      currentRow = pushRows(sheet, [[reportTitle]], currentRow);
      merges.push({ s: { r: currentRow - 1, c: 0 }, e: { r: currentRow - 1, c: columnCount - 1 } });
      currentRow = pushRows(sheet, [[reportSubtitle]], currentRow);
      merges.push({ s: { r: currentRow - 1, c: 0 }, e: { r: currentRow - 1, c: columnCount - 1 } });
    }

    const headerStartRow = currentRow;
    currentRow = pushRows(sheet, [[
      "N° d'ordre",
      "N° d'inscription",
      'Nom et prénom',
      ...subjects.map((subject) => subject?.name || 'Matière'),
      'Moyenne générale',
      'Observation Jury'
    ]], currentRow);
    currentRow = pushRows(sheet, [[
      '',
      '',
      '',
      ...subjects.map((subject) => `Coef. ${subject?.coefficient ?? '-'}`),
      '',
      ''
    ]], currentRow);

    merges.push({ s: { r: headerStartRow, c: 0 }, e: { r: headerStartRow + 1, c: 0 } });
    merges.push({ s: { r: headerStartRow, c: 1 }, e: { r: headerStartRow + 1, c: 1 } });
    merges.push({ s: { r: headerStartRow, c: 2 }, e: { r: headerStartRow + 1, c: 2 } });
    merges.push({ s: { r: headerStartRow, c: averageColumnIndex }, e: { r: headerStartRow + 1, c: averageColumnIndex } });
    merges.push({ s: { r: headerStartRow, c: observationColumnIndex }, e: { r: headerStartRow + 1, c: observationColumnIndex } });

    const gradesRows = rows.length
      ? rows.map((row, index) => {
          const gradesBySubject = gradesByRow[index];

          return [
            row?.order || index + 1,
            row?.student?.registration_number || '-',
            row?.student?.full_name || '-',
            ...subjects.map((subject) => normalizeExcelNumber(gradesBySubject.get(String(subject.id)))),
            normalizeExcelNumber(row?.average ?? 0),
            ''
          ];
        })
      : [[
          '',
          '',
          'Aucune donnée à afficher.',
          ...subjects.map(() => ''),
          '',
          ''
        ]];

    currentRow = pushRows(sheet, gradesRows, currentRow);

    const classAverageRowIndex = currentRow;
    currentRow = pushRows(sheet, [[
      'Moyenne de la classe',
      '',
      '',
      ...classSubjectAverages.map((average) => normalizeExcelNumber(average)),
      normalizeExcelNumber(classAverage),
      ''
    ]], currentRow);
    merges.push({ s: { r: classAverageRowIndex, c: 0 }, e: { r: classAverageRowIndex, c: 2 } });
    currentRow = appendJuryMembersSection({
      sheet,
      merges,
      currentRow,
      totalColumns: columnCount,
      juryMembers
    });
  });

  const maxSubjectCount = Math.max(0, ...tables.map((table) => (Array.isArray(table?.subjects) ? table.subjects.length : 0)));
  sheet['!cols'] = [
    { wch: 10 },
    { wch: 18 },
    { wch: 32 },
    ...Array.from({ length: maxSubjectCount }, () => ({ wch: 14 })),
    { wch: 18 },
    { wch: 22 }
  ];

  return sheet;
}

function buildIndividualWorkWorksheet(payload = {}) {
  const {
    filters = {},
    individualWorkTables = [],
    juryMembers = {},
    filiereLabel = '',
    studyYearLabel = ''
  } = payload;

  const tables = Array.isArray(individualWorkTables) ? individualWorkTables : [];
  const sheet = XLSX.utils.aoa_to_sheet([]);
  const merges = ensureMerges(sheet);
  const columnCount = 4;
  let currentRow = 0;

  currentRow = pushRows(sheet, [['Travail individuel / TIFF']], currentRow);
  merges.push({ s: { r: 0, c: 0 }, e: { r: 0, c: columnCount - 1 } });
  currentRow = pushRows(sheet, [[`${filiereLabel} / ${studyYearLabel} / ${filters.academicYear || ''}`]], currentRow);
  merges.push({ s: { r: 1, c: 0 }, e: { r: 1, c: columnCount - 1 } });
  currentRow += 1;

  if (!tables.length) {
    pushRows(sheet, [['Aucune donnée à afficher.']], currentRow);
    sheet['!cols'] = [
      { wch: 10 },
      { wch: 18 },
      { wch: 32 },
      { wch: 16 }
    ];
    return sheet;
  }

  tables.forEach((table, tableIndex) => {
    const groupName = table?.group?.name || 'Groupe non renseigné';
    const rows = Array.isArray(table?.rows) ? table.rows : [];

    if (tableIndex > 0) {
      currentRow += 1;
    }

    currentRow = pushRows(sheet, [[groupName]], currentRow);
    merges.push({ s: { r: currentRow - 1, c: 0 }, e: { r: currentRow - 1, c: columnCount - 1 } });

    currentRow = pushRows(sheet, [[
      "N° d'ordre",
      "N° d'inscription",
      'Nom et prénom',
      'TIFF / NSTI'
    ]], currentRow);

    const workRows = rows.length
      ? rows.map((row, index) => ([
          row?.order || index + 1,
          row?.registrationNumber || '-',
          row?.fullName || '-',
          normalizeExcelNumber(row?.score)
        ]))
      : [['', '', 'Aucune donnée à afficher.', '']];

    currentRow = pushRows(sheet, workRows, currentRow);
    currentRow = appendJuryMembersSection({
      sheet,
      merges,
      currentRow,
      totalColumns: 5,
      juryMembers
    });
  });

  sheet['!cols'] = [
    { wch: 10 },
    { wch: 18 },
    { wch: 32 },
    { wch: 16 },
    { wch: 22 }
  ];

  return sheet;
}

function buildAnnualHeader(showIndividualWork) {
  const denominator = showIndividualWork ? 10 : 8;
  return [
    "N° d'ordre",
    "N° d'inscription",
    'Nom et prénom',
    `Contrôles continus x3 / ${denominator}`,
    `Examen théorique x2 / ${denominator}`,
    `Examen pratique x3 / ${denominator}`,
    ...(showIndividualWork ? ['TIFF x2 / 10'] : []),
    'Moyenne générale',
    'Décision des membres du jury'
  ];
}

function buildAnnualRow(row, index, showIndividualWork) {
  return [
    index + 1,
    row?.registrationNumber || '-',
    row?.fullName || '-',
    Number(row?.controleContinu ?? 0),
    Number(row?.examenTheorique ?? 0),
    Number(row?.examenPratique ?? 0),
    ...(showIndividualWork ? [Number(row?.travailIndividuel ?? 0)] : []),
    Number(row?.yearAverage ?? 0),
    row?.status || '-'
  ];
}

function buildAnnualWorksheet(payload = {}) {
  const {
    filters = {},
    groups = [],
    juryMembers = {},
    showIndividualWork = false,
    filiereLabel = '',
    studyYearLabel = ''
  } = payload;

  const columns = buildAnnualHeader(showIndividualWork);
  const sheet = XLSX.utils.aoa_to_sheet([]);
  const merges = ensureMerges(sheet);
  let currentRow = 0;

  currentRow = pushRows(sheet, [[`Résultats annuels - ${filiereLabel} / ${studyYearLabel} / ${filters.academicYear || ''}`]], currentRow);
  merges.push({ s: { r: 0, c: 0 }, e: { r: 0, c: columns.length - 1 } });
  currentRow = pushRows(sheet, [[showIndividualWork
    ? 'Formule: ((CCx3)+(ETx2)+(EPx3)+(TIFFx2))/10'
    : 'Formule: ((CCx3)+(ETx2)+(EPx3))/8']], currentRow);
  merges.push({ s: { r: 1, c: 0 }, e: { r: 1, c: columns.length - 1 } });
  currentRow += 1;

  groups.forEach((group, groupIndex) => {
    if (groupIndex > 0) {
      currentRow += 1;
    }

    currentRow = pushRows(sheet, [[group.groupName || 'Groupe non renseigné']], currentRow);
    merges.push({ s: { r: currentRow - 1, c: 0 }, e: { r: currentRow - 1, c: columns.length - 1 } });
    currentRow = pushRows(sheet, [columns], currentRow);

    const dataRows = Array.isArray(group.rows) && group.rows.length
      ? group.rows.map((row, index) => buildAnnualRow(row, index, showIndividualWork))
      : [['', '', 'Aucune donnée à afficher.']];

    currentRow = pushRows(sheet, dataRows, currentRow);
    currentRow = appendJuryMembersSection({
      sheet,
      merges,
      currentRow,
      totalColumns: columns.length,
      juryMembers
    });
  });

  sheet['!cols'] = [
    { wch: 10 },
    { wch: 18 },
    { wch: 32 },
    { wch: 18 },
    { wch: 18 },
    { wch: 18 },
    ...(showIndividualWork ? [{ wch: 16 }] : []),
    { wch: 18 },
    { wch: 16 }
  ];

  return sheet;
}

function buildDiplomaMainHeader(showIndividualWork) {
  const denominator = showIndividualWork ? 10 : 8;
  return {
    metricsColSpan: showIndividualWork ? 8 : 6,
    columns: [
      "N° d'ordre",
      "N° d'inscription",
      'Code lauréat',
      'Nom et prénom',
      'MPCC',
      `MPCC*x3/${denominator}`,
      'MPEFCFT',
      `MPEFCFT*x2/${denominator}`,
      'MPEFCFP',
      `MPEFCFP*x3/${denominator}`,
      ...(showIndividualWork ? ['NSTI', 'NSTI*x2/10'] : []),
      'Moyenne générale',
      'Décision du jury'
    ]
  };
}

function buildDiplomaWorksheet(payload = {}) {
  const {
    filters = {},
    groups = [],
    juryMembers = {},
    showIndividualWork = false,
    filiereLabel = '',
    studyYearLabel = ''
  } = payload;

  const { metricsColSpan, columns } = buildDiplomaMainHeader(showIndividualWork);
  const sheet = XLSX.utils.aoa_to_sheet([]);
  const merges = ensureMerges(sheet);
  let currentRow = 0;

  currentRow = pushRows(sheet, [[`Tableau final du diplôme - ${filiereLabel} / ${studyYearLabel} / ${filters.academicYear || ''}`]], currentRow);
  merges.push({ s: { r: 0, c: 0 }, e: { r: 0, c: columns.length - 1 } });
  currentRow = pushRows(sheet, [[showIndividualWork
    ? 'Formule: ((CCx3)+(ETx2)+(EPx3)+(TIFFx2))/10'
    : 'Formule: ((CCx3)+(ETx2)+(EPx3))/8']], currentRow);
  merges.push({ s: { r: 1, c: 0 }, e: { r: 1, c: columns.length - 1 } });
  currentRow += 1;

  groups.forEach((group, groupIndex) => {
    if (groupIndex > 0) {
      currentRow += 1;
    }

    currentRow = pushRows(sheet, [[group.groupName || 'Groupe non renseigné']], currentRow);
    merges.push({ s: { r: currentRow - 1, c: 0 }, e: { r: currentRow - 1, c: columns.length - 1 } });

    const headerStartRow = currentRow;
    currentRow = pushRows(sheet, [[
      "N° d'ordre",
      "N° d'inscription",
      'Code lauréat',
      'Nom et prénom',
      'Moyennes pondérées pour le cursus de formation',
      '',
      '',
      '',
      '',
      '',
      ...(showIndividualWork ? ['', ''] : []),
      'Moyenne générale',
      'Décision du jury'
    ]], currentRow);
    currentRow = pushRows(sheet, [[
      '',
      '',
      '',
      '',
      'Contrôles continus',
      '',
      'Examen théorique',
      '',
      'Examen pratique',
      '',
      ...(showIndividualWork ? ['Travail individuel', ''] : []),
      '',
      ''
    ]], currentRow);
    currentRow = pushRows(sheet, [[
      '',
      '',
      '',
      '',
      columns[4],
      columns[5],
      columns[6],
      columns[7],
      columns[8],
      columns[9],
      ...(showIndividualWork ? [columns[10], columns[11]] : []),
      columns[showIndividualWork ? 12 : 10],
      columns[showIndividualWork ? 13 : 11]
    ]], currentRow);

    merges.push({ s: { r: headerStartRow, c: 0 }, e: { r: headerStartRow + 2, c: 0 } });
    merges.push({ s: { r: headerStartRow, c: 1 }, e: { r: headerStartRow + 2, c: 1 } });
    merges.push({ s: { r: headerStartRow, c: 2 }, e: { r: headerStartRow + 2, c: 2 } });
    merges.push({ s: { r: headerStartRow, c: 3 }, e: { r: headerStartRow + 2, c: 3 } });
    merges.push({ s: { r: headerStartRow, c: 4 }, e: { r: headerStartRow, c: 4 + metricsColSpan - 1 } });
    merges.push({ s: { r: headerStartRow, c: 4 + metricsColSpan }, e: { r: headerStartRow + 2, c: 4 + metricsColSpan } });
    merges.push({ s: { r: headerStartRow, c: 5 + metricsColSpan }, e: { r: headerStartRow + 2, c: 5 + metricsColSpan } });
    merges.push({ s: { r: headerStartRow + 1, c: 4 }, e: { r: headerStartRow + 1, c: 5 } });
    merges.push({ s: { r: headerStartRow + 1, c: 6 }, e: { r: headerStartRow + 1, c: 7 } });
    merges.push({ s: { r: headerStartRow + 1, c: 8 }, e: { r: headerStartRow + 1, c: 9 } });

    if (showIndividualWork) {
      merges.push({ s: { r: headerStartRow + 1, c: 10 }, e: { r: headerStartRow + 1, c: 11 } });
    }

    const dataRows = Array.isArray(group.rows) && group.rows.length
      ? group.rows.map((row, index) => ([
          row?.order || index + 1,
          row?.registrationNumber || '-',
          row?.laureateCode || '-',
          row?.fullName || '-',
          Number(row?.controleContinu ?? 0),
          Number(row?.controleContinuWeighted ?? 0),
          Number(row?.examenTheorique ?? 0),
          Number(row?.examenTheoriqueWeighted ?? 0),
          Number(row?.examenPratique ?? 0),
          Number(row?.examenPratiqueWeighted ?? 0),
          ...(showIndividualWork
            ? [
                Number(row?.travailIndividuel ?? 0),
                Number(row?.travailIndividuelWeighted ?? 0)
              ]
            : []),
          Number(row?.diplomaAverage ?? 0),
          row?.decision || '-'
        ]))
      : [['', '', '', 'Aucune donnée à afficher.']];

    currentRow = pushRows(sheet, dataRows, currentRow);
    currentRow = appendJuryMembersSection({
      sheet,
      merges,
      currentRow,
      totalColumns: columns.length,
      juryMembers
    });
  });

  sheet['!cols'] = [
    { wch: 10 },
    { wch: 18 },
    { wch: 20 },
    { wch: 32 },
    { wch: 12 },
    { wch: 14 },
    { wch: 12 },
    { wch: 14 },
    { wch: 12 },
    { wch: 14 },
    ...(showIndividualWork ? [{ wch: 12 }, { wch: 14 }] : []),
    { wch: 16 },
    { wch: 18 }
  ];

  return sheet;
}

function exportAnnualResults(payload = {}) {
  const workbook = createWorkbook();
  const worksheet = buildAnnualWorksheet(payload);
  XLSX.utils.book_append_sheet(workbook, worksheet, safeSheetName('Résultats annuels', 'Annuels'));
  return saveWorkbook(workbook, buildFileName('resultats_annuels', payload.filters));
}

function exportGradesWorkbook(payload = {}) {
  const workbook = createWorkbook();
  const gradesWorksheet = buildGradesWorksheet(payload);
  const gradeSheetName = safeSheetName(payload.examTypeLabel || payload?.filters?.examType || 'Notes', 'Notes');

  XLSX.utils.book_append_sheet(workbook, gradesWorksheet, gradeSheetName);

  if (payload.showIndividualWork && Array.isArray(payload.individualWorkTables) && payload.individualWorkTables.length) {
    const individualWorkWorksheet = buildIndividualWorkWorksheet(payload);
    XLSX.utils.book_append_sheet(workbook, individualWorkWorksheet, safeSheetName('Travail individuel', 'TIFF'));
  }

  const examTypeSegment = sanitizeFileNameSegment(payload?.filters?.examType || 'notes');
  const result = saveWorkbook(workbook, buildFileName(`saisie_notes_${examTypeSegment}`, payload.filters));

  if (!result?.canceled && result?.filePath) {
    try {
      injectLogoIntoWorkbook(
        result.filePath,
        1 + (
          payload.showIndividualWork &&
          Array.isArray(payload.individualWorkTables) &&
          payload.individualWorkTables.length
            ? 1
            : 0
        )
      );
    } catch (error) {
      console.warn('Excel logo injection failed:', error?.message || error);
    }
  }

  return result;
}

function exportDiplomaResults(payload = {}) {
  const workbook = createWorkbook();
  const worksheet = buildDiplomaWorksheet(payload);
  XLSX.utils.book_append_sheet(workbook, worksheet, safeSheetName('Diplome final', 'Diplome'));
  return saveWorkbook(workbook, buildFileName('diplome_final', payload.filters));
}

module.exports = {
  exportGradesWorkbook,
  exportAnnualResults,
  exportDiplomaResults
};

