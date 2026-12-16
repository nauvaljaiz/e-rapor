import type { GradingConfig, SubjectInfo } from '../types/rapor';
import { getKktpLabelForTp, resolveSubjectKkm } from './grading';

export interface GradebookTooltipContent {
  title: string;
  description: string;
  meta?: string;
}

export type StaticGradebookColumnId =
  | 'no'
  | 'nis'
  | 'nama'
  | 'jk'
  | 'band-kehadiran'
  | 'band-sikap'
  | 'band-formatif'
  | 'band-sumatif'
  | 'band-akhir'
  | 'sakit'
  | 'ijin'
  | 'alfa'
  | 'hadir'
  | 'nilai-hadir'
  | 'keaktifan'
  | 'sikap'
  | 'rata-f'
  | 'rata-s'
  | 'sas'
  | 'akhir'
  | 'pred'
  | 'rapor';

export function getStaticColumnTooltip(
  colId: StaticGradebookColumnId,
  config: GradingConfig,
  subject?: Pick<SubjectInfo, 'kkm' | 'tpCount' | 'slmCount'> | null,
): GradebookTooltipContent {
  const effectiveKkm = resolveSubjectKkm(subject, config.kkm);

  switch (colId) {
    case 'no':
      return {
        title: 'Nomor Urut',
        description: 'Urutan murid di rombel berdasarkan abjad nama.',
      };
    case 'nis':
      return {
        title: 'Nomor Induk Siswa (NIS)',
        description: 'Identitas resmi murid pada data sekolah.',
      };
    case 'nama':
      return {
        title: 'Nama Lengkap Murid',
        description: 'Kolom tetap (sticky) agar nama tetap terlihat saat menggeser tabel ke kanan.',
      };
    case 'jk':
      return {
        title: 'Jenis Kelamin',
        description: 'L = Laki-laki, P = Perempuan.',
      };
    case 'band-kehadiran':
      return {
        title: 'Kelompok Kehadiran',
        description: 'Catat hari Sakit, Ijin, dan Alfa untuk menghitung hadir dan nilai kehadiran otomatis.',
        meta: `Hari efektif ${config.hariEfektif} hari · Bobot ${config.bobotKehadiran}%`,
      };
    case 'band-sikap':
      return {
        title: 'Kelompok Sikap & Keaktifan',
        description: 'Penilaian keaktifan belajar dan sikap perilaku murid selama pembelajaran.',
        meta: `Skala 0–100 · Total bobot ${config.bobotKeaktifan + config.bobotSikap}%`,
      };
    case 'band-formatif':
      return {
        title: 'Asesmen Formatif',
        description: 'Nilai capaian per Tujuan Pembelajaran (TP) beserta rincian KKTP.',
        meta: `${subject?.tpCount ?? 4} TP · Bobot rapor ${config.bobotFormatif}%`,
      };
    case 'band-sumatif':
      return {
        title: 'Asesmen Sumatif (SLM)',
        description: 'Penilaian Sumatif Lingkup Materi. Terpisah dari Sumatif Akhir Semester (SAS).',
        meta: `${subject?.slmCount ?? 2} SLM · Bobot rapor ${config.bobotSumatif}%`,
      };
    case 'band-akhir':
      return {
        title: 'Nilai Akhir Rapor',
        description: 'Rekap nilai akhir tertimbang dari seluruh komponen yang sudah diisi.',
        meta: `KKM ${effectiveKkm} · Predikat A–D`,
      };
    case 'sakit':
      return {
        title: 'Sakit (S)',
        description: 'Isi jumlah hari murid tidak hadir karena sakit.',
        meta: `Input 0–${config.hariEfektif} hari · Potongan −${config.potonganSakit} poin/hari`,
      };
    case 'ijin':
      return {
        title: 'Ijin (I)',
        description: 'Isi jumlah hari murid tidak hadir dengan keterangan izin.',
        meta: `Input 0–${config.hariEfektif} hari · Potongan −${config.potonganIjin} poin/hari`,
      };
    case 'alfa':
      return {
        title: 'Alfa (A)',
        description: 'Isi jumlah hari murid tidak hadir tanpa keterangan.',
        meta: `Input 0–${config.hariEfektif} hari · Potongan −${config.potonganAlfa} poin/hari`,
      };
    case 'hadir':
      return {
        title: 'Total Hari Hadir',
        description: 'Dihitung otomatis dari hari efektif dikurangi (S + I + A).',
        meta: `Hitung otomatis · Maks ${config.hariEfektif} hari`,
      };
    case 'nilai-hadir':
      return {
        title: 'Nilai Kehadiran',
        description: '100 dikurangi total potongan Sakit, Ijin, dan Alfa.',
        meta: `Hitung otomatis · Bobot ${config.bobotKehadiran}%`,
      };
    case 'keaktifan':
      return {
        title: 'Keaktifan & Partisipasi',
        description: 'Isi nilai partisipasi murid di kelas dengan bilangan bulat 0–100.',
        meta: `Input 0–100 · Bobot ${config.bobotKeaktifan}%`,
      };
    case 'sikap':
      return {
        title: 'Sikap & Perilaku',
        description: 'Isi nilai sikap dan perilaku murid dengan bilangan bulat 0–100.',
        meta: `Input 0–100 · Bobot ${config.bobotSikap}%`,
      };
    case 'rata-f':
      return {
        title: 'Rata-rata Formatif (Rata-F)',
        description: 'Rata-rata seluruh Tujuan Pembelajaran (TP) yang sudah memiliki nilai.',
        meta: `Hitung otomatis · Bobot ${config.bobotFormatif}%`,
      };
    case 'rata-s':
      return {
        title: 'Rata-rata Sumatif (Rata-S)',
        description: 'Rata-rata nilai SLM yang terisi (tidak termasuk SAS).',
        meta: `Hitung otomatis · Bobot ${config.bobotSumatif}%`,
      };
    case 'sas':
      return {
        title: 'Sumatif Akhir Semester (SAS)',
        description: 'Nilai ujian akhir semester, dihitung terpisah dari Rata-rata Sumatif.',
        meta: `Input 0–100 · Bobot ${config.bobotSas}%`,
      };
    case 'akhir':
      return {
        title: 'Nilai Akhir Rapor',
        description: 'Rata-rata tertimbang seluruh komponen penilaian yang sudah terisi.',
        meta: `Hitung otomatis · KKM ${effectiveKkm}`,
      };
    case 'pred':
      return {
        title: 'Predikat Capaian',
        description: 'A (90–100) · B (80–89) · C (70–79) · D (<70) berdasarkan Nilai Akhir.',
        meta: 'Hitung otomatis',
      };
    case 'rapor':
      return {
        title: 'Pratinjau Rapor Murid',
        description: 'Klik tombol PDF pada baris murid untuk melihat atau mencetak rapornya.',
      };
  }
}

