# Status Implementasi Modul Data Pokok Sekolah

| No | Submodul | Status | Catatan |
|---|---|---|---|
| 1 | Profil Sekolah | Selesai | Identitas, alamat RT/RW, kontak/fax, SK izin operasional, listrik, internet/bandwidth, sanitasi limbah, riwayat perubahan |
| 2 | Peserta Didik | Selesai | 10 tab (Identitas, Alamat, Keluarga, Ayah, Ibu, Wali, Periodik per semester, Registrasi, Riwayat, Prestasi) + masking NIK/KK |
| 3 | Orang Tua dan Wali | Selesai | Rekap teragregasi dari data siswa + filter peran & kelengkapan + masking NIK |
| 4 | Guru dan Tendik (GTK) | Selesai | Modal 5 tab (Identitas, Kepegawaian, Pendidikan, Kompetensi, Riwayat Penugasan) + masking NIK |
| 5 | Sarana dan Prasarana | Selesai | Hierarki `Tanah → Bangunan → Ruangan → Peralatan/Buku` + deteksi yatim + field buku |
| 6 | Rombongan Belajar | Selesai | TA/semester, kelas 1–6 + Kelas Rangkap SD, validasi kapasitas, pratinjau anggota, tautan promosi |
| 7 | Kurikulum | Selesai | Master kurikulum, kode mapel, kelompok, muatan lokal, alokasi JP |
| 8 | Pembelajaran | Selesai | Terhubung dengan Katalog Akademik e-Rapor (`workspace.subjects`) + sinkronisasi satu klik |
| 9 | Penugasan Guru | Selesai | Terpisah dari akun login & identitas GTK, periode efektif, SK, JP/minggu |
| 10 | Jadwal Pendidikan | Selesai | Pratinjau `TeachingSchedule` aktif + deteksi bentrok otomatis guru/rombel/ruang/jam |
| 11 | Ekstrakurikuler | Selesai | Pembina, jadwal, ruang, pemilihan anggota siswa, prestasi |
| 12 | Data Periodik | Selesai | Ringkasan sekolah & riwayat periodik siswa per semester (tidak menimpa semester sebelumnya) |
| 13 | Riwayat Pendidikan | Selesai | Wizard promosi/kenaikan kelas & kelulusan (pratinjau → validasi → konfirmasi → arsip) |
| 14 | Validasi Data | Selesai | 7 status validasi + penafian eksplisit validasi internal ≠ validasi resmi server pusat |
| 15 | Import dan Export | Selesai | Template XLSX/CSV, unggah & pratinjau, pemetaan kolom, deteksi duplikat/galat, ekspor termaskir, riwayat job |
| 16 | Referensi Pendidikan | Selesai | 14 kelompok referensi dinamis dengan sumber, versi, status `Legacy` |
| 17 | Riwayat Perubahan | Selesai | Audit log tidak dapat diubah, pencarian & filter aksi/modul |
| + | Kompatibilitas Dapodik | Selesai | Matriks pemetaan field & pipeline kesiapan 7 tahap tanpa sync palsu |
