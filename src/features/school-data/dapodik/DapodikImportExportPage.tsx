import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertTriangle,
  CheckCircle2,
  Download,
  FileSpreadsheet,
  Filter,
  Layers,
  Sparkles,
  Upload,
} from 'lucide-react';
import { XLSX } from '../../../utils/xlsxLibrary';
import type { GradeLevel, RombelId, SchoolProfile, Student } from '../../../types/rapor';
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
import { compareRombelIds, getEffectiveSchoolRombels } from '../../../utils/grading';
import {
  downloadPeriodikXlsx,
  parsePeriodikWorkbookBuffer,
  type ParsedPeriodikImportResult,
  type ParsedPeriodikImportRow,
} from '../../../utils/periodikXlsx';
import {
  buildTemplateFilename,
  DAPODIK_IMPORT_ENTITY_SCHEMAS,
  downloadStyledDapodikTemplateXlsx,
  extractGradeFromRombel,
  formatScopeLabel,
  parseScopedEntityWorkbookBuffer,
  type DapodikImportEntityKey,
  type ImportScopeMode,
  type ImportScopeSelection,
} from '../../../utils/dapodikTemplates';
import { SlidingTabIndicator } from '../../../shared/components/MotionPrimitives';
import { DAPODIK_INPUT_CLS, DAPODIK_SELECT_CLS } from '../../../shared/components/FormField';
import {
  DAPODIK_BTN_PRIMARY,
  DAPODIK_BTN_SECONDARY,
  DapodikPageHeader,
  DapodikStatusBadge,
} from '../../../shared/components/PageHeader';

type EntityKey = DapodikImportEntityKey;

const IMPORT_ENTITIES: EntityKey[] = [
  'Periodik',
  'Siswa',
  'Rombel',
  'Jadwal',
  'GTK',
  'Sarpras',
];

const ALL_GRADES: GradeLevel[] = [1, 2, 3, 4, 5, 6];

interface DapodikImportExportPageProps {
  initialTab?: 'import' | 'export' | 'history';
  state: DapodikState;
  school?: SchoolProfile;
  students: Student[];
  onImportRows: (
    entity: Exclude<EntityKey, 'Periodik'>,
    validRows: Array<Record<string, string>>,
    fileName: string,
    totalRows: number,
    failedRows: number,
  ) => void;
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
  const [scopeMode, setScopeMode] = useState<ImportScopeMode>('all');
  const [selectedGrade, setSelectedGrade] = useState<GradeLevel>(1);
  const [selectedRombel, setSelectedRombel] = useState<RombelId>('');

  const [fileName, setFileName] = useState('');
  const [rawRows, setRawRows] = useState<Array<Record<string, unknown>>>([]);
  const [headers, setHeaders] = useState<string[]>([]);
  const [mapping, setMapping] = useState<Record<string, string>>({});
  const [sheetNamesRead, setSheetNamesRead] = useState<string[]>([]);
  const [skippedOutOfScopeCount, setSkippedOutOfScopeCount] = useState(0);
  const [periodikPreview, setPeriodikPreview] = useState<ParsedPeriodikImportResult | null>(null);
  const [exportFilter, setExportFilter] = useState('');

  const fileRef = useRef<HTMLInputElement | null>(null);
  const lastUploadedFileRef = useRef<{ name: string; buffer: ArrayBuffer } | null>(null);

  const schema = DAPODIK_IMPORT_ENTITY_SCHEMAS[entity];
  const editableFields = useMemo(
    () => schema.columns.filter((c) => c.key !== 'no').map((c) => c.key),
    [schema],
  );
  const requiredFields = useMemo(
    () => schema.columns.filter((c) => c.required).map((c) => c.key),
    [schema],
  );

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

  const availableRombels = useMemo<RombelId[]>(() => {
    const set = new Set<RombelId>(getEffectiveSchoolRombels(students, school));
    for (const r of unifiedRombels) {
      if (r.jenis === 'Reguler' && r.nama.trim()) {
        set.add(r.nama.trim().toUpperCase());
      }
    }
    if (set.size === 0) {
      return ['1A', '2A', '3A', '4A', '5A', '6A'];
    }
    return Array.from(set).sort(compareRombelIds);
  }, [students, school, unifiedRombels]);

