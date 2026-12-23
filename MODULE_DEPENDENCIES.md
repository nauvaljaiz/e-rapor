# MODULE DEPENDENCIES & DOMAIN BOUNDARIES — e-Rapor SD

---

## 1. Sumber Kebenaran Data (Domain Source of Truth)

Didefinisikan secara eksplisit pada `src/core/domain/boundaries.ts`:

| Domain | Pemilik Modul | Sumber Data Utama | Konsumen (Read / Scoped Write) |
|---|---|---|---|
| **Peserta Didik** | `school-data` | `workspace.students` (`schools/{id}/students`) | `academics`, `attendance`, `report-cards`, `reports`, `dashboard`, `DapodikHub` (`pdExtended` hanya memperkaya tanpa menduplikasi identitas inti) |
| **GTK & Akun Guru** | `settings` & `school-data` | `schoolMembers` + `adminUsers` (otorisasi/penugasan); `DapodikState.ptk` (kepegawaian) | `academics`, `attendance`, `dashboard` |
| **Rombongan Belajar & Kelas** | `attendance` & `school-data` | `workspace.school.classProfiles` + `classSettings/{rombel}`, tersinkron dengan `DapodikState.rombel` | `academics`, `report-cards`, `reports`, `dashboard` |
| **Kurikulum & Mata Pelajaran** | `academics` & `school-data` | `workspace.subjects` (`schools/{id}/subjects`) & `DapodikState.kurikulum/pembelajaran` | `attendance`, `report-cards`, `reports`, `dashboard` |
| **Absensi Kelas** | `attendance` | `workspace.attendanceLogs` (`schools/{id}/attendance`) | `dashboard`, sinkron opsional ke rekap S/I/A |
| **Absensi Mata Pelajaran** | `attendance` | `workspace.schedules` & `workspace.subjectAttendanceSessions` | `dashboard`, `DapodikJadwalPage` (read/sync) |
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
