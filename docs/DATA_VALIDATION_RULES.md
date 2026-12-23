# Aturan Validasi Data Internal

> **Penafian Penting:** Validasi di aplikasi ini adalah **validasi internal sekolah** berbasis aturan publik Kemendikdasmen Dapodik v2027. Hasil validasi internal **tidak menggantikan validasi resmi server pusat Kemendikdasmen**.

## 7 Status Validasi
1. `invalid` — **Invalid**: Pelanggaran aturan wajib / format / duplikasi / relasi rusak yang harus diperbaiki.
2. `warning` — **Warning**: Peringatan administratif (contoh: NIP kosong untuk ASN, kapasitas rombel terlampaui).
3. `valid` — **Valid**: Pemeriksaan lolos tanpa masalah.
4. `incomplete` — **Belum lengkap**: Data opsional/kondisional penting belum terisi.
5. `pending_verification` — **Menunggu verifikasi**: Memerlukan verifikasi pihak eksternal/dinas/pusat.
6. `not_applicable` — **Tidak berlaku**: Aturan jenjang non-SD (mis. Keaksaraan PKBM, PJJ SMA, Kebekerjaan LN SMK).
7. `unchecked` — **Belum diperiksa**: Belum dijalankan pemeriksaan terhadap entitas terkait.

## Aturan Utama yang Diimplementasikan
- **Sekolah**: NPSN wajib 8 digit angka; kelengkapan email, koordinat, dan akses internet.
- **Peserta Didik**: NIK wajib 16 digit; deteksi duplikasi NIK/NISN; kelengkapan `status_hidup_ayah` & `status_hidup_ibu` (v2027).
- **GTK**: NIK wajib 16 digit; deteksi duplikasi NIK/NUPTK; peringatan NIP/TMT kosong bagi ASN (PNS/PPPK).
- **Sarpras**: Deteksi bangunan `Rusak Berat` (Invalid); deteksi relasi yatim (*orphan*) `Tanah → Bangunan → Ruangan → Sarana/Buku`.
- **Rombel**: Kapasitas rombel terlampaui; rombel tanpa wali kelas; penanda `Tidak berlaku` untuk jenis non-SD.
- **Pembelajaran & Kurikulum**: Validasi pembelajaran tanpa guru pengampu atau JP tidak valid.
- **Jadwal**: Deteksi bentrok waktu otomatis pada guru, rombel, dan ruang di hari/semester yang sama.