  useEffect(() => {
    if (!selectedRombel || !availableRombels.includes(selectedRombel)) {
      setSelectedRombel(availableRombels[0] || '1A');
    }
  }, [availableRombels, selectedRombel]);

  const activeScope = useMemo<ImportScopeSelection>(() => {
    if (!schema.supportsScope) return { mode: 'all' };
    if (scopeMode === 'kelas') {
      return { mode: 'kelas', rombel: selectedRombel || availableRombels[0] || '1A' };
    }
    if (scopeMode === 'tingkat') {
      return { mode: 'tingkat', grade: selectedGrade };
    }
    return { mode: 'all' };
  }, [schema.supportsScope, scopeMode, selectedGrade, selectedRombel, availableRombels]);

  const gradeStats = useMemo(() => {
    const map = new Map<GradeLevel, { rombels: RombelId[]; studentCount: number }>();
    for (const g of ALL_GRADES) {
      const gRombels = availableRombels.filter((r) => extractGradeFromRombel(r) === g);
      const sCount = students.filter((s) => extractGradeFromRombel(s.rombel) === g).length;
      map.set(g, { rombels: gRombels, studentCount: sCount });
    }
    return map;
  }, [availableRombels, students]);

  const rombelStudentCount = useMemo(() => {
    const map = new Map<string, number>();
    for (const s of students) {
      const k = s.rombel.toUpperCase();
      map.set(k, (map.get(k) || 0) + 1);
    }
    return map;
  }, [students]);

  const templateSummary = useMemo(() => {
    const targetFile = buildTemplateFilename({
      entity,
      scope: activeScope,
      school,
      format: 'xlsx',
    });
    let sheetPreview = `Template ${entity} + Panduan Pengisian`;
    if (activeScope.mode === 'kelas' && activeScope.rombel) {
      sheetPreview = `1 sheet data (Kelas ${activeScope.rombel}) + Panduan Pengisian`;
    } else if (activeScope.mode === 'tingkat' && activeScope.grade) {
      const gRombels = gradeStats.get(activeScope.grade)?.rombels || [`${activeScope.grade}A`];
      if (entity === 'Rombel') {
        sheetPreview = `1 sheet data (Tingkat ${activeScope.grade}) + Panduan Pengisian`;
      } else {
        const list = gRombels.length > 0 ? gRombels : [`${activeScope.grade}A`];
        sheetPreview = `${list.length} sheet data (${list.map((r) => `Kelas ${r}`).join(', ')}) + Panduan Pengisian`;
      }
    } else if (entity === 'Periodik') {
      sheetPreview = `1 sheet data (${students.length} siswa aktif) + Panduan Pengisian`;
    }
    return { targetFile, sheetPreview };
  }, [entity, activeScope, school, gradeStats, students.length]);

  const existingUniqueValues = useMemo(() => {
    const s = new Set<string>();
    if (entity === 'Siswa') students.forEach((it) => s.add(it.nis.toLowerCase()));
    if (entity === 'GTK') state.ptk.forEach((it) => it.nik && s.add(it.nik.toLowerCase()));
    if (entity === 'Rombel') unifiedRombels.forEach((it) => s.add(it.nama.toLowerCase()));
    return s;
  }, [entity, students, state.ptk, unifiedRombels]);

  const previewRows = useMemo(() => {
    if (rawRows.length === 0) return [];
    return parseImportRowsPreview(
      rawRows,
      mapping,
      requiredFields,
      schema.uniqueField,
      existingUniqueValues,
    );
  }, [rawRows, mapping, requiredFields, schema.uniqueField, existingUniqueValues]);

  const validRows = previewRows.filter((r) => r.errors.length === 0);
  const errorRows = previewRows.filter((r) => r.errors.length > 0);

