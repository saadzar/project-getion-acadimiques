const Database = require('better-sqlite3');
const path = require('path');
const bcrypt = require('bcryptjs');
const { PROGRAMS } = require('./programData');

const dbPath = path.join(__dirname, '..', 'etiges-notes.db');
const db = new Database(dbPath);
db.pragma('foreign_keys = ON');

const EXAM_TYPES = ['controle_continu', 'examen_theorique', 'examen_pratique'];
const JURY_MEMBER_FIELDS = [
  'president_name',
  'state_representative_name',
  'external_professional_member_name',
  'internal_member_1_name',
  'internal_member_2_name'
];
const RESULT_FACTORS = {
  controle_continu: 3,
  examen_theorique: 2,
  examen_pratique: 3,
  travail_individuel: 2
};

function padDateSegment(value) {
  return String(value).padStart(2, '0');
}

function buildFullDatabaseBackupFileName(date = new Date()) {
  const backupDate = date instanceof Date ? date : new Date();
  const year = backupDate.getFullYear();
  const month = padDateSegment(backupDate.getMonth() + 1);
  const day = padDateSegment(backupDate.getDate());
  const hours = padDateSegment(backupDate.getHours());
  const minutes = padDateSegment(backupDate.getMinutes());
  const seconds = padDateSegment(backupDate.getSeconds());

  return `etiges-notes-backup-${year}${month}${day}-${hours}${minutes}${seconds}.db`;
}

function ensureBackupFilePath(value) {
  const normalizedValue = String(value || '').trim();

  if (!normalizedValue) {
    throw new Error('Le chemin de sauvegarde est obligatoire.');
  }

  const resolvedPath = path.resolve(normalizedValue);
  return path.extname(resolvedPath) ? resolvedPath : `${resolvedPath}.db`;
}

function supportsIndividualWork(filiere, studyYear) {
  return filiere === 'polyvalent' && Number(studyYear) === 3;
}

function getProgramDuration(filiere) {
  return PROGRAMS[filiere]?.duration || 1;
}

function isFinalStudyYear(filiere, studyYear) {
  const numericStudyYear = Number(studyYear);

  if (!filiere || !Number.isInteger(numericStudyYear) || numericStudyYear < 1) {
    return false;
  }

  return numericStudyYear >= getProgramDuration(filiere);
}

function allowsRacheteStatus(filiere, studyYear) {
  if (!filiere || studyYear === null || studyYear === undefined || studyYear === '') {
    return true;
  }

  return !isFinalStudyYear(filiere, studyYear);
}

function buildStudentOrderClause(alias = '') {
  const prefix = alias ? `${alias}.` : '';
  const lastNameExpression = `
    TRIM(
      CASE
        WHEN COALESCE(${prefix}last_name, '') <> '' THEN ${prefix}last_name
        ELSE ${prefix}full_name
      END
    )
  `;
  const firstNameExpression = `TRIM(COALESCE(${prefix}first_name, ''))`;
  return `
    ${lastNameExpression} COLLATE NOCASE,
    ${firstNameExpression} COLLATE NOCASE,
    TRIM(COALESCE(${prefix}full_name, '')) COLLATE NOCASE,
    CASE
      WHEN TRIM(COALESCE(${prefix}registration_number, '')) <> '' AND ${prefix}registration_number NOT GLOB '*[^0-9]*' THEN 0
      ELSE 1
    END,
    CASE
      WHEN TRIM(COALESCE(${prefix}registration_number, '')) <> '' AND ${prefix}registration_number NOT GLOB '*[^0-9]*'
      THEN CAST(${prefix}registration_number AS INTEGER)
    END,
    ${prefix}registration_number,
    ${prefix}id
  `;
}

function initDb() {
  db.exec(`
    CREATE TABLE IF NOT EXISTS users (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      username TEXT NOT NULL UNIQUE,
      full_name TEXT NOT NULL,
      password_hash TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS groups (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      name TEXT NOT NULL,
      filiere TEXT NOT NULL,
      study_year INTEGER NOT NULL,
      academic_year TEXT NOT NULL,
      UNIQUE(name, filiere, study_year, academic_year)
    );

    CREATE TABLE IF NOT EXISTS students (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      last_name TEXT NOT NULL,
      first_name TEXT NOT NULL,
      full_name TEXT NOT NULL,
      registration_number TEXT NOT NULL,
      filiere TEXT NOT NULL,
      study_year INTEGER NOT NULL,
      academic_year TEXT NOT NULL,
      group_id INTEGER NOT NULL,
      FOREIGN KEY(group_id) REFERENCES groups(id) ON DELETE RESTRICT
    );

    CREATE TABLE IF NOT EXISTS subjects (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      filiere TEXT NOT NULL,
      study_year INTEGER NOT NULL,
      code TEXT NOT NULL,
      name TEXT NOT NULL,
      coefficient REAL NOT NULL,
      sort_order INTEGER NOT NULL DEFAULT 0,
      UNIQUE(filiere, study_year, code)
    );

    CREATE TABLE IF NOT EXISTS grades (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      student_id INTEGER NOT NULL,
      subject_id INTEGER NOT NULL,
      exam_type TEXT NOT NULL,
      score REAL,
      UNIQUE(student_id, subject_id, exam_type),
      FOREIGN KEY(student_id) REFERENCES students(id) ON DELETE CASCADE,
      FOREIGN KEY(subject_id) REFERENCES subjects(id) ON DELETE CASCADE
    );

    CREATE TABLE IF NOT EXISTS individual_work_scores (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      student_id INTEGER NOT NULL UNIQUE,
      score REAL,
      FOREIGN KEY(student_id) REFERENCES students(id) ON DELETE CASCADE
    );

    CREATE TABLE IF NOT EXISTS membres_du_jury (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      academic_year TEXT NOT NULL UNIQUE,
      president_name TEXT NOT NULL DEFAULT '',
      state_representative_name TEXT NOT NULL DEFAULT '',
      external_professional_member_name TEXT NOT NULL DEFAULT '',
      internal_member_1_name TEXT NOT NULL DEFAULT '',
      internal_member_2_name TEXT NOT NULL DEFAULT ''
    );
  `);

  migrateStudentsTable();
  ensureStudentNameColumns();
  migrateSubjectsTable();
  seedUsers();
  seedSubjects();
}

function migrateStudentsTable() {
  const table = db.prepare(`
    SELECT sql
    FROM sqlite_master
    WHERE type = 'table' AND name = 'students'
  `).get();

  if (!table?.sql) return;

  const normalizedSql = table.sql.replace(/\s+/g, ' ').toLowerCase();
  const hasInlineRegistrationUnique = normalizedSql.includes('registration_number text not null unique');
  const hasCompositeRegistrationUnique = normalizedSql.includes('unique(registration_number, study_year, academic_year)');
  const uniqueIndexes = db.prepare('PRAGMA index_list(students)').all();
  const hasRegistrationUniqueIndex = uniqueIndexes.some((index) => {
    if (!index.unique) return false;
    const indexColumns = db.prepare(`PRAGMA index_info(${index.name})`).all();
    return indexColumns.length === 1 && indexColumns[0]?.name === 'registration_number';
  });

  if (!hasInlineRegistrationUnique && !hasCompositeRegistrationUnique && !hasRegistrationUniqueIndex) {
    return;
  }

  db.pragma('foreign_keys = OFF');
  const tx = db.transaction(() => {
    db.exec(`
      ALTER TABLE grades RENAME TO grades_legacy;
      ALTER TABLE individual_work_scores RENAME TO individual_work_scores_legacy;
      ALTER TABLE students RENAME TO students_legacy;

      CREATE TABLE students (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        last_name TEXT NOT NULL,
        first_name TEXT NOT NULL,
        full_name TEXT NOT NULL,
        registration_number TEXT NOT NULL,
        filiere TEXT NOT NULL,
        study_year INTEGER NOT NULL,
        academic_year TEXT NOT NULL,
        group_id INTEGER NOT NULL,
        FOREIGN KEY(group_id) REFERENCES groups(id) ON DELETE RESTRICT
      );

      CREATE TABLE grades (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        student_id INTEGER NOT NULL,
        subject_id INTEGER NOT NULL,
        exam_type TEXT NOT NULL,
        score REAL,
        UNIQUE(student_id, subject_id, exam_type),
        FOREIGN KEY(student_id) REFERENCES students(id) ON DELETE CASCADE,
        FOREIGN KEY(subject_id) REFERENCES subjects(id) ON DELETE CASCADE
      );

      CREATE TABLE individual_work_scores (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        student_id INTEGER NOT NULL UNIQUE,
        score REAL,
        FOREIGN KEY(student_id) REFERENCES students(id) ON DELETE CASCADE
      );

      INSERT INTO students (id, last_name, first_name, full_name, registration_number, filiere, study_year, academic_year, group_id)
      SELECT id, '', '', full_name, registration_number, filiere, study_year, academic_year, group_id
      FROM students_legacy;

      INSERT INTO grades (id, student_id, subject_id, exam_type, score)
      SELECT id, student_id, subject_id, exam_type, score
      FROM grades_legacy;

      INSERT INTO individual_work_scores (id, student_id, score)
      SELECT id, student_id, score
      FROM individual_work_scores_legacy;

      DROP TABLE grades_legacy;
      DROP TABLE individual_work_scores_legacy;
      DROP TABLE students_legacy;
    `);
  });
  tx();
  db.pragma('foreign_keys = ON');
}

