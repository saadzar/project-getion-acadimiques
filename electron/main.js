const { app, BrowserWindow, ipcMain, Menu, dialog } = require('electron');
const path = require('path');
const db = require('./database');
const excelExport = require('./excelExport');
const pdfExport = require('./pdfExport');
const printExport = require('./print');
const { resolveWindowIconOptions } = require('./appIcon');

const isDev = !!process.env.VITE_DEV_SERVER_URL;

function getActiveWindow() {
  return BrowserWindow.getFocusedWindow() || BrowserWindow.getAllWindows()[0] || null;
}

function createWindow() {
  const mainWindow = new BrowserWindow({
    width: 1600,
    height: 950,
    minWidth: 1200,
    minHeight: 800,
    autoHideMenuBar: true,
    ...resolveWindowIconOptions(),
    webPreferences: {
      preload: path.join(__dirname, 'preload.js'),
      contextIsolation: true,
      nodeIntegration: false
    }
  });

  Menu.setApplicationMenu(null);
  mainWindow.setMenuBarVisibility(false);
  mainWindow.removeMenu();

  if (isDev) {
    mainWindow.loadURL(process.env.VITE_DEV_SERVER_URL);
  } else {
    mainWindow.loadFile(path.join(__dirname, '..', 'dist', 'index.html'));
  }
}

app.whenReady().then(() => {
  if (process.platform === 'win32') {
    app.setAppUserModelId('etiges.notes.app');
  }

  db.initDb();
  createWindow();

  app.on('activate', () => {
    if (BrowserWindow.getAllWindows().length === 0) createWindow();
  });
});

app.on('window-all-closed', () => {
  if (process.platform !== 'darwin') app.quit();
});

ipcMain.handle('auth:login', (_, payload) => db.login(payload.username, payload.password));
ipcMain.handle('programs:list', () => db.getPrograms());
ipcMain.handle('jury-members:list', (_, filters) => db.listJuryMembers(filters));
ipcMain.handle('jury-members:get-by-academic-year', (_, payload) => db.getJuryMembersByAcademicYear(payload?.academicYear));
ipcMain.handle('jury-members:upsert', (_, payload) => db.upsertJuryMembers(payload));
ipcMain.handle('groups:create', (_, payload) => db.createGroup(payload));
ipcMain.handle('groups:list', (_, filters) => db.listGroups(filters));
ipcMain.handle('students:create', (_, payload) => db.createStudent(payload));
ipcMain.handle('students:list', (_, filters) => db.listStudents(filters));
ipcMain.handle('students:progression-candidates', (_, payload) => db.listStudentProgressionCandidates(payload));
ipcMain.handle('students:registration-suggestion', (_, payload) => db.getStudentRegistrationSuggestion(payload));
ipcMain.handle('subjects:list', (_, payload) => db.getSubjects(payload.filiere, payload.studyYear));
ipcMain.handle('grades:save', (_, payload) => db.saveGrade(payload));
ipcMain.handle('grades:group', (_, payload) => db.getGradesForGroup(payload));
ipcMain.handle('grades:export', (_, payload) => excelExport.exportGradesWorkbook(payload));
ipcMain.handle('individual-work:save', (_, payload) => db.saveIndividualWorkScore(payload));
ipcMain.handle('individual-work:group', (_, payload) => db.getGroupIndividualWorkScores(payload));
ipcMain.handle('results:annual', (_, payload) => db.getAnnualResults(payload));
ipcMain.handle('results:annual-bulletin', (_, payload) => db.getAnnualBulletinDetails(payload));
ipcMain.handle('results:diploma', (_, payload) => db.getDiplomaResults(payload));
ipcMain.handle('results:diploma-bulletin', (_, payload) => db.getDiplomaBulletinDetails(payload));
ipcMain.handle('bulletins:export-pdf', (_, payload) => pdfExport.exportCurrentBulletinPdf(payload));
ipcMain.handle('results:export-annual', (_, payload) => excelExport.exportAnnualResults(payload));
ipcMain.handle('results:export-diploma', (_, payload) => excelExport.exportDiplomaResults(payload));
ipcMain.handle('print:document', (_, payload) => printExport.printHtmlDocument(payload));
ipcMain.handle('preview:document', (_, payload) => printExport.openPreviewDocument(payload));
ipcMain.handle('database:backup-full', async () => {
  const window = getActiveWindow();

  if (!window) {
    throw new Error('La fenêtre active est introuvable.');
  }

  const selectedPath = dialog.showSaveDialogSync(window, {
    title: 'Sauvegarde complète de la base de données',
    buttonLabel: 'Enregistrer la sauvegarde',
    defaultPath: path.join(app.getPath('documents'), db.buildFullDatabaseBackupFileName()),
    showOverwriteConfirmation: true,
    filters: [
      { name: 'Base de données SQLite', extensions: ['db', 'sqlite', 'sqlite3'] }
    ]
  });

  if (!selectedPath) {
    return { canceled: true };
  }

  return db.createFullDatabaseBackup(selectedPath);
});
