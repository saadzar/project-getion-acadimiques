import { useEffect, useMemo, useState } from 'react';
import { CalendarRange, FolderKanban, HardDriveDownload, Layers3, UsersRound } from 'lucide-react';
import { filiereBadge } from '../lib/helpers';

const FILIERE_ORDER = ['polyvalent', 'auxiliaire', 'aide_soignant'];

function parseAcademicYearStart(value) {
  const match = String(value || '').trim().match(/^(\d{4})\s*\/\s*(\d{4})$/);
  return match ? Number(match[1]) : Number.NEGATIVE_INFINITY;
}

function sortFiliereRows(left, right) {
  const leftIndex = FILIERE_ORDER.indexOf(left.key);
  const rightIndex = FILIERE_ORDER.indexOf(right.key);

  if (leftIndex !== -1 || rightIndex !== -1) {
    if (leftIndex === -1) return 1;
    if (rightIndex === -1) return -1;
    return leftIndex - rightIndex;
  }

  return left.label.localeCompare(right.label);
}

function buildDistribution(items, keyName) {
  const counts = new Map();

  items.forEach((item) => {
    const key = String(item?.[keyName] || '').trim();
    if (!key) {
      return;
    }

    counts.set(key, (counts.get(key) || 0) + 1);
  });

  const total = Array.from(counts.values()).reduce((sum, count) => sum + count, 0);

  return Array.from(counts.entries())
    .map(([key, count]) => ({
      key,
      label: filiereBadge(key),
      count,
      percent: total ? Math.max(8, Math.round((count / total) * 100)) : 0
    }))
    .sort(sortFiliereRows);
}

function formatAverage(value) {
  const numericValue = Number(value || 0);

  if (!Number.isFinite(numericValue) || numericValue <= 0) {
    return '0';
  }

  return numericValue >= 10 ? numericValue.toFixed(1) : numericValue.toFixed(2);
}

function BreakdownPanel({ title, icon: Icon, total, rows, accentClassName, emptyLabel, loading }) {
  return (
    <article className="panel dashboard-breakdown">
      <div className="dashboard-breakdown__head">
        <div className="dashboard-breakdown__title">
          <span className={`dashboard-breakdown__icon ${accentClassName}`.trim()} aria-hidden="true">
            <Icon size={18} strokeWidth={2.2} />
          </span>
          <div>
            <h3>{title}</h3>
            <small>{loading ? 'Mise à jour...' : `${total} au total`}</small>
          </div>
        </div>
      </div>

      {rows.length === 0 ? (
        <div className="dashboard-breakdown__empty">
          <strong>{emptyLabel}</strong>
        </div>
      ) : (
        <div className="dashboard-breakdown__list">
          {rows.map((row) => (
            <div key={row.key} className="dashboard-breakdown-row">
              <div className="dashboard-breakdown-row__head">
                <strong>{row.label}</strong>
                <span>{row.count}</span>
              </div>
              <div className="dashboard-breakdown-row__bar">
                <span className={accentClassName} style={{ width: `${row.percent}%` }} />
              </div>
            </div>
          ))}
        </div>
      )}
    </article>
  );
}

