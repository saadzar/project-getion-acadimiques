import { useEffect, useState } from 'react';
import { buildEmptyJuryMembers, normalizeJuryMembersRecord } from '../lib/juryMembers';

export default function useAcademicYearJuryMembers(academicYear) {
  const [juryMembers, setJuryMembers] = useState(() => buildEmptyJuryMembers(academicYear));

  useEffect(() => {
    let isActive = true;
    const normalizedAcademicYear = String(academicYear || '').trim();

    if (!normalizedAcademicYear) {
      setJuryMembers(buildEmptyJuryMembers(''));
      return () => {
        isActive = false;
      };
    }

    window.etigesApi.getJuryMembers({ academicYear: normalizedAcademicYear })
      .then((record) => {
        if (!isActive) {
          return;
        }

        setJuryMembers(normalizeJuryMembersRecord(record, normalizedAcademicYear));
      })
      .catch(() => {
        if (!isActive) {
          return;
        }

        setJuryMembers(buildEmptyJuryMembers(normalizedAcademicYear));
      });

    return () => {
      isActive = false;
    };
  }, [academicYear]);

  return juryMembers;
}