export function getTpHeaderTooltip(
  subject: Pick<SubjectInfo, 'tpLabels'> | null | undefined,
  tpIndex: number,
  kktpCount: number,
  config: GradingConfig,
): GradebookTooltipContent {
  const customLabel = subject?.tpLabels?.[tpIndex]?.trim();
  return {
    title: `Tujuan Pembelajaran ${tpIndex + 1} (TP ${tpIndex + 1})`,
    description: customLabel || `Penilaian formatif untuk Tujuan Pembelajaran ke-${tpIndex + 1}.`,
    meta: `${kktpCount} KKTP · Bobot Formatif ${config.bobotFormatif}%`,
  };
}

export function getKktpCellHeaderTooltip(
  subject: Pick<SubjectInfo, 'tpLabels' | 'tpKktpLabels'> | null | undefined,
  tpIndex: number,
  kktpIndex: number,
  kktpCount: number,
): GradebookTooltipContent {
  const kktpLabel = getKktpLabelForTp(subject, tpIndex, kktpIndex);
  const tpLabel = subject?.tpLabels?.[tpIndex]?.trim();

  const description = kktpLabel
    ? kktpLabel
    : tpLabel
      ? `Indikator KKTP ${kktpIndex + 1} pada ${tpLabel}.`
      : `Isi nilai indikator KKTP ${kktpIndex + 1} untuk TP ${tpIndex + 1} (bilangan bulat 0–100).`;

  return {
    title: `TP ${tpIndex + 1} · KKTP ${kktpIndex + 1} (K${kktpIndex + 1})`,
    description,
    meta:
      kktpCount > 1
        ? `Input 0–100 · Masuk rata-rata TP${tpIndex + 1}`
        : `Input 0–100 · Menjadi nilai TP ${tpIndex + 1}`,
  };
}

export function getTpAverageHeaderTooltip(
  tpIndex: number,
  kktpCount: number,
): GradebookTooltipContent {
  return {
    title: `Rata-rata TP ${tpIndex + 1}`,
    description: `Rata-rata otomatis dari ${kktpCount} nilai KKTP pada TP ${tpIndex + 1} yang terisi.`,
    meta: 'Hitung otomatis · Masuk Rata-F',
  };
}

export function getSlmHeaderTooltip(
  slmIndex: number,
  config: GradingConfig,
): GradebookTooltipContent {
  return {
    title: `Sumatif Lingkup Materi ${slmIndex + 1} (SLM ${slmIndex + 1})`,
    description: `Isi nilai sumatif lingkup materi ke-${slmIndex + 1} (bilangan bulat 0–100).`,
    meta: `Input 0–100 · Bobot Sumatif ${config.bobotSumatif}%`,
  };
}
