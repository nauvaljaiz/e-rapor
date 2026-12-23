/**
 * Explicit domain ownership boundaries for e-Rapor SD.
 * Each domain owns its authoritative source of truth; consumer features read
 * through WorkspaceContext and pure utility selectors rather than duplicating state.
 */
export const DOMAIN_OWNERSHIP = {
  students: {
    owner: 'school-data',
    firestoreCollection: 'schools/{schoolId}/students',
    enrichment: 'DapodikState.pdExtended (extended Dapodik fields only, never duplicates core NIS/name/rombel)',
  },
  staff: {
    owner: 'settings + school-data',
    firestoreCollection: 'schools/{schoolId}/members & /admins (auth/RBAC), DapodikState.ptk (kepegawaian GTK)',
  },
  classrooms: {
    owner: 'attendance + school-data',
    firestoreCollection: 'schools/{schoolId}.classProfiles & classSettings/{rombel}, synced with DapodikState.rombel',
  },
  curriculum: {
    owner: 'academics + school-data',
    firestoreCollection: 'schools/{schoolId}/subjects (katalog akademik e-Rapor) & DapodikState.kurikulum/pembelajaran',
  },
  attendance: {
    owner: 'attendance',
    firestoreCollection: 'schools/{schoolId}/attendance (Absensi Kelas — Wali Kelas) & subjectAttendanceSessions + schedules (Absensi Mapel — Guru Mapel)',
  },
  assessment: {
    owner: 'academics',
    firestoreCollection: 'schools/{schoolId}/grades',
  },
  reportCards: {
    owner: 'report-cards',
    firestoreCollection: 'schools/{schoolId}/notes (consumes grades & school profile read-only without creating a second grade source)',
  },
  reports: {
    owner: 'reports',
    firestoreCollection: 'Read-only aggregation over students, subjects, grades, and attendance',
  },
  settings: {
    owner: 'settings',
    firestoreCollection: 'schools/{schoolId} (SchoolProfile & GradingConfig), members, admins',
  },
} as const;