  const parseUploadedBuffer = (
    name: string,
    buf: ArrayBuffer,
    targetEntity: EntityKey,
    targetScope: ImportScopeSelection,
  ) => {
    if (targetEntity === 'Periodik') {
      const parsed = parsePeriodikWorkbookBuffer({
        buffer: buf,
        students,
        defaultAcademicYear: school?.academicYear || '2026/2027',
        defaultSemester: school?.semester === '2' ? '2' : '1',
        scopeFilter: targetScope,
      });
      setFileName(name);
      setPeriodikPreview(parsed);
      setRawRows([]);
      setHeaders([]);
      setMapping({});
      setSheetNamesRead(parsed.sheetNames);
      setSkippedOutOfScopeCount(parsed.skippedOutOfScopeCount);
      if (parsed.rows.length === 0) {
        onNotify(
          parsed.skippedOutOfScopeCount > 0
            ? `Semua ${parsed.skippedOutOfScopeCount} baris TB/BB berada di luar cakupan ${formatScopeLabel(targetScope)}.`
            : 'Tidak ditemukan data TB/BB yang terisi pada file ini.',
        );
      }
      return;
    }

    const parsed = parseScopedEntityWorkbookBuffer({
      buffer: buf,
      entity: targetEntity,
      scope: targetScope,
      maxRows: 500,
    });
    setFileName(name);
    setPeriodikPreview(null);
    setHeaders(parsed.headers);
    setRawRows(parsed.rows);
    setMapping(parsed.mapping);
    setSheetNamesRead(parsed.sheetNamesRead);
    setSkippedOutOfScopeCount(parsed.skippedOutOfScopeCount);

    if (parsed.rows.length === 0) {
      onNotify(
        parsed.skippedOutOfScopeCount > 0
          ? `Semua ${parsed.skippedOutOfScopeCount} baris berada di luar cakupan ${formatScopeLabel(targetScope)}.`
          : 'Tidak ada baris data terisi yang ditemukan pada file ini.',
      );
    }
  };

