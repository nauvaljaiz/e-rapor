import React, { useMemo, useRef, useState } from 'react';
import { AlertTriangle, CheckCircle2, Download, FileSpreadsheet, Upload } from 'lucide-react';
import { XLSX } from '../../../utils/xlsxLibrary';
import type { SchoolProfile, Student } from '../../../types/rapor';
import type {
  DapodikImportExportJobItem,
  DapodikState,
} from '../../../types/dapodik';
import {
  computeUnifiedEkskulRombels,
  computeUnifiedRegulerRombels,
} from '../../../utils/dapodikSync';
import { maskNik, parseImportRowsPreview } from '../../../utils/dapodikValidation';
import { exportDapodikCsv } from '../../../utils/dapodikEngine';
import {
  downloadPeriodikTemplateXlsx,
  downloadPeriodikXlsx,
  parsePeriodikWorkbookBuffer,
  type ParsedPeriodikImportResult,
  type ParsedPeriodikImportRow,
} from '../../../utils/periodikXlsx';
import { SlidingTabIndicator } from '../../../shared/components/MotionPrimitives';
import { DAPODIK_INPUT_CLS } from '../../../shared/components/FormField';
import {
  DAPODIK_BTN_PRIMARY,
  DAPODIK_BTN_SECONDARY,
  DapodikPageHeader,
  DapodikStatusBadge,
} from '../../../shared/components/PageHeader';

type EntityKey = 'Periodik' | 'GTK' | 'Sarpras' | 'Rombel' | 'Jadwal' | 'Siswa';

const ENTITY_SCHEMAS: Record<
  EntityKey,
  { label: string; fields: string[]; required: string[]; unique: string | null }
> = {
  Periodik: {
    label: 'Data Periodik Siswa (TB & BB)',
    fields: [
      'nis',
      'nama',
      'rombel',
      'tahun_ajaran',
      'semester',
      'tinggi_cm',
      'berat_kg',
      'lingkar_kepala_cm',
      'jarak_rumah_km',
      'waktu_tempuh_menit',
      'jumlah_saudara',
      'catatan',
    ],
    required: ['nis', 'nama'],
    unique: null,
  },
  Siswa: {
    label: 'Peserta Didik (Ekspor & Pratinjau)',
    fields: ['nis', 'nama', 'jk', 'rombel', 'nik'],
    required: ['nis', 'nama'],
    unique: 'nis',
  },
  GTK: {
    label: 'Guru & Tenaga Kependidikan',
    fields: ['nama', 'nik', 'nuptk', 'nip', 'jk', 'kategori', 'status_kepegawaian', 'jenis_ptk', 'email'],
    required: ['nama', 'nik'],
    unique: 'nik',
  },
  Sarpras: {
    label: 'Ruangan Prasarana',
    fields: ['kode', 'nama', 'jenis', 'bangunan', 'lantai', 'luas', 'kapasitas', 'kondisi'],
    required: ['nama', 'jenis'],
    unique: null,
  },
  Rombel: {
    label: 'Rombongan Belajar',
    fields: ['nama', 'tingkat', 'kurikulum', 'wali_kelas', 'ruang', 'kapasitas'],
    required: ['nama', 'tingkat'],
    unique: 'nama',
  },
  Jadwal: {
    label: 'Jadwal Pendidikan',
    fields: ['hari', 'jam', 'rombel', 'mapel', 'guru', 'ruang'],
    required: ['hari', 'jam', 'rombel', 'mapel'],
    unique: null,
  },
};

interface DapodikImportExportPageProps {
  initialTab?: 'import' | 'export' | 'history';
  state: DapodikState;
  school?: SchoolProfile;
  students: Student[];
  onImportRows: (entity: Exclude<EntityKey, 'Periodik'>, validRows: Array<Record<string, string>>, fileName: string, totalRows: number, failedRows: number) => void;
  onImportPeriodikRows?: (
    validRows: ParsedPeriodikImportRow[],
    fileName: string,
    totalRows: number,
    failedRows: number,
  ) => void;
  onLogExportJob: (job: Omit<DapodikImportExportJobItem, 'id' | 'waktu' | 'aktor'>) => void;
  onNotify: (msg: string) => void;
}

