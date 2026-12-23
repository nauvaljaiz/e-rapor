# Skema Referensi Pendidikan Dinamis

Portal rujukan: `https://dapo.kemendikdasmen.go.id/` · Versi acuan: **v2027.b** (Semester Ganjil TA 2026/2027).

## Struktur Item Referensi (`DapodikReferensiItem`)
- `id`: Pengenal unik internal
- `group`: Kelompok referensi (14 kelompok default)
- `kode`: Kode referensi (tidak diubah/dihapus jika sudah dipakai; kode lama ditandai `Legacy`)
- `label`: Label tampilan Bahasa Indonesia
- `sumber`: Asal dokumen/portal resmi atau referensi internal sekolah
- `versi`: Versi skema referensi (contoh: `v2027.b`)
- `berlaku_mulai`: Tanggal efektif (`YYYY-MM-DD`)
- `status`: `Aktif` | `Legacy` | `Non-Aktif`
- `is_pusat`: Boolean penanda apakah berasal dari referensi pusat Kemendikdasmen

## Daftar 14 Kelompok Referensi
1. Agama
2. Status Hidup Ortu (Masih Hidup, Meninggal Dunia, Tidak Diketahui)
3. Pendidikan
4. Pekerjaan
5. Penghasilan
6. Transportasi
7. Tempat Tinggal
8. Jenis Pendaftaran
9. Alasan Keluar
10. Status Kepegawaian
11. Jenis PTK
12. Jenis Ruang SD
13. Kebutuhan Khusus
14. Kelompok Mapel

## Kebijakan Pelestarian Kode Lama
- Jangan menghapus kode referensi yang sudah dirujuk data historis.
- Ubah `status` menjadi `Legacy` sehingga fungsi `resolveReferenceLabel()` tetap menampilkan label lama dengan penanda `(Legacy)`.
