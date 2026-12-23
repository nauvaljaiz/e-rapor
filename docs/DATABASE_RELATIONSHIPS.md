# Relasi Database & Struktur Penyimpanan Firestore

## Koleksi Inti (Tidak Diubah)
- `/schools/{schoolId}` — profil sekolah dan konfigurasi penilaian
- `/schools/{schoolId}/students/{studentId}` — data siswa inti (`Student`)
- `/schools/{schoolId}/subjects/{subjectId}` — katalog mata pelajaran (`SubjectInfo`)
- `/schools/{schoolId}/grades/{gradeId}` — nilai rapor (`StudentSubjectGrade`)
- `/schools/{schoolId}/schedules/{scheduleId}` — jadwal mengajar otoritatif (`TeachingSchedule`)
- `/schools/{schoolId}/members/{uid}` — akun guru/anggota sekolah (`SchoolMemberRecord`)

## Koleksi Data Pokok Sekolah (`/schools/{schoolId}/dapodik/{section}`)
Terdapat **12 dokumen section** dengan validasi ketat dan kontrol akses **admin/pemilik sekolah saja** (`isSchoolAdminOrCustomOwner(schoolId)`) karena memuat PII (NIK, KK, data orang tua, riwayat kepegawaian):

1. `sekolah` — profil rinci, periodik, listrik, internet, sanitasi, data dinamis
2. `sarpras` — `tanah[]`, `bangunan[]`, `ruang[]`, `sarana[]`
3. `gtk` — `ptk[]` (identitas, pendidikan, kompetensi, riwayat penugasan)
4. `peserta_didik` — `pdExtended` (map per `studentId`), `pdKeluar[]`
5. `rombel` — `rombel[]` (TA, semester, kapasitas, status, riwayat anggota)
6. `nilai` — nilai non-rapor (`US/USBN`, `UKK`, `UPK`)
7. `jadwal` — `jadwal[]` Data Pokok
8. `pesan` — pengumuman internal
9. `sync` — `syncLogs[]`, `lastSync`
10. `settings` — kebijakan kunci Tanah/Bangunan, mode penyimpanan
11. `akademik` — `kurikulum[]`, `pembelajaran[]`, `penugasan[]`, `ekskulMaster[]`, `referensi[]`
12. `audit` — `auditLogs[]` (maks. 150 terbaru), `importExportJobs[]` (maks. 50 terbaru)

## Relasi Hierarki Wajib
- `Tanah.id` → `Bangunan.tanah_id` → `Ruang.bangunan_id` → `Sarana.ruang_id`
- `Student.id` → `pdExtended[studentId]` → `periodikHistory[]`, `riwayatPendidikan[]`, `prestasi[]`
- `DapodikPtkItem.id` → `DapodikPenugasanItem.ptk_id` (terpisah dari akun login `members/{uid}`)
- `SubjectInfo.id` → `DapodikPembelajaranItem.subject_id`
