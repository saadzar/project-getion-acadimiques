const { contextBridge, ipcRenderer } = require('electron');

function normalizeIpcError(error) {
  const rawMessage = String(error?.message || '').trim();

  if (!rawMessage) {
    return new Error('Une erreur est survenue.');
  }

  let cleanedMessage = rawMessage.replace(/^Error invoking remote method '[^']+':\s*/, '');

  if (cleanedMessage.startsWith('Error: ')) {
    cleanedMessage = cleanedMessage.slice(7);
  }

  return new Error(cleanedMessage || 'Une erreur est survenue.');
}

async function invoke(channel, payload) {
  try {
    return await ipcRenderer.invoke(channel, payload);
  } catch (error) {
    throw normalizeIpcError(error);
  }
}

contextBridge.exposeInMainWorld('etigesApi', {
  login: (payload) => invoke('auth:login', payload),
  listPrograms: () => invoke('programs:list'),
  listJuryMembers: (filters) => invoke('jury-members:list', filters),
  getJuryMembers: (payload) => invoke('jury-members:get-by-academic-year', payload),
  upsertJuryMembers: (payload) => invoke('jury-members:upsert', payload),
  createGroup: (payload) => invoke('groups:create', payload),
  listGroups: (filters) => invoke('groups:list', filters),
  createStudent: (payload) => invoke('students:create', payload),
  listStudents: (filters) => invoke('students:list', filters),
  listStudentProgressionCandidates: (payload) => invoke('students:progression-candidates', payload),
  getStudentRegistrationSuggestion: (payload) => invoke('students:registration-suggestion', payload),
  listSubjects: (payload) => invoke('subjects:list', payload),
  saveGrade: (payload) => invoke('grades:save', payload),
  getGroupGrades: (payload) => invoke('grades:group', payload),
  exportGradesWorkbook: (payload) => invoke('grades:export', payload),
  saveIndividualWorkScore: (payload) => invoke('individual-work:save', payload),
  getGroupIndividualWorkScores: (payload) => invoke('individual-work:group', payload),
  getAnnualResults: (payload) => invoke('results:annual', payload),
  getAnnualBulletinDetails: (payload) => invoke('results:annual-bulletin', payload),
  getDiplomaResults: (payload) => invoke('results:diploma', payload),
  getDiplomaBulletinDetails: (payload) => invoke('results:diploma-bulletin', payload),
  exportBulletinPdf: (payload) => invoke('bulletins:export-pdf', payload),
  exportAnnualResults: (payload) => invoke('results:export-annual', payload),
  exportDiplomaResults: (payload) => invoke('results:export-diploma', payload),
  printDocument: (payload) => invoke('print:document', payload),
  previewDocument: (payload) => invoke('preview:document', payload),
  backupDatabase: () => invoke('database:backup-full')
});
