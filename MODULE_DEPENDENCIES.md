# MODULE DEPENDENCIES & DOMAIN BOUNDARIES — e-Rapor SD

---

## 1. Sumber Kebenaran Data (Domain Source of Truth)

Didefinisikan secara eksplisit pada `src/core/domain/boundaries.ts`:

| Domain | Pemilik Modul | Sumber Data Utama | Konsumen (Read / Scoped Write) |
|---|---|---|---|
| **Peserta Didik** | `school-data` | `workspace.students` (`schools/{id}/students`) | `academics`, `attendance`, `report-cards`, `reports`, `dashboard`, `DapodikHub` (`pdExtended` hanya memperkaya tanpa menduplikasi identitas inti) |
| **GTK & Akun Guru** | `settings` & `school-data` | `schoolMembers` + `adminUsers` (otorisasi/penugasan); `DapodikState.ptk` (kepegawaian) | `academics`, `attendance`, `dashboard` |
| **Rombongan Belajar & Kelas** | `attendance` & `school-data` | `workspace.school.classProfiles` + `classSettings/{rombel}`, tersinkron dengan `DapodikState.rombel` | `academics`, `report-cards`, `reports`, `dashboard` |
| **Master Mata Pelajaran** | `academics` (khusus Operator/Admin) | `workspace.subjects` (`schools/{id}/subjects`) — tulis khusus Admin/Operator di `firestore.rules` | `attendance`, `report-cards`, `reports`, `dashboard`, `DapodikHub` (read-only bagi guru) |
| **Penugasan Guru & Riwayat** | `academics` (khusus Operator/Admin) | `workspace.teachingAssignments` (`schools/{id}/teachingAssignments`) & `teachingAssignmentHistory` (immutable) | Sumber kewenangan resmi guru; tersinkron otomatis ke `members/{uid}` |
| **Perangkat Pembelajaran (TP/KKTP/Materi)** | `academics` (terikat `assignmentId`) | `workspace.learningPlans` (`schools/{id}/learningPlans/{assignmentId}`) — diverifikasi kepemilikan di `firestore.rules` | Diproyeksikan ke `GradebookPage`, `AnalyticsPage`, dan `RaporPreviewPage` tanpa menduplikasi master mapel |
| **Absensi Kelas** | `attendance` | `workspace.attendanceLogs` (`schools/{id}/attendance`) | `dashboard`, sinkron opsional ke rekap S/I/A |
| **Absensi Mata Pelajaran** | `attendance` | `workspace.schedules` & `workspace.subjectAttendanceSessions` | `dashboard`, `DapodikJadwalPage`, `scheduling` (sinkron 1-klik dari matriks jadwal) |
| **Penjadwalan Sekolah & Matriks Jadwal Guru** | `scheduling` (tulis master khusus Operator/Admin; usulan perubahan oleh Guru) | `workspace.timetables` (`schools/{id}/timetables`), `scheduleChangeRequests`, `scheduleNotifications` | Memakai `subjects`, `teachingAssignments`, `learningPlans`, `schoolMembers`, `schoolRombels`; sinkron blok jam mengajar ke `workspace.schedules` |
| **Penilaian** | `academics` | `workspace.grades` (`schools/{id}/grades`) | `report-cards` (read-only), `reports` (read-only), `dashboard` (read-only), `DapodikNilaiPage` (read-only) |
| **Rapor** | `report-cards` | `workspace.notes` (`schools/{id}/notes`) + pembacaan `grades`, `students`, `school` | Tidak pernah membuat penyimpanan nilai kedua |
| **Pengaturan** | `settings` | `workspace.school` & `workspace.config` (`schools/{id}`) | Seluruh modul (read-only melalui `WorkspaceContext`) |

---

## 2. Aturan Arah Dependency

```text
app/ (AppRoutes, AppShellLayout, SidebarNavigation, WorkspaceContext, RouterContext)
  ├── imports -> features/* (lazy-loaded melalui AppRoutes)
  ├── imports -> core/* (auth, authorization, api, errors, domain)
  ├── imports -> shared/components/*
  └── imports -> types/*, utils/*

features/*
  ├── imports -> shared/components/*
  ├── imports -> types/*, utils/*, data/*, services/*
  ├── imports -> app/providers/WorkspaceContext & app/routing/RouterContext (khusus DashboardPage)
  └── DILARANG saling mengimpor antar-feature lain secara langsung

core/*
  ├── imports -> firebase.ts, services/*, utils/*, types/*
  └── DILARANG mengimpor dari features/* atau app/*

shared/components/*
  ├── imports -> utils/* (ringan, mis. export CSV/notifikasi), motion/react, lucide-react
  └── DILARANG mengimpor dari features/* atau app/*
```

---

## 3. Verifikasi Graf Dependency

- **Circular Dependencies**: `0` (diverifikasi oleh script audit graf import statis di seluruh berkas non-test `src/`).
- **Orphan Components**: `0` (berkas duplikat usang `StudentsAndSettingsView.tsx` telah dihapus).