export const DapodikImportExportPage: React.FC<DapodikImportExportPageProps> = ({
  initialTab = 'import',
  state,
  school,
  students,
  onImportRows,
  onImportPeriodikRows,
  onLogExportJob,
  onNotify,
}) => {
  const [tab, setTab] = useState<'import' | 'export' | 'history'>(initialTab);
  const [entity, setEntity] = useState<EntityKey>('Periodik');
  const [fileName, setFileName] = useState('');
  const [rawRows, setRawRows] = useState<Array<Record<string, unknown>>>([]);
  const [headers, setHeaders] = useState<string[]>([]);
  const [mapping, setMapping] = useState<Record<string, string>>({});
  const [periodikPreview, setPeriodikPreview] = useState<ParsedPeriodikImportResult | null>(null);
  const [exportFilter, setExportFilter] = useState('');
  const fileRef = useRef<HTMLInputElement | null>(null);

  const schema = ENTITY_SCHEMAS[entity];

  const unifiedRombels = useMemo(() => {
    if (!school) return state.rombel;
    const reg = computeUnifiedRegulerRombels({
      rombel: state.rombel,
      students,
      school,
      kurikulum: state.sekolah.kurikulum,
    });
    const eks = computeUnifiedEkskulRombels({
      rombel: state.rombel,
      ekskulMaster: state.ekskulMaster,
      students,
      school,
      kurikulum: state.sekolah.kurikulum,
    });
    const others = state.rombel.filter((r) => r.jenis !== 'Reguler' && r.jenis !== 'Ekskul');
    return [...reg, ...eks, ...others];
  }, [school, state.rombel, state.ekskulMaster, state.sekolah.kurikulum, students]);

  const existingUniqueValues = useMemo(() => {
    const s = new Set<string>();
    if (entity === 'Siswa') students.forEach((it) => s.add(it.nis.toLowerCase()));
    if (entity === 'GTK') state.ptk.forEach((it) => it.nik && s.add(it.nik.toLowerCase()));
    if (entity === 'Rombel') unifiedRombels.forEach((it) => s.add(it.nama.toLowerCase()));
    return s;
  }, [entity, students, state.ptk, unifiedRombels]);

  const previewRows = useMemo(() => {
    if (rawRows.length === 0) return [];
    return parseImportRowsPreview(rawRows, mapping, schema.required, schema.unique, existingUniqueValues);
  }, [rawRows, mapping, schema, existingUniqueValues]);

  const validRows = previewRows.filter((r) => r.errors.length === 0);
  const errorRows = previewRows.filter((r) => r.errors.length > 0);

  const handleDownloadTemplate = (format: 'xlsx' | 'csv') => {
    if (entity === 'Periodik' && format === 'xlsx' && school) {
      const targetFile = downloadPeriodikTemplateXlsx({
        students,
        pdExtended: state.pdExtended,
        school,
      });
      onNotify(`Template ${targetFile} (terisi daftar siswa aktif) berhasil diunduh.`);
      return;
    }
    const targetFile = `Template_${entity}_DataPokok.${format}`;
    if (format === 'csv') {
      exportDapodikCsv(targetFile, schema.fields, []);
    } else {
      const ws = XLSX.utils.aoa_to_sheet([schema.fields]);
      const wb = XLSX.utils.book_new();
      XLSX.utils.book_append_sheet(wb, ws, entity);
      XLSX.writeFile(wb, targetFile);
    }
    onNotify(`Template ${targetFile} berhasil diunduh.`);
  };

  const handleFileChange = async (file: File | undefined) => {
    if (!file) return;
    try {
      const buf = await file.arrayBuffer();
      if (entity === 'Periodik') {
        const parsed = parsePeriodikWorkbookBuffer({
          buffer: buf,
          students,
          defaultAcademicYear: school?.academicYear || '2025/2026',
          defaultSemester: school?.semester === '2' ? '2' : '1',
        });
        setFileName(file.name);
        setPeriodikPreview(parsed);
        setRawRows([]);
        setHeaders([]);
        setMapping({});
        if (parsed.rows.length === 0) {
          onNotify('Tidak ditemukan data TB/BB yang terisi pada file ini.');
        }
        return;
      }
      const wb = XLSX.read(buf, { type: 'array' });
      const firstSheet = wb.SheetNames[0];
      if (!firstSheet) return;
      const rows = XLSX.utils.sheet_to_json<Record<string, unknown>>(wb.Sheets[firstSheet], {
        defval: '',
      });
      const cols = rows.length > 0 ? Object.keys(rows[0]) : [];
      const autoMap: Record<string, string> = {};
      for (const target of schema.fields) {
        const hit = cols.find((c) => c.trim().toLowerCase() === target.toLowerCase());
        if (hit) autoMap[target] = hit;
      }
      setFileName(file.name);
      setPeriodikPreview(null);
      setHeaders(cols);
      setRawRows(rows.slice(0, 500));
      setMapping(autoMap);
    } catch {
      onNotify('Gagal membaca file. Pastikan format .xlsx atau .csv valid.');
    }
  };

  const buildExportRows = (): { headers: string[]; data: Array<Array<string | number>> } => {
    const q = exportFilter.trim().toLowerCase();
    if (entity === 'Periodik') {
      const activeYear = school?.academicYear || '2025/2026';
      const activeSem = school?.semester || '1';
      const data: Array<Array<string | number>> = [];
      for (const s of students) {
        if (q && !s.name.toLowerCase().includes(q) && !s.rombel.toLowerCase().includes(q) && !s.nis.toLowerCase().includes(q)) {
          continue;
        }
        const hist = state.pdExtended[s.id]?.periodikHistory || [];
        if (hist.length === 0) {
          data.push([s.nis, s.name, s.gender, s.rombel, activeYear, activeSem, '', '', '', '', '', '', '']);
        } else {
          for (const h of hist) {
            data.push([
              s.nis,
              s.name,
              s.gender,
              s.rombel,
              h.tahun_ajaran,
              h.semester,
              h.tinggi_cm || '',
              h.berat_kg || '',
              h.lingkar_kepala_cm || '',
              h.jarak_rumah_km || '',
              h.waktu_tempuh_menit || '',
              h.jumlah_saudara ?? '',
              h.catatan || '',
            ]);
          }
        }
      }
      return {
        headers: [
          'NIS',
          'Nama Siswa',
          'JK',
          'Rombel',
          'Tahun Ajaran',
          'Semester',
          'Tinggi Badan (cm)',
          'Berat Badan (kg)',
          'Lingkar Kepala (cm)',
          'Jarak Rumah (km)',
          'Waktu Tempuh (mnt)',
          'Jumlah Saudara',
          'Catatan',
        ],
        data,
      };
    }
    if (entity === 'Siswa') {
      const list = students.filter((s) => !q || s.name.toLowerCase().includes(q) || s.rombel.toLowerCase().includes(q));
      return {
        headers: ['NIS', 'Nama', 'JK', 'Rombel', 'NIK (Disamarkan)'],
        data: list.map((s) => [s.nis, s.name, s.gender, s.rombel, maskNik(s.nik)]),
      };
    }
    if (entity === 'GTK') {
      const list = state.ptk.filter((p) => !q || p.nama.toLowerCase().includes(q) || p.kategori.toLowerCase().includes(q));
      return {
        headers: ['Nama', 'NIK (Disamarkan)', 'NUPTK', 'NIP', 'JK', 'Kategori', 'Status', 'Jenis GTK'],
        data: list.map((p) => [p.nama, maskNik(p.nik), p.nuptk, p.nip, p.jk, p.kategori, p.status_kepegawaian, p.jenis_ptk]),
      };
    }
    if (entity === 'Sarpras') {
      const list = state.ruang.filter((r) => !q || r.nama.toLowerCase().includes(q) || r.bangunan.toLowerCase().includes(q));
      return {
        headers: ['Kode', 'Nama Ruang', 'Jenis', 'Bangunan', 'Lantai', 'Luas', 'Kapasitas', 'Kondisi'],
        data: list.map((r) => [r.kode || '-', r.nama, r.jenis, r.bangunan, r.lantai, r.luas, r.kapasitas, r.kondisi]),
      };
    }
    if (entity === 'Rombel') {
      const list = unifiedRombels.filter((r) => !q || r.nama.toLowerCase().includes(q) || r.jenis.toLowerCase().includes(q));
      return {
        headers: ['Nama', 'Jenis', 'Tingkat', 'Kurikulum', 'Wali Kelas', 'Ruang', 'Anggota', 'Kapasitas'],
        data: list.map((r) => [r.nama, r.jenis, r.tingkat, r.kurikulum, r.wali_kelas, r.ruang, r.jumlah_anggota, r.kapasitas]),
      };
    }
    const list = state.jadwal.filter((j) => !q || j.rombel.toLowerCase().includes(q) || j.mapel.toLowerCase().includes(q));
    return {
      headers: ['Hari', 'Jam', 'Rombel', 'Mapel', 'Guru', 'Ruang'],
      data: list.map((j) => [j.hari, j.jam, j.rombel, j.mapel, j.guru, j.ruang]),
    };
  };

  const handleExport = (format: 'xlsx' | 'csv') => {
    if (entity === 'Periodik' && format === 'xlsx' && school) {
      const cleanFilter = exportFilter.trim().toUpperCase();
      const rombelMatch = students.some((s) => s.rombel.toUpperCase() === cleanFilter)
        ? cleanFilter
        : 'ALL';
      const meta = downloadPeriodikXlsx({
        students,
        pdExtended: state.pdExtended,
        school,
        rombelFilter: rombelMatch,
      });
      onLogExportJob({
        jenis: 'Export',
        entitas: 'Periodik TB & BB',
        format: 'XLSX',
        nama_file: meta.filename,
        total_baris: meta.activeStudentCount + meta.historyRowCount,
        berhasil: meta.activeStudentCount + meta.historyRowCount,
        gagal: 0,
        catatan: `${meta.activeStudentCount} siswa aktif & ${meta.historyRowCount} riwayat TB/BB`,
      });
      onNotify(
        `Berhasil mengekspor ${meta.activeStudentCount} siswa aktif & ${meta.historyRowCount} riwayat TB/BB ke ${meta.filename}.`,
      );
      return;
    }
    const { headers: expHeaders, data } = buildExportRows();
    const outName = `Export_${entity}_DataPokok.${format}`;
    if (format === 'csv') {
      exportDapodikCsv(outName, expHeaders, data);
    } else {
      const ws = XLSX.utils.aoa_to_sheet([expHeaders, ...data]);
      const wb = XLSX.utils.book_new();
      XLSX.utils.book_append_sheet(wb, ws, entity);
      XLSX.writeFile(wb, outName);
    }
    onLogExportJob({
      jenis: 'Export',
      entitas: entity,
      format: format.toUpperCase() as 'XLSX' | 'CSV',
      nama_file: outName,
      total_baris: data.length,
      berhasil: data.length,
      gagal: 0,
      catatan: exportFilter ? `Filter: ${exportFilter}` : 'Ekspor penuh (NIK disamarkan)',
    });
    onNotify(`Berhasil mengekspor ${data.length} baris ke ${outName}.`);
  };

  return (
    <div className="space-y-4">
      <DapodikPageHeader
        icon={FileSpreadsheet}
        title={tab === 'export' ? 'Export Data' : tab === 'history' ? 'Riwayat Import & Export' : 'Import Data'}
        description="Template XLSX/CSV, pemetaan kolom, deteksi duplikat dan galat sebelum impor, serta ekspor dengan penyamaran NIK."
        actions={
          <div className="flex items-center p-1 bg-slate-100/90 border border-slate-200/80 rounded-xl gap-0.5">
            {([
              ['import', 'Import'],
              ['export', 'Export'],
              ['history', `Riwayat (${state.importExportJobs.length})`],
            ] as const).map(([id, label]) => (
              <button
                key={id}
                type="button"
                onClick={() => setTab(id)}
                className={`relative px-3 py-1.5 rounded-lg text-xs font-medium whitespace-nowrap cursor-pointer transition-colors ${
                  tab === id ? 'text-slate-900 font-semibold' : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                {tab === id && <SlidingTabIndicator layoutId="dapodik-ie-tab" />}
                <span className="relative z-10">{label}</span>
              </button>
            ))}
          </div>
        }
      />

      {tab === 'import' && (
        <div className="bg-white rounded-xl border border-slate-200 p-4 sm:p-5 space-y-4">
          <div className="flex flex-wrap items-end justify-between gap-3">
            <div className="space-y-1.5 min-w-[240px]">
              <label htmlFor="dapodik-import-entity" className="block text-xs font-medium text-slate-700">
                Pilih Entitas Tujuan
              </label>
              <select
                id="dapodik-import-entity"
                value={entity}
                onChange={(e) => {
                  setEntity(e.target.value as EntityKey);
                  setRawRows([]);
                  setHeaders([]);
                  setMapping({});
                  setPeriodikPreview(null);
                }}
                className={DAPODIK_INPUT_CLS}
              >
                {(['Periodik', 'GTK', 'Sarpras', 'Rombel', 'Jadwal'] as EntityKey[]).map((k) => (
                  <option key={k} value={k}>
                    {ENTITY_SCHEMAS[k].label}
                  </option>
                ))}
              </select>
            </div>
            <div className="flex flex-wrap gap-2">
              <button
                type="button"
                onClick={() => handleDownloadTemplate('xlsx')}
                className={DAPODIK_BTN_SECONDARY}
              >
                <Download className="w-3.5 h-3.5" aria-hidden="true" /> Template XLSX
              </button>
              <button
                type="button"
                onClick={() => handleDownloadTemplate('csv')}
                className={DAPODIK_BTN_SECONDARY}
              >
                <Download className="w-3.5 h-3.5" aria-hidden="true" /> Template CSV
              </button>
              <button
                type="button"
                onClick={() => fileRef.current?.click()}
                className={DAPODIK_BTN_PRIMARY}
              >
                <Upload className="w-3.5 h-3.5" aria-hidden="true" /> Unggah XLSX / CSV
              </button>
              <input
                ref={fileRef}
                type="file"
                accept=".xlsx,.xls,.csv"
                className="hidden"
                onChange={(e) => {
                  void handleFileChange(e.target.files?.[0]);
                  e.target.value = '';
                }}
              />
            </div>
          </div>

          {entity === 'Periodik' && periodikPreview && periodikPreview.rows.length > 0 && (
            <div className="space-y-4 pt-3 border-t border-slate-200">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex flex-wrap items-center gap-2 text-xs">
                  <span className="font-semibold text-slate-700">
                    File: <span className="font-mono text-slate-900">{fileName}</span>
                  </span>
                  <DapodikStatusBadge tone="emerald">
                    <CheckCircle2 className="w-3.5 h-3.5 mr-1" aria-hidden="true" />{' '}
                    {periodikPreview.matchedCount} valid
                  </DapodikStatusBadge>
                  <DapodikStatusBadge tone="rose">
                    <AlertTriangle className="w-3.5 h-3.5 mr-1" aria-hidden="true" />{' '}
                    {periodikPreview.invalidCount} dilewati / galat
                  </DapodikStatusBadge>
                </div>
                <button
                  type="button"
                  disabled={periodikPreview.validRows.length === 0 || !onImportPeriodikRows}
                  onClick={() => {
                    if (!onImportPeriodikRows) return;
                    onImportPeriodikRows(
                      periodikPreview.validRows,
                      fileName,
                      periodikPreview.rows.length,
                      periodikPreview.invalidCount,
                    );
                    setPeriodikPreview(null);
                  }}
                  className="px-4 py-2 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold disabled:opacity-45 cursor-pointer"
                >
                  Konfirmasi Impor TB &amp; BB ({periodikPreview.validRows.length} baris)
                </button>
              </div>

              <div className="border border-slate-200 rounded-xl overflow-x-auto max-h-64">
                <table className="w-full text-xs text-left">
                  <thead className="bg-slate-50 text-slate-600 font-bold sticky top-0 border-b border-slate-200">
                    <tr>
                      <th className="py-2 px-3">Status</th>
                      <th className="py-2 px-3">NIS</th>
                      <th className="py-2 px-3">Nama Siswa</th>
                      <th className="py-2 px-3 text-center">Rombel</th>
                      <th className="py-2 px-3">Periode</th>
                      <th className="py-2 px-3 text-center">TB (cm)</th>
                      <th className="py-2 px-3 text-center">BB (kg)</th>
                      <th className="py-2 px-3">Catatan Validasi</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {periodikPreview.rows.slice(0, 60).map((r, i) => (
                      <tr key={`${r.sheetName}-${r.rowIndex}-${i}`} className={r.errors.length > 0 ? 'bg-rose-50/50' : ''}>
                        <td className="py-1.5 px-3">
                          {r.errors.length === 0 ? (
                            <span className="px-2 py-0.5 rounded bg-emerald-100 text-emerald-700 text-[10px] font-bold">OK</span>
                          ) : (
                            <span className="px-2 py-0.5 rounded bg-rose-100 text-rose-700 text-[10px] font-bold">Galat</span>
                          )}
                        </td>
                        <td className="py-1.5 px-3 font-mono text-slate-500">{r.rawNis || '-'}</td>
                        <td className="py-1.5 px-3 font-medium text-slate-900">{r.matchedStudentName}</td>
                        <td className="py-1.5 px-3 text-center">{r.matchedRombel}</td>
                        <td className="py-1.5 px-3 whitespace-nowrap">{r.tahun_ajaran} · Sem {r.semester}</td>
                        <td className="py-1.5 px-3 text-center tabular-nums font-semibold">{r.tinggi_cm ?? '—'}</td>
                        <td className="py-1.5 px-3 text-center tabular-nums font-semibold">{r.berat_kg ?? '—'}</td>
                        <td className="py-1.5 px-3 text-[11px] text-rose-700">{r.errors.join('; ') || '-'}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          )}

          {entity !== 'Periodik' && rawRows.length > 0 && (
            <div className="space-y-4 pt-3 border-t border-slate-200">
              <div className="text-xs font-semibold text-slate-700">
                File: <span className="font-mono text-slate-900">{fileName}</span> ({rawRows.length} baris terbaca — maks. 500 per impor)
              </div>

              <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-2.5">
                {schema.fields.map((f) => (
                  <label key={f} className="text-[11px] font-semibold text-slate-600 space-y-1">
                    <span>
                      {f} {schema.required.includes(f) && <span className="text-rose-500">*</span>}
                    </span>
                    <select
                      className="w-full px-2 py-1.5 rounded border border-slate-300 bg-white text-xs font-normal"
                      value={mapping[f] || ''}
                      onChange={(e) => setMapping({ ...mapping, [f]: e.target.value })}
                    >
                      <option value="">-- Abaikan --</option>
                      {headers.map((h) => (
                        <option key={h} value={h}>{h}</option>
                      ))}
                    </select>
                  </label>
                ))}
              </div>

              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex items-center gap-2 text-xs">
                  <DapodikStatusBadge tone="emerald">
                    <CheckCircle2 className="w-3.5 h-3.5 mr-1" aria-hidden="true" /> {validRows.length} valid
                  </DapodikStatusBadge>
                  <DapodikStatusBadge tone="rose">
                    <AlertTriangle className="w-3.5 h-3.5 mr-1" aria-hidden="true" /> {errorRows.length} ditolak / duplikat
                  </DapodikStatusBadge>
                </div>
                <button
                  type="button"
                  disabled={validRows.length === 0}
                  onClick={() => {
                    onImportRows(
                      entity,
                      validRows.map((r) => r.mapped),
                      fileName,
                      previewRows.length,
                      errorRows.length,
                    );
                    setRawRows([]);
                    setHeaders([]);
                    setMapping({});
                  }}
                  className="px-4 py-2 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold disabled:opacity-45 cursor-pointer"
                >
                  Konfirmasi Impor ({validRows.length} baris valid)
                </button>
              </div>

              <div className="border border-slate-200 rounded-xl overflow-x-auto max-h-64">
                <table className="w-full text-xs text-left">
                  <thead className="bg-slate-50 text-slate-600 font-bold sticky top-0 border-b border-slate-200">
                    <tr>
                      <th className="py-2 px-3">Baris</th>
                      <th className="py-2 px-3">Status</th>
                      {schema.fields.slice(0, 4).map((f) => (
                        <th key={f} className="py-2 px-3">{f}</th>
                      ))}
                      <th className="py-2 px-3">Catatan Validasi</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {previewRows.slice(0, 40).map((r) => (
                      <tr key={r.rowIndex} className={r.errors.length > 0 ? 'bg-rose-50/50' : ''}>
                        <td className="py-1.5 px-3 tabular-nums text-slate-500">{r.rowIndex}</td>
                        <td className="py-1.5 px-3">
                          {r.errors.length === 0 ? (
                            <span className="px-2 py-0.5 rounded bg-emerald-100 text-emerald-700 text-[10px] font-bold">OK</span>
                          ) : (
                            <span className="px-2 py-0.5 rounded bg-rose-100 text-rose-700 text-[10px] font-bold">Galat</span>
                          )}
                        </td>
                        {schema.fields.slice(0, 4).map((f) => (
                          <td key={f} className="py-1.5 px-3 truncate max-w-[140px]">
                            {f === 'nik' ? maskNik(r.mapped[f]) : r.mapped[f] || '-'}
                          </td>
                        ))}
                        <td className="py-1.5 px-3 text-[11px] text-rose-700">
                          {r.errors.join('; ') || '-'}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          )}
        </div>
      )}

      {tab === 'export' && (
        <div className="bg-white rounded-xl border border-slate-200 p-4 sm:p-5 space-y-4">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
            <label className="block space-y-1.5 text-xs font-medium text-slate-700">
              <span>Pilih Data yang Akan Diekspor</span>
              <select
                value={entity}
                onChange={(e) => setEntity(e.target.value as EntityKey)}
                className={DAPODIK_INPUT_CLS}
              >
                {(Object.keys(ENTITY_SCHEMAS) as EntityKey[]).map((k) => (
                  <option key={k} value={k}>
                    {ENTITY_SCHEMAS[k].label}
                  </option>
                ))}
              </select>
            </label>
            <label className="block space-y-1.5 text-xs font-medium text-slate-700">
              <span>Filter Kata Kunci (opsional)</span>
              <input
                value={exportFilter}
                onChange={(e) => setExportFilter(e.target.value)}
                placeholder="Misal: nama rombel / kategori / mapel"
                className={DAPODIK_INPUT_CLS}
              />
            </label>
          </div>
          <div className="p-3.5 rounded-xl bg-sky-50 border border-sky-200 text-xs text-sky-900">
            Demi privasi data pribadi, kolom <strong>NIK otomatis disamarkan</strong> pada hasil ekspor CSV maupun Excel.
          </div>
          <div className="flex flex-wrap gap-2">
            <button
              type="button"
              onClick={() => handleExport('xlsx')}
              className={DAPODIK_BTN_PRIMARY}
            >
              <Download className="w-3.5 h-3.5" aria-hidden="true" /> Ekspor XLSX
            </button>
            <button
              type="button"
              onClick={() => handleExport('csv')}
              className={DAPODIK_BTN_SECONDARY}
            >
              <Download className="w-3.5 h-3.5" aria-hidden="true" /> Ekspor CSV
            </button>
          </div>
        </div>
      )}

      {tab === 'history' && (
        <div className="bg-white rounded-xl border border-slate-200 overflow-x-auto">
          <table className="w-full text-xs sm:text-[13px] text-left">
            <thead className="bg-slate-50 text-xs font-semibold text-slate-600 border-b border-slate-200">
              <tr>
                <th className="py-2.5 px-3">Waktu</th>
                <th className="py-2.5 px-3">Jenis</th>
                <th className="py-2.5 px-3">Entitas</th>
                <th className="py-2.5 px-3">Format</th>
                <th className="py-2.5 px-3">File</th>
                <th className="py-2.5 px-3 text-center">Berhasil / Gagal</th>
                <th className="py-2.5 px-3">Aktor</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {state.importExportJobs.length === 0 ? (
                <tr>
                  <td colSpan={7} className="py-8 text-center text-slate-400">
                    Belum ada riwayat impor atau ekspor.
                  </td>
                </tr>
              ) : (
                state.importExportJobs.map((job) => (
                  <tr key={job.id}>
                    <td className="py-2 px-3 font-mono text-[11px]">{job.waktu}</td>
                    <td className="py-2 px-3 font-semibold">{job.jenis}</td>
                    <td className="py-2 px-3">{job.entitas}</td>
                    <td className="py-2 px-3 font-mono text-[11px]">{job.format}</td>
                    <td className="py-2 px-3">{job.nama_file}</td>
                    <td className="py-2 px-3 text-center tabular-nums">
                      <span className="text-emerald-700 font-bold">{job.berhasil}</span> /{' '}
                      <span className="text-rose-600 font-bold">{job.gagal}</span>
                    </td>
                    <td className="py-2 px-3 text-slate-500">{job.aktor}</td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
};