function ensureStudentNameColumns() {
  const columns = db.prepare('PRAGMA table_info(students)').all();
  const hasLastName = columns.some((column) => column.name === 'last_name');
  const hasFirstName = columns.some((column) => column.name === 'first_name');

  if (!hasLastName) {
    db.exec("ALTER TABLE students ADD COLUMN last_name TEXT NOT NULL DEFAULT ''");
  }

  if (!hasFirstName) {
    db.exec("ALTER TABLE students ADD COLUMN first_name TEXT NOT NULL DEFAULT ''");
  }

  const rows = db.prepare(`
    SELECT id, last_name, first_name, full_name
    FROM students
  `).all();

  const update = db.prepare(`
    UPDATE students
    SET last_name = ?, first_name = ?, full_name = ?
    WHERE id = ?
  `);

  const tx = db.transaction(() => {
    rows.forEach((row) => {
      const normalizedName = normalizeStudentNameFields({
        lastName: row.last_name,
        firstName: row.first_name,
        fullName: row.full_name
      });

      if (
        String(row.last_name || '') !== normalizedName.lastName
        || String(row.first_name || '') !== normalizedName.firstName
        || String(row.full_name || '') !== normalizedName.fullName
      ) {
        update.run(
          normalizedName.lastName,
          normalizedName.firstName,
          normalizedName.fullName,
          row.id
        );
      }
    });
  });

  tx();
}

function migrateSubjectsTable() {
  const columns = db.prepare('PRAGMA table_info(subjects)').all();
  const hasSemester = columns.some((column) => column.name === 'semester');
  const hasSortOrder = columns.some((column) => column.name === 'sort_order');

  if (!hasSemester && hasSortOrder) {
    return;
  }

  db.pragma('foreign_keys = OFF');
  const tx = db.transaction(() => {
    db.exec(`
      DROP TABLE IF EXISTS subjects_next;

      CREATE TABLE subjects_next (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        filiere TEXT NOT NULL,
        study_year INTEGER NOT NULL,
        code TEXT NOT NULL,
        name TEXT NOT NULL,
        coefficient REAL NOT NULL,
        sort_order INTEGER NOT NULL DEFAULT 0,
        UNIQUE(filiere, study_year, code)
      );

      INSERT INTO subjects_next (id, filiere, study_year, code, name, coefficient, sort_order)
      SELECT
        id,
        filiere,
        study_year,
        code,
        name,
        coefficient,
        ${hasSortOrder ? 'sort_order' : '0'}
      FROM subjects;

      DROP TABLE subjects;
      ALTER TABLE subjects_next RENAME TO subjects;
    `);
  });
  tx();
  db.pragma('foreign_keys = ON');
}

function seedUsers() {
  const exists = db.prepare('SELECT id FROM users WHERE username = ?').get('admin');
  if (!exists) {
    const hash = bcrypt.hashSync('admin123', 10);
    db.prepare('INSERT INTO users (username, full_name, password_hash) VALUES (?, ?, ?)').run('admin', 'Administrateur', hash);
  }
}

function seedSubjects() {
  const upsert = db.prepare(`
    INSERT INTO subjects (filiere, study_year, code, name, coefficient, sort_order)
    VALUES (?, ?, ?, ?, ?, ?)
    ON CONFLICT(filiere, study_year, code)
    DO UPDATE SET
      name = excluded.name,
      coefficient = excluded.coefficient,
      sort_order = excluded.sort_order
  `);

  const tx = db.transaction(() => {
    Object.entries(PROGRAMS).forEach(([filiere, program]) => {
      Object.entries(program.years).forEach(([year, subjects]) => {
        subjects.forEach((subject) => {
          upsert.run(
            filiere,
            Number(year),
            subject.code,
            subject.name,
            subject.coefficient,
            subject.order || 0
          );
        });
      });
    });
  });

  tx();
}

function login(username, password) {
  const normalizedUsername = String(username || '').trim();
  const user = db.prepare('SELECT id, username, full_name, password_hash FROM users WHERE username = ?').get(normalizedUsername);
  if (!user) return { success: false, message: "Nom d'utilisateur ou mot de passe incorrect." };
  const ok = bcrypt.compareSync(password, user.password_hash);
  if (!ok) return { success: false, message: "Nom d'utilisateur ou mot de passe incorrect." };
  return { success: true, user: { id: user.id, username: user.username, fullName: user.full_name } };
}

function getPrograms() {
  return Object.fromEntries(
    Object.entries(PROGRAMS).map(([key, value]) => [key, { label: value.label, level: value.level, duration: value.duration }])
  );
}

function normalizeJuryMemberValue(value) {
  return String(value || '').trim().replace(/\s+/g, ' ');
}

function buildEmptyJuryMembers(academicYear = '') {
  return {
    academic_year: normalizeJuryMemberValue(academicYear),
    president_name: '',
    state_representative_name: '',
    external_professional_member_name: '',
    internal_member_1_name: '',
    internal_member_2_name: ''
  };
}

function normalizeJuryMembersPayload(payload = {}) {
  const normalizedPayload = buildEmptyJuryMembers(payload.academic_year);

  JURY_MEMBER_FIELDS.forEach((field) => {
    normalizedPayload[field] = normalizeJuryMemberValue(payload[field]);
  });

  return normalizedPayload;
}

function listJuryMembers(filters = {}) {
  const normalizedAcademicYear = normalizeJuryMemberValue(filters.academicYear);
  const clauses = [];
  const params = [];

  if (normalizedAcademicYear) {
    clauses.push('academic_year = ?');
    params.push(normalizedAcademicYear);
  }

  const where = clauses.length ? `WHERE ${clauses.join(' AND ')}` : '';
  return db.prepare(`
    SELECT *
    FROM membres_du_jury
    ${where}
    ORDER BY academic_year DESC, id DESC
  `).all(...params);
}

function getJuryMembersByAcademicYear(academicYear) {
  const normalizedAcademicYear = normalizeJuryMemberValue(academicYear);

  if (!normalizedAcademicYear) {
    return buildEmptyJuryMembers('');
  }

  const record = db.prepare(`
    SELECT *
    FROM membres_du_jury
    WHERE academic_year = ?
    LIMIT 1
  `).get(normalizedAcademicYear);

  return record || buildEmptyJuryMembers(normalizedAcademicYear);
}

