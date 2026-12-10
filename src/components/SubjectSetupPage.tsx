import React, { useEffect, useMemo, useState } from 'react';
import {
  ArrowLeft,
  BookOpen,
  Check,
  Copy,
  Plus,
  RotateCcw,
  Trash2,
  UserCheck,
} from 'lucide-react';
import type {
  GradeLevel,
  RombelId,
  SubjectGradeConfig,
  SubjectInfo,
} from '../types/rapor';
import {
  ALL_ROMBELS,
  clampKktpCount,
  clampSlmCount,
  clampTpCount,
  compareRombelIds,
  formatSubjectRombelsSummary,
  formatSubjectTpSlmSummary,
  getEffectiveRombelsForSubject,
  getSubjectActiveGrades,
  normalizeTpKktpCounts,
  resolveSubjectForRombel,
  SUBJECTS,
} from '../utils/grading';

interface SubjectSetupPageProps {
  subjects: SubjectInfo[];
  allExistingSubjectIds?: string[];
  availableRombels?: RombelId[];
  isTeacherSignedIn: boolean;
  isAdmin?: boolean;
  currentUserUid?: string;
  teacherName?: string | null;
  onBackToGradebook: () => void;
  onSaveSubjects: (nextSubjects: SubjectInfo[]) => Promise<void> | void;
}

const GRADE_LEVELS: GradeLevel[] = [1, 2, 3, 4, 5, 6];

function createUniqueSubjectId(name: string, existingIds: Set<string>): string {
  const base =
    name
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, '_')
      .replace(/^_+|_+$/g, '')
      .slice(0, 24) || 'mapel';
  if (!existingIds.has(base)) return base;
  let counter = 2;
  while (existingIds.has(`${base.slice(0, 20)}_${counter}`)) {
    counter++;
  }
  return `${base.slice(0, 20)}_${counter}`;
}

function buildShortCode(name: string, fallbackIndex: number): string {
  const words = name
    .trim()
    .split(/\s+/)
    .filter((w) => w.length > 0);
  if (words.length >= 2) {
    return words
      .slice(0, 4)
      .map((w) => w[0].toUpperCase())
      .join('');
  }
  if (words.length === 1) {
    return words[0].slice(0, 4).toUpperCase();
  }
  return `MP${fallbackIndex + 1}`;
}

function buildFullGradeConfigs(subject: SubjectInfo): Record<GradeLevel, SubjectGradeConfig> {
  const map = {} as Record<GradeLevel, SubjectGradeConfig>;
  for (const lvl of GRADE_LEVELS) {
    const resolved = resolveSubjectForRombel(subject, lvl);
    const explicitTeacher = subject.gradeConfigs?.[lvl]?.teacherName?.trim() || '';
    map[lvl] = {
      tpCount: resolved.tpCount,
      slmCount: resolved.slmCount,
      tpLabels: [...resolved.tpLabels],
      tpKktpCounts: normalizeTpKktpCounts(resolved.tpKktpCounts, resolved.tpCount),
      teacherName: explicitTeacher,
    };
  }
  return map;
}

function cloneOwnedSubjects(
  subjects: SubjectInfo[],
  effectivePoolRombels: RombelId[],
  isAdmin: boolean,
  currentUserUid?: string,
): SubjectInfo[] {
  const ownedSubjects = isAdmin
    ? subjects
    : subjects.filter((s) => !s.authorId || (currentUserUid && s.authorId === currentUserUid));
  return ownedSubjects.map((s) => {
    const tpCount = clampTpCount(s.tpCount);
    return {
      ...s,
      teacherName: s.teacherName?.trim() || '',
      rombels: [...getEffectiveRombelsForSubject(s, effectivePoolRombels)],
      tpCount,
      slmCount: clampSlmCount(s.slmCount),
      tpLabels: [...(s.tpLabels || [])],
      tpKktpCounts: normalizeTpKktpCounts(s.tpKktpCounts, tpCount),
      gradeConfigs: buildFullGradeConfigs(s),
    };
  });
}

