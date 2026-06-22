const fs = require('fs');
const path = require('path');
const { app, BrowserWindow, dialog } = require('electron');
const { resolveWindowIconOptions } = require('./appIcon');

const previewWindows = new Set();
const PREVIEW_WINDOW_TITLE = 'ETIGES Notes - Aperçu avant impression';
const PREVIEW_SAVE_PDF_URL = 'etiges-preview://save-pdf';
const PDF_MARGINS = {
  top: 0.2,
  right: 0.2,
  bottom: 0.2,
  left: 0.2
};

function sanitizeFileNameSegment(value) {
  return String(value || '')
    .trim()
    .replace(/[<>:"/\\|?*\x00-\x1F]+/g, '-')
    .replace(/\s+/g, '_')
    .replace(/-+/g, '-')
    .replace(/^[-_.]+|[-_.]+$/g, '')
    || 'document';
}

function ensurePdfFileName(value) {
  const safeBaseName = sanitizeFileNameSegment(String(value || 'document').replace(/\.[^.]+$/, ''));
  return `${safeBaseName}.pdf`;
}

async function waitForPrintWindow(window) {
  await window.webContents.executeJavaScript(`
    new Promise((resolve) => {
      const finish = () => {
        window.requestAnimationFrame(() => {
          window.requestAnimationFrame(() => resolve(true));
        });
      };

      if (document.fonts && document.fonts.ready) {
        document.fonts.ready.then(finish).catch(finish);
        return;
      }

      finish();
    });
  `);
}

function revealPreviewWindow(window, { fullScreen = false } = {}) {
  if (!window || window.isDestroyed()) {
    return;
  }

  if (!window.isVisible()) {
    window.show();
  }

  window.focus();

  if (fullScreen) {
    window.setFullScreen(true);
  } else if (!window.isMaximized()) {
    window.maximize();
  }

  setTimeout(() => {
    if (!window || window.isDestroyed()) {
      return;
    }

    if (fullScreen) {
      if (!window.isFullScreen()) {
        window.setFullScreen(true);
      }
    } else if (!window.isMaximized()) {
      window.maximize();
    }

    window.focus();
  }, 80);
}

async function savePreviewWindowAsPdf(window, payload = {}) {
  const defaultFileName = ensurePdfFileName(payload?.defaultFileName);
  const defaultPath = path.join(app.getPath('documents'), defaultFileName);
  const selectedPath = dialog.showSaveDialogSync(window, {
    title: 'Enregistrer en PDF',
    defaultPath,
    filters: [
      { name: 'PDF', extensions: ['pdf'] }
    ]
  });

  if (!selectedPath) {
    return { canceled: true };
  }

  await window.webContents.executeJavaScript(`
    window.dispatchEvent(new Event('resize'));
    true;
  `);
  await waitForPrintWindow(window);

  const pdfBuffer = await window.webContents.printToPDF({
    pageSize: 'A4',
    landscape: Boolean(payload?.landscape),
    printBackground: true,
    margins: PDF_MARGINS
  });

  const outputPath = String(selectedPath).toLowerCase().endsWith('.pdf')
    ? selectedPath
    : `${selectedPath}.pdf`;

  fs.writeFileSync(outputPath, pdfBuffer);
  return {
    canceled: false,
    filePath: outputPath
  };
}

async function printHtmlDocument(payload = {}) {
  const html = String(payload?.html || '').trim();

  if (!html) {
    throw new Error("Le contenu à imprimer est vide.");
  }

  const printWindow = new BrowserWindow({
    show: false,
    width: 1440,
    height: 960,
    autoHideMenuBar: true,
    ...resolveWindowIconOptions(),
    webPreferences: {
      contextIsolation: true,
      nodeIntegration: false
    }
  });

  try {
    await printWindow.loadURL(`data:text/html;charset=UTF-8,${encodeURIComponent(html)}`);
    await waitForPrintWindow(printWindow);

    const result = await new Promise((resolve, reject) => {
      printWindow.webContents.print(
        {
          silent: false,
          printBackground: true,
          landscape: Boolean(payload?.landscape)
        },
        (success, failureReason) => {
          if (!success) {
            const normalizedReason = String(failureReason || '').trim().toLowerCase();

            if (!normalizedReason || normalizedReason === 'cancelled' || normalizedReason === 'canceled') {
              resolve({ canceled: true });
              return;
            }

            reject(new Error(failureReason || "L'impression a échoué."));
            return;
          }

          resolve({ canceled: false });
        }
      );
    });

    return result;
  } finally {
    setTimeout(() => {
      if (!printWindow.isDestroyed()) {
        printWindow.close();
      }
    }, 250);
  }
}

async function openPreviewDocument(payload = {}) {
  const html = String(payload?.html || '').trim();
  const shouldOpenFullScreen = Boolean(payload?.fullScreen);

  if (!html) {
    throw new Error("Le contenu à prévisualiser est vide.");
  }

  const previewWindow = new BrowserWindow({
    show: false,
    width: Boolean(payload?.landscape) ? 1600 : 1180,
    height: 980,
    minWidth: Boolean(payload?.landscape) ? 1360 : 1080,
    minHeight: 860,
    autoHideMenuBar: true,
    backgroundColor: '#e8edf6',
    title: PREVIEW_WINDOW_TITLE,
    ...resolveWindowIconOptions(),
    webPreferences: {
      contextIsolation: true,
      nodeIntegration: false
    }
  });

  previewWindows.add(previewWindow);
  previewWindow.on('closed', () => {
    previewWindows.delete(previewWindow);
  });
  previewWindow.webContents.on('page-title-updated', (event) => {
    event.preventDefault();
    previewWindow.setTitle(PREVIEW_WINDOW_TITLE);
  });
  previewWindow.webContents.on('will-navigate', async (event, url) => {
    if (url !== PREVIEW_SAVE_PDF_URL) {
      return;
    }

    event.preventDefault();

    try {
      await savePreviewWindowAsPdf(previewWindow, payload);
    } catch (error) {
      dialog.showErrorBox(
        'Enregistrement PDF impossible',
        error?.message || "Impossible d'enregistrer ce document en PDF."
      );
    }
  });

  await previewWindow.loadURL(`data:text/html;charset=UTF-8,${encodeURIComponent(html)}`);
  await waitForPrintWindow(previewWindow);
  previewWindow.setTitle(PREVIEW_WINDOW_TITLE);

  previewWindow.once('ready-to-show', () => {
    revealPreviewWindow(previewWindow, { fullScreen: shouldOpenFullScreen });
  });

  if (!previewWindow.isVisible()) {
    revealPreviewWindow(previewWindow, { fullScreen: shouldOpenFullScreen });
  }

  return { opened: true };
}

module.exports = {
  printHtmlDocument,
  openPreviewDocument
};