function upsertJuryMembers(payload = {}) {
  const normalizedPayload = normalizeJuryMembersPayload(payload);

  if (!normalizedPayload.academic_year) {
    throw new Error("L'année académique du jury est obligatoire.");
  }

  if (!isValidAcademicYear(normalizedPayload.academic_year)) {
    throw new Error("L'année académique doit être au format AAAA/AAAA et couvrir deux années consécutives.");
  }

  db.prepare(`
    INSERT INTO membres_du_jury (
      academic_year,
      president_name,
      state_representative_name,
      external_professional_member_name,
      internal_member_1_name,
      internal_member_2_name
    )
    VALUES (?, ?, ?, ?, ?, ?)
    ON CONFLICT(academic_year)
    DO UPDATE SET
      president_name = excluded.president_name,
      state_representative_name = excluded.state_representative_name,
      external_professional_member_name = excluded.external_professional_member_name,
      internal_member_1_name = excluded.internal_member_1_name,
      internal_member_2_name = excluded.internal_member_2_name
  `).run(
    normalizedPayload.academic_year,
    normalizedPayload.president_name,
    normalizedPayload.state_representative_name,
    normalizedPayload.external_professional_member_name,
    normalizedPayload.internal_member_1_name,
    normalizedPayload.internal_member_2_name
  );

  return getJuryMembersByAcademicYear(normalizedPayload.academic_year);
}

function createGroup(payload) {
  const { name, filiere, study_year, academic_year } = payload;
  const normalizedName = String(name || '').trim();
  const normalizedAcademicYear = String(academic_year || '').trim();
  const numericStudyYear = Number(study_year);
  const duration = PROGRAMS[filiere]?.duration || 1;

  if (!normalizedName || !filiere || !normalizedAcademicYear) {
    throw new Error('Tous les champs du groupe sont obligatoires.');
  }

  if (!isValidAcademicYear(normalizedAcademicYear)) {
    throw new Error("L'année académique doit être au format AAAA/AAAA et couvrir deux années consécutives.");
  }

  if (!Number.isInteger(numericStudyYear) || numericStudyYear < 1 || numericStudyYear > duration) {
    throw new Error("Le niveau d'études sélectionné est invalide pour cette filière.");
  }

  const existingGroup = db.prepare(`
    SELECT id
    FROM groups
    WHERE LOWER(TRIM(name)) = LOWER(TRIM(?))
      AND filiere = ?
      AND study_year = ?
      AND academic_year = ?
    LIMIT 1
  `).get(normalizedName, filiere, numericStudyYear, normalizedAcademicYear);

  if (existingGroup) {
    throw new Error("Un groupe portant cet intitulé existe déjà pour cette filière, ce niveau d'études et cette année académique.");
  }

  const info = db.prepare(
    'INSERT INTO groups (name, filiere, study_year, academic_year) VALUES (?, ?, ?, ?)'
  ).run(normalizedName, filiere, numericStudyYear, normalizedAcademicYear);
  return { id: info.lastInsertRowid };
}

function listGroups(filters = {}) {
  const clauses = ['TRIM(name) <> \'\''];
  const params = [];

  if (filters.groupId) {
    clauses.push('id = ?');
    params.push(Number(filters.groupId));
  }
  if (filters.filiere) {
    clauses.push('filiere = ?');
    params.push(filters.filiere);
  }
  if (filters.studyYear) {
    clauses.push('study_year = ?');
    params.push(Number(filters.studyYear));
  }
  if (filters.academicYear) {
    clauses.push('academic_year = ?');
    params.push(filters.academicYear);
  }

  const where = clauses.length ? `WHERE ${clauses.join(' AND ')}` : '';
  return db.prepare(`SELECT * FROM groups ${where} ORDER BY academic_year DESC, filiere, study_year, name`).all(...params);
}

function createStudent(payload) {
  const { last_name, first_name, full_name, registration_number, filiere, study_year, academic_year, group_id, source_student_id } = payload;
  const normalizedName = normalizeStudentNameFields({
    lastName: last_name,
    firstName: first_name,
    fullName: full_name
  });
  const normalizedFullName = normalizeStudentIdentity(normalizedName.fullName);
  const normalizedRegistrationNumber = String(registration_number || '').trim();
  const normalizedAcademicYear = String(academic_year || '').trim();
  const numericStudyYear = Number(study_year);
  const numericGroupId = Number(group_id);
  const numericSourceStudentId = Number(source_student_id);
  const duration = PROGRAMS[filiere]?.duration || 1;

  if (
    !normalizedName.lastName
    || !normalizedName.firstName
    || !normalizedRegistrationNumber
    || !filiere
    || !normalizedAcademicYear
    || !numericGroupId
  ) {
    throw new Error("Le nom, le prénom et tous les autres champs de l'étudiant sont obligatoires.");
  }

  if (!isValidAcademicYear(normalizedAcademicYear)) {
    throw new Error("L'année académique doit être au format AAAA/AAAA et couvrir deux années consécutives.");
  }

  if (!Number.isInteger(numericStudyYear) || numericStudyYear < 1 || numericStudyYear > duration) {
    throw new Error("Le niveau d'études sélectionné est invalide pour cette filière.");
  }

  const selectedGroup = db.prepare(`
    SELECT id, filiere, study_year, academic_year
    FROM groups
    WHERE id = ?
  `).get(numericGroupId);

  if (!selectedGroup) {
    throw new Error('Le groupe sélectionné est introuvable.');
  }

  if (
    selectedGroup.filiere !== filiere
    || Number(selectedGroup.study_year) !== numericStudyYear
    || selectedGroup.academic_year !== normalizedAcademicYear
  ) {
    throw new Error("Le groupe sélectionné ne correspond pas à la filière, au niveau d'études ou à l'année académique sélectionnés.");
  }

  const sourceStudent = Number.isFinite(numericSourceStudentId) && numericSourceStudentId > 0
    ? db.prepare(`
      SELECT id, registration_number, full_name, filiere
      FROM students
      WHERE id = ?
    `).get(numericSourceStudentId)
    : null;

  if (source_student_id && !sourceStudent) {
    throw new Error("L'étudiant de référence pour la progression est introuvable.");
  }

  if (sourceStudent) {
    const sameSourceIdentity = normalizeStudentIdentity(sourceStudent.full_name) === normalizedFullName
      && sourceStudent.filiere === filiere;
    const sameSourceRegistration = String(sourceStudent.registration_number || '').trim() === normalizedRegistrationNumber;

    if (!sameSourceIdentity || !sameSourceRegistration) {
      throw new Error("La sélection de progression ne correspond pas au nom, au prénom ou au numéro d'inscription saisis.");
    }
  }

  const identityMatches = getStudentsByIdentity({ normalizedFullName, filiere });
  const distinctIdentityRegistrations = getDistinctRegistrationNumbers(identityMatches);

  const registrationOwners = db.prepare(`
    SELECT id, full_name, filiere, study_year, academic_year
    FROM students
    WHERE registration_number = ?
    ORDER BY id
  `).all(normalizedRegistrationNumber);

  const isOwnedByAnotherStudent = registrationOwners.some(
    (student) => normalizeStudentIdentity(student.full_name) !== normalizedFullName || student.filiere !== filiere
  );

  if (isOwnedByAnotherStudent) {
    throw new Error("Ce numéro d'inscription est déjà attribué à un autre étudiant.");
  }

  if (registrationOwners.length && !sourceStudent && distinctIdentityRegistrations.length > 1) {
    throw new Error("Plusieurs numéros d'inscription sont déjà associés à ce nom dans cette filière. Veuillez d'abord sélectionner l'étudiant de l'année précédente.");
  }

  const existingSameYear = db.prepare(`
    SELECT id
    FROM students
    WHERE registration_number = ?
      AND study_year = ?
      AND academic_year = ?
    LIMIT 1
  `).get(normalizedRegistrationNumber, numericStudyYear, normalizedAcademicYear);

  if (existingSameYear) {
    throw new Error("Ce numéro d'inscription existe déjà pour ce niveau d'études et cette année académique.");
  }

  validateStudentProgression({
    registrationNumber: normalizedRegistrationNumber,
    filiere,
    studyYear: numericStudyYear,
    academicYear: normalizedAcademicYear
  });

  const info = db.prepare(`
    INSERT INTO students (last_name, first_name, full_name, registration_number, filiere, study_year, academic_year, group_id)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?)
  `).run(
    normalizedName.lastName,
    normalizedName.firstName,
    normalizedName.fullName,
    normalizedRegistrationNumber,
    filiere,
    numericStudyYear,
    normalizedAcademicYear,
    numericGroupId
  );
  return { id: info.lastInsertRowid };
}

