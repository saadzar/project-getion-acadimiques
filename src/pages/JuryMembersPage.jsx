import { useEffect, useMemo, useState } from 'react';
import AcademicYearInput from '../components/AcademicYearInput';
import DataTable from '../components/DataTable';
import { getCurrentAcademicYear } from '../lib/helpers';
import {
  buildEmptyJuryMembers,
  JURY_MEMBER_COLUMNS,
  normalizeJuryMembersRecord
} from '../lib/juryMembers';

export default function JuryMembersPage() {
  const [juryMembersRecords, setJuryMembersRecords] = useState([]);
  const [form, setForm] = useState(() => buildEmptyJuryMembers(getCurrentAcademicYear()));
  const [message, setMessage] = useState('');
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(true);

  const refresh = async () => {
    setLoading(true);
    setError('');

    try {
      const data = await window.etigesApi.listJuryMembers({});
      setJuryMembersRecords(Array.isArray(data) ? data : []);
    } catch (loadError) {
      setJuryMembersRecords([]);
      setError(loadError?.message || "Impossible de charger les membres du jury.");
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    void refresh();
  }, []);

  const isEditingExistingYear = useMemo(() => (
    juryMembersRecords.some((record) => record.academic_year === form.academic_year)
  ), [juryMembersRecords, form.academic_year]);

  const updateField = (key, value) => {
    setForm((prev) => ({
      ...prev,
      [key]: value
    }));
  };

  const resetForm = () => {
    setForm(buildEmptyJuryMembers(getCurrentAcademicYear()));
    setMessage('');
    setError('');
  };

  const submit = async (event) => {
    event.preventDefault();
    setMessage('');
    setError('');

    try {
      const savedRecord = await window.etigesApi.upsertJuryMembers(form);
      setMessage(
        isEditingExistingYear
          ? 'Les membres du jury ont été mis à jour avec succès.'
          : 'Les membres du jury ont été enregistrés avec succès.'
      );
      setForm(normalizeJuryMembersRecord(savedRecord, savedRecord?.academic_year || form.academic_year));
      await refresh();
    } catch (saveError) {
      setError(saveError?.message || "Impossible d'enregistrer cette configuration du jury.");
    }
  };

  const columns = useMemo(() => ([
    {
      key: 'academic_year',
      title: 'Année académique',
      render: (row) => row.academic_year || '-'
    },
    ...JURY_MEMBER_COLUMNS.map((column) => ({
      key: column.key,
      title: column.label,
      render: (row) => row[column.key] || '-'
    })),
    {
      key: 'action',
      title: 'Édition',
      render: (row) => (
        <button
          type="button"
          className="secondary-button secondary-button--panel jury-record-action"
          onClick={() => {
            setForm(normalizeJuryMembersRecord(row, row?.academic_year));
            setMessage('');
            setError('');
          }}
        >
          Modifier
        </button>
      )
    }
  ]), []);

  return (
    <section>
      <div className="page-header">
        <div>
          <p className="eyebrow">Jury</p>
          <h2>Membres du jury</h2>
          <p className="muted">
            Cette configuration est réutilisée automatiquement dans les tableaux des notes,
            les résultats annuels, le diplôme et les documents imprimés pour la même année académique.
          </p>
        </div>
      </div>

      <div className="stacked-sections">
        <form className="panel form-panel jury-form-panel" onSubmit={submit}>
          <div className="jury-form-grid">
            <label className="field-box field-box--wide">
              <span className="friendly-field-label">Année académique</span>
              <AcademicYearInput
                value={form.academic_year}
                onChange={(academicYear) => updateField('academic_year', academicYear)}
              />
            </label>

            {JURY_MEMBER_COLUMNS.map((column) => (
              <label key={column.key} className="field-box">
                <span className="friendly-field-label">{column.label}</span>
                <input
                  value={form[column.key]}
                  onChange={(event) => updateField(column.key, event.target.value)}
                  placeholder="Nom complet"
                />
              </label>
            ))}
          </div>

          {message && <div className="alert info">{message}</div>}
          {error && <div className="alert error">{error}</div>}

          <div className="form-actions">
            <button className="primary-button">
              {isEditingExistingYear ? 'Mettre à jour' : 'Enregistrer'}
            </button>
            <button type="button" className="secondary-button secondary-button--panel" onClick={resetForm}>
              Nouvelle saisie
            </button>
          </div>
        </form>

        <div className="panel">
          <div className="section-title-row">
            <div>
              <h3>Configurations enregistrées</h3>
              <p className="muted">
                {loading
                  ? 'Chargement des configurations du jury...'
                  : `${juryMembersRecords.length} configuration${juryMembersRecords.length > 1 ? 's' : ''} disponible${juryMembersRecords.length > 1 ? 's' : ''}.`}
              </p>
            </div>
          </div>

          <DataTable compact columns={columns} rows={juryMembersRecords} />
        </div>
      </div>
    </section>
  );
}