  // Re-evaluate uploaded file live whenever scope changes so user doesn't have to re-upload
  useEffect(() => {
    const cached = lastUploadedFileRef.current;
    if (!cached) return;
    parseUploadedBuffer(cached.name, cached.buffer, entity, activeScope);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [activeScope.mode, activeScope.grade, activeScope.rombel]);

  const clearUploadState = () => {
    lastUploadedFileRef.current = null;
    setFileName('');
    setRawRows([]);
    setHeaders([]);
    setMapping({});
    setSheetNamesRead([]);
    setSkippedOutOfScopeCount(0);
    setPeriodikPreview(null);
  };

  const handleDownloadTemplate = (format: 'xlsx' | 'csv') => {
    if (format === 'xlsx') {
      const res = downloadStyledDapodikTemplateXlsx({
        entity,
        scope: activeScope,
        school,
        students,
        pdExtended: state.pdExtended,
        availableRombels,
        rombelItems: unifiedRombels,
        kurikulumDefault: state.sekolah.kurikulum || 'Kurikulum Merdeka',
      });
      onNotify(
        `Template Excel rapi ${res.filename} (${res.dataSheetCount} sheet data + Panduan Pengisian) berhasil diunduh.`,
      );
      return;
    }

    const csvFile = buildTemplateFilename({
      entity,
      scope: activeScope,
      school,
      format: 'csv',
    });
    const csvRows: Array<Array<string | number>> = [];
    if (entity === 'Periodik') {
      const activeYear = school?.academicYear || '2026/2027';
      const activeSem = school?.semester === '2' ? '2' : '1';
      const scopedStudents = students
        .filter((s) => {
          if (activeScope.mode === 'kelas' && activeScope.rombel) {
            return s.rombel.toUpperCase() === activeScope.rombel.toUpperCase();
          }
          if (activeScope.mode === 'tingkat' && activeScope.grade) {
            return extractGradeFromRombel(s.rombel) === activeScope.grade;
          }
          return true;
        })
        .sort(
          (a, b) =>
            compareRombelIds(a.rombel, b.rombel) ||
            a.name.localeCompare(b.name, 'id', { sensitivity: 'base' }),
        );
      for (const st of scopedStudents) {
        csvRows.push([st.nis, st.name, st.gender, st.rombel, activeYear, activeSem, '', '', '', '', '', '', '']);
      }
    }
    exportDapodikCsv(csvFile, editableFields, csvRows);
    onNotify(`Template CSV ${csvFile} berhasil diunduh.`);
  };

  const handleFileChange = async (file: File | undefined) => {
    if (!file) return;
    try {
      const buf = await file.arrayBuffer();
      lastUploadedFileRef.current = { name: file.name, buffer: buf };
      parseUploadedBuffer(file.name, buf, entity, activeScope);
    } catch {
      onNotify('Gagal membaca file. Pastikan format .xlsx atau .csv valid.');
    }
  };

  const matchesExportScope = (rombelVal?: string, tingkatVal?: string): boolean => {
    if (!schema.supportsScope || activeScope.mode === 'all') return true;
    const normR = (rombelVal || '').trim().toUpperCase();
    if (activeScope.mode === 'kelas' && activeScope.rombel) {
      return normR === activeScope.rombel.toUpperCase();
    }
    if (activeScope.mode === 'tingkat' && activeScope.grade) {
      const g =
        (tingkatVal && /^[1-6]$/.test(tingkatVal.trim()) ? Number(tingkatVal.trim()) : null) ||
        extractGradeFromRombel(normR);
      return g === activeScope.grade;
    }
    return true;
  };

  const buildExportRows = (): { headers: string[]; data: Array<Array<string | number>> } => {
    const q = exportFilter.trim().toLowerCase();
    if (entity === 'Periodik') {
      const activeYear = school?.academicYear || '2026/2027';
      const activeSem = school?.semester || '1';
      const data: Array<Array<string | number>> = [];
      for (const s of students) {
        if (!matchesExportScope(s.rombel)) continue;
        if (
          q &&
          !s.name.toLowerCase().includes(q) &&
          !s.rombel.toLowerCase().includes(q) &&
          !s.nis.toLowerCase().includes(q)
        ) {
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
      const list = students.filter(
        (s) =>
          matchesExportScope(s.rombel) &&
          (!q || s.name.toLowerCase().includes(q) || s.rombel.toLowerCase().includes(q)),
      );
      return {
        headers: ['NIS', 'Nama', 'JK', 'Rombel', 'NIK (Disamarkan)'],
        data: list.map((s) => [s.nis, s.name, s.gender, s.rombel, maskNik(s.nik)]),
      };
    }
    if (entity === 'GTK') {
      const list = state.ptk.filter(
        (p) => !q || p.nama.toLowerCase().includes(q) || p.kategori.toLowerCase().includes(q),
      );
      return {
        headers: ['Nama', 'NIK (Disamarkan)', 'NUPTK', 'NIP', 'JK', 'Kategori', 'Status', 'Jenis GTK'],
        data: list.map((p) => [
          p.nama,
          maskNik(p.nik),
          p.nuptk,
          p.nip,
          p.jk,
          p.kategori,
          p.status_kepegawaian,
          p.jenis_ptk,
        ]),
      };
    }
    if (entity === 'Sarpras') {
      const list = state.ruang.filter(
        (r) => !q || r.nama.toLowerCase().includes(q) || r.bangunan.toLowerCase().includes(q),
      );
      return {
        headers: ['Kode', 'Nama Ruang', 'Jenis', 'Bangunan', 'Lantai', 'Luas', 'Kapasitas', 'Kondisi'],
        data: list.map((r) => [
          r.kode || '-',
          r.nama,
          r.jenis,
          r.bangunan,
          r.lantai,
          r.luas,
          r.kapasitas,
          r.kondisi,
        ]),
      };
    }
    if (entity === 'Rombel') {
      const list = unifiedRombels.filter(
        (r) =>
          matchesExportScope(r.nama, r.tingkat) &&
          (!q || r.nama.toLowerCase().includes(q) || r.jenis.toLowerCase().includes(q)),
      );
      return {
        headers: ['Nama', 'Jenis', 'Tingkat', 'Kurikulum', 'Wali Kelas', 'Ruang', 'Anggota', 'Kapasitas'],
        data: list.map((r) => [
          r.nama,
          r.jenis,
          r.tingkat,
          r.kurikulum,
          r.wali_kelas,
          r.ruang,
          r.jumlah_anggota,
          r.kapasitas,
        ]),
      };
    }
    const list = state.jadwal.filter(
      (j) =>
        matchesExportScope(j.rombel) &&
        (!q || j.rombel.toLowerCase().includes(q) || j.mapel.toLowerCase().includes(q)),
    );
    return {
      headers: ['Hari', 'Jam', 'Rombel', 'Mapel', 'Guru', 'Ruang'],
      data: list.map((j) => [j.hari, j.jam, j.rombel, j.mapel, j.guru, j.ruang]),
    };
  };

  const handleExport = (format: 'xlsx' | 'csv') => {
    if (entity === 'Periodik' && format === 'xlsx' && school) {
      const scopedStudents = students.filter((s) => matchesExportScope(s.rombel));
      const rombelFilterArg =
        activeScope.mode === 'kelas' && activeScope.rombel ? activeScope.rombel : 'ALL';
      const meta = downloadPeriodikXlsx({
        students: scopedStudents,
        pdExtended: state.pdExtended,
        school,
        rombelFilter: rombelFilterArg,
      });
      onLogExportJob({
        jenis: 'Export',
        entitas: 'Periodik TB & BB',
        format: 'XLSX',
        nama_file: meta.filename,
        total_baris: meta.activeStudentCount + meta.historyRowCount,
        berhasil: meta.activeStudentCount + meta.historyRowCount,
        gagal: 0,
        catatan: `${formatScopeLabel(activeScope)} · ${meta.activeStudentCount} siswa aktif & ${meta.historyRowCount} riwayat TB/BB`,
      });
      onNotify(
        `Berhasil mengekspor ${meta.activeStudentCount} siswa aktif & ${meta.historyRowCount} riwayat TB/BB ke ${meta.filename}.`,
      );
      return;
    }
    const { headers: expHeaders, data } = buildExportRows();
    const scopeTag =
      schema.supportsScope && activeScope.mode === 'kelas' && activeScope.rombel
        ? `_Kelas_${activeScope.rombel}`
        : schema.supportsScope && activeScope.mode === 'tingkat' && activeScope.grade
          ? `_Tingkat_${activeScope.grade}`
          : '';
    const outName = `Export_${entity}${scopeTag}_DataPokok.${format}`;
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
      catatan: `${schema.supportsScope ? formatScopeLabel(activeScope) : 'Seluruh Sekolah'}${exportFilter ? ` · Filter: ${exportFilter}` : ''}`,
    });
    onNotify(`Berhasil mengekspor ${data.length} baris ke ${outName}.`);
  };

  const renderScopeSelector = (contextLabel: string) => {
    if (!schema.supportsScope) {
      return (
        <div className="p-3 rounded-xl bg-slate-50 border border-slate-200/80 text-xs text-slate-600 flex items-center gap-2">
          <Filter className="w-3.5 h-3.5 text-slate-400 shrink-0" aria-hidden="true" />
          <span>
            <strong>{schema.shortLabel}</strong> bersifat tingkat satuan pendidikan (berlaku untuk seluruh sekolah).
          </span>
        </div>
      );
    }

    return (
      <div className="p-3.5 rounded-xl bg-slate-50/80 border border-slate-200/90 space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="inline-flex items-center gap-1.5 text-xs font-semibold text-slate-800">
            <Layers className="w-3.5 h-3.5 text-sky-700" aria-hidden="true" />
            <span>{contextLabel}</span>
          </div>
          <span className="text-[11px] font-medium text-sky-800 bg-sky-50 border border-sky-200 px-2 py-0.5 rounded-md">
            {formatScopeLabel(activeScope)}
          </span>
        </div>

        <div className="flex flex-wrap items-center gap-3">
          <div
            role="radiogroup"
            aria-label={contextLabel}
            className="inline-flex items-center p-1 bg-white border border-slate-200 rounded-lg gap-0.5"
          >
            {(
              [
                { id: 'all', label: 'Semua Sekolah' },
                { id: 'tingkat', label: 'Per Tingkat' },
                { id: 'kelas', label: 'Per Kelas' },
              ] as const
            ).map((opt) => {
              const active = scopeMode === opt.id;
              return (
                <button
                  key={opt.id}
                  type="button"
                  role="radio"
                  aria-checked={active}
                  onClick={() => setScopeMode(opt.id)}
                  className={`relative px-3 py-1.5 rounded-md text-xs font-medium whitespace-nowrap cursor-pointer transition-colors ${
                    active ? 'text-sky-900 font-semibold' : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  {active && (
                    <SlidingTabIndicator
                      layoutId={`dapodik-scope-mode-${tab}`}
                      className="bg-sky-50 border border-sky-200/90 rounded-md"
                    />
                  )}
                  <span className="relative z-10">{opt.label}</span>
                </button>
              );
            })}
          </div>

          {scopeMode === 'tingkat' && (
            <div className="min-w-[230px] flex-1 max-w-xs">
              <select
                aria-label="Pilih Tingkat Kelas"
                value={selectedGrade}
                onChange={(e) => setSelectedGrade(Number(e.target.value) as GradeLevel)}
                className={DAPODIK_SELECT_CLS}
              >
                {ALL_GRADES.map((g) => {
                  const st = gradeStats.get(g);
                  const rombelText =
                    st && st.rombels.length > 0 ? st.rombels.join(', ') : `${g}A (baru)`;
                  return (
                    <option key={g} value={g}>
                      Tingkat {g} — {rombelText} ({st?.studentCount || 0} siswa)
                    </option>
                  );
                })}
              </select>
            </div>
          )}

          {scopeMode === 'kelas' && (
            <div className="min-w-[230px] flex-1 max-w-xs">
              <select
                aria-label="Pilih Kelas / Rombel"
                value={selectedRombel}
                onChange={(e) => setSelectedRombel(e.target.value)}
                className={DAPODIK_SELECT_CLS}
              >
                {availableRombels.map((r) => (
                  <option key={r} value={r}>
                    Kelas {r} ({rombelStudentCount.get(r.toUpperCase()) || 0} siswa)
                  </option>
                ))}
              </select>
            </div>
          )}
        </div>
      </div>
    );
  };

  return (
    <div className="space-y-4">
      <DapodikPageHeader
        icon={FileSpreadsheet}
        title={
          tab === 'export'
            ? 'Export Data'
            : tab === 'history'
              ? 'Riwayat Import & Export'
              : 'Import Data'
        }
        description="Template Excel terformat rapi per kelas, per tingkat, atau seluruh sekolah lengkap dengan panduan pengisian, pemetaan otomatis, dan deteksi duplikat."
        actions={
          <div className="flex items-center p-1 bg-slate-100/90 border border-slate-200/80 rounded-xl gap-0.5">
            {(
              [
                ['import', 'Import'],
                ['export', 'Export'],
                ['history', `Riwayat (${state.importExportJobs.length})`],
              ] as const
            ).map(([id, label]) => (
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
          {/* Entitas & Aksi Utama */}
          <div className="flex flex-wrap items-end justify-between gap-3">
            <div className="space-y-1.5 min-w-[260px] flex-1 max-w-md">
              <label
                htmlFor="dapodik-import-entity"
                className="block text-xs font-semibold text-slate-700"
              >
                1. Pilih Entitas Tujuan
              </label>
              <select
                id="dapodik-import-entity"
                value={entity}
                onChange={(e) => {
                  setEntity(e.target.value as EntityKey);
                  clearUploadState();
                }}
                className={DAPODIK_INPUT_CLS}
              >
                {IMPORT_ENTITIES.map((k) => (
                  <option key={k} value={k}>
                    {DAPODIK_IMPORT_ENTITY_SCHEMAS[k].shortLabel}
                  </option>
                ))}
              </select>
            </div>

            <div className="flex flex-wrap gap-2">
              <button
                type="button"
                onClick={() => handleDownloadTemplate('xlsx')}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg text-xs font-semibold bg-sky-50 text-sky-900 border border-sky-200 hover:bg-sky-100 transition-colors cursor-pointer"
              >
                <Download className="w-3.5 h-3.5" aria-hidden="true" />
                <span>
                  Template XLSX
                  {schema.supportsScope && activeScope.mode === 'kelas' && activeScope.rombel
                    ? ` · ${activeScope.rombel}`
                    : schema.supportsScope && activeScope.mode === 'tingkat' && activeScope.grade
                      ? ` · Tingkat ${activeScope.grade}`
                      : ''}
                </span>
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
                <Upload className="w-3.5 h-3.5" aria-hidden="true" />
                <span>
                  Unggah XLSX / CSV
                  {schema.supportsScope && activeScope.mode === 'kelas' && activeScope.rombel
                    ? ` (${activeScope.rombel})`
                    : schema.supportsScope && activeScope.mode === 'tingkat' && activeScope.grade
                      ? ` (Tingkat ${activeScope.grade})`
                      : ''}
                </span>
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

          {/* 2. Cakupan Template & Impor */}
          {renderScopeSelector('2. Cakupan Template & Impor / Unggah')}

          {/* Info Ringkas Desain Template */}
          <div className="p-3 rounded-xl bg-sky-50/70 border border-sky-200/80 text-xs text-sky-950 flex flex-col sm:flex-row sm:items-center justify-between gap-2">
            <div className="flex items-start gap-2 min-w-0">
              <Sparkles className="w-4 h-4 text-sky-700 shrink-0 mt-0.5" aria-hidden="true" />
              <div className="space-y-0.5 min-w-0">
                <div className="font-semibold text-sky-900 truncate">
                  File Template: <span className="font-mono">{templateSummary.targetFile}</span>
                </div>
                <div className="text-[11px] text-sky-800/90 leading-relaxed">
                  Isi: <strong>{templateSummary.sheetPreview}</strong> · Header berwarna, tabel berbatas rapi, lebar kolom otomatis, &amp; baris siap ketik.
                </div>
              </div>
            </div>
            {schema.supportsScope && scopeMode !== 'all' && (
              <span className="text-[11px] text-sky-800 bg-white/80 border border-sky-200 px-2.5 py-1 rounded-lg whitespace-nowrap shrink-0">
                Saat unggah, baris di luar cakupan otomatis disaring
              </span>
            )}
          </div>

          {/* Preview Impor Periodik */}
          {entity === 'Periodik' && periodikPreview && (periodikPreview.rows.length > 0 || skippedOutOfScopeCount > 0) && (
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
                  {periodikPreview.invalidCount > 0 && (
                    <DapodikStatusBadge tone="rose">
                      <AlertTriangle className="w-3.5 h-3.5 mr-1" aria-hidden="true" />{' '}
                      {periodikPreview.invalidCount} dilewati / galat
                    </DapodikStatusBadge>
                  )}
                  {skippedOutOfScopeCount > 0 && (
                    <DapodikStatusBadge tone="amber">
                      {skippedOutOfScopeCount} di luar cakupan ({formatScopeLabel(activeScope)})
                    </DapodikStatusBadge>
                  )}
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
                    clearUploadState();
                  }}
                  className="px-4 py-2 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold disabled:opacity-45 cursor-pointer"
                >
                  Konfirmasi Impor TB &amp; BB ({periodikPreview.validRows.length} baris)
                </button>
              </div>

              {periodikPreview.rows.length > 0 && (
                <div className="border border-slate-200 rounded-xl overflow-x-auto max-h-64">
                  <table className="w-full text-xs text-left">
                    <thead className="bg-slate-50 text-slate-600 font-bold sticky top-0 border-b border-slate-200">
                      <tr>
                        <th className="py-2 px-3">Status</th>
                        <th className="py-2 px-3">Sheet</th>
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
                        <tr
                          key={`${r.sheetName}-${r.rowIndex}-${i}`}
                          className={r.errors.length > 0 ? 'bg-rose-50/50' : ''}
                        >
                          <td className="py-1.5 px-3">
                            {r.errors.length === 0 ? (
                              <span className="px-2 py-0.5 rounded bg-emerald-100 text-emerald-700 text-[10px] font-bold">
                                OK
                              </span>
                            ) : (
                              <span className="px-2 py-0.5 rounded bg-rose-100 text-rose-700 text-[10px] font-bold">
                                Galat
                              </span>
                            )}
                          </td>
                          <td className="py-1.5 px-3 text-[11px] text-slate-500 whitespace-nowrap">
                            {r.sheetName}
                          </td>
                          <td className="py-1.5 px-3 font-mono text-slate-500">{r.rawNis || '-'}</td>
                          <td className="py-1.5 px-3 font-medium text-slate-900">
                            {r.matchedStudentName}
                          </td>
                          <td className="py-1.5 px-3 text-center">{r.matchedRombel}</td>
                          <td className="py-1.5 px-3 whitespace-nowrap">
                            {r.tahun_ajaran} · Sem {r.semester}
                          </td>
                          <td className="py-1.5 px-3 text-center tabular-nums font-semibold">
                            {r.tinggi_cm ?? '—'}
                          </td>
                          <td className="py-1.5 px-3 text-center tabular-nums font-semibold">
                            {r.berat_kg ?? '—'}
                          </td>
                          <td className="py-1.5 px-3 text-[11px] text-rose-700">
                            {r.errors.join('; ') || '-'}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </div>
          )}

          {/* Preview Impor Entitas Umum (Siswa, Rombel, Jadwal, GTK, Sarpras) */}
          {entity !== 'Periodik' && (rawRows.length > 0 || skippedOutOfScopeCount > 0) && (
            <div className="space-y-4 pt-3 border-t border-slate-200">
              <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
                <div className="font-semibold text-slate-700">
                  File: <span className="font-mono text-slate-900">{fileName}</span> ({rawRows.length} baris masuk cakupan
                  {sheetNamesRead.length > 0 ? ` · Sheet: ${sheetNamesRead.join(', ')}` : ''})
                </div>
                {skippedOutOfScopeCount > 0 && (
                  <DapodikStatusBadge tone="amber">
                    {skippedOutOfScopeCount} baris di luar cakupan ({formatScopeLabel(activeScope)}) dilewati
                  </DapodikStatusBadge>
                )}
              </div>

              {rawRows.length > 0 && (
                <>
                  <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-2.5">
                    {editableFields.map((f) => {
                      const colMeta = schema.columns.find((c) => c.key === f);
                      return (
                        <label key={f} className="text-[11px] font-semibold text-slate-600 space-y-1">
                          <span>
                            {colMeta?.label.replace(/\s*\*$/, '') || f}{' '}
                            {requiredFields.includes(f) && <span className="text-rose-500">*</span>}
                          </span>
                          <select
                            className="w-full px-2 py-1.5 rounded border border-slate-300 bg-white text-xs font-normal"
                            value={mapping[f] || ''}
                            onChange={(e) => setMapping({ ...mapping, [f]: e.target.value })}
                          >
                            <option value="">-- Abaikan --</option>
                            {headers.map((h) => (
                              <option key={h} value={h}>
                                {h}
                              </option>
                            ))}
                          </select>
                        </label>
                      );
                    })}
                  </div>

                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="flex items-center gap-2 text-xs">
                      <DapodikStatusBadge tone="emerald">
                        <CheckCircle2 className="w-3.5 h-3.5 mr-1" aria-hidden="true" />{' '}
                        {validRows.length} valid
                      </DapodikStatusBadge>
                      <DapodikStatusBadge tone="rose">
                        <AlertTriangle className="w-3.5 h-3.5 mr-1" aria-hidden="true" />{' '}
                        {errorRows.length} ditolak / duplikat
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
                        clearUploadState();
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
                          {editableFields.slice(0, 5).map((f) => (
                            <th key={f} className="py-2 px-3">
                              {schema.columns.find((c) => c.key === f)?.label.replace(/\s*\*$/, '') || f}
                            </th>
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
                                <span className="px-2 py-0.5 rounded bg-emerald-100 text-emerald-700 text-[10px] font-bold">
                                  OK
                                </span>
                              ) : (
                                <span className="px-2 py-0.5 rounded bg-rose-100 text-rose-700 text-[10px] font-bold">
                                  Galat
                                </span>
                              )}
                            </td>
                            {editableFields.slice(0, 5).map((f) => (
                              <td key={f} className="py-1.5 px-3 truncate max-w-[150px]">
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
                </>
              )}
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
                {IMPORT_ENTITIES.map((k) => (
                  <option key={k} value={k}>
                    {DAPODIK_IMPORT_ENTITY_SCHEMAS[k].shortLabel}
                  </option>
                ))}
              </select>
            </label>
            <label className="block space-y-1.5 text-xs font-medium text-slate-700">
              <span>Filter Kata Kunci (opsional)</span>
              <input
                value={exportFilter}
                onChange={(e) => setExportFilter(e.target.value)}
                placeholder="Misal: nama siswa / kategori / mapel"
                className={DAPODIK_INPUT_CLS}
              />
            </label>
          </div>

          {renderScopeSelector('Cakupan Data Ekspor')}

          <div className="p-3.5 rounded-xl bg-sky-50 border border-sky-200 text-xs text-sky-900">
            Demi privasi data pribadi, kolom <strong>NIK otomatis disamarkan</strong> pada hasil ekspor CSV maupun Excel.
          </div>
          <div className="flex flex-wrap gap-2">
            <button type="button" onClick={() => handleExport('xlsx')} className={DAPODIK_BTN_PRIMARY}>
              <Download className="w-3.5 h-3.5" aria-hidden="true" /> Ekspor XLSX
            </button>
            <button type="button" onClick={() => handleExport('csv')} className={DAPODIK_BTN_SECONDARY}>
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