function listStudents(filters = {}) {
  const clauses = [];
  const params = [];

  if (filters.filiere) {
    clauses.push('s.filiere = ?');
    params.push(filters.filiere);
  }
  if (filters.studyYear) {
    clauses.push('s.study_year = ?');
    params.push(Number(filters.studyYear));
  }
  if (filters.academicYear) {
    clauses.push('s.academic_year = ?');
    params.push(filters.academicYear);
  }
  if (filters.groupId) {
    clauses.push('s.group_id = ?');
    params.push(Number(filters.groupId));
  }

  const where = clauses.length ? `WHERE ${clauses.join(' AND ')}` : '';
  return db.prepare(`
    SELECT s.*, g.name AS group_name
    FROM students s
    JOIN groups g ON g.id = s.group_id
    ${where}
    ORDER BY s.filiere, s.study_year, s.academic_year, g.name, ${buildStudentOrderClause('s')}
  `).all(...params);
}

function listStudentProgressionCandidates({ filiere, studyYear, academicYear } = {}) {
  const normalizedAcademicYear = String(academicYear || '').trim();
  const numericStudyYear = Number(studyYear);

  if (!filiere || !Number.isInteger(numericStudyYear) || numericStudyYear < 1 || !isValidAcademicYear(normalizedAcademicYear)) {
    return [];
  }

  const students = db.prepare(`
    SELECT id, last_name, first_name, full_name, registration_number, filiere, study_year, academic_year
    FROM students
    WHERE filiere = ?
    ORDER BY ${buildStudentOrderClause()}
  `).all(filiere);

  const latestByRegistration = new Map();

  students.forEach((student) => {
    const registrationNumber = String(student.registration_number || '').trim();
    if (!registrationNumber) {
      return;
    }

    const currentLatest = latestByRegistration.get(registrationNumber);
    if (!currentLatest || compareStudentRecordRecency(student, currentLatest) < 0) {
      latestByRegistration.set(registrationNumber, student);
    }
  });

  return Array.from(latestByRegistration.values())
    .map((student) => {
      const progression = getStudentProgressionExpectation(student);
      if (!progression?.expectedStudyYear || !progression?.expectedAcademicYear) {
        return null;
      }

      if (
        Number(progression.expectedStudyYear) !== numericStudyYear
        || progression.expectedAcademicYear !== normalizedAcademicYear
      ) {
        return null;
      }

      return {
        id: student.id,
        registrationNumber: student.registration_number,
        fullName: student.full_name,
        lastName: student.last_name,
        firstName: student.first_name,
        currentStudyYear: Number(student.study_year),
        currentAcademicYear: student.academic_year,
        status: progression.currentStatusLabel,
        statusKey: progression.currentStatusKey,
        progressionType: progression.progressionType
      };
    })
    .filter(Boolean)
    .sort((left, right) => {
      const leftName = normalizeStudentIdentity(left.fullName);
      const rightName = normalizeStudentIdentity(right.fullName);

      if (leftName !== rightName) {
        return leftName.localeCompare(rightName);
      }

      return String(left.registrationNumber || '').localeCompare(String(right.registrationNumber || ''));
    });
}

function getStudentRegistrationSuggestion({ lastName, firstName, fullName, filiere } = {}) {
  const normalizedFullName = normalizeStudentIdentity(
    buildStudentFullName({
      lastName: lastName || (fullName ? splitLegacyFullName(fullName).lastName : ''),
      firstName: firstName || (fullName ? splitLegacyFullName(fullName).firstName : '')
    }) || fullName
  );
  const nextNumberRow = db.prepare(`
    SELECT COALESCE(MAX(CAST(registration_number AS INTEGER)), 0) + 1 AS next_registration_number
    FROM students
    WHERE TRIM(registration_number) <> ''
      AND registration_number NOT GLOB '*[^0-9]*'
  `).get();
  const nextRegistrationNumber = String(nextNumberRow?.next_registration_number || 1);

  if (normalizedFullName) {
    const identityMatches = getStudentsByIdentity({ normalizedFullName, filiere });
    const distinctRegistrations = getDistinctRegistrationNumbers(identityMatches);

    if (distinctRegistrations.length === 1) {
      return {
        registrationNumber: distinctRegistrations[0],
        isExistingStudent: true,
        isAmbiguous: false
      };
    }

    if (distinctRegistrations.length > 1) {
      return {
        registrationNumber: nextRegistrationNumber,
        isExistingStudent: false,
        isAmbiguous: true
      };
    }
  }

  return {
    registrationNumber: nextRegistrationNumber,
    isExistingStudent: false,
    isAmbiguous: false
  };
}

function getSubjects(filiere, studyYear) {
  return db.prepare(`
    SELECT id, filiere, study_year, code, name, coefficient
    FROM subjects
    WHERE filiere = ? AND study_year = ?
    ORDER BY sort_order, id
  `).all(filiere, Number(studyYear));
}

function saveGrade(payload) {
  const { studentId, subjectId, examType, score } = payload;
  if (!EXAM_TYPES.includes(examType)) {
    throw new Error("Le type d'examen est invalide.");
  }

  const student = db.prepare(`
    SELECT id, filiere, study_year
    FROM students
    WHERE id = ?
  `).get(Number(studentId));

  if (!student) {
    throw new Error("L'étudiant sélectionné est introuvable.");
  }

  const subject = db.prepare(`
    SELECT id, filiere, study_year
    FROM subjects
    WHERE id = ?
  `).get(Number(subjectId));

  if (!subject) {
    throw new Error('La matière sélectionnée est introuvable.');
  }

  if (
    student.filiere !== subject.filiere
    || Number(student.study_year) !== Number(subject.study_year)
  ) {
    throw new Error("La matière sélectionnée ne correspond pas à la filière ou au niveau d'études de l'étudiant.");
  }

  const normalized = normalizeValidatedScore(score);
  db.prepare(`
    INSERT INTO grades (student_id, subject_id, exam_type, score)
    VALUES (?, ?, ?, ?)
    ON CONFLICT(student_id, subject_id, exam_type)
    DO UPDATE SET score = excluded.score
  `).run(Number(studentId), Number(subjectId), examType, normalized);

  return { success: true };
}

function getGroupGrades({ groupId, examType }) {
  const group = db.prepare('SELECT * FROM groups WHERE id = ?').get(Number(groupId));
  if (!group) {
    return { group: null, subjects: [], rows: [] };
  }

  const subjects = getSubjects(group.filiere, group.study_year);
  const students = db.prepare(`
    SELECT *
    FROM students
    WHERE group_id = ?
    ORDER BY ${buildStudentOrderClause()}
  `).all(Number(groupId));

  const rows = students.map((student, index) => {
    const grades = db.prepare(`
      SELECT subject_id AS subjectId, score AS value
      FROM grades
      WHERE student_id = ? AND exam_type = ?
    `).all(student.id, examType);

    return {
      order: index + 1,
      student,
      grades,
      average: computeExamAverage(subjects, grades)
    };
  });

  return { group, subjects, rows };
}

function getGroupIndividualWorkScores({ groupId }) {
  const group = db.prepare('SELECT * FROM groups WHERE id = ?').get(Number(groupId));
  if (!group) {
    return { group: null, rows: [] };
  }

  if (!supportsIndividualWork(group.filiere, group.study_year)) {
    return { group, rows: [] };
  }

  const rows = db.prepare(`
    SELECT
      s.id,
      s.last_name,
      s.first_name,
      s.registration_number,
      s.full_name,
      iws.score
    FROM students s
    LEFT JOIN individual_work_scores iws ON iws.student_id = s.id
    WHERE s.group_id = ?
    ORDER BY ${buildStudentOrderClause('s')}
  `).all(Number(groupId)).map((row, index) => ({
    order: index + 1,
    studentId: row.id,
    lastName: row.last_name,
    firstName: row.first_name,
    registrationNumber: row.registration_number,
    fullName: row.full_name,
    score: normalizeNullableScore(row.score)
  }));

  return { group, rows };
}

