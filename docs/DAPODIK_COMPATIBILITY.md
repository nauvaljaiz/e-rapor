# Kompatibilitas Dapodik & Kesiapan Integrasi

## Kejujuran Integrasi
Aplikasi ini **tidak** memiliki akses tulis resmi ke server pusat Kemendikdasmen (`dapo.kemendikdasmen.go.id`) dan **tidak pernah** menampilkan simulasi sinkronisasi palsu atau menyimpan kata sandi akun operator Dapodik.

## Alur Kesiapan (7 Tahap)
1. **Belum lengkap** — masih ada data wajib atau kondisional kosong.
2. **Siap diperiksa** — data inti tersedia untuk validasi internal.
3. **Lolos validasi internal** — tidak ada temuan `Invalid` lokal.
4. **Menunggu verifikasi eksternal** — atribut tertentu menunggu verifikasi Dinas/Pusat (mis. NPSN/NISN/NUPTK).
5. **Siap diekspor** — paket JSON kesiapan dan XLSX/CSV siap diunduh.
6. **Berhasil / Gagal diekspor** — status hasil unduhan paket dari aplikasi.
7. **Menunggu proses resmi** — penginputan dan pengiriman akhir dilakukan melalui aplikasi Dapodik resmi Kemendikdasmen.

## Status Pemetaan Kompatibilitas
- `Mapped`: Pemetaan field tersedia lengkap.
- `Partially mapped`: Sebagian atribut terpetakan; perlu peninjauan operator saat memasukkan ke Dapodik resmi.
- `Not mapped`: Belum terpetakan otomatis.
- `Not applicable`: Tidak berlaku untuk jenjang SD.
- `Needs verification`: Bergantung pada verifikasi/referensi resmi pemerintah.