export const SubjectSetupPage: React.FC<SubjectSetupPageProps> = ({
  subjects,
  allExistingSubjectIds = [],
  availableRombels,
  isTeacherSignedIn,
  isAdmin = true,
  currentUserUid,
  teacherName,
  onBackToGradebook,
  onSaveSubjects,
}) => {
  const effectivePoolRombels = useMemo(
    () =>
      availableRombels && availableRombels.length > 0
        ? [...availableRombels].sort(compareRombelIds)
        : ALL_ROMBELS,
    [availableRombels],
  );

  const [drafts, setDrafts] = useState<SubjectInfo[]>(() =>
    cloneOwnedSubjects(subjects, effectivePoolRombels, isAdmin, currentUserUid),
  );
  const [selectedId, setSelectedId] = useState<string>(() => drafts[0]?.id || '');
  const [activeConfigGrade, setActiveConfigGrade] = useState<GradeLevel>(() =>
    drafts[0] ? getSubjectActiveGrades(drafts[0])[0] || 1 : 1,
  );
  const [isDirty, setIsDirty] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);
  const [saveSuccessNotice, setSaveSuccessNotice] = useState<string | null>(null);
  const [pendingDeleteId, setPendingDeleteId] = useState<string | null>(null);
  const [confirmSaveList, setConfirmSaveList] = useState<SubjectInfo[] | null>(null);
  const [isSaving, setIsSaving] = useState(false);

  // Sync incoming cloud/workspace subjects cleanly when user has no unsaved edits
  useEffect(() => {
    if (isDirty) return;
    const cloned = cloneOwnedSubjects(subjects, effectivePoolRombels, isAdmin, currentUserUid);
    setDrafts(cloned);
    if (cloned.length === 0) {
      setSelectedId('');
      setActiveConfigGrade(1);
    } else if (!cloned.some((item) => item.id === selectedId)) {
      setSelectedId(cloned[0].id);
      setActiveConfigGrade(getSubjectActiveGrades(cloned[0])[0] || 1);
    }
  }, [subjects, effectivePoolRombels, isAdmin, currentUserUid, isDirty, selectedId]);

  const activeDraft = useMemo(
    () => drafts.find((d) => d.id === selectedId) || drafts[0] || null,
    [drafts, selectedId],
  );

  const activeGradeConfig: SubjectGradeConfig = useMemo(() => {
    if (!activeDraft) {
      return {
        tpCount: 4,
        slmCount: 2,
        tpLabels: [
          'Tujuan Pembelajaran 1',
          'Tujuan Pembelajaran 2',
          'Tujuan Pembelajaran 3',
          'Tujuan Pembelajaran 4',
        ],
        tpKktpCounts: [1, 1, 1, 1],
        teacherName: '',
      };
    }
    const existing = activeDraft.gradeConfigs?.[activeConfigGrade];
    if (existing) {
      return {
        ...existing,
        tpKktpCounts: normalizeTpKktpCounts(existing.tpKktpCounts, existing.tpCount),
      };
    }
    const resolved = resolveSubjectForRombel(activeDraft, activeConfigGrade);
    return {
      tpCount: resolved.tpCount,
      slmCount: resolved.slmCount,
      tpLabels: [...resolved.tpLabels],
      tpKktpCounts: normalizeTpKktpCounts(resolved.tpKktpCounts, resolved.tpCount),
      teacherName: '',
    };
  }, [activeDraft, activeConfigGrade]);

  const markModified = () => {
    setIsDirty(true);
    setFormError(null);
    setSaveSuccessNotice(null);
    setConfirmSaveList(null);
  };

  const handleSelectSubject = (item: SubjectInfo) => {
    setSelectedId(item.id);
    const activeGrades = getSubjectActiveGrades(item);
    setActiveConfigGrade(activeGrades[0] || 1);
    setFormError(null);
  };

  const updateActiveDraft = (updater: (prev: SubjectInfo) => SubjectInfo) => {
    if (!activeDraft) return;
    markModified();
    setDrafts((prev) => prev.map((item) => (item.id === activeDraft.id ? updater(item) : item)));
  };

  const updateActiveGradeConfig = (
    updater: (prevCfg: SubjectGradeConfig) => SubjectGradeConfig,
  ) => {
    updateActiveDraft((prev) => {
      const fullConfigs = buildFullGradeConfigs(prev);
      const nextCfg = updater(fullConfigs[activeConfigGrade]);
      return {
        ...prev,
        gradeConfigs: {
          ...fullConfigs,
          [activeConfigGrade]: nextCfg,
        },
      };
    });
  };

  const handleAddSubject = () => {
    const existingIds = new Set([...allExistingSubjectIds, ...drafts.map((d) => d.id)]);
    const idx = drafts.length;
    const defaultName = `Mata Pelajaran ${idx + 1}`;
    const newId = createUniqueSubjectId(`mapel_${idx + 1}`, existingIds);
    const defaultTpLabels = [
      'Tujuan Pembelajaran 1',
      'Tujuan Pembelajaran 2',
      'Tujuan Pembelajaran 3',
      'Tujuan Pembelajaran 4',
    ];
    const baseTeacher = isTeacherSignedIn && teacherName ? teacherName.trim() : '';
    const newSubject: SubjectInfo = {
      id: newId,
      code: `MP${idx + 1}`,
      name: defaultName,
      shortName: defaultName,
      teacherName: baseTeacher,
      ...(currentUserUid ? { authorId: currentUserUid } : {}),
      rombels: [],
      tpCount: 4,
      slmCount: 2,
      tpLabels: defaultTpLabels,
      tpKktpCounts: [1, 1, 1, 1],
    };
    newSubject.gradeConfigs = buildFullGradeConfigs(newSubject);
    setDrafts((prev) => [...prev, newSubject]);
    setSelectedId(newId);
    setActiveConfigGrade(1);
    markModified();
  };

  const handleStartCustomList = () => {
    const existingIds = new Set([...allExistingSubjectIds, ...drafts.map((d) => d.id)]);
    const newId = createUniqueSubjectId('mapel_1', existingIds);
    const defaultTpLabels = [
      'Tujuan Pembelajaran 1',
      'Tujuan Pembelajaran 2',
      'Tujuan Pembelajaran 3',
      'Tujuan Pembelajaran 4',
    ];
    const baseTeacher = isTeacherSignedIn && teacherName ? teacherName.trim() : '';
    const starter: SubjectInfo = {
      id: newId,
      code: 'MP1',
      name: '',
      shortName: '',
      teacherName: baseTeacher,
      ...(currentUserUid ? { authorId: currentUserUid } : {}),
      rombels: [],
      tpCount: 4,
      slmCount: 2,
      tpLabels: defaultTpLabels,
      tpKktpCounts: [1, 1, 1, 1],
    };
    starter.gradeConfigs = buildFullGradeConfigs(starter);
    setDrafts([starter]);
    setSelectedId(starter.id);
    setActiveConfigGrade(1);
    markModified();
  };

  const handleLoadDefaultSubjects = () => {
    const takenIds = new Set(
      isAdmin ? [] : allExistingSubjectIds.filter((id) => !drafts.some((d) => d.id === id)),
    );
    const seeded = SUBJECTS.map((s) => {
      const uniqueId = takenIds.has(s.id) ? createUniqueSubjectId(s.id, takenIds) : s.id;
      takenIds.add(uniqueId);
      const item: SubjectInfo = {
        ...s,
        id: uniqueId,
        teacherName: isTeacherSignedIn && teacherName && !isAdmin ? teacherName.trim() : '',
        ...(currentUserUid ? { authorId: currentUserUid } : {}),
        rombels: [...getEffectiveRombelsForSubject(s, effectivePoolRombels)],
        tpLabels: [...s.tpLabels],
      };
      item.gradeConfigs = buildFullGradeConfigs(item);
      return item;
    });
    setDrafts(seeded);
    if (seeded[0]) {
      setSelectedId(seeded[0].id);
      setActiveConfigGrade(getSubjectActiveGrades(seeded[0])[0] || 1);
    }
    markModified();
  };

  const handleConfirmDeleteSubject = (id: string) => {
    const next = drafts.filter((d) => d.id !== id);
    setDrafts(next);
    setPendingDeleteId(null);
    if (selectedId === id) {
      if (next[0]) {
        setSelectedId(next[0].id);
        setActiveConfigGrade(getSubjectActiveGrades(next[0])[0] || 1);
      } else {
        setSelectedId('');
      }
    }
    markModified();
  };

  const handleResetDrafts = () => {
    const resetList = cloneOwnedSubjects(subjects, effectivePoolRombels, isAdmin, currentUserUid);
    setDrafts(resetList);
    setSelectedId(resetList[0]?.id || '');
    setActiveConfigGrade(resetList[0] ? getSubjectActiveGrades(resetList[0])[0] || 1 : 1);
    setPendingDeleteId(null);
    setConfirmSaveList(null);
    setFormError(null);
    setSaveSuccessNotice(null);
    setIsDirty(false);
  };

  const toggleGradeLevel = (grade: GradeLevel) => {
    if (!activeDraft) return;
    const gradeRombels = effectivePoolRombels.filter((r) => Number(r.charAt(0)) === grade);
    if (gradeRombels.length === 0) return;
    const current = activeDraft.rombels || [];
    const allSelected = gradeRombels.every((r) => current.includes(r));
    const nextRombels = allSelected
      ? current.filter((r) => !gradeRombels.includes(r))
      : Array.from(new Set([...current, ...gradeRombels])).sort(compareRombelIds);
    updateActiveDraft((prev) => ({
      ...prev,
      rombels: nextRombels,
      grades: undefined,
      minGrade: undefined,
    }));
    if (!allSelected) {
      setActiveConfigGrade(grade);
    }
  };

  const toggleSingleRombel = (rombel: RombelId) => {
    if (!activeDraft) return;
    const current = activeDraft.rombels || [];
    const exists = current.includes(rombel);
    const nextRombels = exists
      ? current.filter((r) => r !== rombel)
      : Array.from(new Set([...current, rombel])).sort(compareRombelIds);
    updateActiveDraft((prev) => ({
      ...prev,
      rombels: nextRombels,
      grades: undefined,
      minGrade: undefined,
    }));
    if (!exists) {
      setActiveConfigGrade(Number(rombel.charAt(0)) as GradeLevel);
    }
  };

  const handleChangeTpCount = (nextVal: number) => {
    const count = clampTpCount(nextVal);
    updateActiveGradeConfig((prevCfg) => {
      const nextLabels = Array.from({ length: count }, (_, idx) => {
        return prevCfg.tpLabels[idx] || `Tujuan Pembelajaran ${idx + 1}`;
      });
      const nextKktpCounts = normalizeTpKktpCounts(prevCfg.tpKktpCounts, count);
      return { ...prevCfg, tpCount: count, tpLabels: nextLabels, tpKktpCounts: nextKktpCounts };
    });
  };

  const handleChangeTpKktpCount = (tpIdx: number, nextVal: number) => {
    const count = clampKktpCount(nextVal);
    updateActiveGradeConfig((prevCfg) => {
      const current = normalizeTpKktpCounts(prevCfg.tpKktpCounts, prevCfg.tpCount);
      current[tpIdx] = count;
      return { ...prevCfg, tpKktpCounts: current };
    });
  };

  const handleChangeSlmCount = (nextVal: number) => {
    const count = clampSlmCount(nextVal);
    updateActiveGradeConfig((prevCfg) => ({ ...prevCfg, slmCount: count }));
  };

  const handleCopyGradeConfigToAll = () => {
    if (!activeDraft) return;
    updateActiveDraft((prev) => {
      const fullConfigs = buildFullGradeConfigs(prev);
      const source = fullConfigs[activeConfigGrade];
      const sourceKktp = normalizeTpKktpCounts(source.tpKktpCounts, source.tpCount);
      const nextConfigs = {} as Record<GradeLevel, SubjectGradeConfig>;
      for (const lvl of GRADE_LEVELS) {
        nextConfigs[lvl] = {
          tpCount: source.tpCount,
          slmCount: source.slmCount,
          tpLabels: [...source.tpLabels],
          tpKktpCounts: [...sourceKktp],
          teacherName: fullConfigs[lvl].teacherName || '',
        };
      }
      return {
        ...prev,
        tpCount: source.tpCount,
        slmCount: source.slmCount,
        tpLabels: [...source.tpLabels],
        tpKktpCounts: [...sourceKktp],
        gradeConfigs: nextConfigs,
      };
    });
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const seenNames = new Set<string>();
    for (let i = 0; i < drafts.length; i++) {
      const item = drafts[i];
      const trimmedName = item.name.trim();
      if (!trimmedName) {
        setSelectedId(item.id);
        setFormError(`Nama mata pelajaran ke-${i + 1} wajib diisi.`);
        return;
      }
      const lowerName = trimmedName.toLowerCase();
      if (seenNames.has(lowerName)) {
        setSelectedId(item.id);
        setFormError(`Nama mata pelajaran "${trimmedName}" duplikat. Gunakan nama yang berbeda.`);
        return;
      }
      seenNames.add(lowerName);
      if (!item.code.trim()) {
        setSelectedId(item.id);
        setFormError(`Kode mata pelajaran "${trimmedName}" wajib diisi.`);
        return;
      }
      const rombels = item.rombels || [];
      if (rombels.length === 0) {
        setSelectedId(item.id);
        setFormError(`Pilih minimal 1 kelas/rombel untuk "${trimmedName}".`);
        return;
      }
    }

    const normalized: SubjectInfo[] = drafts.map((item, idx) => {
      const cleanName = item.name.trim().slice(0, 100);
      const cleanCode = (item.code.trim() || buildShortCode(cleanName, idx))
        .toUpperCase()
        .slice(0, 16);
      const cleanShort = (item.shortName.trim() || cleanName).slice(0, 40);
      const cleanTeacher = (item.teacherName || '').trim().slice(0, 100);
      const fullConfigs = buildFullGradeConfigs(item);

      const cleanGradeConfigs: Partial<Record<GradeLevel, SubjectGradeConfig>> = {};
      for (const lvl of GRADE_LEVELS) {
        const cfg = fullConfigs[lvl];
        const tpCount = clampTpCount(cfg.tpCount);
        const slmCount = clampSlmCount(cfg.slmCount);
        const tpLabels = Array.from({ length: tpCount }, (_, tIdx) => {
          const lbl = cfg.tpLabels[tIdx]?.trim();
          return (lbl || `Tujuan Pembelajaran ${tIdx + 1}`).slice(0, 80);
        });
        const tpKktpCounts = normalizeTpKktpCounts(cfg.tpKktpCounts, tpCount);
        const gradeTeacher = (cfg.teacherName || '').trim().slice(0, 100);
        cleanGradeConfigs[lvl] = {
          tpCount,
          slmCount,
          tpLabels,
          tpKktpCounts,
          ...(gradeTeacher ? { teacherName: gradeTeacher } : {}),
        };
      }

      const activeGrades = getSubjectActiveGrades(item);
      const primaryGrade = activeGrades[0] || 1;
      const primaryCfg = cleanGradeConfigs[primaryGrade]!;

      return {
        id: item.id,
        code: cleanCode,
        name: cleanName,
        shortName: cleanShort,
        teacherName: cleanTeacher,
        ...(item.authorId || currentUserUid ? { authorId: item.authorId || currentUserUid } : {}),
        rombels: item.rombels && item.rombels.length > 0 ? item.rombels : ALL_ROMBELS,
        tpCount: primaryCfg.tpCount,
        slmCount: primaryCfg.slmCount,
        tpLabels: [...primaryCfg.tpLabels],
        tpKktpCounts: [
          ...(primaryCfg.tpKktpCounts || normalizeTpKktpCounts(undefined, primaryCfg.tpCount)),
        ],
        gradeConfigs: cleanGradeConfigs,
      };
    });

    setFormError(null);
    setSaveSuccessNotice(null);
    setConfirmSaveList(normalized);
  };

  const handleConfirmSave = async () => {
    if (!confirmSaveList || isSaving) return;
    setIsSaving(true);
    try {
      await onSaveSubjects(confirmSaveList);
      setConfirmSaveList(null);
      setIsDirty(false);
      setSaveSuccessNotice(
        `${confirmSaveList.length} mata pelajaran berhasil disimpan dan disinkronkan ke Input Nilai.`,
      );
    } catch {
      setFormError('Gagal menyimpan daftar mata pelajaran ke cloud.');
    } finally {
      setIsSaving(false);
    }
  };

  const activeRombels = activeDraft?.rombels || [];

  return (
    <form onSubmit={handleSubmit} className="space-y-5" data-testid="subject-setup-page">
      {/* Header Halaman Atur Mapel */}
      <section className="bg-white border border-slate-200 rounded-xl p-5 flex flex-col lg:flex-row lg:items-center justify-between gap-4">
        <div className="flex items-start gap-3">
          <div className="w-10 h-10 rounded-lg bg-sky-800 text-white flex items-center justify-center shrink-0">
            <BookOpen className="w-5 h-5" aria-hidden="true" />
          </div>
          <div>
            <h2 className="text-base sm:text-lg font-bold text-slate-900">
              Pengaturan Mata Pelajaran, Guru, Kelas, TP, KKTP &amp; SLM
            </h2>
            <div className="flex flex-wrap items-center gap-x-2 gap-y-1 text-xs text-slate-500 mt-1">
              {isTeacherSignedIn && teacherName && (
                <span className="inline-flex items-center gap-2">
                  <span>Akun: {teacherName}</span>
                  <span aria-hidden="true">·</span>
                </span>
              )}
              <span className="tabular-nums font-medium text-slate-700 whitespace-nowrap">
                {drafts.length} Mata Pelajaran
              </span>
              <span className="inline-flex items-center gap-2 whitespace-nowrap">
                <span aria-hidden="true">·</span>
                <span>
                  {isDirty ? 'Ada perubahan belum disimpan' : 'Tersinkron dengan Input Nilai'}
                </span>
              </span>
            </div>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={onBackToGradebook}
            className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-medium text-slate-700 bg-white border border-slate-300 rounded-lg hover:bg-slate-50 transition-colors whitespace-nowrap shrink-0"
          >
            <ArrowLeft className="w-3.5 h-3.5" aria-hidden="true" />
            Kembali ke Input Nilai
          </button>
          {isDirty && (
            <button
              type="button"
              onClick={handleResetDrafts}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-medium text-slate-700 bg-white border border-slate-300 rounded-lg hover:bg-slate-50 transition-colors whitespace-nowrap shrink-0"
            >
              <RotateCcw className="w-3.5 h-3.5" aria-hidden="true" />
              Reset Perubahan
            </button>
          )}
        </div>
      </section>

      {saveSuccessNotice && (
        <div
          role="status"
          className="bg-emerald-50 border border-emerald-200 text-emerald-900 px-4 py-3 rounded-xl text-xs font-medium flex flex-col sm:flex-row sm:items-center justify-between gap-3"
        >
          <span>{saveSuccessNotice}</span>
          <button
            type="button"
            onClick={onBackToGradebook}
            className="px-3.5 py-1.5 text-xs font-semibold text-white bg-emerald-700 rounded-lg hover:bg-emerald-800 whitespace-nowrap shrink-0 self-start sm:self-auto"
          >
            Buka Input Nilai
          </button>
        </div>
      )}

      {confirmSaveList && (
        <div
          role="region"
          aria-label="Konfirmasi simpan mata pelajaran"
          className="bg-sky-50 border border-sky-300 rounded-xl px-5 py-3.5 flex flex-col sm:flex-row sm:items-center justify-between gap-3"
        >
          <span className="text-xs font-semibold text-sky-950">
            Validasi berhasil. Simpan {confirmSaveList.length} mata pelajaran dan sinkronkan ke cloud?
          </span>
          <div className="flex items-center gap-2 shrink-0">
            <button
              type="button"
              disabled={isSaving}
              onClick={() => setConfirmSaveList(null)}
              className="px-4 py-2 text-xs font-medium text-slate-700 bg-white border border-slate-300 rounded-lg hover:bg-slate-100 whitespace-nowrap shrink-0"
            >
              Kembali Edit
            </button>
            <button
              type="button"
              disabled={isSaving}
              onClick={() => void handleConfirmSave()}
              className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-medium text-white bg-emerald-700 rounded-lg hover:bg-emerald-800 disabled:opacity-50 transition-colors whitespace-nowrap shrink-0"
            >
              <Check className="w-4 h-4" aria-hidden="true" />
              {isSaving ? 'Menyimpan...' : 'Ya, Simpan Mapel'}
            </button>
          </div>
        </div>
      )}

      {/* Workspace 2 Kolom: Daftar Mapel & Editor Detail */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
        {/* Kolom Kiri: Daftar Mata Pelajaran */}
        <section className="lg:col-span-4 bg-white border border-slate-200 rounded-xl p-4 sm:p-5 space-y-4 lg:sticky lg:top-5">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h3 className="text-sm font-semibold text-slate-900">
              Daftar Mata Pelajaran ({drafts.length})
            </h3>
            <div className="flex items-center gap-1.5">
              <button
                type="button"
                onClick={handleStartCustomList}
                className="px-2.5 py-1.5 text-xs font-medium text-slate-700 bg-white border border-slate-300 rounded-lg hover:bg-slate-100 transition-colors whitespace-nowrap shrink-0"
              >
                Mulai dari Kosong
              </button>
              <button
                type="button"
                onClick={handleAddSubject}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-sky-900 bg-sky-50 border border-sky-200 rounded-lg hover:bg-sky-100 transition-colors whitespace-nowrap shrink-0"
              >
                <Plus className="w-3.5 h-3.5" aria-hidden="true" />
                Tambah Mapel
              </button>
            </div>
          </div>

          <div className="space-y-2">
            {drafts.length === 0 ? (
              <div className="p-5 text-center bg-slate-50 border border-dashed border-slate-300 rounded-lg space-y-3">
                <p className="text-xs text-slate-600">
                  Belum ada mata pelajaran. Tambahkan mapel secara manual atau muat template mapel standar SD.
                </p>
                <button
                  type="button"
                  onClick={handleLoadDefaultSubjects}
                  className="w-full px-3 py-2 text-xs font-medium text-sky-900 bg-sky-50 border border-sky-200 rounded-lg hover:bg-sky-100 transition-colors"
                >
                  Muat Template Mapel SD
                </button>
              </div>
            ) : (
              drafts.map((item) => {
                const isSelected = activeDraft?.id === item.id;
                const rombelLabel = formatSubjectRombelsSummary(item, effectivePoolRombels);
                const tpSlmLabel = formatSubjectTpSlmSummary(item);
                return (
                  <div
                    key={item.id}
                    className={`flex items-center justify-between gap-2 p-3 rounded-lg border transition-colors ${
                      isSelected
                        ? 'bg-sky-50/80 border-sky-700 text-slate-900'
                        : 'bg-white border-slate-200 text-slate-800 hover:border-slate-300'
                    }`}
                  >
                    <button
                      type="button"
                      onClick={() => handleSelectSubject(item)}
                      className="flex-1 text-left min-w-0"
                    >
                      <div className="flex items-center gap-2">
                        <span className="text-xs font-mono font-bold text-sky-900 shrink-0">
                          {item.code || 'MP'}
                        </span>
                        <span aria-hidden="true" className="text-slate-300">
                          ·
                        </span>
                        <span className="text-xs font-semibold truncate">
                          {item.name || '(Belum dinamai)'}
                        </span>
                      </div>
                      <div className="text-[11px] text-slate-600 mt-1 truncate">
                        Guru: {item.teacherName?.trim() || 'Belum diisi'}
                      </div>
                      <div className="text-[11px] text-slate-500 mt-0.5 flex flex-wrap items-center gap-x-2 tabular-nums">
                        <span className="truncate">{rombelLabel}</span>
                        <span aria-hidden="true">·</span>
                        <span className="font-mono text-sky-800 font-medium">{tpSlmLabel}</span>
                      </div>
                    </button>
                    <button
                      type="button"
                      onClick={() => setPendingDeleteId(item.id)}
                      aria-label={`Hapus mapel ${item.name || item.code}`}
                      className="p-1.5 text-slate-400 hover:text-rose-700 hover:bg-rose-50 rounded transition-colors shrink-0"
                    >
                      <Trash2 className="w-3.5 h-3.5" aria-hidden="true" />
                    </button>
                  </div>
                );
              })
            )}
          </div>

          {pendingDeleteId && (
            <div className="p-3 bg-rose-50 border border-rose-200 rounded-lg text-xs space-y-2">
              <div className="font-semibold text-rose-900">
                Yakin hapus mapel &quot;{drafts.find((d) => d.id === pendingDeleteId)?.name || 'ini'}&quot;?
              </div>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => handleConfirmDeleteSubject(pendingDeleteId)}
                  className="px-3 py-1.5 font-medium text-white bg-rose-700 rounded-lg hover:bg-rose-800 whitespace-nowrap shrink-0"
                >
                  Ya, Hapus Mapel
                </button>
                <button
                  type="button"
                  onClick={() => setPendingDeleteId(null)}
                  className="px-3 py-1.5 font-medium text-slate-700 bg-white border border-slate-300 rounded-lg hover:bg-slate-50 whitespace-nowrap shrink-0"
                >
                  Batal
                </button>
              </div>
            </div>
          )}
        </section>

        {/* Kolom Kanan: Editor Detail Mata Pelajaran */}
        <section className="lg:col-span-8 bg-white border border-slate-200 rounded-xl p-5 sm:p-6 space-y-7">
          {formError && (
            <div
              role="alert"
              className="bg-rose-50 border border-rose-200 text-rose-900 px-4 py-3 rounded-lg text-sm font-medium"
            >
              {formError}
            </div>
          )}

          {!activeDraft ? (
            <div className="py-14 px-6 text-center border border-dashed border-slate-300 rounded-xl bg-slate-50/50 space-y-3">
              <p className="text-base font-semibold text-slate-800">
                Belum Ada Mata Pelajaran Dipilih
              </p>
              <p className="text-sm text-slate-600 max-w-md mx-auto">
                Klik Tambah Mapel untuk membuat mata pelajaran baru, atau muat template mapel Kurikulum Merdeka SD lalu lengkapi nama guru mapel dan kelasnya.
              </p>
              <div className="flex flex-wrap items-center justify-center gap-2 pt-2">
                <button
                  type="button"
                  onClick={handleAddSubject}
                  className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-medium text-white bg-sky-800 rounded-lg hover:bg-sky-900 whitespace-nowrap shrink-0"
                >
                  <Plus className="w-3.5 h-3.5" aria-hidden="true" />
                  Tambah Mapel
                </button>
                <button
                  type="button"
                  onClick={handleLoadDefaultSubjects}
                  className="px-4 py-2 text-xs font-medium text-sky-900 bg-sky-50 border border-sky-200 rounded-lg hover:bg-sky-100 whitespace-nowrap shrink-0"
                >
                  Muat Template Mapel SD
                </button>
              </div>
            </div>
          ) : (
            <>
              {/* 1. Identitas Mapel */}
              <div className="space-y-4">
                <div>
                  <h3 className="text-base font-semibold text-slate-900">
                    1. Identitas Mata Pelajaran
                  </h3>
                  <p className="text-xs text-slate-600 mt-1">
                    Nama mapel, kode singkat di tabel nilai, dan nama guru mata pelajaran utama.
                  </p>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-12 gap-4">
                  <div className="sm:col-span-8">
                    <label
                      htmlFor="subject-name-input"
                      className="block text-xs font-semibold text-slate-700 mb-1.5"
                    >
                      Nama Mata Pelajaran
                    </label>
                    <input
                      id="subject-name-input"
                      type="text"
                      value={activeDraft.name}
                      onChange={(e) => {
                        const val = e.target.value;
                        updateActiveDraft((prev) => ({
                          ...prev,
                          name: val,
                          shortName: val.slice(0, 32),
                        }));
                      }}
                      placeholder="Contoh: Matematika, Bahasa Indonesia, Seni Rupa"
                      className="w-full h-10 px-3.5 text-sm text-slate-900 bg-white border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-sky-700"
                    />
                  </div>
                  <div className="sm:col-span-4">
                    <label
                      htmlFor="subject-code-input"
                      className="block text-xs font-semibold text-slate-700 mb-1.5"
                    >
                      Kode Singkat
                    </label>
                    <input
                      id="subject-code-input"
                      type="text"
                      maxLength={12}
                      value={activeDraft.code}
                      onChange={(e) =>
                        updateActiveDraft((prev) => ({
                          ...prev,
                          code: e.target.value.toUpperCase(),
                        }))
                      }
                      placeholder="MTK"
                      className="w-full h-10 px-3.5 text-sm font-mono uppercase text-slate-900 bg-white border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-sky-700"
                    />
                  </div>
                  <div className="sm:col-span-12">
                    <label
                      htmlFor="subject-teacher-input"
                      className="block text-xs font-semibold text-slate-700 mb-1.5"
                    >
                      Nama Guru Mata Pelajaran (Utama)
                    </label>
                    <div className="relative">
                      <UserCheck
                        className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none"
                        aria-hidden="true"
                      />
                      <input
                        id="subject-teacher-input"
                        type="text"
                        maxLength={100}
                        value={activeDraft.teacherName || ''}
                        onChange={(e) =>
                          updateActiveDraft((prev) => ({
                            ...prev,
                            teacherName: e.target.value,
                          }))
                        }
                        placeholder="Nama lengkap & gelar guru mapel"
                        className="w-full h-10 pl-10 pr-3.5 text-sm text-slate-900 bg-white border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-sky-700"
                      />
                    </div>
                  </div>
                </div>
              </div>

              {/* 2. Kelas / Rombel yang Diajar */}
              <div className="pt-6 border-t border-slate-200 space-y-4">
                <div className="flex flex-wrap items-start justify-between gap-3">
                  <div>
                    <h3 className="text-base font-semibold text-slate-900 tabular-nums">
                      2. Kelas / Rombel yang Diajar ({activeRombels.length}/{effectivePoolRombels.length})
                    </h3>
                    <p className="text-xs text-slate-600 mt-1">
                      {availableRombels && availableRombels.length > 0
                        ? 'Klik nama kelas (Kelas 1–6) untuk memilih seluruh tingkat, atau klik rombel tertentu.'
                        : 'Belum ada data siswa aktif — rombel menampilkan standar 1A–6D dan akan menyesuaikan setelah impor siswa.'}
                    </p>
                  </div>
                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      onClick={() =>
                        updateActiveDraft((prev) => ({
                          ...prev,
                          rombels: [...effectivePoolRombels],
                          grades: undefined,
                          minGrade: undefined,
                        }))
                      }
                      className="px-3 py-1.5 text-xs font-medium text-sky-900 bg-sky-50 border border-sky-200 rounded-lg hover:bg-sky-100 whitespace-nowrap shrink-0"
                    >
                      Pilih Semua
                    </button>
                    <button
                      type="button"
                      onClick={() =>
                        updateActiveDraft((prev) => ({
                          ...prev,
                          rombels: [],
                          grades: undefined,
                          minGrade: undefined,
                        }))
                      }
                      className="px-3 py-1.5 text-xs font-medium text-slate-700 bg-white border border-slate-300 rounded-lg hover:bg-slate-50 whitespace-nowrap shrink-0"
                    >
                      Kosongkan
                    </button>
                  </div>
                </div>

                <div className="border border-slate-200 rounded-xl divide-y divide-slate-200 overflow-hidden">
                  {GRADE_LEVELS.map((lvl) => {
                    const gradeRombels = Array.from(
                      new Set([
                        ...effectivePoolRombels.filter((r) => Number(r.charAt(0)) === lvl),
                        ...activeRombels.filter((r) => Number(r.charAt(0)) === lvl),
                      ]),
                    ).sort(compareRombelIds);
                    const allChecked =
                      gradeRombels.length > 0 && gradeRombels.every((r) => activeRombels.includes(r));
                    return (
                      <div
                        key={lvl}
                        className="flex flex-wrap items-center justify-between gap-3 px-4 py-2.5 bg-white hover:bg-slate-50/60 transition-colors"
                      >
                        <button
                          type="button"
                          disabled={gradeRombels.length === 0}
                          onClick={() => toggleGradeLevel(lvl)}
                          className={`text-xs font-semibold px-3 py-1.5 rounded-lg transition-colors whitespace-nowrap shrink-0 ${
                            gradeRombels.length === 0
                              ? 'bg-slate-100 text-slate-400 cursor-not-allowed'
                              : allChecked
                                ? 'bg-sky-800 text-white'
                                : 'bg-slate-100 text-slate-800 hover:bg-slate-200'
                          }`}
                        >
                          Kelas {lvl}
                        </button>
                        <div className="flex flex-wrap items-center justify-end gap-1.5">
                          {gradeRombels.length === 0 ? (
                            <span className="text-xs text-slate-500">Belum ada rombel</span>
                          ) : (
                            gradeRombels.map((rombel) => {
                              const checked = activeRombels.includes(rombel);
                              return (
                                <label
                                  key={rombel}
                                  className={`inline-flex items-center justify-center min-w-[2.5rem] h-8 px-2.5 text-xs font-mono rounded-lg border cursor-pointer select-none transition-colors ${
                                    checked
                                      ? 'bg-sky-50 border-sky-700 text-sky-900 font-semibold'
                                      : 'bg-white border-slate-200 text-slate-600 hover:border-slate-300'
                                  }`}
                                >
                                  <input
                                    type="checkbox"
                                    checked={checked}
                                    onChange={() => toggleSingleRombel(rombel)}
                                    className="sr-only"
                                    aria-label={`Rombel ${rombel}`}
                                  />
                                  {rombel}
                                </label>
                              );
                            })
                          )}
                        </div>
                      </div>
                    );
                  })}
                </div>
              </div>

              {/* 3. Pengaturan TP, KKTP, SLM & Guru per Tingkat */}
              <div className="pt-6 border-t border-slate-200 space-y-5">
                <div className="flex flex-wrap items-start justify-between gap-3">
                  <div>
                    <h3 className="text-base font-semibold text-slate-900">
                      3. Pengaturan TP, KKTP, SLM &amp; Guru per Tingkat
                    </h3>
                    <p className="text-xs text-slate-600 mt-1">
                      Pilih tab tingkat kelas di bawah untuk mengatur jumlah TP, KKTP tiap TP, SLM, dan guru khusus tingkat tersebut.
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={handleCopyGradeConfigToAll}
                    className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium text-sky-900 bg-sky-50 border border-sky-200 rounded-lg hover:bg-sky-100 transition-colors whitespace-nowrap shrink-0"
                  >
                    <Copy className="w-3.5 h-3.5" aria-hidden="true" />
                    Samakan ke Semua Tingkat
                  </button>
                </div>

                {/* Tab Tingkat Kelas */}
                <div
                  role="tablist"
                  aria-label="Pilih Tingkat Kelas untuk TP dan SLM"
                  className="grid grid-cols-3 sm:grid-cols-6 gap-2"
                >
                  {GRADE_LEVELS.map((lvl) => {
                    const cfg =
                      activeDraft.gradeConfigs?.[lvl] || resolveSubjectForRombel(activeDraft, lvl);
                    const isGradeActiveInSubject = activeRombels.some(
                      (r) => Number(r.charAt(0)) === lvl,
                    );
                    const isSelectedTab = activeConfigGrade === lvl;
                    return (
                      <button
                        key={lvl}
                        type="button"
                        role="tab"
                        aria-selected={isSelectedTab}
                        onClick={() => setActiveConfigGrade(lvl)}
                        className={`px-3 py-2.5 rounded-xl border text-left transition-colors ${
                          isSelectedTab
                            ? 'bg-sky-800 border-sky-800 text-white'
                            : isGradeActiveInSubject
                              ? 'bg-white border-slate-300 text-slate-900 hover:border-sky-600'
                              : 'bg-slate-50 border-slate-200 text-slate-600 hover:border-slate-300'
                        }`}
                      >
                        <div className="flex items-center justify-between gap-1">
                          <span className="text-sm font-semibold whitespace-nowrap">Kelas {lvl}</span>
                          {!isSelectedTab && isGradeActiveInSubject && (
                            <span className="text-[11px] font-medium text-sky-800">Aktif</span>
                          )}
                        </div>
                        <div
                          className={`text-xs font-mono tabular-nums mt-0.5 whitespace-nowrap ${
                            isSelectedTab
                              ? 'text-sky-100'
                              : isGradeActiveInSubject
                                ? 'text-slate-600'
                                : 'text-slate-500'
                          }`}
                        >
                          {cfg.tpCount} TP · {cfg.slmCount} SLM
                        </div>
                      </button>
                    );
                  })}
                </div>

                {/* Detail Konfigurasi Tingkat Aktif (Target Redesign Utama) */}
                {(() => {
                  const activeGradeRombels = activeRombels
                    .filter((r) => Number(r.charAt(0)) === activeConfigGrade)
                    .sort(compareRombelIds);
                  const hasPoolRombelsForActiveGrade = effectivePoolRombels.some(
                    (r) => Number(r.charAt(0)) === activeConfigGrade,
                  );
                  return (
                    <div className="pt-5 border-t border-slate-200 space-y-6">
                      {/* Ringkasan Tingkat Terpilih */}
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <div>
                          <h4 className="text-sm font-semibold text-slate-900">
                            Detail Pengaturan Kelas {activeConfigGrade}
                          </h4>
                          <p className="text-xs text-slate-600 mt-0.5">
                            {activeGradeRombels.length > 0
                              ? `Berlaku untuk rombel: ${activeGradeRombels.join(', ')}`
                              : `Kelas ${activeConfigGrade} belum dicentang di bagian rombel di atas.`}
                          </p>
                        </div>
                        {activeGradeRombels.length === 0 && hasPoolRombelsForActiveGrade && (
                          <button
                            type="button"
                            onClick={() => toggleGradeLevel(activeConfigGrade)}
                            className="px-3 py-1.5 text-xs font-medium text-sky-900 bg-sky-50 border border-sky-200 rounded-lg hover:bg-sky-100 whitespace-nowrap shrink-0"
                          >
                            Aktifkan Kelas {activeConfigGrade}
                          </button>
                        )}
                      </div>

                      {/* Baris Kontrol Utama: Jumlah TP, Jumlah SLM, & Guru Kelas */}
                      <div className="grid grid-cols-1 md:grid-cols-12 gap-4 items-end">
                        <div className="md:col-span-3">
                          <label
                            htmlFor="subject-tp-count"
                            className="block text-xs font-semibold text-slate-800 mb-1.5"
                          >
                            Jumlah TP (1–10)
                          </label>
                          <div className="inline-flex items-center border border-slate-300 rounded-lg overflow-hidden bg-white h-10">
                            <button
                              type="button"
                              onClick={() => handleChangeTpCount(activeGradeConfig.tpCount - 1)}
                              disabled={activeGradeConfig.tpCount <= 1}
                              aria-label={`Kurangi jumlah TP Kelas ${activeConfigGrade}`}
                              className="w-10 h-full flex items-center justify-center text-base font-semibold text-slate-700 hover:bg-slate-100 disabled:opacity-40 transition-colors"
                            >
                              -
                            </button>
                            <input
                              id="subject-tp-count"
                              type="number"
                              min={1}
                              max={10}
                              value={activeGradeConfig.tpCount}
                              onChange={(e) => handleChangeTpCount(Number(e.target.value) || 1)}
                              className="w-12 h-full text-center font-mono tabular-nums text-sm font-semibold text-slate-900 border-x border-slate-200 focus:outline-none"
                            />
                            <button
                              type="button"
                              onClick={() => handleChangeTpCount(activeGradeConfig.tpCount + 1)}
                              disabled={activeGradeConfig.tpCount >= 10}
                              aria-label={`Tambah jumlah TP Kelas ${activeConfigGrade}`}
                              className="w-10 h-full flex items-center justify-center text-base font-semibold text-slate-700 hover:bg-slate-100 disabled:opacity-40 transition-colors"
                            >
                              +
                            </button>
                          </div>
                        </div>

                        <div className="md:col-span-3">
                          <label
                            htmlFor="subject-slm-count"
                            className="block text-xs font-semibold text-slate-800 mb-1.5"
                          >
                            Jumlah SLM (0–8)
                          </label>
                          <div className="inline-flex items-center border border-slate-300 rounded-lg overflow-hidden bg-white h-10">
                            <button
                              type="button"
                              onClick={() => handleChangeSlmCount(activeGradeConfig.slmCount - 1)}
                              disabled={activeGradeConfig.slmCount <= 0}
                              aria-label={`Kurangi jumlah SLM Kelas ${activeConfigGrade}`}
                              className="w-10 h-full flex items-center justify-center text-base font-semibold text-slate-700 hover:bg-slate-100 disabled:opacity-40 transition-colors"
                            >
                              -
                            </button>
                            <input
                              id="subject-slm-count"
                              type="number"
                              min={0}
                              max={8}
                              value={activeGradeConfig.slmCount}
                              onChange={(e) => handleChangeSlmCount(Number(e.target.value) || 0)}
                              className="w-12 h-full text-center font-mono tabular-nums text-sm font-semibold text-slate-900 border-x border-slate-200 focus:outline-none"
                            />
                            <button
                              type="button"
                              onClick={() => handleChangeSlmCount(activeGradeConfig.slmCount + 1)}
                              disabled={activeGradeConfig.slmCount >= 8}
                              aria-label={`Tambah jumlah SLM Kelas ${activeConfigGrade}`}
                              className="w-10 h-full flex items-center justify-center text-base font-semibold text-slate-700 hover:bg-slate-100 disabled:opacity-40 transition-colors"
                            >
                              +
                            </button>
                          </div>
                        </div>

                        <div className="md:col-span-6">
                          <label
                            htmlFor="subject-grade-teacher-input"
                            className="block text-xs font-semibold text-slate-800 mb-1.5"
                          >
                            Guru Mapel Kelas {activeConfigGrade} (Opsional)
                          </label>
                          <input
                            id="subject-grade-teacher-input"
                            type="text"
                            maxLength={100}
                            value={activeGradeConfig.teacherName || ''}
                            onChange={(e) => {
                              const val = e.target.value;
                              updateActiveGradeConfig((prevCfg) => ({
                                ...prevCfg,
                                teacherName: val,
                              }));
                            }}
                            placeholder={
                              activeDraft.teacherName?.trim()
                                ? `Mengikuti guru utama: ${activeDraft.teacherName.trim()}`
                                : 'Isi jika guru kelas ini berbeda dari guru utama'
                            }
                            className="w-full h-10 px-3.5 text-sm text-slate-900 bg-white border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-sky-700"
                          />
                        </div>
                      </div>

                      {/* Daftar Terpadu Tujuan Pembelajaran (TP) & KKTP per TP */}
                      <div className="space-y-2.5">
                        <div className="flex flex-wrap items-baseline justify-between gap-2">
                          <h5 className="text-xs font-semibold text-slate-800">
                            Daftar Tujuan Pembelajaran (TP) &amp; Jumlah KKTP — Kelas {activeConfigGrade}
                          </h5>
                          <span className="text-xs text-slate-600">
                            Jika KKTP &gt; 1, nilai TP dihitung otomatis dari rata-rata KKTP-nya.
                          </span>
                        </div>

                        <div className="border border-slate-200 rounded-xl overflow-hidden bg-white divide-y divide-slate-200">
                          <div className="hidden sm:grid sm:grid-cols-12 gap-3 px-4 py-2.5 bg-slate-50 text-xs font-semibold text-slate-700">
                            <div className="sm:col-span-2">Kode</div>
                            <div className="sm:col-span-5">Nama / Topik TP (Opsional)</div>
                            <div className="sm:col-span-3">Jumlah KKTP (1–8)</div>
                            <div className="sm:col-span-2 text-right">Hitungan Nilai</div>
                          </div>

                          {Array.from({ length: activeGradeConfig.tpCount }, (_, tIdx) => {
                            const kktpVal = activeGradeConfig.tpKktpCounts?.[tIdx] ?? 1;
                            return (
                              <div
                                key={tIdx}
                                className="grid grid-cols-1 sm:grid-cols-12 gap-3 px-4 py-3 items-center hover:bg-slate-50/50 transition-colors"
                              >
                                <div className="sm:col-span-2 flex items-center justify-between sm:justify-start gap-2">
                                  <span className="inline-flex items-center px-2.5 py-1 rounded-md bg-sky-50 border border-sky-200 text-xs font-mono font-semibold text-sky-900 tabular-nums">
                                    TP {tIdx + 1}
                                  </span>
                                  <span className="sm:hidden text-xs font-medium text-slate-600 tabular-nums">
                                    {kktpVal > 1 ? `Rata-rata ${kktpVal} KKTP` : '1 nilai langsung'}
                                  </span>
                                </div>

                                <div className="sm:col-span-5">
                                  <label htmlFor={`tp-label-${tIdx}`} className="sr-only">
                                    Nama TP {tIdx + 1} (Kelas {activeConfigGrade})
                                  </label>
                                  <input
                                    id={`tp-label-${tIdx}`}
                                    type="text"
                                    value={activeGradeConfig.tpLabels[tIdx] || ''}
                                    onChange={(e) => {
                                      const val = e.target.value;
                                      updateActiveGradeConfig((prevCfg) => {
                                        const nextLabels = Array.from(
                                          { length: prevCfg.tpCount },
                                          (_, i) =>
                                            prevCfg.tpLabels[i] || `Tujuan Pembelajaran ${i + 1}`,
                                        );
                                        nextLabels[tIdx] = val;
                                        return { ...prevCfg, tpLabels: nextLabels };
                                      });
                                    }}
                                    placeholder={`Tujuan Pembelajaran ${tIdx + 1}`}
                                    className="w-full h-9 px-3 text-sm text-slate-900 bg-white border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-sky-700"
                                  />
                                </div>

                                <div className="sm:col-span-3 flex items-center justify-between sm:justify-start gap-2">
                                  <span className="sm:hidden text-xs font-medium text-slate-700">
                                    Jumlah KKTP:
                                  </span>
                                  <div className="inline-flex items-center border border-slate-300 rounded-lg overflow-hidden bg-white h-9">
                                    <button
                                      type="button"
                                      onClick={() => handleChangeTpKktpCount(tIdx, kktpVal - 1)}
                                      disabled={kktpVal <= 1}
                                      aria-label={`Kurangi KKTP TP ${tIdx + 1} Kelas ${activeConfigGrade}`}
                                      className="w-9 h-full flex items-center justify-center text-sm font-semibold text-slate-700 hover:bg-slate-100 disabled:opacity-40 transition-colors"
                                    >
                                      -
                                    </button>
                                    <span className="w-9 text-center font-mono tabular-nums text-sm font-semibold text-sky-900 border-x border-slate-200">
                                      {kktpVal}
                                    </span>
                                    <button
                                      type="button"
                                      onClick={() => handleChangeTpKktpCount(tIdx, kktpVal + 1)}
                                      disabled={kktpVal >= 8}
                                      aria-label={`Tambah KKTP TP ${tIdx + 1} Kelas ${activeConfigGrade}`}
                                      className="w-9 h-full flex items-center justify-center text-sm font-semibold text-slate-700 hover:bg-slate-100 disabled:opacity-40 transition-colors"
                                    >
                                      +
                                    </button>
                                  </div>
                                </div>

                                <div className="hidden sm:block sm:col-span-2 text-right text-xs tabular-nums">
                                  {kktpVal > 1 ? (
                                    <span className="font-medium text-sky-800">
                                      Rata-rata {kktpVal} KKTP
                                    </span>
                                  ) : (
                                    <span className="text-slate-600">1 nilai langsung</span>
                                  )}
                                </div>
                              </div>
                            );
                          })}
                        </div>
                      </div>
                    </div>
                  );
                })()}
              </div>
            </>
          )}
        </section>
      </div>

      {/* Footer Aksi Halaman */}
      <section className="bg-white border border-slate-200 rounded-xl px-5 py-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <span className="text-xs text-slate-600">
          {isAdmin
            ? 'Kolom TP, KKTP, SLM, dan nama guru mapel pada halaman Input Nilai otomatis menyesuaikan setiap tingkat kelas.'
            : 'Anda hanya dapat mengelola & mengisi nilai untuk mata pelajaran tanggung jawab Anda sendiri.'}
        </span>
        <div className="flex flex-wrap items-center gap-2 shrink-0">
          <button
            type="button"
            onClick={onBackToGradebook}
            className="px-4 py-2 text-xs font-medium text-slate-700 bg-white border border-slate-300 rounded-lg hover:bg-slate-50 whitespace-nowrap shrink-0"
          >
            Kembali ke Input Nilai
          </button>
          <button
            type="submit"
            className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-medium text-white bg-sky-800 rounded-lg hover:bg-sky-900 transition-colors whitespace-nowrap shrink-0"
          >
            <Check className="w-4 h-4" aria-hidden="true" />
            Simpan &amp; Sinkronkan ke Input Nilai
          </button>
        </div>
      </section>
    </form>
  );
};