function saveIndividualWorkScore(payload) {
  const { studentId, score } = payload;
  const student = db.prepare(`
    SELECT id, filiere, study_year
    FROM students
    WHERE id = ?
  `).get(Number(studentId));

  if (!student) {
    throw new Error("L'étudiant sélectionné est introuvable.");
  }

  if (!supportsIndividualWork(student.filiere, student.study_year)) {
    throw new Error("La note de travail individuel s'applique uniquement à la 3\u00E8me année de la filière polyvalente.");
  }

  const normalized = normalizeValidatedScore(score);

  db.prepare(`
    INSERT INTO individual_work_scores (student_id, score)
    VALUES (?, ?)
    ON CONFLICT(student_id)
    DO UPDATE SET score = excluded.score
  `).run(Number(studentId), normalized);

  return { success: true };
}

function computeExamAverage(subjects, grades) {
  const bySubject = new Map(grades.map((grade) => [grade.subjectId, normalizeScore(grade.value)]));
  return computeCoefficientAverage(
    subjects.map((subject) => ({
      coefficient: subject.coefficient,
      value: bySubject.get(subject.id) || 0
    }))
  );
}

function getAnnualResults({ filiere, studyYear, academicYear, groupId }) {
  const clauses = ['s.filiere = ?', 's.study_year = ?', 's.academic_year = ?'];
  const params = [filiere, Number(studyYear), academicYear];

  if (groupId) {
    clauses.push('s.group_id = ?');
    params.push(Number(groupId));
  }

  const students = db.prepare(`
    SELECT s.id, s.last_name, s.first_name, s.registration_number, s.full_name, s.study_year, g.name AS group_name
    FROM students s
    JOIN groups g ON g.id = s.group_id
    WHERE ${clauses.join(' AND ')}
    ORDER BY ${buildStudentOrderClause('s')}
  `).all(...params);

  const rows = [];

  students.forEach((student) => {
    const summary = getStudentYearSummary(student.id, Number(studyYear));
    rows.push({
      id: student.id,
      lastName: student.last_name,
      firstName: student.first_name,
      registrationNumber: student.registration_number,
      fullName: student.full_name,
      groupName: student.group_name,
      controleContinu: summary.examAverages.controleContinu,
      examenTheorique: summary.examAverages.examenTheorique,
      examenPratique: summary.examAverages.examenPratique,
      travailIndividuel: summary.examAverages.travailIndividuel,
      yearAverage: summary.yearAverage,
      status: buildProgramAwareAnnualResultStatus(summary.yearAverage, {
        filiere,
        studyYear: Number(studyYear)
      })
    });
  });

  return { rows };
}

function getAnnualBulletinDetails({ studentId, studyYear, filiere } = {}) {
  const student = db.prepare(`
    SELECT id, full_name, registration_number, filiere, study_year, academic_year
    FROM students
    WHERE id = ?
  `).get(Number(studentId));

  if (!student) {
    throw new Error("L'étudiant sélectionné est introuvable.");
  }

  const effectiveStudyYear = Number(studyYear || student.study_year);
  const summary = getStudentYearSummary(student.id, effectiveStudyYear);

  return {
    student: {
      id: student.id,
      fullName: student.full_name,
      registrationNumber: student.registration_number,
      filiere: student.filiere,
      studyYear: effectiveStudyYear,
      academicYear: student.academic_year
    },
    subjectResults: summary.subjectResults,
    examAverages: summary.examAverages,
    usesIndividualWork: summary.usesIndividualWork,
    yearAverage: summary.yearAverage,
    status: buildProgramAwareAnnualResultStatus(summary.yearAverage, {
      filiere: filiere || student.filiere,
      studyYear: effectiveStudyYear
    })
  };
}

function getDiplomaResults({ filiere, finalStudyYear, finalAcademicYear, studyYear, academicYear, groupId, yearMap = {} }) {
  const duration = PROGRAMS[filiere]?.duration || 1;
  const resolvedFinalStudyYear = finalStudyYear ?? studyYear;
  const resolvedFinalAcademicYear = finalAcademicYear ?? academicYear;
  const finalYear = Number(resolvedFinalStudyYear || duration);
  const resolvedAcademicYearMap = buildResolvedAcademicYearMap({
    finalAcademicYear: resolvedFinalAcademicYear,
    duration,
    yearMap
  });

  if (finalYear !== duration) {
    return { rows: [], duration, isEligible: false };
  }

  const finalStudentClauses = ['s.filiere = ?', 's.study_year = ?', 's.academic_year = ?'];
  const finalStudentParams = [filiere, finalYear, resolvedFinalAcademicYear];

  if (groupId) {
    finalStudentClauses.push('s.group_id = ?');
    finalStudentParams.push(Number(groupId));
  }

  const finalStudents = db.prepare(`
    SELECT s.id, s.last_name, s.first_name, s.registration_number, s.full_name, g.name AS group_name
    FROM students s
    JOIN groups g ON g.id = s.group_id
    WHERE ${finalStudentClauses.join(' AND ')}
    ORDER BY ${buildStudentOrderClause('s')}
  `).all(...finalStudentParams);

  const includeIndividualWork = supportsIndividualWork(filiere, finalYear);
  const rows = finalStudents.map((student, index) => {
    const yearAverages = {};
    const yearSummaries = [];

    for (let year = 1; year <= duration; year += 1) {
      const academicYear = resolvedAcademicYearMap[String(year)] || resolvedFinalAcademicYear;
      const yearStudent = findStudentForDiploma({
        registrationNumber: student.registration_number,
        fullName: student.full_name,
        filiere,
        studyYear: year,
        academicYear
      });

      if (!yearStudent) {
        yearAverages[year] = 0;
        yearSummaries.push(null);
        continue;
      }

      const summary = getStudentYearSummary(yearStudent.id, year);
      yearAverages[year] = summary.yearAverage;
      yearSummaries.push(summary);
    }

    const diplomaMetrics = computeDiplomaMetrics(yearSummaries, duration, { includeIndividualWork });
    const order = index + 1;

    return {
      id: student.id,
      order,
      lastName: student.last_name,
      firstName: student.first_name,
      registrationNumber: student.registration_number,
      laureateCode: buildLaureateCode({
        filiere,
        academicYear: resolvedFinalAcademicYear,
        order,
        registrationNumber: student.registration_number
      }),
      fullName: student.full_name,
      groupName: student.group_name,
      yearAverages,
      decision: buildJuryDecision(diplomaMetrics.diplomaAverage),
      ...diplomaMetrics
    };
  });

  return { rows, duration, isEligible: true, includeIndividualWork };
}

function getDiplomaBulletinDetails({ studentId, academicYear, yearMap = {} } = {}) {
  const student = db.prepare(`
    SELECT id, last_name, first_name, registration_number, full_name, filiere, study_year, academic_year
    FROM students
    WHERE id = ?
  `).get(Number(studentId));

  if (!student) {
    throw new Error("L'étudiant sélectionné est introuvable.");
  }

  const duration = PROGRAMS[student.filiere]?.duration || Number(student.study_year) || 1;
  const finalYear = Number(student.study_year || duration);
  const finalAcademicYear = academicYear || student.academic_year;

  if (finalYear !== duration) {
    throw new Error("Le bulletin de diplôme est réservé à la dernière année de la filière sélectionnée.");
  }

  const resolvedAcademicYearMap = buildResolvedAcademicYearMap({
    finalAcademicYear,
    duration,
    yearMap
  });
  const includeIndividualWork = supportsIndividualWork(student.filiere, finalYear);
  const yearSummaries = [];
  const yearDetails = [];

  for (let year = 1; year <= duration; year += 1) {
    const targetAcademicYear = resolvedAcademicYearMap[String(year)] || finalAcademicYear;
    const yearStudent = findStudentForDiploma({
      registrationNumber: student.registration_number,
      fullName: student.full_name,
      filiere: student.filiere,
      studyYear: year,
      academicYear: targetAcademicYear
    });

    if (!yearStudent) {
      yearSummaries.push(null);
      yearDetails.push({
        year,
        academicYear: targetAcademicYear,
        yearAverage: 0,
        examAverages: {
          controleContinu: 0,
          examenTheorique: 0,
          examenPratique: 0,
          travailIndividuel: null
        }
      });
      continue;
    }

    const summary = getStudentYearSummary(yearStudent.id, year);
    yearSummaries.push(summary);
    yearDetails.push({
      year,
      academicYear: targetAcademicYear,
      yearAverage: summary.yearAverage,
      examAverages: summary.examAverages
    });
  }

  const diplomaMetrics = computeDiplomaMetrics(yearSummaries, duration, { includeIndividualWork });

  return {
    student: {
      id: student.id,
      lastName: student.last_name,
      firstName: student.first_name,
      fullName: student.full_name,
      registrationNumber: student.registration_number,
      filiere: student.filiere,
      studyYear: finalYear,
      academicYear: finalAcademicYear
    },
    duration,
    includeIndividualWork,
    yearDetails,
    curriculumAverage: averageFixedDuration(
      yearDetails.map((entry) => entry.yearAverage || 0),
      duration
    ),
    diplomaMetrics,
    decision: buildJuryDecision(diplomaMetrics.diplomaAverage)
  };
}

