import React, { useEffect, useMemo, useState } from 'react';
import { BookOpen, Check, Copy, Plus, Trash2, UserCheck, X } from 'lucide-react';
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

interface SubjectSetupModalProps {
  isOpen: boolean;
  subjects: SubjectInfo[];
  allExistingSubjectIds?: string[];
  availableRombels?: RombelId[];
  isTeacherSignedIn: boolean;
  isAdmin?: boolean;
  currentUserUid?: string;
  teacherName?: string | null;
  onClose: () => void;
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

export const SubjectSetupModal: React.FC<SubjectSetupModalProps> = ({
  isOpen,
  subjects,
  allExistingSubjectIds = [],
  availableRombels,
  isTeacherSignedIn,
  isAdmin = true,
  currentUserUid,
  teacherName,
  onClose,
  onSaveSubjects,
}) => {
  const [drafts, setDrafts] = useState<SubjectInfo[]>([]);
  const [selectedId, setSelectedId] = useState<string>('');
  const [activeConfigGrade, setActiveConfigGrade] = useState<GradeLevel>(1);
  const [formError, setFormError] = useState<string | null>(null);
  const [showTpNames, setShowTpNames] = useState(false);
  const [pendingDeleteId, setPendingDeleteId] = useState<string | null>(null);
  const [confirmSaveList, setConfirmSaveList] = useState<SubjectInfo[] | null>(null);
  const [isSaving, setIsSaving] = useState(false);

  const effectivePoolRombels = useMemo(
    () =>
      availableRombels && availableRombels.length > 0
        ? [...availableRombels].sort(compareRombelIds)
        : ALL_ROMBELS,
    [availableRombels],
  );

  useEffect(() => {
    if (!isOpen) return;
    const ownedSubjects = isAdmin
      ? subjects
      : subjects.filter((s) => !s.authorId || (currentUserUid && s.authorId === currentUserUid));
    const cloned = ownedSubjects.map((s) => {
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
    setDrafts(cloned);
    const first = cloned[0];
    setSelectedId(first?.id || '');
    setActiveConfigGrade(first ? getSubjectActiveGrades(first)[0] : 1);
    setFormError(null);
    setShowTpNames(false);
    setPendingDeleteId(null);
    setConfirmSaveList(null);
    setIsSaving(false);
  }, [isOpen, subjects, effectivePoolRombels, isAdmin, currentUserUid]);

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

  if (!isOpen) return null;

  const handleSelectSubject = (item: SubjectInfo) => {
    setSelectedId(item.id);
    const activeGrades = getSubjectActiveGrades(item);
    setActiveConfigGrade(activeGrades[0] || 1);
    setFormError(null);
  };

  const updateActiveDraft = (updater: (prev: SubjectInfo) => SubjectInfo) => {
    if (!activeDraft) return;
    setFormError(null);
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
    setFormError(null);
    setConfirmSaveList(null);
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
    setFormError(null);
    setConfirmSaveList(null);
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
    setFormError(null);
    setConfirmSaveList(null);
  };

  const handleConfirmDeleteSubject = (id: string) => {
    const next = drafts.filter((d) => d.id !== id);
    setDrafts(next);
    setPendingDeleteId(null);
    setConfirmSaveList(null);
    if (selectedId === id) {
      if (next[0]) {
        setSelectedId(next[0].id);
        setActiveConfigGrade(getSubjectActiveGrades(next[0])[0] || 1);
      } else {
        setSelectedId('');
      }
    }
    setFormError(null);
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
        tpKktpCounts: [...(primaryCfg.tpKktpCounts || normalizeTpKktpCounts(undefined, primaryCfg.tpCount))],
        gradeConfigs: cleanGradeConfigs,
      };
    });

    setFormError(null);
    setConfirmSaveList(normalized);
  };

  const handleConfirmSave = async () => {
    if (!confirmSaveList || isSaving) return;
    setIsSaving(true);
    try {
      await onSaveSubjects(confirmSaveList);
      setConfirmSaveList(null);
    } catch {
      setFormError('Gagal menyimpan daftar mata pelajaran ke cloud.');
    } finally {
      setIsSaving(false);
    }
  };

  const activeRombels = activeDraft?.rombels || [];