export default function DashboardPage() {
  const [groups, setGroups] = useState([]);
  const [students, setStudents] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [backupLoading, setBackupLoading] = useState(false);
  const [backupError, setBackupError] = useState('');
  const [backupMessage, setBackupMessage] = useState('');

  useEffect(() => {
    let isActive = true;

    const loadStats = async () => {
      setLoading(true);
      setError('');

      const [groupsResult, studentsResult] = await Promise.allSettled([
        window.etigesApi.listGroups({}),
        window.etigesApi.listStudents({})
      ]);

      if (!isActive) {
        return;
      }

      const nextGroups = groupsResult.status === 'fulfilled' && Array.isArray(groupsResult.value)
        ? groupsResult.value
        : [];
      const nextStudents = studentsResult.status === 'fulfilled' && Array.isArray(studentsResult.value)
        ? studentsResult.value
        : [];

      setGroups(nextGroups);
      setStudents(nextStudents);

      const messages = [];
      if (groupsResult.status === 'rejected') {
        messages.push(groupsResult.reason?.message || 'Impossible de charger les groupes.');
      }
      if (studentsResult.status === 'rejected') {
        messages.push(studentsResult.reason?.message || 'Impossible de charger les étudiants.');
      }

      setError(messages.join(' '));
      setLoading(false);
    };

    void loadStats();

    return () => {
      isActive = false;
    };
  }, []);

  const totalGroups = groups.length;
  const totalStudents = students.length;

  const activePrograms = useMemo(() => (
    new Set(
      [...groups, ...students]
        .map((item) => String(item?.filiere || '').trim())
        .filter(Boolean)
    ).size
  ), [groups, students]);

  const academicYearCount = useMemo(() => (
    new Set(
      [...groups, ...students]
        .map((item) => String(item?.academic_year || '').trim())
        .filter(Boolean)
    ).size
  ), [groups, students]);

  const latestAcademicYear = useMemo(() => {
    const distinctYears = Array.from(
      new Set(
        [...groups, ...students]
          .map((item) => String(item?.academic_year || '').trim())
          .filter(Boolean)
      )
    );

    if (!distinctYears.length) {
      return '-';
    }

    return distinctYears.sort((left, right) => parseAcademicYearStart(right) - parseAcademicYearStart(left))[0];
  }, [groups, students]);

  const averageStudentsPerGroup = totalGroups ? totalStudents / totalGroups : 0;
  const groupsByFiliere = useMemo(() => buildDistribution(groups, 'filiere'), [groups]);
  const studentsByFiliere = useMemo(() => buildDistribution(students, 'filiere'), [students]);

  const handleDatabaseBackup = async () => {
    if (backupLoading) {
      return;
    }

    setBackupError('');
    setBackupMessage('');
    setBackupLoading(true);

    try {
      const result = await window.etigesApi.backupDatabase();

      if (result?.canceled) {
        return;
      }

      setBackupMessage(`Sauvegarde complète enregistrée : ${result?.filePath || 'fichier sauvegardé'}`);
    } catch (backupOperationError) {
      setBackupError(
        backupOperationError?.message || "Impossible de créer la sauvegarde complète de la base de données."
      );
    } finally {
      setBackupLoading(false);
    }
  };

  return (
    <section className="dashboard-shell">
      <div className="page-header dashboard-page-header">
        <p className="eyebrow">Tableau de bord</p>
        <h2>Vue d'ensemble</h2>
      </div>

      {error && <div className="alert error">{error}</div>}

      <div className="dashboard-kpi-grid">
        <article className="panel dashboard-kpi dashboard-kpi--groups">
          <div className="dashboard-kpi__top">
            <span className="dashboard-kpi__label">Groupes</span>
            <span className="dashboard-kpi__icon" aria-hidden="true">
              <FolderKanban size={22} strokeWidth={2.2} />
            </span>
          </div>
          <strong className="dashboard-kpi__value">{loading ? '...' : totalGroups}</strong>
          <div className="dashboard-kpi__foot">
            <span className="dashboard-kpi__pill">{activePrograms} filières</span>
            <span className="dashboard-kpi__pill">{academicYearCount} années</span>
          </div>
        </article>

        <article className="panel dashboard-kpi dashboard-kpi--students">
          <div className="dashboard-kpi__top">
            <span className="dashboard-kpi__label">Étudiants</span>
            <span className="dashboard-kpi__icon" aria-hidden="true">
              <UsersRound size={22} strokeWidth={2.2} />
            </span>
          </div>
          <strong className="dashboard-kpi__value">{loading ? '...' : totalStudents}</strong>
          <div className="dashboard-kpi__foot">
            <span className="dashboard-kpi__pill">{formatAverage(averageStudentsPerGroup)} / groupe</span>
            <span className="dashboard-kpi__pill">{latestAcademicYear}</span>
          </div>
        </article>

        <article className="panel dashboard-kpi dashboard-kpi--meta">
          <div className="dashboard-kpi__top">
            <span className="dashboard-kpi__label">Repère rapide</span>
            <span className="dashboard-kpi__icon" aria-hidden="true">
              <Layers3 size={22} strokeWidth={2.2} />
            </span>
          </div>
          <div className="dashboard-mini-grid">
            <div className="dashboard-mini-stat">
              <div>
                <span>Filières actives</span>
                <strong>{loading ? '...' : activePrograms}</strong>
              </div>
              <Layers3 size={16} strokeWidth={2.2} />
            </div>
            <div className="dashboard-mini-stat">
              <div>
                <span>Dernière année</span>
                <strong>{loading ? '...' : latestAcademicYear}</strong>
              </div>
              <CalendarRange size={16} strokeWidth={2.2} />
            </div>
          </div>
        </article>
      </div>

      <div className="dashboard-breakdown-grid">
        <BreakdownPanel
          title="Groupes par filière"
          icon={FolderKanban}
          total={totalGroups}
          rows={groupsByFiliere}
          accentClassName="dashboard-accent--orange"
          emptyLabel="Aucun groupe enregistré"
          loading={loading}
        />
        <BreakdownPanel
          title="Étudiants par filiere"
          icon={UsersRound}
          total={totalStudents}
          rows={studentsByFiliere}
          accentClassName="dashboard-accent--blue"
          emptyLabel="Aucun étudiant enregistré"
          loading={loading}
        />
      </div>

      <article className="panel dashboard-backup-panel">
        <div className="dashboard-backup-panel__head">
          <div className="dashboard-breakdown__title">
            <span className="dashboard-breakdown__icon dashboard-accent--blue" aria-hidden="true">
              <HardDriveDownload size={18} strokeWidth={2.2} />
            </span>
            <div>
              <h3>Sauvegarde complete locale</h3>
              <small>Copie integrale de la base de donnees</small>
            </div>
          </div>

          <button
            type="button"
            className="primary-button dashboard-backup-button"
            onClick={handleDatabaseBackup}
            disabled={backupLoading}
          >
            <HardDriveDownload size={18} strokeWidth={2.2} />
            {backupLoading ? 'Sauvegarde en cours...' : 'Creer la sauvegarde complete'}
          </button>
        </div>

        <div className="dashboard-backup-panel__body">
          <p className="muted">
            Enregistre une copie complete du fichier de base locale dans le dossier de votre choix.
          </p>

          <div className="dashboard-backup-panel__meta">
            <span className="dashboard-kpi__pill">Base locale complete</span>
          </div>
        </div>

        {backupMessage && <div className="alert info">{backupMessage}</div>}
        {backupError && <div className="alert error">{backupError}</div>}
      </article>
    </section>
  );
}