function findStudentForDiploma({ registrationNumber, fullName, filiere, studyYear, academicYear }) {
  const normalizedFullName = normalizeStudentIdentity(fullName);
  const exactAcademicYearCandidates = db.prepare(`
    SELECT id, full_name
    FROM students
    WHERE registration_number = ?
      AND filiere = ?
      AND study_year = ?
      AND academic_year = ?
    ORDER BY id
  `).all(registrationNumber, filiere, Number(studyYear), academicYear);

  if (exactAcademicYearCandidates.length) {
    const exactMatch = exactAcademicYearCandidates.find(
      (candidate) => normalizeStudentIdentity(candidate.full_name) === normalizedFullName
    );
    return exactMatch || exactAcademicYearCandidates[0];
  }

  const fallbackCandidates = db.prepare(`
    SELECT id, full_name, academic_year
    FROM students
    WHERE registration_number = ?
      AND filiere = ?
      AND study_year = ?
    ORDER BY academic_year DESC, id DESC
  `).all(registrationNumber, filiere, Number(studyYear));

  if (!fallbackCandidates.length) {
    return null;
  }

  const exactMatch = fallbackCandidates.find(
    (candidate) => normalizeStudentIdentity(candidate.full_name) === normalizedFullName
  );

  if (exactMatch) {
    return exactMatch;
  }

  const requestedAcademicYearStart = parseAcademicYearStart(academicYear);

  if (requestedAcademicYearStart === null) {
    return fallbackCandidates[0];
  }

  return [...fallbackCandidates].sort((left, right) => {
    const leftDistance = Math.abs((parseAcademicYearStart(left.academic_year) ?? requestedAcademicYearStart) - requestedAcademicYearStart);
    const rightDistance = Math.abs((parseAcademicYearStart(right.academic_year) ?? requestedAcademicYearStart) - requestedAcademicYearStart);

    if (leftDistance !== rightDistance) {
      return leftDistance - rightDistance;
    }

    return Number(right.id) - Number(left.id);
  })[0];
}

function getStudentYearSummary(studentId, studyYear) {
  const student = db.prepare('SELECT id, filiere, study_year FROM students WHERE id = ?').get(Number(studentId));
  if (!student) {
    return {
      subjectResults: [],
      examAverages: {
        controleContinu: 0,
        examenTheorique: 0,
        examenPratique: 0,
        travailIndividuel: null
      },
      usesIndividualWork: false,
      yearAverage: 0
    };
  }

  const effectiveYear = Number(studyYear || student.study_year);
  const usesIndividualWork = supportsIndividualWork(student.filiere, effectiveYear);
  const subjects = db.prepare(`
    SELECT id, code, name, coefficient
    FROM subjects
    WHERE filiere = ? AND study_year = ?
    ORDER BY sort_order, id
  `).all(student.filiere, effectiveYear);

  const grades = db.prepare(`
    SELECT subject_id, exam_type, score
    FROM grades
    WHERE student_id = ?
  `).all(Number(studentId));

  const gradeMap = new Map(
    grades.map((grade) => [`${grade.subject_id}_${grade.exam_type}`, normalizeScore(grade.score)])
  );

  const subjectResults = subjects.map((subject) => {
    const cc = gradeMap.get(`${subject.id}_controle_continu`) || 0;
    const theoreticalExam = gradeMap.get(`${subject.id}_examen_theorique`) || 0;
    const practicalExam = gradeMap.get(`${subject.id}_examen_pratique`) || 0;
    return {
      subjectId: subject.id,
      subjectCode: subject.code,
      subjectName: subject.name,
      coefficient: Number(subject.coefficient),
      cc,
      theoreticalExam,
      practicalExam,
      subjectAverage: computeSubjectAverage({ cc, theoreticalExam, practicalExam })
    };
  });

  const travailIndividuel = usesIndividualWork
    ? normalizeNullableScore(
        db.prepare('SELECT score FROM individual_work_scores WHERE student_id = ?').get(Number(studentId))?.score
      )
    : null;

  const examAverages = {
    controleContinu: computeCoefficientAverage(
      subjectResults.map((subject) => ({
        coefficient: subject.coefficient,
        value: subject.cc
      }))
    ),
    examenTheorique: computeCoefficientAverage(
      subjectResults.map((subject) => ({
        coefficient: subject.coefficient,
        value: subject.theoreticalExam
      }))
    ),
    examenPratique: computeCoefficientAverage(
      subjectResults.map((subject) => ({
        coefficient: subject.coefficient,
        value: subject.practicalExam
      }))
    ),
    travailIndividuel
  };

  return {
    subjectResults,
    examAverages,
    usesIndividualWork,
    yearAverage: computeResultAverage({
      controleContinu: examAverages.controleContinu,
      examenTheorique: examAverages.examenTheorique,
      examenPratique: examAverages.examenPratique,
      travailIndividuel: examAverages.travailIndividuel
    }, {
      includeIndividualWork: usesIndividualWork
    })
  };
}

function computeSubjectAverage({ cc, theoreticalExam, practicalExam }) {
  return computeResultAverage({
    controleContinu: cc,
    examenTheorique: theoreticalExam,
    examenPratique: practicalExam
  });
}

function computeCoefficientAverage(items) {
  let total = 0;
  let coefficientTotal = 0;

  items.forEach((item) => {
    const coefficient = Number(item.coefficient || 0);
    total += Number(item.value || 0) * coefficient;
    coefficientTotal += coefficient;
  });

  return coefficientTotal ? roundScore(total / coefficientTotal) : 0;
}

function computeResultAverage({
  controleContinu,
  examenTheorique,
  examenPratique,
  travailIndividuel
}, options = {}) {
  const includeIndividualWork = Boolean(options.includeIndividualWork);
  const denominator = includeIndividualWork
    ? RESULT_FACTORS.controle_continu
      + RESULT_FACTORS.examen_theorique
      + RESULT_FACTORS.examen_pratique
      + RESULT_FACTORS.travail_individuel
    : RESULT_FACTORS.controle_continu
      + RESULT_FACTORS.examen_theorique
      + RESULT_FACTORS.examen_pratique;

  const total = (
    normalizeScore(controleContinu) * RESULT_FACTORS.controle_continu
    + normalizeScore(examenTheorique) * RESULT_FACTORS.examen_theorique
    + normalizeScore(examenPratique) * RESULT_FACTORS.examen_pratique
    + (includeIndividualWork ? normalizeScore(travailIndividuel) * RESULT_FACTORS.travail_individuel : 0)
  );

  return denominator ? roundScore(total / denominator) : 0;
}