  return (
    <div
      className="fixed inset-0 z-50 bg-slate-900/50 flex items-center justify-center p-3 sm:p-6 overflow-y-auto"
      role="dialog"
      aria-modal="true"
      aria-labelledby="subject-setup-title"
    >
      <form
        onSubmit={handleSubmit}
        className="bg-white border border-slate-200 rounded-xl shadow-xl w-full max-w-5xl max-h-[92vh] flex flex-col overflow-hidden"
      >
        {/* Header */}
        <div className="px-5 py-4 border-b border-slate-200 flex items-start justify-between gap-4 bg-slate-50">
          <div className="flex items-start gap-3">
            <div className="w-9 h-9 rounded-lg bg-sky-800 text-white flex items-center justify-center shrink-0 mt-0.5">
              <BookOpen className="w-4 h-4" aria-hidden="true" />
            </div>
            <div>
              <h2 id="subject-setup-title" className="text-base font-bold text-slate-900">
                Tanggung Jawab Mengajar: Mapel, Guru, Kelas, TP &amp; SLM per Tingkat
              </h2>
              <p className="text-xs text-slate-600 mt-0.5">
                {isTeacherSignedIn && teacherName ? `Akun Login: ${teacherName} · ` : ''}
                Atur nama guru mapel, kelas/rombel yang diajar, serta jumlah TP dan SLM yang dapat berbeda untuk setiap tingkat (Kelas 1–6).
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Tutup pengaturan mapel"
            className="p-1.5 text-slate-500 hover:text-slate-800 hover:bg-slate-200/70 rounded-lg transition-colors"
          >
            <X className="w-4 h-4" aria-hidden="true" />
          </button>
        </div>

        {/* Body */}
        <div className="flex-1 min-h-0 overflow-y-auto lg:overflow-hidden grid grid-cols-1 lg:grid-cols-12 divide-y lg:divide-y-0 lg:divide-x divide-slate-200">
          {/* Left column: Subject List */}
          <div className="lg:col-span-5 p-4 flex flex-col gap-3 bg-slate-50/50 lg:min-h-0 lg:overflow-hidden">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <span className="text-xs font-semibold text-slate-700 uppercase tracking-wide">
                Mapel Tanggung Jawab ({drafts.length})
              </span>
              <div className="flex items-center gap-1.5">
                <button
                  type="button"
                  onClick={handleStartCustomList}
                  className="px-2.5 py-1.5 text-[11px] font-medium text-slate-700 bg-white border border-slate-300 rounded-lg hover:bg-slate-100 transition-colors"
                >
                  Mulai dari Kosong
                </button>
                <button
                  type="button"
                  onClick={handleAddSubject}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-white bg-sky-800 rounded-lg hover:bg-sky-900 transition-colors"
                >
                  <Plus className="w-3.5 h-3.5" aria-hidden="true" />
                  Tambah Mapel
                </button>
              </div>
            </div>

            <div className="space-y-1.5 max-h-[280px] lg:max-h-none lg:flex-1 overflow-y-auto pr-1">
              {drafts.length === 0 ? (
                <div className="p-4 text-center bg-white border border-dashed border-slate-300 rounded-lg space-y-2.5">
                  <p className="text-xs text-slate-600">
                    Belum ada mata pelajaran. Tambahkan mapel secara manual atau muat daftar mapel standar SD.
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
                    className={`flex items-center justify-between gap-2 p-2.5 rounded-lg border transition-colors ${
                      isSelected
                        ? 'bg-sky-50 border-sky-700 text-slate-900'
                        : 'bg-white border-slate-200 text-slate-800 hover:border-slate-300'
                    }`}
                  >
                    <button
                      type="button"
                      onClick={() => handleSelectSubject(item)}
                      className="flex-1 text-left min-w-0"
                    >
                      <div className="flex items-center gap-2">
                        <span className="text-[11px] font-mono font-bold px-1.5 py-0.5 bg-slate-100 border border-slate-200 rounded text-slate-700 shrink-0">
                          {item.code || 'MP'}
                        </span>
                        <span className="text-xs font-semibold truncate">
                          {item.name || '(Belum dinamai)'}
                        </span>
                      </div>
                      <div className="text-[11px] text-slate-600 mt-1 truncate">
                        Guru: {item.teacherName?.trim() || 'Belum diisi'}
                      </div>
                      <div className="text-[11px] text-slate-500 mt-0.5 flex flex-wrap items-center gap-x-2">
                        <span className="truncate">{rombelLabel}</span>
                        <span>·</span>
                        <span className="font-mono text-sky-800 font-medium">{tpSlmLabel}</span>
                      </div>
                    </button>
                    <button
                      type="button"
                      onClick={() => setPendingDeleteId(item.id)}
                      aria-label={`Hapus mapel ${item.name}`}
                      className="p-1.5 text-slate-400 hover:text-rose-700 hover:bg-rose-50 rounded transition-colors shrink-0"
                    >
                      <Trash2 className="w-3.5 h-3.5" aria-hidden="true" />
                    </button>
                  </div>
                );
              }))}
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
                    className="px-2.5 py-1 font-medium text-white bg-rose-700 rounded hover:bg-rose-800"
                  >
                    Ya, Hapus Mapel
                  </button>
                  <button
                    type="button"
                    onClick={() => setPendingDeleteId(null)}
                    className="px-2.5 py-1 font-medium text-slate-700 bg-white border border-slate-300 rounded hover:bg-slate-50"
                  >
                    Batal
                  </button>
                </div>
              </div>
            )}
          </div>

          {/* Right column: Active Subject Detail Editor */}
          <div className="lg:col-span-7 p-4 sm:p-5 space-y-4 lg:overflow-y-auto lg:min-h-0">
            {formError && (
              <div
                role="alert"
                className="bg-rose-50 border border-rose-200 text-rose-900 px-3.5 py-2.5 rounded-lg text-xs font-medium"
              >
                {formError}
              </div>
            )}

            {!activeDraft && (
              <div className="py-10 px-6 text-center border border-dashed border-slate-300 rounded-xl bg-slate-50/50 space-y-3">
                <p className="text-sm font-semibold text-slate-800">
                  Belum Ada Mata Pelajaran Dipilih
                </p>
                <p className="text-xs text-slate-500 max-w-md mx-auto">
                  Klik Tambah Mapel untuk membuat mata pelajaran baru, atau muat template mapel Kurikulum Merdeka SD lalu lengkapi nama guru mapel dan kelasnya.
                </p>
                <div className="flex flex-wrap items-center justify-center gap-2 pt-1">
                  <button
                    type="button"
                    onClick={handleAddSubject}
                    className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-medium text-white bg-sky-800 rounded-lg hover:bg-sky-900"
                  >
                    <Plus className="w-3.5 h-3.5" aria-hidden="true" />
                    Tambah Mapel
                  </button>
                  <button
                    type="button"
                    onClick={handleLoadDefaultSubjects}
                    className="px-3.5 py-2 text-xs font-medium text-sky-900 bg-sky-50 border border-sky-200 rounded-lg hover:bg-sky-100"
                  >
                    Muat Template Mapel SD
                  </button>
                </div>
              </div>
            )}

            {activeDraft && (
              <>
                <div className="grid grid-cols-1 sm:grid-cols-12 gap-3">
                  <div className="sm:col-span-8">
                    <label
                      htmlFor="subject-name-input"
                      className="block text-xs font-semibold text-slate-700 mb-1"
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
                      className="w-full h-9 px-3 text-sm bg-white border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-sky-700"
                    />
                  </div>
                  <div className="sm:col-span-4">
                    <label
                      htmlFor="subject-code-input"
                      className="block text-xs font-semibold text-slate-700 mb-1"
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
                      className="w-full h-9 px-3 text-sm font-mono uppercase bg-white border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-sky-700"
                    />
                  </div>
                  <div className="sm:col-span-12">
                    <label
                      htmlFor="subject-teacher-input"
                      className="block text-xs font-semibold text-slate-700 mb-1"
                    >
                      Nama Guru Mata Pelajaran (Utama)
                    </label>
                    <div className="relative">
                      <UserCheck
                        className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none"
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
                        className="w-full h-9 pl-9 pr-3 text-sm bg-white border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-sky-700"
                      />
                    </div>
                  </div>
                </div>

                {/* Target Classes & Rombels */}
                <div className="space-y-2.5">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div>
                      <div className="text-xs font-semibold text-slate-800">
                        Kelas / Rombel yang Diajar ({activeRombels.length}/{effectivePoolRombels.length} dipilih)
                      </div>
                      <p className="text-[11px] text-slate-500">
                        {availableRombels && availableRombels.length > 0
                          ? 'Klik tingkat kelas (Kelas 1–6) atau centang rombel spesifik sesuai data siswa aktif.'
                          : 'Belum ada data siswa aktif — pilihan menampilkan rombel standar (1A–6D) dan akan menyesuaikan setelah impor siswa.'}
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
                        className="px-2.5 py-1 text-[11px] font-medium text-sky-800 bg-sky-50 border border-sky-200 rounded hover:bg-sky-100"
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
                        className="px-2.5 py-1 text-[11px] font-medium text-slate-600 bg-white border border-slate-300 rounded hover:bg-slate-50"
                      >
                        Kosongkan
                      </button>
                    </div>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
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
                          className="flex items-center justify-between gap-2 px-3 py-2 bg-white border border-slate-200 rounded-lg"
                        >
                          <button
                            type="button"
                            disabled={gradeRombels.length === 0}
                            onClick={() => toggleGradeLevel(lvl)}
                            className={`text-xs font-semibold px-2 py-1 rounded transition-colors shrink-0 ${
                              gradeRombels.length === 0
                                ? 'bg-slate-50 text-slate-400 cursor-not-allowed'
                                : allChecked
                                  ? 'bg-sky-800 text-white'
                                  : 'bg-slate-100 text-slate-700 hover:bg-slate-200'
                            }`}
                          >
                            Kelas {lvl}
                          </button>
                          <div className="flex flex-wrap items-center justify-end gap-1.5">
                            {gradeRombels.length === 0 ? (
                              <span className="text-[11px] text-slate-400">Belum ada rombel</span>
                            ) : (
                              gradeRombels.map((rombel) => {
                                const checked = activeRombels.includes(rombel);
                                return (
                                  <label
                                    key={rombel}
                                    className={`inline-flex items-center gap-1 px-2 py-1 text-xs font-mono rounded border cursor-pointer select-none transition-colors ${
                                      checked
                                        ? 'bg-sky-50 border-sky-700 text-sky-900 font-semibold'
                                        : 'bg-white border-slate-200 text-slate-500 hover:border-slate-300'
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

                {/* Per-Grade TP, SLM & Teacher Override Configuration */}
                <div className="p-3.5 bg-slate-50 border border-slate-200 rounded-lg space-y-3.5">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div>
                      <div className="text-xs font-semibold text-slate-900">
                        Pengaturan TP, SLM &amp; Guru per Tingkat Kelas
                      </div>
                      <p className="text-[11px] text-slate-500">
                        Pilih tingkat kelas untuk membedakan jumlah TP, SLM, dan nama guru mapelnya.
                      </p>
                    </div>
                    <button
                      type="button"
                      onClick={handleCopyGradeConfigToAll}
                      className="inline-flex items-center gap-1.5 px-2.5 py-1 text-[11px] font-medium text-sky-800 bg-white border border-sky-200 rounded hover:bg-sky-50"
                    >
                      <Copy className="w-3 h-3" aria-hidden="true" />
                      Samakan TP &amp; SLM ke Semua Tingkat
                    </button>
                  </div>

                  {/* Grade level selector grid */}
                  <div
                    role="tablist"
                    aria-label="Pilih Tingkat Kelas untuk TP dan SLM"
                    className="grid grid-cols-3 sm:grid-cols-6 gap-1.5"
                  >
                    {GRADE_LEVELS.map((lvl) => {
                      const cfg = activeDraft.gradeConfigs?.[lvl] || resolveSubjectForRombel(activeDraft, lvl);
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
                          className={`px-2 py-1.5 rounded-lg border text-center transition-colors ${
                            isSelectedTab
                              ? 'bg-sky-800 border-sky-800 text-white shadow-sm'
                              : isGradeActiveInSubject
                                ? 'bg-white border-slate-300 text-slate-800 hover:border-sky-600'
                                : 'bg-slate-100/70 border-slate-200 text-slate-400 hover:text-slate-600'
                          }`}
                        >
                          <div className="text-xs font-semibold">Kelas {lvl}</div>
                          <div
                            className={`text-[10px] font-mono mt-0.5 ${
                              isSelectedTab
                                ? 'text-sky-100'
                                : isGradeActiveInSubject
                                  ? 'text-sky-800'
                                  : 'text-slate-400'
                            }`}
                          >
                            {cfg.tpCount} TP · {cfg.slmCount} SLM
                          </div>
                        </button>
                      );
                    })}
                  </div>

                  {/* Active Grade Config Controls */}
                  <div className="bg-white border border-slate-200 rounded-lg p-3.5 space-y-3.5">
                    <div className="text-xs font-semibold text-sky-900">
                      Konfigurasi Tingkat Kelas {activeConfigGrade}
                    </div>

                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                      <div>
                        <label
                          htmlFor="subject-tp-count"
                          className="block text-xs font-semibold text-slate-800 mb-1"
                        >
                          Jumlah TP — Kelas {activeConfigGrade}
                        </label>
                        <p className="text-[11px] text-slate-500 mb-2">
                          Kolom TP 1 s.d. TP {activeGradeConfig.tpCount} (maks. 10)
                        </p>
                        <div className="flex items-center gap-2">
                          <button
                            type="button"
                            onClick={() => handleChangeTpCount(activeGradeConfig.tpCount - 1)}
                            aria-label={`Kurangi jumlah TP Kelas ${activeConfigGrade}`}
                            className="w-9 h-9 border border-slate-300 bg-white rounded-lg text-sm font-bold text-slate-700 hover:bg-slate-100"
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
                            className="w-16 h-9 text-center font-mono text-sm font-semibold bg-white border border-slate-300 rounded-lg"
                          />
                          <button
                            type="button"
                            onClick={() => handleChangeTpCount(activeGradeConfig.tpCount + 1)}
                            aria-label={`Tambah jumlah TP Kelas ${activeConfigGrade}`}
                            className="w-9 h-9 border border-slate-300 bg-white rounded-lg text-sm font-bold text-slate-700 hover:bg-slate-100"
                          >
                            +
                          </button>
                        </div>
                      </div>

                      <div>
                        <label
                          htmlFor="subject-slm-count"
                          className="block text-xs font-semibold text-slate-800 mb-1"
                        >
                          Jumlah SLM — Kelas {activeConfigGrade}
                        </label>
                        <p className="text-[11px] text-slate-500 mb-2">
                          Kolom SLM 1 s.d. SLM {activeGradeConfig.slmCount} (maks. 8); SAS terpisah
                        </p>
                        <div className="flex items-center gap-2">
                          <button
                            type="button"
                            onClick={() => handleChangeSlmCount(activeGradeConfig.slmCount - 1)}
                            aria-label={`Kurangi jumlah SLM Kelas ${activeConfigGrade}`}
                            className="w-9 h-9 border border-slate-300 bg-white rounded-lg text-sm font-bold text-slate-700 hover:bg-slate-100"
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
                            className="w-16 h-9 text-center font-mono text-sm font-semibold bg-white border border-slate-300 rounded-lg"
                          />
                          <button
                            type="button"
                            onClick={() => handleChangeSlmCount(activeGradeConfig.slmCount + 1)}
                            aria-label={`Tambah jumlah SLM Kelas ${activeConfigGrade}`}
                            className="w-9 h-9 border border-slate-300 bg-white rounded-lg text-sm font-bold text-slate-700 hover:bg-slate-100"
                          >
                            +
                          </button>
                        </div>
                      </div>
                    </div>

                    <div>
                      <div className="flex items-center justify-between gap-2 mb-1">
                        <span className="text-xs font-semibold text-slate-800">
                          Jumlah KKTP per TP — Kelas {activeConfigGrade}
                        </span>
                        <span className="text-[11px] text-slate-500">
                          Dinamis per TP (1–8 KKTP)
                        </span>
                      </div>
                      <p className="text-[11px] text-slate-500 mb-2">
                        Setiap TP memiliki input KKTP masing-masing. Jika lebih dari 1 KKTP, nilai TP dihitung otomatis dari rata-rata KKTP-nya.
                      </p>
                      <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-4 gap-2">
                        {Array.from({ length: activeGradeConfig.tpCount }, (_, tIdx) => {
                          const kktpVal = activeGradeConfig.tpKktpCounts?.[tIdx] ?? 1;
                          return (
                            <div
                              key={tIdx}
                              className="bg-white border border-slate-200 rounded-lg px-2.5 py-2 flex items-center justify-between gap-2"
                            >
                              <div className="min-w-0">
                                <div className="text-[11px] font-semibold text-slate-800 truncate">
                                  TP {tIdx + 1}
                                </div>
                                <div className="text-[10px] text-slate-500">
                                  {kktpVal} KKTP
                                </div>
                              </div>
                              <div className="flex items-center gap-1 shrink-0">
                                <button
                                  type="button"
                                  onClick={() => handleChangeTpKktpCount(tIdx, kktpVal - 1)}
                                  disabled={kktpVal <= 1}
                                  aria-label={`Kurangi KKTP TP ${tIdx + 1} Kelas ${activeConfigGrade}`}
                                  className="w-6 h-6 border border-slate-300 bg-slate-50 rounded text-xs font-bold text-slate-700 hover:bg-slate-100 disabled:opacity-40"
                                >
                                  -
                                </button>
                                <span className="w-5 text-center font-mono text-xs font-semibold text-sky-900">
                                  {kktpVal}
                                </span>
                                <button
                                  type="button"
                                  onClick={() => handleChangeTpKktpCount(tIdx, kktpVal + 1)}
                                  disabled={kktpVal >= 8}
                                  aria-label={`Tambah KKTP TP ${tIdx + 1} Kelas ${activeConfigGrade}`}
                                  className="w-6 h-6 border border-slate-300 bg-slate-50 rounded text-xs font-bold text-slate-700 hover:bg-slate-100 disabled:opacity-40"
                                >
                                  +
                                </button>
                              </div>
                            </div>
                          );
                        })}
                      </div>
                    </div>

                    <div>
                      <label
                        htmlFor="subject-grade-teacher-input"
                        className="block text-xs font-medium text-slate-700 mb-1"
                      >
                        Nama Guru Mapel Khusus Kelas {activeConfigGrade} (opsional jika berbeda dari guru utama)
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
                            ? `Mengikuti guru utama (${activeDraft.teacherName.trim()})`
                            : 'Contoh: Hendra Wijaya, S.Pd.'
                        }
                        className="w-full h-8 px-3 text-xs bg-white border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-sky-700"
                      />
                    </div>

                    <div className="border-t border-slate-200 pt-2.5">
                      <button
                        type="button"
                        onClick={() => setShowTpNames((v) => !v)}
                        className="text-xs font-medium text-sky-800 hover:underline"
                      >
                        {showTpNames
                          ? `Sembunyikan nama detail TP Kelas ${activeConfigGrade}`
                          : `Ubah nama detail TP 1–${activeGradeConfig.tpCount} Kelas ${activeConfigGrade} (opsional)`}
                      </button>
                      {showTpNames && (
                        <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 mt-2.5">
                          {Array.from({ length: activeGradeConfig.tpCount }, (_, tIdx) => (
                            <div key={tIdx}>
                              <label
                                htmlFor={`tp-label-${tIdx}`}
                                className="block text-[11px] font-medium text-slate-600 mb-0.5"
                              >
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
                                className="w-full h-8 px-2.5 text-xs bg-white border border-slate-300 rounded-lg"
                              />
                            </div>
                          ))}
                        </div>
                      )}
                    </div>
                  </div>
                </div>
              </>
            )}
          </div>
        </div>

        {/* Footer */}
        <div className="px-5 py-3.5 border-t border-slate-200 bg-slate-50 flex flex-wrap items-center justify-between gap-3">
          {confirmSaveList ? (
            <>
              <span className="text-xs font-semibold text-sky-900">
                Validasi berhasil. Simpan {confirmSaveList.length} mata pelajaran dan sinkronkan ke cloud?
              </span>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  disabled={isSaving}
                  onClick={() => setConfirmSaveList(null)}
                  className="px-4 py-2 text-xs font-medium text-slate-700 bg-white border border-slate-300 rounded-lg hover:bg-slate-100"
                >
                  Kembali Edit
                </button>
                <button
                  type="button"
                  disabled={isSaving}
                  onClick={() => void handleConfirmSave()}
                  className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-medium text-white bg-emerald-700 rounded-lg hover:bg-emerald-800 disabled:opacity-50 transition-colors"
                >
                  <Check className="w-4 h-4" aria-hidden="true" />
                  {isSaving ? 'Menyimpan...' : 'Ya, Simpan Mapel'}
                </button>
              </div>
            </>
          ) : (
            <>
              <span className="text-xs text-slate-500">
                {isAdmin
                  ? 'Kolom TP, SLM, dan nama guru mapel pada halaman Input Nilai otomatis menyesuaikan setiap tingkat kelas.'
                  : 'Anda hanya dapat mengelola & mengisi nilai untuk mata pelajaran tanggung jawab Anda sendiri.'}
              </span>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={onClose}
                  className="px-4 py-2 text-xs font-medium text-slate-700 bg-white border border-slate-300 rounded-lg hover:bg-slate-100"
                >
                  Batal
                </button>
                <button
                  type="submit"
                  className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-medium text-white bg-sky-800 rounded-lg hover:bg-sky-900 transition-colors"
                >
                  <Check className="w-4 h-4" aria-hidden="true" />
                  Simpan &amp; Sinkronkan ke Input Nilai
                </button>
              </div>
            </>
          )}
        </div>
      </form>
    </div>
  );
};
