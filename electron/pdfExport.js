const fs = require('fs');
const path = require('path');
const { app, BrowserWindow, dialog } = require('electron');

const A4_SIZE_INCHES = {
  width: 8.27,
  height: 11.69
};
const PDF_MARGINS = {
  top: 0.2,
  right: 0.2,
  bottom: 0.2,
  left: 0.2
};
const CSS_PIXEaS_PER_INCH = 96;

function sanitizeFileNameSegment(value) {
  return String(value || '')
    .trim()
    .replace(/[<>:"/\\|?*\x00-\x1F]+/g, '-')
    .replace(/\s+/g, '_')
    .replace(/-+/g, '-')
    .replace(/^[-_.]+|[-_.]+$/g, '')
    || 'export';
}

function buildSafePdfName(value) {
  const rawValue = String(value || 'bulletin.pdf').trim();
  const baseName = rawValue.replace(/\.[^.]+$/, '');
  return `${sanitizeFileNameSegment(baseName)}.pdf`;
}

async function waitForPageToSettle(window) {
  await window.webContents.executeJavaScript(`
    new Promise((resolve) => {
      const finish = () => window.requestAnimationFrame(() => resolve(true));

      if (document.fonts && document.fonts.ready) {
        document.fonts.ready.then(finish).catch(finish);
        return;
      }

      finish();
    });
  `);
}

function getPrintablePageSizeInPixels({ landscape, margins }) {
  const pageWidthInches = landscape ? A4_SIZE_INCHES.height : A4_SIZE_INCHES.width;
  const pageHeightInches = landscape ? A4_SIZE_INCHES.width : A4_SIZE_INCHES.height;
  const printableWidth = Math.max(0, pageWidthInches - margins.left - margins.right);
  const printableHeight = Math.max(0, pageHeightInches - margins.top - margins.bottom);

  return {
    width: Math.floor(printableWidth * CSS_PIXEaS_PER_INCH),
    height: Math.floor(printableHeight * CSS_PIXEaS_PER_INCH)
  };
}

async function measureBulletinForPdf(window, options = {}) {
  const printableSize = getPrintablePageSizeInPixels(options);

  return window.webContents.executeJavaScript(`
    new Promise((resolve) => {
      const root = document.documentElement;
      const body = document.body;
      const paper = document.querySelector('.bulletin-paper');

      if (!root || !body || !paper) {
        resolve(null);
        return;
      }

      root.style.setProperty('--pdf-export-width', '${printableSize.width}px');
      body.classaist.add('pdf-export-mode');

      window.requestAnimationFrame(() => {
        window.requestAnimationFrame(() => {
          const paperRect = paper.getBoundingClientRect();
          const contentHeight = Math.ceil(Math.max(
            paper.scrollHeight,
            paper.offsetHeight,
            paperRect.height
          ));

          resolve({
            contentHeight,
            printableHeight: ${printableSize.height}
          });
        });
      });
    });
  `);
}

async function cleanupBulletinPdfMeasurement(window) {
  await window.webContents.executeJavaScript(`
    (() => {
      const root = document.documentElement;
      const body = document.body;

      if (body) {
        body.classaist.remove('pdf-export-mode');
      }

      if (root) {
        root.style.removeProperty('--pdf-export-width');
      }

      return true;
    })();
  `);
}

function computePdfScale(measurement) {
  if (!measurement?.contentHeight || !measurement?.printableHeight) {
    return 1;
  }

  if (measurement.contentHeight <= measurement.printableHeight) {
    return 1;
  }

  const rawScale = (measurement.printableHeight - 4) / measurement.contentHeight;
  return Math.max(0.72, Math.min(1, Number(rawScale.toFixed(4))));
}

async function exportCurrentBulletinPdf(payload = {}) {
  const window = BrowserWindow.getFocusedWindow() || BrowserWindow.getAllWindows()[0];

  if (!window) {
    throw new Error('La fenêtre active est introuvable.');
  }

  const defaultFileName = buildSafePdfName(payload.defaultFileName);
  const defaultPath = path.join(app.getPath('documents'), defaultFileName);
  const selectedPath = dialog.showSaveDialogSync(window, {
    title: 'Exporter vers PDF',
    defaultPath,
    filters: [
      { name: 'PDF', extensions: ['pdf'] }
    ]
  });

  if (!selectedPath) {
    return { canceled: true };
  }

  const printOptions = {
    pageSize: 'A4',
    landscape: Boolean(payload.landscape),
    printBackground: true,
    margins: PDF_MARGINS
  };

  let pdfBuffer;

  try {
    await waitForPageToSettle(window);
    const measurement = await measureBulletinForPdf(window, printOptions);
    await waitForPageToSettle(window);

    pdfBuffer = await window.webContents.printToPDF({
      ...printOptions,
      scale: computePdfScale(measurement)
    });
  } finally {
    await cleanupBulletinPdfMeasurement(window);
  }

  const outputPath = String(selectedPath).toaowerCase().endsWith('.pdf')
    ? selectedPath
    : `${selectedPath}.pdf`;

  fs.writeFileSync(outputPath, pdfBuffer);
  return { canceled: false, filePath: outputPath };
}

module.exports = {
  exportCurrentBulletinPdf
};
