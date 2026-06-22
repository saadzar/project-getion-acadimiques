import { useState } from 'react';
import HorizontalScrollFrame from './HorizontalScrollFrame';
import { filiereBadge, semesterLabel, studyYearLabel } from '../lib/helpers';

function ScoreInput({ value, placeholder = '', onChange }) {
  return (
    <input
      className="report-score-input"
      value={value ?? ''}
      placeholder={placeholder}
      onChange={onChange}
    />
  );
}

export default function SemesterBulletin({ rows, filters, program }) {
  const [draft, setDraft] = useState({});

  if (!rows.length) {
    return (
      <div className="panel">
        <p className="muted">Aucune donnée disponible.</p>
      </div>
    );
  }

  const getValue = (key) => draft[key] ?? '';
  const updateValue = (key, value) => {
    setDraft((prev) => ({ ...prev, [key]: value }));
  };

  return (
    <div className="stacked-sections">
      {rows.map((row) => (
        <div className="panel" key={row.id || row.registrationNumber}>
          <div className="section-title-row">
            <div>
              <h3>Tableau du semestre</h3>
              <p className="muted">{row.fullName || '-'} / {row.registrationNumber || '-'}</p>
            </div>
            <div className="muted">
              {program?.label || filiereBadge(filters?.filiere)} / {studyYearLabel(filters?.studyYear)} / {filters?.academicYear || '-'}
            </div>
          </div>

          {row.semesters.map((semester) => (
            <HorizontalScrollFrame key={`${row.id}_${semester.semester}`} viewportClassName="report-table-card semester-table-card" frameClassName="semester-scroll-frame">
              <table className="report-table semester-report-table">
                <thead>
                  <tr>
                    <th colSpan="7">{semesterLabel(semester.semester)}</th>
                  </tr>
                  <tr>
                    <th>Unité de formation</th>
                    <th>Sequence</th>
                    <th>CC1</th>
                    <th>CC2</th>
                    <th>MGCC</th>
                    <th>Examen théorique</th>
                    <th>Examen pratique</th>
                  </tr>
                </thead>
                <tbody>
                  {semester.subjects.map((subject) => (
                    <tr key={subject.id}>
                      <td className="semester-subject-cell">{subject.subject}</td>
                      <td>
                        <ScoreInput
                          value={getValue(`${row.id}_${semester.semester}_${subject.id}_sequence`)}
                          onChange={(event) => updateValue(`${row.id}_${semester.semester}_${subject.id}_sequence`, event.target.value)}
                        />
                      </td>
                      <td>
                        <ScoreInput
                          value={getValue(`${row.id}_${semester.semester}_${subject.id}_cc1`)}
                          onChange={(event) => updateValue(`${row.id}_${semester.semester}_${subject.id}_cc1`, event.target.value)}
                        />
                      </td>
                      <td>
                        <ScoreInput
                          value={getValue(`${row.id}_${semester.semester}_${subject.id}_cc2`)}
                          onChange={(event) => updateValue(`${row.id}_${semester.semester}_${subject.id}_cc2`, event.target.value)}
                        />
                      </td>
                      <td>
                        <ScoreInput
                          value={getValue(`${row.id}_${semester.semester}_${subject.id}_mgcc`)}
                          onChange={(event) => updateValue(`${row.id}_${semester.semester}_${subject.id}_mgcc`, event.target.value)}
                        />
                      </td>
                      <td>
                        <ScoreInput
                          value={getValue(`${row.id}_${semester.semester}_${subject.id}_theorique`)}
                          onChange={(event) => updateValue(`${row.id}_${semester.semester}_${subject.id}_theorique`, event.target.value)}
                        />
                      </td>
                      <td>
                        <ScoreInput
                          value={getValue(`${row.id}_${semester.semester}_${subject.id}_pratique`)}
                          onChange={(event) => updateValue(`${row.id}_${semester.semester}_${subject.id}_pratique`, event.target.value)}
                        />
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </HorizontalScrollFrame>
          ))}
        </div>
      ))}
    </div>
  );
}