function computeDiplomaMetrics(yearSummaries, duration, options = {}) {
  const includeIndividualWork = Boolean(options.includeIndividualWork);
  const denominator = includeIndividualWork
    ? RESULT_FACTORS.controle_continu
      + RESULT_FACTORS.examen_theorique
      + RESULT_FACTORS.examen_pratique
      + RESULT_FACTORS.travail_individuel
    : RESULT_FACTORS.controle_continu
      + RESULT_FACTORS.examen_theorique
      + RESULT_FACTORS.examen_pratique;
  const controleContinu = averageFixedDuration(
    yearSummaries.map((summary) => summary?.examAverages?.controleContinu || 0),
    duration
  );
  const examenTheorique = averageFixedDuration(
    yearSummaries.map((summary) => summary?.examAverages?.examenTheorique || 0),
    duration
  );
  const examenPratique = averageFixedDuration(
    yearSummaries.map((summary) => summary?.examAverages?.examenPratique || 0),
    duration
  );
  const travailIndividuel = includeIndividualWork
    ? roundScore(yearSummaries[duration - 1]?.examAverages?.travailIndividuel || 0)
    : null;

  const controleContinuWeighted = roundScore((controleContinu * RESULT_FACTORS.controle_continu) / denominator);
  const examenTheoriqueWeighted = roundScore((examenTheorique * RESULT_FACTORS.examen_theorique) / denominator);
  const examenPratiqueWeighted = roundScore((examenPratique * RESULT_FACTORS.examen_pratique) / denominator);
  const travailIndividuelWeighted = includeIndividualWork
    ? roundScore((travailIndividuel * RESULT_FACTORS.travail_individuel) / denominator)
    : null;

  return {
    controleContinu,
    controleContinuWeighted,
    examenTheorique,
    examenTheoriqueWeighted,
    examenPratique,
    examenPratiqueWeighted,
    travailIndividuel,
    travailIndividuelWeighted,
    diplomaAverage: computeResultAverage({
      controleContinu,
      examenTheorique,
      examenPratique,
      travailIndividuel
    }, {
      includeIndividualWork
    })
  };
}

function averageFixedDuration(values, duration) {
  if (!duration) return 0;
  const total = values.reduce((sum, value) => sum + Number(value || 0), 0);
  return roundScore(total / duration);
}

function normalizeScore(value) {
  return value === null || value === undefined || value === '' ? 0 : Number(value);
}

function normalizeNullableScore(value) {
  return value === null || value === undefined || value === '' ? null : Number(value);
}

function normalizeValidatedScore(value) {
  if (value === null || value === undefined) {
    return null;
  }

  const normalizedValue = typeof value === 'string'
    ? value.trim().replace(/,/g, '.')
    : value;
  if (normalizedValue === '') {
    return null;
  }

  const numericValue = Number(normalizedValue);
  if (!Number.isFinite(numericValue) || numericValue < 0 || numericValue > 20) {
    throw new Error('La note doit être comprise entre 0 et 20.');
  }

  return numericValue;
}

function normalizeStudentIdentity(value) {
  return String(value || '').trim().replace(/\s+/g, ' ').toLowerCase();
}

function normalizeStudentNamePart(value) {
  return String(value || '').trim().replace(/\s+/g, ' ');
}

function buildStudentFullName({ lastName, firstName }) {
  return [normalizeStudentNamePart(lastName), normalizeStudentNamePart(firstName)]
    .filter(Boolean)
    .join(' ');
}

function splitLegacyFullName(fullName) {
  const normalizedFullName = normalizeStudentNamePart(fullName);

  if (!normalizedFullName) {
    return {
      lastName: '',
      firstName: '',
      fullName: ''
    };
  }

  const [lastName = '', ...firstNameParts] = normalizedFullName.split(' ');
  return {
    lastName,
    firstName: firstNameParts.join(' '),
    fullName: normalizedFullName
  };
}

function normalizeStudentNameFields({ lastName, firstName, fullName } = {}) {
  const normalizedLastName = normalizeStudentNamePart(lastName);
  const normalizedFirstName = normalizeStudentNamePart(firstName);

  if (normalizedLastName || normalizedFirstName) {
    return {
      lastName: normalizedLastName,
      firstName: normalizedFirstName,
      fullName: buildStudentFullName({
        lastName: normalizedLastName,
        firstName: normalizedFirstName
      })
    };
  }

  return splitLegacyFullName(fullName);
}

function getStudentsByIdentity({ normalizedFullName, filiere }) {
  if (!normalizedFullName) {
    return [];
  }

  const rows = filiere
    ? db.prepare(`
      SELECT id, registration_number, full_name, filiere, study_year, academic_year
      FROM students
      WHERE filiere = ?
      ORDER BY id
    `).all(filiere)
    : db.prepare(`
      SELECT id, registration_number, full_name, filiere, study_year, academic_year
      FROM students
      ORDER BY id
    `).all();

  return rows.filter((student) => normalizeStudentIdentity(student.full_name) === normalizedFullName);
}

function getDistinctRegistrationNumbers(students) {
  return Array.from(
    new Set(
      students
        .map((student) => String(student.registration_number || '').trim())
        .filter(Boolean)
    )
  );
}

function hasRecordedStudentResults(studentId) {
  const normalizedStudentId = Number(studentId);
  const hasGrades = db.prepare(`
    SELECT 1
    FROM grades
    WHERE student_id = ?
      AND score IS NOT NULL
    LIMIT 1
  `).get(normalizedStudentId);

  if (hasGrades) {
    return true;
  }

  const hasIndividualWork = db.prepare(`
    SELECT 1
    FROM individual_work_scores
    WHERE student_id = ?
      AND score IS NOT NULL
    LIMIT 1
  `).get(normalizedStudentId);

  return Boolean(hasIndividualWork);
}

function getAnnualResultStatusKey(average, context = {}) {
  const numericAverage = Number(average || 0);
  const { filiere, studyYear } = context;

  if (numericAverage >= 10) {
    return 'admis';
  }

  if (numericAverage >= 8 && allowsRacheteStatus(filiere, studyYear)) {
    return 'rachete';
  }

  return 'redoublant';
}

function buildProgramAwareAnnualResultStatus(average, context = {}) {
  const statusKey = getAnnualResultStatusKey(average, context);

  if (statusKey === 'admis') {
    return 'Admis';
  }

  if (statusKey === 'rachete') {
    return 'Racheté';
  }

  return 'Redoublant';
}

function getStudentProgressionStatus(studentId, studyYear) {
  const student = db.prepare('SELECT filiere, study_year FROM students WHERE id = ?').get(Number(studentId));
  const summary = getStudentYearSummary(studentId, studyYear);

  if (!hasRecordedStudentResults(studentId)) {
    return {
      key: null,
      label: 'En attente'
    };
  }

  const statusContext = {
    filiere: student?.filiere,
    studyYear: Number(studyYear || student?.study_year)
  };
  const key = getAnnualResultStatusKey(summary.yearAverage, statusContext);

  return {
    key,
    label: buildProgramAwareAnnualResultStatus(summary.yearAverage, statusContext)
  };
}

function compareStudentRecordRecency(left, right) {
  const leftStart = parseAcademicYearStart(left?.academic_year);
  const rightStart = parseAcademicYearStart(right?.academic_year);

  if (leftStart !== rightStart) {
    return (rightStart ?? Number.NEGATIVE_INFINITY) - (leftStart ?? Number.NEGATIVE_INFINITY);
  }

  const leftEnd = parseAcademicYearEnd(left?.academic_year);
  const rightEnd = parseAcademicYearEnd(right?.academic_year);

  if (leftEnd !== rightEnd) {
    return (rightEnd ?? Number.NEGATIVE_INFINITY) - (leftEnd ?? Number.NEGATIVE_INFINITY);
  }

  if (Number(left?.study_year) !== Number(right?.study_year)) {
    return Number(right?.study_year || 0) - Number(left?.study_year || 0);
  }

  return Number(right?.id || 0) - Number(left?.id || 0);
}

function formatStudyYearForMessage(studyYear) {
  const numericStudyYear = Number(studyYear);
  if (numericStudyYear === 1) {
    return '1re annee';
  }

  return `${numericStudyYear}\u00E8me annee`;
}

function getStudentRegistrationHistory({ registrationNumber, filiere }) {
  return db.prepare(`
    SELECT id, last_name, first_name, full_name, registration_number, filiere, study_year, academic_year
    FROM students
    WHERE registration_number = ?
      AND filiere = ?
    ORDER BY id DESC
  `).all(registrationNumber, filiere);
}

function getLatestStudentRegistrationRecord({ registrationNumber, filiere }) {
  const history = getStudentRegistrationHistory({ registrationNumber, filiere });

  if (!history.length) {
    return null;
  }

  return [...history].sort(compareStudentRecordRecency)[0];
}

function getStudentProgressionExpectation(studentRecord) {
  if (!studentRecord) {
    return null;
  }

  const currentStudyYear = Number(studentRecord.study_year);
  const duration = PROGRAMS[studentRecord.filiere]?.duration || currentStudyYear || 1;
  const nextAcademicYear = shiftAcademicYear(studentRecord.academic_year, 1);
  const currentStatus = getStudentProgressionStatus(studentRecord.id, currentStudyYear);

  if (!currentStatus.key) {
    return {
      reason: 'pending_results',
      currentStatusKey: currentStatus.key,
      currentStatusLabel: currentStatus.label
    };
  }

  if (!isNextAcademicYear(studentRecord.academic_year, nextAcademicYear)) {
    return {
      reason: 'invalid_previous_academic_year',
      currentStatusKey: currentStatus.key,
      currentStatusLabel: currentStatus.label
    };
  }

  if (currentStatus.key === 'redoublant') {
    return {
      progressionType: 'repeat',
      expectedStudyYear: currentStudyYear,
      expectedAcademicYear: nextAcademicYear,
      currentStatusKey: currentStatus.key,
      currentStatusLabel: currentStatus.label
    };
  }

  if (currentStudyYear >= duration) {
    return {
      reason: 'program_completed',
      currentStatusKey: currentStatus.key,
      currentStatusLabel: currentStatus.label
    };
  }

  return {
    progressionType: 'advance',
    expectedStudyYear: currentStudyYear + 1,
    expectedAcademicYear: nextAcademicYear,
    currentStatusKey: currentStatus.key,
    currentStatusLabel: currentStatus.label
  };
}

function validateStudentProgression({ registrationNumber, filiere, studyYear, academicYear }) {
  const latestRecord = getLatestStudentRegistrationRecord({ registrationNumber, filiere });

  if (!latestRecord) {
    return;
  }

  const progression = getStudentProgressionExpectation(latestRecord);

  if (!progression) {
    return;
  }

  if (progression.reason === 'pending_results') {
    throw new Error(
      `Les résultats de ${formatStudyYearForMessage(latestRecord.study_year)} pour ${latestRecord.academic_year} ne sont pas encore renseignés. Impossible de déterminer la progression de cet étudiant.`
    );
  }

  if (progression.reason === 'invalid_previous_academic_year') {
    throw new Error(
      `L'année académique précédente (${latestRecord.academic_year}) est invalide. Corrigez d'abord l'historique de cet étudiant avant toute nouvelle inscription.`
    );
  }

  if (progression.reason === 'program_completed') {
    throw new Error(
      `Cet étudiant a déjà validé la dernière année de la filière en ${latestRecord.academic_year}. Aucune inscription supplémentaire n'est autorisée.`
    );
  }

  if (progression.expectedAcademicYear !== academicYear) {
    throw new Error(
      `Après ${latestRecord.academic_year}, l'inscription suivante doit être faite en ${progression.expectedAcademicYear}, pas en ${academicYear}.`
    );
  }

  if (Number(progression.expectedStudyYear) !== Number(studyYear)) {
    if (progression.progressionType === 'repeat') {
      throw new Error(
        `Cet étudiant est ${progression.currentStatusLabel} en ${formatStudyYearForMessage(latestRecord.study_year)} (${latestRecord.academic_year}). Il doit redoubler ${formatStudyYearForMessage(progression.expectedStudyYear)} en ${progression.expectedAcademicYear}.`
      );
    }

    throw new Error(
      `Cet étudiant est ${progression.currentStatusLabel} en ${formatStudyYearForMessage(latestRecord.study_year)} (${latestRecord.academic_year}). Il doit être inscrit en ${formatStudyYearForMessage(progression.expectedStudyYear)} pour ${progression.expectedAcademicYear}.`
    );
  }
}

function buildResolvedAcademicYearMap({ finalAcademicYear, duration, yearMap = {} }) {
  const resolved = {};

  for (let year = 1; year <= duration; year += 1) {
    const override = yearMap[String(year)] || yearMap[year];
    if (override) {
      resolved[String(year)] = String(override).trim();
      continue;
    }

    const shiftedAcademicYear = shiftAcademicYear(finalAcademicYear, year - duration);
    resolved[String(year)] = shiftedAcademicYear || String(finalAcademicYear || '').trim();
  }

  return resolved;
}

function shiftAcademicYear(value, offset) {
  const normalizedValue = String(value || '').trim();
  const match = normalizedValue.match(/^(\d{4})\s*\/\s*(\d{4})$/);

  if (!match) {
    return normalizedValue;
  }

  const startYear = Number(match[1]) + offset;
  const endYear = Number(match[2]) + offset;
  return `${startYear}/${endYear}`;
}

function isValidAcademicYear(value) {
  const normalizedValue = String(value || '').trim();
  const match = normalizedValue.match(/^(\d{4})\s*\/\s*(\d{4})$/);

  if (!match) {
    return false;
  }

  return Number(match[2]) === Number(match[1]) + 1;
}

function isNextAcademicYear(previousAcademicYear, nextAcademicYear) {
  if (!isValidAcademicYear(previousAcademicYear) || !isValidAcademicYear(nextAcademicYear)) {
    return false;
  }

  return shiftAcademicYear(previousAcademicYear, 1) === String(nextAcademicYear || '').trim();
}

function parseAcademicYearStart(value) {
  const normalizedValue = String(value || '').trim();
  const match = normalizedValue.match(/^(\d{4})\s*\/\s*(\d{4})$/);
  return match ? Number(match[1]) : null;
}

function roundScore(value) {
  return Number((Number(value || 0)).toFixed(2));
}

function buildLaureateCode({ filiere, academicYear, order, registrationNumber }) {
  const filiereCodes = {
    polyvalent: 'POLY',
    auxiliaire: 'AUX',
    aide_soignant: 'AS'
  };
  const academicYearEnd = parseAcademicYearEnd(academicYear);
  const normalizedRegistrationNumber = String(registrationNumber || '').trim() || '0000';
  const paddedOrder = String(order || 0).padStart(2, '0');
  return `${filiereCodes[filiere] || 'ETI'}/${paddedOrder}/${normalizedRegistrationNumber}/${academicYearEnd || '0000'}`;
}

function buildJuryDecision(average) {
  return Number(average || 0) >= 10 ? 'Laureat' : 'Ajourne';
}

function buildAnnualResultStatus(average, context = {}) {
  return buildProgramAwareAnnualResultStatus(average, context);
  const numericAverage = Number(average || 0);

  if (numericAverage >= 10) {
    return 'Admis';
  }

  if (numericAverage >= 8) {
    return 'Racheté';
  }

  return 'Redoublant';
}

function parseAcademicYearEnd(value) {
  const normalizedValue = String(value || '').trim();
  const match = normalizedValue.match(/^(\d{4})\s*\/\s*(\d{4})$/);
  return match ? Number(match[2]) : null;
}

async function createFullDatabaseBackup(targetPath) {
  const outputPath = ensureBackupFilePath(targetPath);
  await db.backup(outputPath);

  return {
    canceled: false,
    filePath: outputPath,
    sourcePath: dbPath
  };
}

module.exports = {
  initDb,
  login,
  getPrograms,
  listJuryMembers,
  getJuryMembersByAcademicYear,
  upsertJuryMembers,
  createGroup,
  listGroups,
  createStudent,
  listStudents,
  listStudentProgressionCandidates,
  getStudentRegistrationSuggestion,
  getSubjects,
  saveGrade,
  getGradesForGroup: getGroupGrades,
  getGroupGrades,
  saveIndividualWorkScore,
  getGroupIndividualWorkScores,
  getAnnualResults,
  getAnnualBulletinDetails,
  getDiplomaResults,
  getDiplomaBulletinDetails,
  buildFullDatabaseBackupFileName,
  createFullDatabaseBackup
};
