import React, { useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { motion } from 'motion/react';
import { Check, ChevronDown, Copy, Download, FileSpreadsheet, FileText, Save, Search, SlidersHorizontal, Trash2, X } from 'lucide-react';
import { ConfirmModal } from '../../shared/components/ConfirmModal';
import {
  AnimatedBanner,
  AnimatedSection,
  BTN_PRIMARY,
  BTN_SECONDARY,
  EASE_SMOOTH,
  PageHeader,
  StatusBadge,
} from '../../shared/components';
import { TableTooltipProvider, TooltipTh } from '../../shared/components/TableTooltip';
import {
  getKktpCellHeaderTooltip,
  getSlmHeaderTooltip,
  getStaticColumnTooltip,
  getTpAverageHeaderTooltip,
  getTpHeaderTooltip,
} from '../../utils/gradebookTooltips';
import {
  buildSelectionTsv,
  clearGradebookSelectionRange,
  countEditableCellsInRange,
  filterActiveContextDrafts,
  formatSelectionSummary,
  getGradebookEditableTargets,
  getGradebookRowGridValues,
  getGradebookValueColCount,
  getSelectionCellBoxShadow,
  getSelectionEdgeFlags,
  moveCoord,
  normalizeSelectionRange,
  type CellCoord,
} from '../../utils/gradebookSelection';
import type {
  GradeLevel,
  GradingConfig,
  RombelId,
  SchoolMemberRecord,
  SchoolProfile,
  Semester,
  Student,
  StudentSubjectGrade,
  SubjectInfo,
} from '../../types/rapor';
import {
  applyKktpScoreUpdate,
  calculateAverage,
  calculateClassAttendanceStats,
  canEditSubjectGrade,
  clampAttendanceCount,
  clampScore,
  computeGradebookColumnAverages,
  computeGradeSummary,
  createEmptyGrade,
  findGradeRecordForStudent,
  formatRombelsListSummary,
  getAssignedRombels,
  getEffectiveAdminRombels,
  getEffectiveSchoolRombels,
  getKktpScoresForTp,
  getSlmKeys,
  getSubjectsForRombel,
  getTpKeys,
  isSubjectAssignedToRombel,
  normalizeTpKktpCounts,
  resolveSubjectForRombel,
  resolveSubjectKkm,
  sortStudentsAlphabetically,
} from '../../utils/grading';
import { formatCloudErrorMessage } from '../../services/raporStorage';
import { notifyError, notifyInfo, notifySuccess, notifyWarning } from '../../utils/notifications';
import { downloadRekapMapelPdf } from '../../utils/pdfGenerator';
import { downloadGradebookXlsx } from '../../utils/gradebookXlsx';
import { GRADING_METHOD_LABELS } from '../../utils/gradingMethods';

interface GradebookSheetProps {
  students: Student[];
  subjects: SubjectInfo[];
  grades: Record<string, StudentSubjectGrade>;
  config: GradingConfig;
  school: SchoolProfile;
  selectedRombel: RombelId;
  selectedSubjectId: string;
  selectedSemester: Semester;
  onChangeRombel: (rombel: RombelId) => void;
  onChangeSubject: (subjectId: string) => void;
  onChangeSemester: (semester: Semester) => void;
  onUpdateGrade: (updated: StudentSubjectGrade) => void;
  onSaveGrades?: (records: StudentSubjectGrade[]) => Promise<void>;
  onOpenStudentRapor: (studentId: string) => void;
  onOpenSubjectModal: () => void;
  onOpenSettings: () => void;
  isAdmin?: boolean;
  isSignedIn?: boolean;
  currentMember?: SchoolMemberRecord | null;
  currentUserUid?: string;
}

const GRADE_LEVELS: GradeLevel[] = [1, 2, 3, 4, 5, 6];

export const GradebookSheet: React.FC<GradebookSheetProps> = ({
  students,
  subjects,
  grades,
  config,
  school,
  selectedRombel,
  selectedSubjectId,
  selectedSemester,
  onChangeRombel,
  onChangeSubject,
  onChangeSemester,
  onUpdateGrade,
  onSaveGrades,
  onOpenStudentRapor,
  onOpenSubjectModal,
  onOpenSettings,
  isAdmin = false,
  isSignedIn = false,
  currentMember,
  currentUserUid,
}) => {
  const [searchQuery, setSearchQuery] = useState('');
  const [validationError, setValidationError] = useState<string | null>(null);
  const [draftGrades, setDraftGrades] = useState<Record<string, StudentSubjectGrade>>({});

  const showValidationError = (msg: string) => {
    setValidationError(msg);
    notifyError(msg);
  };

  const showSuccessFeedback = (msg: string) => {
    notifySuccess(msg);
  };
  const [confirmSaveOpen, setConfirmSaveOpen] = useState(false);
  const [isSavingGrades, setIsSavingGrades] = useState(false);
  const [selectionAnchor, setSelectionAnchor] = useState<CellCoord | null>(null);
  const [selectionFocus, setSelectionFocus] = useState<CellCoord | null>(null);
  const [isSelectingDrag, setIsSelectingDrag] = useState(false);
  const [copiedSummary, setCopiedSummary] = useState<string | null>(null);

  const gradeTableRef = useRef<HTMLTableElement>(null);
  const tableContainerRef = useRef<HTMLDivElement>(null);
  const tableScrollRef = useRef<HTMLDivElement>(null);
  const selectionBarRef = useRef<HTMLDivElement>(null);
  const isDraggingRef = useRef(false);
  const didDragRangeRef = useRef(false);
  const dragStartCoordRef = useRef<CellCoord | null>(null);
  const dragStartClientRef = useRef<{ x: number; y: number } | null>(null);
  const copiedTimerRef = useRef<number | null>(null);

  const effectiveGrades = useMemo(
    () => ({ ...grades, ...draftGrades }),
    [grades, draftGrades],
  );

  useEffect(() => {
    setConfirmSaveOpen(false);
    setValidationError(null);
    setSelectionAnchor(null);
    setSelectionFocus(null);
    setCopiedSummary(null);
  }, [selectedRombel, selectedSubjectId, selectedSemester]);

  const activeGradeLevel = (Number(selectedRombel.charAt(0)) || 1) as GradeLevel;
  const activeSuffix = selectedRombel ? selectedRombel.slice(1) : 'A';

  const schoolRombels = useMemo(
    () => getEffectiveSchoolRombels(students, school),
    [students, school],
  );
  const assignedRombels = useMemo(
    () =>
      isAdmin
        ? getEffectiveAdminRombels(students, subjects, school)
        : getAssignedRombels(subjects, schoolRombels),
    [isAdmin, students, subjects, school, schoolRombels],
  );
  const activeGradeRombels = useMemo(() => {
    const forGrade = schoolRombels.filter((r) => Number(r.charAt(0)) === activeGradeLevel);
    if (forGrade.length > 0) return forGrade;
    return assignedRombels.filter((r) => Number(r.charAt(0)) === activeGradeLevel);
  }, [schoolRombels, assignedRombels, activeGradeLevel]);

  const availableSubjects = useMemo(
    () => getSubjectsForRombel(selectedRombel, subjects),
    [selectedRombel, subjects],
  );

  const activeSubject: SubjectInfo | null = useMemo(() => {
    if (availableSubjects.length === 0) return null;
    return availableSubjects.find((s) => s.id === selectedSubjectId) || availableSubjects[0];
  }, [availableSubjects, selectedSubjectId]);

  const resolvedActiveSubject: SubjectInfo | null = useMemo(() => {
    if (!activeSubject) return null;
    return resolveSubjectForRombel(activeSubject, selectedRombel);
  }, [activeSubject, selectedRombel]);

  const canGradeCurrentSelection = useMemo(() => {
    if (!activeSubject) return false;
    return canEditSubjectGrade(
      activeSubject.id,
      selectedRombel,
      subjects,
      isAdmin,
      currentMember,
      currentUserUid,
    );
  }, [activeSubject, selectedRombel, subjects, isAdmin, currentMember, currentUserUid]);

  const tpKeys = useMemo(
    () => getTpKeys(resolvedActiveSubject?.tpCount ?? 4),
    [resolvedActiveSubject?.tpCount],
  );
  const tpKktpCounts = useMemo(
    () => normalizeTpKktpCounts(resolvedActiveSubject?.tpKktpCounts, tpKeys.length),
    [resolvedActiveSubject?.tpKktpCounts, tpKeys.length],
  );
  const totalFormatifCols = useMemo(
    () => tpKktpCounts.reduce((acc, c) => acc + (c > 1 ? c + 1 : 1), 0),
    [tpKktpCounts],
  );
  const slmKeys = useMemo(
    () => getSlmKeys(resolvedActiveSubject?.slmCount ?? 2),
    [resolvedActiveSubject?.slmCount],
  );

  const classStudents = useMemo(() => {
    return sortStudentsAlphabetically(students.filter((s) => s.rombel === selectedRombel));
  }, [students, selectedRombel]);

  const filteredStudents = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    if (!q) return classStudents;
    return classStudents.filter(
      (s) =>
        s.name.toLowerCase().includes(q) ||
        s.nis.toLowerCase().includes(q) ||
        Boolean(s.nik && s.nik.toLowerCase().includes(q)),
    );
  }, [classStudents, searchQuery]);

  const rowModels = useMemo(() => {
    if (!resolvedActiveSubject) return [];
    return filteredStudents.map((student) => {
      const record =
        findGradeRecordForStudent(
          effectiveGrades,
          student.id,
          selectedRombel,
          resolvedActiveSubject.id,
          selectedSemester,
        ) ||
        createEmptyGrade(student.id, selectedRombel, resolvedActiveSubject.id, selectedSemester);
      const summary = computeGradeSummary(student.name, resolvedActiveSubject, record, config);
      return { student, record, summary };
    });
  }, [filteredStudents, effectiveGrades, selectedSemester, selectedRombel, resolvedActiveSubject, config]);

  const columnAverages = useMemo(
    () => computeGradebookColumnAverages(rowModels, tpKeys, tpKktpCounts, slmKeys),
    [rowModels, tpKeys, tpKktpCounts, slmKeys],
  );

  const valueColCount = useMemo(
    () => getGradebookValueColCount(tpKeys.length, tpKktpCounts, slmKeys.length),
    [tpKeys.length, tpKktpCounts, slmKeys.length],
  );

  const selectionRange = useMemo(
    () =>
      selectionAnchor && selectionFocus
        ? normalizeSelectionRange(selectionAnchor, selectionFocus)
        : null,
    [selectionAnchor, selectionFocus],
  );

  const gridValues = useMemo(
    () =>
      rowModels.map((row, idx) =>
        getGradebookRowGridValues(row, idx, tpKeys, tpKktpCounts, slmKeys),
      ),
    [rowModels, tpKeys, tpKktpCounts, slmKeys],
  );

  const editableGridTargets = useMemo(
    () => getGradebookEditableTargets(tpKeys, tpKktpCounts, slmKeys),
    [tpKeys, tpKktpCounts, slmKeys],
  );

  const selectionEditableCount = useMemo(
    () =>
      canGradeCurrentSelection
        ? countEditableCellsInRange(selectionRange, rowModels.length, editableGridTargets)
        : 0,
    [canGradeCurrentSelection, selectionRange, rowModels.length, editableGridTargets],
  );

  useEffect(() => {
    setSelectionAnchor(null);
    setSelectionFocus(null);
  }, [searchQuery, rowModels.length]);

  useEffect(
    () => () => {
      if (copiedTimerRef.current !== null) {
        window.clearTimeout(copiedTimerRef.current);
      }
    },
    [],
  );

  useLayoutEffect(() => {
    const table = gradeTableRef.current;
    if (!table) return;

    const headerCells = Array.from(
      table.querySelectorAll<HTMLElement>('thead tr:first-child [data-sticky-column]'),
    );
    const stickyCells = Array.from(table.querySelectorAll<HTMLElement>('[data-sticky-column]'));
    const updateStickyOffsets = () => {
      headerCells.forEach((cell) => {
        cell.style.left = '';
      });

      const stickyHeaderOffsets = new Map<string, number>();
      let runningStickyLeft = 0;
      for (const cell of headerCells) {
        const colId = cell.dataset.stickyColumn ?? '';
        const isSticky = window.getComputedStyle(cell).position === 'sticky';
        if (isSticky) {
          stickyHeaderOffsets.set(colId, runningStickyLeft);
          runningStickyLeft += cell.getBoundingClientRect().width;
        }
      }

      stickyCells.forEach((cell) => {
        const colId = cell.dataset.stickyColumn ?? '';
        const leftOffset = stickyHeaderOffsets.get(colId);
        if (leftOffset !== undefined) {
          cell.style.left = `${leftOffset}px`;
        } else {
          cell.style.left = '';
        }
      });
    };

    updateStickyOffsets();
    const observer = new ResizeObserver(updateStickyOffsets);
    observer.observe(table);
    headerCells.forEach((cell) => observer.observe(cell));
    return () => observer.disconnect();
  }, [filteredStudents, selectedRombel, selectedSubjectId, totalFormatifCols, slmKeys.length]);

  const classStats = useMemo(() => {
    if (!resolvedActiveSubject) {
      return {
        hadirPct: 100,
        sakitPct: 0,
        ijinPct: 0,
        alfaPct: 0,
        gradedCount: 0,
        avgFinal: null,
      };
    }
    const allRecords = classStudents.map((student) => {
      return (
        findGradeRecordForStudent(
          effectiveGrades,
          student.id,
          selectedRombel,
          resolvedActiveSubject.id,
          selectedSemester,
        ) ||
        createEmptyGrade(student.id, selectedRombel, resolvedActiveSubject.id, selectedSemester)
      );
    });
    const attStats = calculateClassAttendanceStats(
      allRecords.map((r) => r.attendance),
      config,
    );

    const validScores = allRecords
      .map((r, idx) =>
        computeGradeSummary(classStudents[idx].name, resolvedActiveSubject, r, config).nilaiRapor,
      )
      .filter((n): n is number => n !== null);

    const avgFinal =
      validScores.length > 0
        ? Math.round(validScores.reduce((a, b) => a + b, 0) / validScores.length)
        : null;

    return {
      ...attStats,
      gradedCount: validScores.length,
      avgFinal,
    };
  }, [classStudents, effectiveGrades, selectedSemester, selectedRombel, resolvedActiveSubject, config]);

  const dirtyList = useMemo(
    () =>
      filterActiveContextDrafts(
        draftGrades,
        selectedRombel,
        resolvedActiveSubject?.id,
        selectedSemester,
      ),
    [draftGrades, selectedRombel, resolvedActiveSubject?.id, selectedSemester],
  );

  const stageDraftGrade = (updated: StudentSubjectGrade) => {
    if (!canGradeCurrentSelection) return;
    setConfirmSaveOpen(false);
    setDraftGrades((prev) => ({
      ...prev,
      [updated.id]: updated,
    }));
  };

  const handleAttendanceChange = (
    record: StudentSubjectGrade,
    field: 'sakit' | 'ijin' | 'alfa',
    raw: string,
  ) => {
    if (raw !== '') {
      const n = Number(raw);
      if (Number.isNaN(n) || n < 0 || n > 365 || !Number.isInteger(n)) {
        showValidationError(`Jumlah absensi (${field}) harus bilangan bulat antara 0 sampai 365 hari.`);
        return;
      }
    }
    setValidationError(null);
    const parsed = raw === '' ? 0 : clampAttendanceCount(Number(raw));
    stageDraftGrade({
      ...record,
      attendance: {
        ...record.attendance,
        [field]: parsed,
      },
    });
  };

  const handleParticipationChange = (
    record: StudentSubjectGrade,
    field: 'keaktifan' | 'sikap',
    raw: string,
  ) => {
    if (raw !== '') {
      const n = Number(raw);
      if (Number.isNaN(n) || n < 0 || n > 100 || !Number.isInteger(n)) {
        showValidationError(`Nilai ${field} harus bilangan bulat antara 0 sampai 100.`);
        return;
      }
    }
    setValidationError(null);
    const parsed = raw === '' ? null : clampScore(Number(raw));
    stageDraftGrade({
      ...record,
      participation: {
        ...(record.participation || { keaktifan: null, sikap: null }),
        [field]: parsed,
      },
    });
  };

  const handleKktpChange = (
    record: StudentSubjectGrade,
    field: `tp${number}`,
    kktpIdx: number,
    kktpCount: number,
    raw: string,
  ) => {
    if (raw !== '') {
      const n = Number(raw);
      if (Number.isNaN(n) || n < 0 || n > 100 || !Number.isInteger(n)) {
        showValidationError(
          `Nilai ${field.toUpperCase()} KKTP ${kktpIdx + 1} harus bilangan bulat antara 0 sampai 100.`,
        );
        return;
      }
    }
    setValidationError(null);
    const parsed = raw === '' ? null : clampScore(Number(raw));
    const updatedScores = applyKktpScoreUpdate(record, field, kktpIdx, kktpCount, parsed);
    stageDraftGrade({
      ...record,
      formative: updatedScores.formative,
      kktpScores: updatedScores.kktpScores,
    });
  };

  const handleSummativeChange = (
    record: StudentSubjectGrade,
    field: `slm${number}` | 'sas',
    raw: string,
  ) => {
    if (raw !== '') {
      const n = Number(raw);
      if (Number.isNaN(n) || n < 0 || n > 100 || !Number.isInteger(n)) {
        showValidationError(`Nilai ${field.toUpperCase()} harus bilangan bulat antara 0 sampai 100.`);
        return;
      }
    }
    setValidationError(null);
    const parsed = raw === '' ? null : clampScore(Number(raw));
    stageDraftGrade({
      ...record,
      summative: {
        ...record.summative,
        [field]: parsed,
      },
    });
  };

  const handleGradeTablePaste = (event: React.ClipboardEvent<HTMLTableElement>) => {
    const input = event.target;
    if (!(input instanceof HTMLInputElement) || !input.hasAttribute('data-grade-entry')) return;
    if (!canGradeCurrentSelection) {
      event.preventDefault();
      return;
    }

    const text = event.clipboardData.getData('text/plain');
    if (!/[\t\r\n]/.test(text)) return;
    event.preventDefault();

    const values = text.split(/\r\n|\n|\r/).map((line) => line.split('\t'));
    if (
      values.length > 1 &&
      values[values.length - 1].length === 1 &&
      values[values.length - 1][0] === ''
    ) {
      values.pop();
    }

    const bodyRows = Array.from(event.currentTarget.querySelectorAll('tbody tr'));
    const startRow = bodyRows.indexOf(input.closest('tr') as HTMLTableRowElement);
    if (startRow < 0) return;
    const startColumn = Array.from(
      bodyRows[startRow].querySelectorAll<HTMLInputElement>('[data-grade-entry]'),
    ).indexOf(input);
    if (startColumn < 0) return;

    const updatedRecords = new Map<string, StudentSubjectGrade>();
    let pastedCount = 0;
    for (let rowOffset = 0; rowOffset < values.length; rowOffset += 1) {
      const targetRow = bodyRows[startRow + rowOffset];
      const rowModel = rowModels[startRow + rowOffset];
      if (!targetRow || !rowModel) break;
      const inputs = Array.from(
        targetRow.querySelectorAll<HTMLInputElement>('[data-grade-entry]'),
      );

      for (let columnOffset = 0; columnOffset < values[rowOffset].length; columnOffset += 1) {
        const targetInput = inputs[startColumn + columnOffset];
        if (!targetInput) continue;

        const raw = values[rowOffset][columnOffset].trim();
        const [group, field, indexText, countText] = (
          targetInput.dataset.gradeField || ''
        ).split(':');
        const isAttendance = group === 'attendance';
        const value = raw === '' ? null : Number(raw);
        const max = isAttendance ? 365 : 100;
        if (value !== null && (!Number.isInteger(value) || value < 0 || value > max)) {
          showValidationError(
            `${targetInput.getAttribute('aria-label') || 'Nilai'} harus berupa bilangan bulat antara 0 sampai ${max}.`,
          );
          return;
        }

        const record = updatedRecords.get(rowModel.record.id) || rowModel.record;
        let updated = record;
        if (
          group === 'attendance' &&
          (field === 'sakit' || field === 'ijin' || field === 'alfa')
        ) {
          updated = {
            ...record,
            attendance: { ...record.attendance, [field]: value ?? 0 },
          };
        } else if (
          group === 'participation' &&
          (field === 'keaktifan' || field === 'sikap')
        ) {
          updated = {
            ...record,
            participation: {
              ...(record.participation || { keaktifan: null, sikap: null }),
              [field]: value,
            },
          };
        } else if (group === 'formative' && /^tp\d+$/.test(field)) {
          const scores = applyKktpScoreUpdate(
            record,
            field as `tp${number}`,
            Number(indexText),
            Number(countText),
            value,
          );
          updated = { ...record, formative: scores.formative, kktpScores: scores.kktpScores };
        } else if (group === 'summative' && (field === 'sas' || /^slm\d+$/.test(field))) {
          updated = {
            ...record,
            summative: { ...record.summative, [field]: value },
          };
        } else {
          continue;
        }

        updatedRecords.set(updated.id, updated);
        pastedCount += 1;
      }
    }

    if (pastedCount === 0) return;
    setValidationError(null);
    setConfirmSaveOpen(false);
    setDraftGrades((prev) => ({ ...prev, ...Object.fromEntries(updatedRecords) }));
    showSuccessFeedback(`Berhasil menempelkan ${pastedCount} nilai dari Excel.`);
  };

  const announceCopiedSelection = (cellCount: number, rowCount: number, colCount: number) => {
    const label =
      cellCount > 1 ? `${cellCount} sel (${rowCount}×${colCount}) disalin` : 'Nilai sel disalin';
    setCopiedSummary(label);
    showSuccessFeedback(
      cellCount > 1
        ? `${cellCount} sel (${rowCount}×${colCount}) disalin ke clipboard (siap ditempel ke Excel).`
        : 'Nilai sel disalin ke clipboard.',
    );
    if (copiedTimerRef.current !== null) {
      window.clearTimeout(copiedTimerRef.current);
    }
    copiedTimerRef.current = window.setTimeout(() => {
      setCopiedSummary(null);
    }, 2000);
  };

  const copySelectedCellsToClipboard = async () => {
    if (!selectionRange || gridValues.length === 0) return;
    const tsv = buildSelectionTsv(gridValues, selectionRange);
    let copied = false;
    try {
      if (navigator.clipboard && typeof navigator.clipboard.writeText === 'function') {
        await navigator.clipboard.writeText(tsv);
        copied = true;
      }
    } catch {
      copied = false;
    }

    if (!copied && typeof document !== 'undefined') {
      const textarea = document.createElement('textarea');
      textarea.value = tsv;
      textarea.setAttribute('readonly', 'true');
      textarea.style.position = 'fixed';
      textarea.style.left = '-9999px';
      document.body.appendChild(textarea);
      textarea.select();
      try {
        copied = document.execCommand('copy');
      } finally {
        document.body.removeChild(textarea);
      }
    }

    if (copied) {
      announceCopiedSelection(
        selectionRange.cellCount,
        selectionRange.rowCount,
        selectionRange.colCount,
      );
    } else {
      showValidationError('Gagal menyalin sel ke clipboard. Gunakan pintasan Ctrl+C / Cmd+C.');
    }
  };

  const handleClearSelection = () => {
    setSelectionAnchor(null);
    setSelectionFocus(null);
  };

  const handleDeleteSelectedCells = () => {
    if (!selectionRange || rowModels.length === 0) return;
    if (!canGradeCurrentSelection) {
      notifyWarning('Anda hanya memiliki akses lihat untuk mata pelajaran ini.');
      return;
    }

    const { updatedRecords, clearedCellCount, editableCellCount } =
      clearGradebookSelectionRange(
        rowModels,
        selectionRange,
        tpKeys,
        tpKktpCounts,
        slmKeys,
      );

    if (editableCellCount === 0) {
      notifyWarning('Tidak ada sel input nilai pada pilihan ini untuk dihapus.');
      return;
    }

    if (clearedCellCount === 0 || updatedRecords.length === 0) {
      notifyInfo('Semua sel nilai yang dipilih sudah kosong.');
      return;
    }

    setValidationError(null);
    setConfirmSaveOpen(false);
    setDraftGrades((prev) => {
      const next = { ...prev };
      updatedRecords.forEach((record) => {
        next[record.id] = record;
      });
      return next;
    });
    showSuccessFeedback(
      clearedCellCount === 1
        ? '1 nilai sel dihapus. Klik Simpan Nilai untuk menyinkronkan ke cloud.'
        : `${clearedCellCount} nilai sel dihapus. Klik Simpan Nilai untuk menyinkronkan ke cloud.`,
    );
  };

  const readCellCoordFromTarget = (target: EventTarget | null): CellCoord | null => {
    if (!(target instanceof Element)) return null;
    if (target.closest('button')) return null;
    const td = target.closest<HTMLElement>('td[data-grid-row][data-grid-col]');
    if (!td) return null;
    const row = Number(td.dataset.gridRow);
    const col = Number(td.dataset.gridCol);
    if (!Number.isInteger(row) || !Number.isInteger(col)) return null;
    return { row, col };
  };

  const focusCellElement = (coord: CellCoord) => {
    const table = gradeTableRef.current;
    if (!table) return;
    const td = table.querySelector<HTMLElement>(
      `td[data-grid-row="${coord.row}"][data-grid-col="${coord.col}"]`,
    );
    if (!td) return;
    td.scrollIntoView({ block: 'nearest', inline: 'nearest' });
    const input = td.querySelector<HTMLInputElement>('[data-grade-entry]');
    if (input) {
      input.focus({ preventScroll: true });
      input.select();
    } else {
      tableContainerRef.current?.focus({ preventScroll: true });
    }
  };

  const handleTableMouseDown = (event: React.MouseEvent<HTMLTableSectionElement>) => {
    if (event.button !== 0) return;
    if (event.shiftKey && selectionAnchor) {
      const coord = readCellCoordFromTarget(event.target);
      if (coord) {
        event.preventDefault();
      }
    }
  };

  const handleTablePointerDown = (event: React.PointerEvent<HTMLTableSectionElement>) => {
    if (event.button !== 0 || event.pointerType === 'touch') return;
    const coord = readCellCoordFromTarget(event.target);
    if (!coord) return;

    if (event.shiftKey && selectionAnchor) {
      event.preventDefault();
      window.getSelection()?.removeAllRanges();
      setSelectionFocus(coord);
      tableContainerRef.current?.focus({ preventScroll: true });
      return;
    }

    dragStartCoordRef.current = coord;
    dragStartClientRef.current = { x: event.clientX, y: event.clientY };
    didDragRangeRef.current = false;
    isDraggingRef.current = true;
    setIsSelectingDrag(true);
    setSelectionAnchor(coord);
    setSelectionFocus(coord);

    const targetEl = event.target as HTMLElement | null;
    if (!targetEl?.closest('input')) {
      window.getSelection()?.removeAllRanges();
    }
  };

  useEffect(() => {
    if (!isSelectingDrag) return;

    const handlePointerMove = (event: PointerEvent) => {
      if (!isDraggingRef.current || !dragStartCoordRef.current) return;

      const scrollEl = tableScrollRef.current;
      if (scrollEl) {
        const rect = scrollEl.getBoundingClientRect();
        const edgeThreshold = 36;
        if (event.clientX > rect.right - edgeThreshold) {
          scrollEl.scrollLeft += 18;
        } else if (event.clientX < rect.left + edgeThreshold) {
          scrollEl.scrollLeft -= 18;
        }
      }

      const hoveredEl = document.elementFromPoint(event.clientX, event.clientY);
      const coord = readCellCoordFromTarget(hoveredEl);
      if (!coord) return;

      const start = dragStartCoordRef.current;
      const startPt = dragStartClientRef.current;
      const movedFar =
        startPt &&
        (Math.abs(event.clientX - startPt.x) > 5 || Math.abs(event.clientY - startPt.y) > 5);

      if (coord.row !== start.row || coord.col !== start.col || movedFar) {
        didDragRangeRef.current = true;
        window.getSelection()?.removeAllRanges();
        if (
          document.activeElement instanceof HTMLInputElement &&
          gradeTableRef.current?.contains(document.activeElement)
        ) {
          document.activeElement.blur();
          tableContainerRef.current?.focus({ preventScroll: true });
        }
      }

      if (coord.row !== start.row || coord.col !== start.col) {
        setSelectionFocus(coord);
      } else if (didDragRangeRef.current) {
        setSelectionFocus(start);
      }
    };

    const handlePointerUp = () => {
      if (!isDraggingRef.current) return;
      isDraggingRef.current = false;
      setIsSelectingDrag(false);
      if (didDragRangeRef.current) {
        window.getSelection()?.removeAllRanges();
        tableContainerRef.current?.focus({ preventScroll: true });
      } else if (dragStartCoordRef.current) {
        const table = gradeTableRef.current;
        const start = dragStartCoordRef.current;
        const td = table?.querySelector<HTMLElement>(
          `td[data-grid-row="${start.row}"][data-grid-col="${start.col}"]`,
        );
        if (td && !td.querySelector('input')) {
          tableContainerRef.current?.focus({ preventScroll: true });
        }
      }
      dragStartCoordRef.current = null;
      dragStartClientRef.current = null;
    };

    window.addEventListener('pointermove', handlePointerMove);
    window.addEventListener('pointerup', handlePointerUp);
    window.addEventListener('pointercancel', handlePointerUp);
    return () => {
      window.removeEventListener('pointermove', handlePointerMove);
      window.removeEventListener('pointerup', handlePointerUp);
      window.removeEventListener('pointercancel', handlePointerUp);
    };
  }, [isSelectingDrag]);

  useEffect(() => {
    if (!selectionRange) return;
    const handleOutsidePointerDown = (event: PointerEvent) => {
      const target = event.target as Node | null;
      if (!target) return;
      if (tableContainerRef.current?.contains(target)) return;
      if (selectionBarRef.current?.contains(target)) return;
      setSelectionAnchor(null);
      setSelectionFocus(null);
    };
    document.addEventListener('pointerdown', handleOutsidePointerDown);
    return () => document.removeEventListener('pointerdown', handleOutsidePointerDown);
  }, [selectionRange]);

  const handleTableCopy = (event: React.ClipboardEvent<HTMLElement>) => {
    if (!selectionRange || gridValues.length === 0) return;

    const target = event.target;
    const isInputTarget = target instanceof HTMLInputElement && target.hasAttribute('data-grade-entry');
    if (selectionRange.cellCount === 1 && isInputTarget) {
      const selectedText = window.getSelection()?.toString() ?? '';
      if (selectedText.length > 0 && selectedText.length < target.value.length) {
        return;
      }
    }

    const tsv = buildSelectionTsv(gridValues, selectionRange);
    event.preventDefault();
    event.clipboardData.setData('text/plain', tsv);
    announceCopiedSelection(
      selectionRange.cellCount,
      selectionRange.rowCount,
      selectionRange.colCount,
    );
  };

  const handleGradeTableKeyDown = (event: React.KeyboardEvent<HTMLElement>) => {
    const target = event.target;
    const isInput = target instanceof HTMLInputElement && target.hasAttribute('data-grade-entry');

    if (event.key === 'Escape') {
      if (selectionRange && selectionRange.cellCount > 1 && selectionAnchor) {
        event.preventDefault();
        setSelectionFocus(selectionAnchor);
        return;
      }
      if (isInput) {
        target.blur();
      }
      setSelectionAnchor(null);
      setSelectionFocus(null);
      return;
    }

    if (event.key === 'Delete' || event.key === 'Backspace') {
      if (!selectionRange) return;
      if (isInput && selectionRange.cellCount === 1) {
        return;
      }
      event.preventDefault();
      handleDeleteSelectedCells();
      return;
    }

    const arrowDirectionMap: Record<string, 'up' | 'down' | 'left' | 'right'> = {
      ArrowUp: 'up',
      ArrowDown: 'down',
      ArrowLeft: 'left',
      ArrowRight: 'right',
    };

    if (event.shiftKey && event.key in arrowDirectionMap) {
      const baseAnchor = selectionAnchor || readCellCoordFromTarget(target);
      if (!baseAnchor) return;
      event.preventDefault();
      window.getSelection()?.removeAllRanges();
      const baseFocus = selectionFocus || baseAnchor;
      const nextFocus = moveCoord(
        baseFocus,
        arrowDirectionMap[event.key],
        rowModels.length,
        valueColCount,
      );
      if (!selectionAnchor) setSelectionAnchor(baseAnchor);
      setSelectionFocus(nextFocus);
      if (isInput) {
        target.blur();
        tableContainerRef.current?.focus({ preventScroll: true });
      }
      const nextTd = gradeTableRef.current?.querySelector<HTMLElement>(
        `td[data-grid-row="${nextFocus.row}"][data-grid-col="${nextFocus.col}"]`,
      );
      nextTd?.scrollIntoView({ block: 'nearest', inline: 'nearest' });
      return;
    }

    if (!isInput) {
      if (selectionAnchor && event.key in arrowDirectionMap) {
        event.preventDefault();
        const base = selectionFocus || selectionAnchor;
        const nextCoord = moveCoord(
          base,
          arrowDirectionMap[event.key],
          rowModels.length,
          valueColCount,
        );
        setSelectionAnchor(nextCoord);
        setSelectionFocus(nextCoord);
        focusCellElement(nextCoord);
      }
      return;
    }

    if (!['Enter', 'ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight'].includes(event.key)) return;

    event.preventDefault();
    const row = target.closest<HTMLTableRowElement>('tr');
    if (!row) return;

    if (event.key === 'Enter' || event.key === 'ArrowDown' || event.key === 'ArrowUp') {
      const rows = Array.from(gradeTableRef.current?.querySelectorAll('tbody tr') || []);
      const rowIndex = rows.indexOf(row);
      const targetRow = rows[rowIndex + (event.key === 'ArrowUp' ? -1 : 1)];
      if (!targetRow) return;
      const targetInputs = targetRow.querySelectorAll<HTMLInputElement>('[data-grade-entry]');
      const currentInputs = row.querySelectorAll<HTMLInputElement>('[data-grade-entry]');
      const inputIndex = Array.from(currentInputs).indexOf(target);
      const nextInput = targetInputs[inputIndex];
      if (nextInput) {
        nextInput.focus();
        nextInput.select();
        const nextCoord = readCellCoordFromTarget(nextInput);
        if (nextCoord) {
          setSelectionAnchor(nextCoord);
          setSelectionFocus(nextCoord);
        }
      }
      return;
    }

    const rowInputs = Array.from(row.querySelectorAll<HTMLInputElement>('[data-grade-entry]'));
    const inputIndex = rowInputs.indexOf(target);
    const nextIndex = inputIndex + (event.key === 'ArrowRight' ? 1 : -1);
    const nextInput = rowInputs[nextIndex];
    if (nextInput) {
      nextInput.focus();
      nextInput.select();
      const nextCoord = readCellCoordFromTarget(nextInput);
      if (nextCoord) {
        setSelectionAnchor(nextCoord);
        setSelectionFocus(nextCoord);
      }
    }
  };

  const validateGradeRecord = (rec: StudentSubjectGrade): string | null => {
    const attFields = [
      ['Sakit', rec.attendance.sakit],
      ['Ijin', rec.attendance.ijin],
      ['Alfa', rec.attendance.alfa],
    ] as const;
    for (const [label, val] of attFields) {
      if (!Number.isInteger(val) || val < 0 || val > 365) {
        return `Absensi ${label} tidak valid (harus 0–365).`;
      }
    }
    const scoresToCheck: Array<[string, number | null | undefined]> = [
      ['Keaktifan', rec.participation?.keaktifan],
      ['Sikap', rec.participation?.sikap],
      ['SAS', rec.summative.sas],
      ...tpKeys.map((k) => [k.toUpperCase(), rec.formative[k]] as [string, number | null | undefined]),
      ...slmKeys.map((k) => [k.toUpperCase(), rec.summative[k]] as [string, number | null | undefined]),
    ];
    for (const [label, val] of scoresToCheck) {
      if (val !== null && val !== undefined && (!Number.isInteger(val) || val < 0 || val > 100)) {
        return `Nilai ${label} tidak valid (harus 0–100).`;
      }
    }
    if (rec.kktpScores) {
      for (const [tpIdx, key] of tpKeys.entries()) {
        const count = tpKktpCounts[tpIdx] ?? 1;
        const arr = rec.kktpScores[key];
        if (Array.isArray(arr)) {
          for (let kIdx = 0; kIdx < count; kIdx++) {
            const kVal = arr[kIdx];
            if (kVal !== null && kVal !== undefined && (!Number.isInteger(kVal) || kVal < 0 || kVal > 100)) {
              return `Nilai ${key.toUpperCase()} KKTP ${kIdx + 1} tidak valid (harus 0–100).`;
            }
          }
        }
      }
    }
    return null;
  };

  const handleRequestSaveGrades = () => {
    if (!canGradeCurrentSelection) {
      showValidationError('Anda tidak memiliki izin untuk mengubah nilai mata pelajaran ini.');
      return;
    }
    if (dirtyList.length === 0) {
      showValidationError('Belum ada perubahan nilai untuk disimpan.');
      return;
    }
    for (const rec of dirtyList) {
      const err = validateGradeRecord(rec);
      if (err) {
        showValidationError(err);
        return;
      }
    }
    setValidationError(null);
    setConfirmSaveOpen(true);
  };

  const handleConfirmSaveGrades = async () => {
    if (dirtyList.length === 0 || isSavingGrades) return;
    const recordsToSave = [...dirtyList];
    setIsSavingGrades(true);
    setValidationError(null);
    try {
      if (onSaveGrades) {
        await onSaveGrades(recordsToSave);
      } else {
        for (const rec of recordsToSave) {
          onUpdateGrade(rec);
        }
      }
      const savedIds = new Set(recordsToSave.map((rec) => rec.id));
      setDraftGrades((prev) => {
        const next: Record<string, StudentSubjectGrade> = {};
        for (const [id, rec] of Object.entries(prev)) {
          if (!savedIds.has(id)) {
            next[id] = rec;
          }
        }
        return next;
      });
      setConfirmSaveOpen(false);
      showSuccessFeedback(
        `Berhasil memvalidasi & menyimpan ${recordsToSave.length} data nilai siswa.`,
      );
    } catch (err) {
      setConfirmSaveOpen(false);
      showValidationError(`Gagal menyimpan nilai ke cloud: ${formatCloudErrorMessage(err)}`);
    } finally {
      setIsSavingGrades(false);
    }
  };

  const handleExportXlsx = () => {
    if (!resolvedActiveSubject) return;
    const filename = downloadGradebookXlsx({
      rows: rowModels,
      subject: resolvedActiveSubject,
      rombel: selectedRombel,
      semester: selectedSemester,
      academicYear: school.academicYear,
      config,
      tpKeys,
      tpKktpCounts,
      slmKeys,
    });
    showSuccessFeedback(`XLSX ${filename} berhasil diunduh.`);
  };

  const handleExportRekapPdf = () => {
    if (!resolvedActiveSubject) return;
    const filename = downloadRekapMapelPdf(
      selectedRombel,
      resolvedActiveSubject,
      classStudents,
      school,
      selectedSemester,
      config,
      effectiveGrades,
    );
    showSuccessFeedback(`PDF ${filename} berhasil dibuat.`);
  };

  return (
    <div className="space-y-6">
      <PageHeader
        title="Input Nilai & Penilaian"
        description="Kelola kehadiran, keaktifan, sikap, capaian formatif (TP/KKTP), dan sumatif (SLM/SAS) siswa per rombel."
        meta={
          <>
            <StatusBadge tone="sky">
              {isAdmin ? 'Akses Admin' : 'Guru Pengampu'}
            </StatusBadge>
            <span className="text-slate-300" aria-hidden="true">·</span>
            <span className="tabular-nums">TA {school.academicYear}</span>
            <span className="text-slate-300" aria-hidden="true">·</span>
            <span>Semester {selectedSemester}</span>
            {selectedRombel && (
              <>
                <span className="text-slate-300" aria-hidden="true">·</span>
                <span className="font-medium text-slate-700">Kelas {selectedRombel}</span>
              </>
            )}
            {resolvedActiveSubject && (
              <>
                <span className="text-slate-300" aria-hidden="true">·</span>
                <span className="font-medium text-sky-900">{resolvedActiveSubject.name}</span>
              </>
            )}
          </>
        }
        actions={
          <>
            <button
              type="button"
              onClick={onOpenSubjectModal}
              className={BTN_SECONDARY}
            >
              <SlidersHorizontal className="w-3.5 h-3.5" aria-hidden="true" />
              <span>{isAdmin ? 'Katalog Mapel' : 'Mata Pelajaran Saya'}</span>
            </button>
            {resolvedActiveSubject && (
              <>
                <button
                  type="button"
                  onClick={handleExportXlsx}
                  className={BTN_SECONDARY}
                >
                  <FileSpreadsheet className="w-3.5 h-3.5" aria-hidden="true" />
                  <span>Ekspor Excel</span>
                </button>
                <button
                  type="button"
                  onClick={handleExportRekapPdf}
                  className={BTN_PRIMARY}
                >
                  <FileText className="w-3.5 h-3.5" aria-hidden="true" />
                  <span>Rekap PDF</span>
                </button>
              </>
            )}
          </>
        }
      />

      {/* Workspace Filter Bar: Rombel (1A-6D), Mata Pelajaran, Semester */}
      <AnimatedSection delay={0.04} className="bg-white border border-slate-200/80 rounded-xl p-4 sm:p-5 space-y-4">
        <div className="flex flex-col lg:flex-row lg:items-end lg:justify-between gap-4">
          <div className="space-y-3 min-w-0 flex-1">
            <div className="grid grid-cols-2 sm:grid-cols-3 gap-x-4 gap-y-2.5 sm:gap-0 sm:divide-x sm:divide-slate-200/80">
              <div className="col-span-2 sm:col-span-1 sm:pr-4 min-w-0">
                <div className="text-xs text-slate-500">
                  {isAdmin ? 'Cakupan Akses Admin' : 'Tanggung Jawab Mengajar'}
                </div>
                <div className="text-xs sm:text-[13px] font-semibold text-sky-900 mt-0.5 truncate tabular-nums">
                  {subjects.length} Mapel · {formatRombelsListSummary(assignedRombels, schoolRombels)}
                </div>
              </div>

              {selectedRombel && (
                <div className="col-span-1 sm:px-4 min-w-0">
                  <div className="text-xs text-slate-500 truncate">
                    Wali Kelas {selectedRombel}
                  </div>
                  <div
                    className={`text-xs sm:text-[13px] mt-0.5 truncate ${
                      school.homeroomTeachers[selectedRombel]?.trim()
                        ? 'font-semibold text-slate-900'
                        : 'font-medium text-slate-500'
                    }`}
                  >
                    {school.homeroomTeachers[selectedRombel]?.trim() || 'Belum diisi'}
                  </div>
                  {school.classProfiles?.[selectedRombel]?.assistantTeacher?.trim() && (
                    <div
                      data-testid="class-assistant-summary"
                      className="text-[11px] text-sky-800 truncate mt-0.5"
                    >
                      Pendamping: {school.classProfiles[selectedRombel].assistantTeacher.trim()}
                    </div>
                  )}
                </div>
              )}

              {resolvedActiveSubject && (
                <div className={`col-span-1 min-w-0 ${selectedRombel ? 'sm:pl-4' : 'sm:px-4'}`}>
                  <div className="text-xs text-slate-500 truncate">
                    Guru &amp; Metode Pengolahan Nilai
                  </div>
                  <div
                    data-testid="subject-teacher-badge"
                    className={`text-xs sm:text-[13px] mt-0.5 truncate ${
                      resolvedActiveSubject.teacherName?.trim()
                        ? 'font-semibold text-slate-900'
                        : 'font-medium text-slate-500'
                    }`}
                  >
                    {resolvedActiveSubject.teacherName?.trim() || 'Belum diisi'}
                  </div>
                  <div className="mt-1 flex items-center gap-1.5 flex-wrap">
                    <StatusBadge
                      tone={
                        config.gradingMethodConfig || resolvedActiveSubject.gradingMethodConfig
                          ? 'sky'
                          : 'neutral'
                      }
                    >
                      {config.gradingMethodConfig
                        ? `${GRADING_METHOD_LABELS[config.gradingMethodConfig.method]} · v${config.gradingMethodConfig.version}`
                        : resolvedActiveSubject.gradingMethodConfig
                          ? `${GRADING_METHOD_LABELS[resolvedActiveSubject.gradingMethodConfig.method]} · v${resolvedActiveSubject.gradingMethodConfig.version}`
                          : 'Standar Sekolah'}
                    </StatusBadge>
                    {isAdmin && (
                      <button
                        type="button"
                        onClick={onOpenSubjectModal}
                        className="text-[11px] font-semibold text-sky-800 hover:underline cursor-pointer"
                      >
                        Atur Metode
                      </button>
                    )}
                  </div>
                </div>
              )}
            </div>
            <div className="flex flex-col sm:flex-row sm:flex-wrap sm:items-center gap-2">
              <div
                role="group"
                aria-label="Tingkat Kelas"
                className="grid grid-cols-3 sm:grid-cols-6 lg:inline-flex items-center gap-1 p-1 bg-slate-100 rounded-lg w-full lg:w-auto"
              >
                {GRADE_LEVELS.map((lvl) => {
                  const assignedInGrade = assignedRombels.filter(
                    (r) => Number(r.charAt(0)) === lvl,
                  );
                  const isAllowed = assignedInGrade.length > 0;
                  const targetRombel = assignedInGrade.includes(`${lvl}${activeSuffix}`)
                    ? `${lvl}${activeSuffix}`
                    : assignedInGrade[0];
                  return (
                    <button
                      key={lvl}
                      type="button"
                      disabled={!isAllowed}
                      title={
                        isAllowed
                          ? `Pilih Kelas ${lvl}`
                          : `Tidak ada rombel aktif / tanggung jawab mengajar di Kelas ${lvl}`
                      }
                      onClick={() => targetRombel && onChangeRombel(targetRombel)}
                      className={`min-h-[38px] lg:min-h-0 flex items-center justify-center px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 ${
                        activeGradeLevel === lvl
                          ? 'bg-white text-slate-900 shadow-sm'
                          : isAllowed
                            ? 'text-slate-600 hover:text-slate-900'
                            : 'text-slate-400 opacity-45 cursor-not-allowed'
                      }`}
                    >
                      Kelas {lvl}
                    </button>
                  );
                })}
              </div>

              {activeGradeRombels.length > 0 && (
                <div
                  role="group"
                  aria-label="Rombel"
                  className="grid grid-cols-4 sm:inline-flex items-center gap-1 p-1 bg-slate-100 rounded-lg w-full sm:w-auto"
                >
                  {activeGradeRombels.map((id) => {
                    const isAllowed = assignedRombels.includes(id);
                    return (
                      <button
                        key={id}
                        type="button"
                        disabled={!isAllowed}
                        title={
                          isAllowed
                            ? `Pilih Rombel ${id}`
                            : `Rombel ${id} bukan tanggung jawab mengajar Anda`
                        }
                        onClick={() => onChangeRombel(id)}
                        className={`min-h-[38px] lg:min-h-0 flex items-center justify-center px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 ${
                          selectedRombel === id
                            ? 'bg-sky-800 text-white'
                            : isAllowed
                              ? 'text-slate-700 hover:bg-white/70'
                              : 'text-slate-400 opacity-45 cursor-not-allowed'
                        }`}
                      >
                        {id}
                      </button>
                    );
                  })}
                </div>
              )}
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-12 gap-3 w-full lg:w-auto lg:flex lg:items-end">
            <div className="sm:col-span-8 lg:w-[380px] lg:flex-initial min-w-0">
              <div className="flex items-center justify-between gap-2 mb-1.5">
                <label
                  htmlFor="select-mapel"
                  className="block text-xs font-medium text-slate-600"
                >
                  Mata Pelajaran
                </label>
                {resolvedActiveSubject && (
                  <span className="text-xs font-mono text-sky-800 font-semibold tabular-nums">
                    {resolvedActiveSubject.tpCount} TP · {resolvedActiveSubject.slmCount} SLM
                  </span>
                )}
              </div>
              <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-2">
                <div className="relative w-full sm:flex-1 min-w-0">
                  <select
                    id="select-mapel"
                    value={resolvedActiveSubject?.id || ''}
                    onChange={(e) => onChangeSubject(e.target.value)}
                    disabled={availableSubjects.length === 0}
                    className="appearance-none w-full h-10 pl-3 pr-9 text-sm font-medium bg-white border border-slate-200 hover:border-slate-300 rounded-lg text-slate-900 truncate hover:border-slate-400 focus:outline-none focus:border-sky-700 focus:ring-2 focus:ring-sky-700/20 disabled:bg-slate-50 disabled:text-slate-500 disabled:border-slate-200 disabled:cursor-not-allowed"
                  >
                    {availableSubjects.length === 0 ? (
                      <option value="">
                        {selectedRombel
                          ? `Belum ada mapel di kelas ${selectedRombel}`
                          : 'Belum ada mata pelajaran'}
                      </option>
                    ) : (
                      availableSubjects.map((sub) => {
                        const resolved = resolveSubjectForRombel(sub, selectedRombel);
                        const isMapped =
                          !isAdmin || isSubjectAssignedToRombel(sub.id, selectedRombel, subjects);
                        return (
                          <option key={sub.id} value={sub.id}>
                            {sub.code} — {sub.name} ({resolved.tpCount} TP, {resolved.slmCount} SLM)
                            {resolved.teacherName ? ` · ${resolved.teacherName}` : ''}
                            {!isMapped ? ' · di luar pemetaan rombel' : ''}
                          </option>
                        );
                      })
                    )}
                  </select>
                  <ChevronDown
                    className={`w-4 h-4 pointer-events-none absolute right-3 top-1/2 -translate-y-1/2 ${
                      availableSubjects.length === 0 ? 'text-slate-400' : 'text-slate-500'
                    }`}
                    aria-hidden="true"
                  />
                </div>
                <button
                  type="button"
                  onClick={onOpenSubjectModal}
                  className="inline-flex items-center justify-center gap-1.5 h-10 px-3.5 text-xs font-medium text-sky-900 bg-sky-50 border border-sky-200 rounded-lg hover:bg-sky-100 transition-colors whitespace-nowrap shrink-0"
                >
                  <SlidersHorizontal className="w-3.5 h-3.5" aria-hidden="true" />
                  {isAdmin ? 'Atur Mapel' : 'Mata Pelajaran Saya'}
                </button>
              </div>
            </div>

            <div className="sm:col-span-4 lg:w-36 lg:shrink-0">
              <label
                htmlFor="select-semester"
                className="block text-xs font-medium text-slate-600 mb-1.5"
              >
                Semester
              </label>
              <select
                id="select-semester"
                value={selectedSemester}
                onChange={(e) => onChangeSemester(e.target.value as Semester)}
                className="w-full h-10 px-3 text-sm bg-white border border-slate-200 hover:border-slate-300 rounded-lg text-slate-900 focus:outline-none focus:ring-2 focus:ring-sky-700"
              >
                <option value="1">Semester 1</option>
                <option value="2">Semester 2</option>
              </select>
            </div>
          </div>
        </div>

        {/* Ringkasan Kelas & Komposisi Bobot Nilai (Simetris, Tanpa Singkatan) */}
        <div className="pt-4 border-t border-slate-200/80 space-y-4">
          <div className="grid grid-cols-2 lg:grid-cols-4 gap-3 sm:gap-3.5 lg:gap-0 lg:divide-x lg:divide-slate-200/80">
            <div className="bg-slate-50/80 lg:bg-transparent border border-slate-200/70 lg:border-0 rounded-lg lg:rounded-none p-3 sm:p-3.5 lg:p-0 lg:pr-5 flex flex-col justify-between">
              <div className="text-xs font-medium text-slate-500">Rombongan Belajar</div>
              <div className="text-base sm:text-lg font-semibold text-slate-900 tabular-nums mt-1 leading-snug">
                {selectedRombel ? `Kelas ${selectedRombel}` : 'Belum Dipilih'} ({classStudents.length} Siswa)
              </div>
              <div className="text-xs text-slate-500 mt-1 tabular-nums leading-snug">
                {config.hariEfektif} Hari Efektif Belajar
              </div>
            </div>

            <div className="bg-slate-50/80 lg:bg-transparent border border-slate-200/70 lg:border-0 rounded-lg lg:rounded-none p-3 sm:p-3.5 lg:p-0 lg:px-5 flex flex-col justify-between">
              <div className="text-xs font-medium text-slate-500">Persentase Kehadiran</div>
              <div className="text-base sm:text-lg font-semibold text-emerald-700 tabular-nums mt-1 leading-snug">
                {classStudents.length > 0 ? `${classStats.hadirPct}% Hadir` : 'Belum Ada Data'}
              </div>
              <div className="text-xs text-slate-500 mt-1 tabular-nums leading-snug">
                {classStudents.length > 0
                  ? `Sakit ${classStats.sakitPct}% · Ijin ${classStats.ijinPct}% · Alfa ${classStats.alfaPct}%`
                  : 'Menunggu data siswa'}
              </div>
            </div>

            <div className="bg-slate-50/80 lg:bg-transparent border border-slate-200/70 lg:border-0 rounded-lg lg:rounded-none p-3 sm:p-3.5 lg:p-0 lg:px-5 flex flex-col justify-between">
              <div className="text-xs font-medium text-slate-500">Kelengkapan Penilaian</div>
              <div className="text-base sm:text-lg font-semibold text-slate-900 tabular-nums mt-1 leading-snug">
                {classStats.gradedCount} dari {classStudents.length} Siswa
              </div>
              <div className="text-xs text-slate-500 mt-1 tabular-nums leading-snug">
                {classStudents.length === 0
                  ? 'Belum ada siswa di rombel ini'
                  : classStudents.length - classStats.gradedCount === 0
                    ? 'Semua siswa sudah dinilai'
                    : `${classStudents.length - classStats.gradedCount} siswa belum dinilai`}
              </div>
            </div>

            <div className="bg-slate-50/80 lg:bg-transparent border border-slate-200/70 lg:border-0 rounded-lg lg:rounded-none p-3 sm:p-3.5 lg:p-0 lg:pl-5 flex flex-col justify-between">
              <div className="text-xs font-medium text-slate-500">Rata-rata Nilai Akhir</div>
              <div className="text-base sm:text-lg font-semibold text-sky-800 tabular-nums mt-1 leading-snug">
                {classStats.avgFinal !== null ? `${classStats.avgFinal}` : 'Belum Ada Nilai'}
              </div>
              <div className="text-xs text-slate-500 mt-1 tabular-nums leading-snug">
                Kriteria Ketercapaian Minimal: {config.kkm}
              </div>
            </div>
          </div>

          <div className="pt-4 border-t border-slate-200/80">
            <div className="flex flex-wrap items-center justify-between gap-2 mb-3">
              <span className="text-xs sm:text-[13px] font-semibold text-slate-700">
                Komposisi Bobot Nilai Akhir Rapor
              </span>
              <span className="text-xs font-medium text-slate-500 tabular-nums">
                Total Bobot:{' '}
                {config.bobotKehadiran +
                  config.bobotKeaktifan +
                  config.bobotSikap +
                  config.bobotFormatif +
                  config.bobotSumatif +
                  config.bobotSas}
                %
              </span>
            </div>
            <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-2.5 sm:gap-3 lg:gap-0 lg:divide-x lg:divide-slate-200/80">
              <div className="bg-slate-50/80 lg:bg-transparent border border-slate-200/70 lg:border-0 rounded-lg lg:rounded-none p-2.5 sm:p-3 lg:p-0 lg:pr-4 flex flex-col justify-between">
                <div className="text-xs text-slate-600 leading-snug">Kehadiran</div>
                <div className="text-base font-semibold text-slate-900 tabular-nums mt-1">
                  {config.bobotKehadiran}%
                </div>
              </div>
              <div className="bg-slate-50/80 lg:bg-transparent border border-slate-200/70 lg:border-0 rounded-lg lg:rounded-none p-2.5 sm:p-3 lg:p-0 lg:px-4 flex flex-col justify-between">
                <div className="text-xs text-slate-600 leading-snug">Keaktifan &amp; Partisipasi</div>
                <div className="text-base font-semibold text-slate-900 tabular-nums mt-1">
                  {config.bobotKeaktifan}%
                </div>
              </div>
              <div className="bg-slate-50/80 lg:bg-transparent border border-slate-200/70 lg:border-0 rounded-lg lg:rounded-none p-2.5 sm:p-3 lg:p-0 lg:px-4 flex flex-col justify-between">
                <div className="text-xs text-slate-600 leading-snug">Sikap &amp; Perilaku</div>
                <div className="text-base font-semibold text-slate-900 tabular-nums mt-1">
                  {config.bobotSikap}%
                </div>
              </div>
              <div className="bg-slate-50/80 lg:bg-transparent border border-slate-200/70 lg:border-0 rounded-lg lg:rounded-none p-2.5 sm:p-3 lg:p-0 lg:px-4 flex flex-col justify-between">
                <div className="text-xs text-slate-600 leading-snug">Asesmen Formatif</div>
                <div className="text-base font-semibold text-slate-900 tabular-nums mt-1">
                  {config.bobotFormatif}%
                </div>
              </div>
              <div className="bg-slate-50/80 lg:bg-transparent border border-slate-200/70 lg:border-0 rounded-lg lg:rounded-none p-2.5 sm:p-3 lg:p-0 lg:px-4 flex flex-col justify-between">
                <div className="text-xs text-slate-600 leading-snug">Asesmen Sumatif</div>
                <div className="text-base font-semibold text-slate-900 tabular-nums mt-1">
                  {config.bobotSumatif}%
                </div>
              </div>
              <div className="bg-slate-50/80 lg:bg-transparent border border-slate-200/70 lg:border-0 rounded-lg lg:rounded-none p-2.5 sm:p-3 lg:p-0 lg:pl-4 flex flex-col justify-between">
                <div className="text-xs text-slate-600 leading-snug">Sumatif Akhir Semester</div>
                <div className="text-base font-semibold text-slate-900 tabular-nums mt-1">
                  {config.bobotSas}%
                </div>
              </div>
            </div>
          </div>
        </div>
      </AnimatedSection>

      {/* Toolbar & Actions */}
      <motion.div
        initial={{ opacity: 0, y: 10 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.24, delay: 0.08, ease: EASE_SMOOTH }}
        className="flex flex-col lg:flex-row lg:items-center justify-between gap-3"
      >
        <div className="relative w-full lg:w-80">
          <Search
            className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none"
            aria-hidden="true"
          />
          <input
            type="search"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder="Cari nama murid atau NIS..."
            aria-label="Cari nama murid atau NIS"
            className="w-full h-10 pl-9 pr-3 text-sm bg-white border border-slate-200 hover:border-slate-300 rounded-lg text-slate-900 placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-sky-700"
          />
        </div>

        <div className="grid grid-cols-2 sm:grid-cols-3 lg:flex lg:items-center gap-2 w-full lg:w-auto">
          <button
            type="button"
            onClick={handleRequestSaveGrades}
            disabled={!activeSubject || dirtyList.length === 0 || isSavingGrades}
            className="col-span-2 sm:col-span-1 inline-flex items-center justify-center gap-2 px-4 min-h-[40px] lg:min-h-0 py-2 text-xs font-medium text-white bg-emerald-700 rounded-lg hover:bg-emerald-800 disabled:opacity-50 transition-colors whitespace-nowrap shrink-0"
          >
            <Save className="w-4 h-4" aria-hidden="true" />
            {dirtyList.length > 0 ? `Simpan Nilai (${dirtyList.length})` : 'Simpan Nilai'}
          </button>
          <button
            type="button"
            onClick={handleExportXlsx}
            disabled={!activeSubject}
            className="inline-flex items-center justify-center gap-2 px-3.5 sm:px-4 min-h-[40px] lg:min-h-0 py-2 text-xs font-medium text-slate-700 bg-white border border-slate-200 hover:border-slate-300 rounded-lg hover:bg-slate-50 disabled:opacity-50 transition-colors whitespace-nowrap shrink-0"
          >
            <FileSpreadsheet className="w-4 h-4" aria-hidden="true" />
            Unduh XLSX
          </button>
          <button
            type="button"
            onClick={handleExportRekapPdf}
            disabled={!activeSubject}
            className="inline-flex items-center justify-center gap-2 px-3.5 sm:px-4 min-h-[40px] lg:min-h-0 py-2 text-xs font-medium text-white bg-sky-800 rounded-lg hover:bg-sky-900 disabled:opacity-50 transition-colors whitespace-nowrap shrink-0"
          >
            <Download className="w-4 h-4" aria-hidden="true" />
            Cetak Rekap PDF
          </button>
        </div>
      </motion.div>

      <AnimatedBanner show={Boolean(validationError)} bannerKey="gradebook-validation-error">
        <div
          role="alert"
          className="bg-rose-50 border border-rose-200 text-rose-900 px-4 py-2.5 rounded-xl text-xs font-medium"
        >
          {validationError}
        </div>
      </AnimatedBanner>

      <ConfirmModal
        isOpen={confirmSaveOpen}
        title="Konfirmasi Simpan Nilai"
        description={
          <>
            Validasi nilai berhasil. Yakin ingin menyimpan{' '}
            <span className="font-semibold text-slate-900">
              {dirtyList.length} perubahan data nilai
            </span>{' '}
            siswa Kelas <span className="font-semibold">{selectedRombel}</span> (
            {resolvedActiveSubject?.shortName}) ke cloud?
          </>
        }
        variant="success"
        confirmLabel="Ya, Simpan Nilai"
        cancelLabel="Batal"
        isProcessing={isSavingGrades}
        onCancel={() => setConfirmSaveOpen(false)}
        onConfirm={handleConfirmSaveGrades}
      />

      {/* Spreadsheet Gradebook Table */}
      <AnimatedSection
        delay={0.14}
        className="bg-white border border-slate-200/80 rounded-xl overflow-hidden"
      >
        {students.length === 0 ? (
          <div className="px-5 py-8 sm:p-10 text-center space-y-3">
            <h2 className="text-base font-semibold text-slate-900">
              Belum Ada Data Siswa di Sekolah Ini
            </h2>
            <p className="text-xs sm:text-sm text-slate-500 max-w-md mx-auto leading-relaxed">
              {isAdmin
                ? 'Impor seluruh data siswa dari file Excel (.XLSX) atau tambahkan siswa secara manual, lalu atur mata pelajaran untuk mulai mengisi nilai.'
                : 'Admin belum mengimpor data siswa ke sekolah ini. Klik Sinkronkan Cloud di atas setelah Admin mengimpor data siswa.'}
            </p>
            {isAdmin && (
              <div className="grid grid-cols-1 sm:grid-cols-2 sm:inline-grid gap-2.5 pt-2 w-full sm:w-auto">
                <button
                  type="button"
                  onClick={onOpenSettings}
                  className="inline-flex items-center justify-center gap-1.5 px-4 min-h-[42px] sm:min-h-[40px] py-2 text-xs font-medium text-white bg-sky-800 rounded-lg hover:bg-sky-900"
                >
                  <FileSpreadsheet className="w-4 h-4" aria-hidden="true" />
                  Impor / Tambah Siswa
                </button>
                <button
                  type="button"
                  onClick={onOpenSubjectModal}
                  className="inline-flex items-center justify-center gap-1.5 px-4 min-h-[42px] sm:min-h-[40px] py-2 text-xs font-medium text-sky-900 bg-sky-50 border border-sky-200 rounded-lg hover:bg-sky-100"
                >
                  <SlidersHorizontal className="w-4 h-4" aria-hidden="true" />
                  Atur Mapel &amp; Kelas
                </button>
              </div>
            )}
          </div>
        ) : !resolvedActiveSubject || !canGradeCurrentSelection ? (
          <div className="px-5 py-8 sm:p-10 text-center space-y-3">
            <h2 className="text-base font-semibold text-slate-900">
              {!isAdmin && isSignedIn
                ? 'Belum ada mata pelajaran tanggung jawab untuk akun Anda.'
                : selectedRombel && availableSubjects.length === 0
                  ? `Belum ada mata pelajaran untuk Rombel ${selectedRombel}.`
                  : selectedRombel
                    ? `Rombel ${selectedRombel} atau mata pelajaran ini belum ditetapkan sebagai tanggung jawab mengajar.`
                    : 'Belum ada mata pelajaran aktif yang ditetapkan.'}
            </h2>
            <p className="text-xs sm:text-sm text-slate-500 max-w-lg mx-auto leading-relaxed">
              {!isAdmin && isSignedIn
                ? `Akun Anda sudah terhubung ke sekolah ini (${students.length} siswa tersinkron). Hubungi Operator/Admin Sekolah untuk menugaskan mata pelajaran dan rombel Anda.`
                : selectedRombel && availableSubjects.length === 0
                  ? `Nilai hanya dapat diisi untuk kelas yang sudah memiliki mata pelajaran aktif. Tambahkan Rombel ${selectedRombel} pada katalog master mapel terlebih dahulu.`
                  : 'Guru hanya dapat mengisi nilai pada mata pelajaran dan rombel yang secara resmi ditugaskan oleh Operator/Admin.'}
            </p>
            <div className="pt-1 flex justify-center">
              <button
                type="button"
                onClick={onOpenSubjectModal}
                className="w-full sm:w-auto inline-flex items-center justify-center gap-1.5 px-4 min-h-[42px] sm:min-h-[40px] py-2 text-xs font-medium text-white bg-sky-800 rounded-lg hover:bg-sky-900"
              >
                <SlidersHorizontal className="w-4 h-4" aria-hidden="true" />
                {isAdmin ? 'Katalog Mapel & Penugasan' : 'Lihat Mata Pelajaran Saya'}
              </button>
            </div>
          </div>
        ) : rowModels.length === 0 ? (
          <div className="px-5 py-8 sm:p-10 text-center space-y-3">
            <h2 className="text-base font-semibold text-slate-800">
              Tidak ada siswa ditemukan di Rombel {selectedRombel}.
            </h2>
            <p className="text-xs sm:text-sm text-slate-500 leading-relaxed">
              {searchQuery.trim()
                ? `Tidak ada nama murid atau NIS yang cocok dengan "${searchQuery.trim()}".`
                : 'Ubah kata kunci pencarian atau tambahkan siswa baru di menu Siswa.'}
            </p>
            {searchQuery.trim() && (
              <div className="pt-1">
                <button
                  type="button"
                  onClick={() => setSearchQuery('')}
                  className="inline-flex items-center justify-center px-4 py-2 text-xs font-medium text-sky-900 bg-sky-50 border border-sky-200 rounded-lg hover:bg-sky-100 transition-colors"
                >
                  Reset Pencarian
                </button>
              </div>
            )}
          </div>
        ) : (
          <div>
            {/* Compact Spreadsheet Context & Legend Bar */}
            <div className="px-4 py-2.5 bg-slate-50/70 border-b border-slate-200 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2 text-xs">
              <div className="flex flex-wrap items-center gap-x-2 gap-y-1 text-slate-600">
                <span className="font-semibold text-slate-900">
                  {resolvedActiveSubject.code} — {resolvedActiveSubject.name}
                </span>
                <span className="text-slate-300" aria-hidden="true">·</span>
                <span className="tabular-nums">Kelas {selectedRombel}</span>
                <span className="text-slate-300" aria-hidden="true">·</span>
                <span className="tabular-nums">
                  {rowModels.length === classStudents.length
                    ? `${classStudents.length} Murid`
                    : `${rowModels.length} dari ${classStudents.length} Murid`}
                </span>
                <span className="text-slate-300" aria-hidden="true">·</span>
                <span className="tabular-nums">
                  KKM {resolveSubjectKkm(resolvedActiveSubject, config.kkm)}
                </span>
              </div>
              <div
                ref={selectionBarRef}
                className="flex flex-wrap items-center gap-x-3 gap-y-1.5 text-[11px] text-slate-500"
              >
                {selectionRange && selectionRange.cellCount > 1 ? (
                  <div
                    data-testid="gradebook-selection-controls"
                    className="flex flex-wrap items-center gap-2"
                  >
                    <span className="font-semibold text-sky-900 tabular-nums">
                      {formatSelectionSummary(selectionRange)} dipilih
                    </span>
                    <button
                      type="button"
                      onClick={copySelectedCellsToClipboard}
                      data-testid="copy-selected-cells-btn"
                      className={`inline-flex items-center gap-1.5 px-2.5 py-1 text-[11px] font-medium rounded-md border transition-colors ${
                        copiedSummary
                          ? 'bg-emerald-50 text-emerald-800 border-emerald-200'
                          : 'bg-sky-800 text-white border-sky-800 hover:bg-sky-900'
                      }`}
                    >
                      {copiedSummary ? (
                        <>
                          <Check className="w-3.5 h-3.5" aria-hidden="true" />
                          Tersalin
                        </>
                      ) : (
                        <>
                          <Copy className="w-3.5 h-3.5" aria-hidden="true" />
                          Salin (Ctrl+C)
                        </>
                      )}
                    </button>
                    <button
                      type="button"
                      onClick={handleDeleteSelectedCells}
                      disabled={selectionEditableCount === 0}
                      data-testid="delete-selected-cells-btn"
                      title={
                        selectionEditableCount > 0
                          ? `Hapus ${selectionEditableCount} sel input nilai (Delete / Backspace)`
                          : 'Pilihan tidak memuat sel input nilai yang dapat dihapus'
                      }
                      className="inline-flex items-center gap-1.5 px-2.5 py-1 text-[11px] font-medium text-rose-800 bg-rose-50 border border-rose-200 rounded-md hover:bg-rose-100 disabled:opacity-45 disabled:cursor-not-allowed transition-colors"
                    >
                      <Trash2 className="w-3.5 h-3.5" aria-hidden="true" />
                      Hapus (Del)
                    </button>
                    <button
                      type="button"
                      onClick={handleClearSelection}
                      aria-label="Batalkan pilihan sel"
                      className="inline-flex items-center gap-1 px-2 py-1 text-[11px] font-medium text-slate-600 bg-white border border-slate-300 rounded-md hover:bg-slate-100 transition-colors"
                    >
                      <X className="w-3 h-3" aria-hidden="true" />
                      Batal
                    </button>
                  </div>
                ) : (
                  <>
                    <span className="inline-flex items-center gap-1.5">
                      <span className="w-3 h-3 bg-white border border-slate-300 inline-block" aria-hidden="true" />
                      Input nilai
                    </span>
                    <span className="inline-flex items-center gap-1.5">
                      <span className="w-3 h-3 bg-slate-100 border border-slate-300 inline-block" aria-hidden="true" />
                      Hitung otomatis
                    </span>
                    <span className="text-sky-800/80 font-medium">
                      Arahkan kursor / ketuk judul kolom untuk info &amp; bobot
                    </span>
                    <span className="hidden xl:inline text-slate-400">
                      Seret sel · Ctrl+C salin · Del hapus · Tempel Excel
                    </span>
                  </>
                )}
              </div>
            </div>

            <TableTooltipProvider>
            <div
              ref={tableContainerRef}
              tabIndex={-1}
              onKeyDown={handleGradeTableKeyDown}
              onCopy={handleTableCopy}
              className="focus:outline-none"
            >
            <div ref={tableScrollRef} className="overflow-x-auto">
              <table
                ref={gradeTableRef}
                onPaste={handleGradeTablePaste}
                className="w-full border-collapse text-xs"
              >
                <thead>
                  {/* Tier 1: Domain Group Bands */}
                  <tr className="bg-slate-100 border-b border-slate-200 text-slate-700 text-[11px]">
                    <TooltipTh
                      rowSpan={3}
                      data-sticky-column="0"
                      tooltip={getStaticColumnTooltip('no', config, resolvedActiveSubject)}
                      className="md:sticky z-30 w-8 min-w-[32px] px-1 py-2 text-center font-semibold border-r border-slate-200 bg-slate-100"
                    >
                      No
                    </TooltipTh>
                    <TooltipTh
                      rowSpan={3}
                      data-sticky-column="1"
                      tooltip={getStaticColumnTooltip('nis', config, resolvedActiveSubject)}
                      showDottedHint
                      className="md:sticky z-30 w-[80px] min-w-[80px] px-2 py-2 text-left font-semibold border-r border-slate-200 whitespace-nowrap bg-slate-100"
                    >
                      NIS
                    </TooltipTh>
                    <TooltipTh
                      rowSpan={3}
                      data-sticky-column="2"
                      tooltip={getStaticColumnTooltip('nama', config, resolvedActiveSubject)}
                      className="sticky z-30 w-[144px] sm:w-[164px] min-w-[144px] sm:min-w-[164px] max-w-[180px] px-2 py-2 text-left font-semibold border-r border-slate-200 whitespace-nowrap bg-slate-100 shadow-[4px_0_8px_-4px_rgba(15,23,42,0.12)] md:shadow-none"
                    >
                      Nama Murid
                    </TooltipTh>
                    <TooltipTh
                      rowSpan={3}
                      data-sticky-column="3"
                      tooltip={getStaticColumnTooltip('jk', config, resolvedActiveSubject)}
                      showDottedHint
                      className="md:sticky z-30 w-8 min-w-[32px] px-1 py-2 text-center font-semibold border-r border-slate-300 bg-slate-100 md:shadow-[4px_0_8px_-4px_rgba(15,23,42,0.12)]"
                    >
                      JK
                    </TooltipTh>
                    <TooltipTh
                      colSpan={5}
                      tooltip={getStaticColumnTooltip('band-kehadiran', config, resolvedActiveSubject)}
                      className="px-1.5 py-2 text-center font-semibold border-r border-slate-300 bg-slate-100 text-slate-800 shadow-[inset_0_2px_0_0_#10b981] whitespace-nowrap"
                    >
                      Kehadiran
                    </TooltipTh>
                    <TooltipTh
                      colSpan={2}
                      tooltip={getStaticColumnTooltip('band-sikap', config, resolvedActiveSubject)}
                      className="px-1.5 py-2 text-center font-semibold border-r border-slate-300 bg-slate-100 text-slate-800 shadow-[inset_0_2px_0_0_#d97706] whitespace-nowrap"
                    >
                      Sikap &amp; Keaktifan
                    </TooltipTh>
                    <TooltipTh
                      colSpan={totalFormatifCols + 1}
                      tooltip={getStaticColumnTooltip('band-formatif', config, resolvedActiveSubject)}
                      className="px-1.5 py-2 text-center font-semibold border-r border-slate-300 bg-slate-100 text-sky-950 shadow-[inset_0_2px_0_0_#0284c7] whitespace-nowrap"
                    >
                      Asesmen Formatif ({tpKeys.length} TP)
                    </TooltipTh>
                    <TooltipTh
                      colSpan={slmKeys.length + 1}
                      tooltip={getStaticColumnTooltip('band-sumatif', config, resolvedActiveSubject)}
                      className="px-1.5 py-2 text-center font-semibold border-r border-slate-300 bg-slate-100 text-teal-950 shadow-[inset_0_2px_0_0_#0d9488] whitespace-nowrap"
                    >
                      Asesmen Sumatif ({slmKeys.length} SLM)
                    </TooltipTh>
                    <TooltipTh
                      rowSpan={3}
                      tooltip={getStaticColumnTooltip('sas', config, resolvedActiveSubject)}
                      showDottedHint
                      className="w-[42px] min-w-[42px] px-1 py-2 text-center font-semibold border-r border-slate-300 bg-slate-100 text-indigo-950 shadow-[inset_0_2px_0_0_#4f46e5] whitespace-nowrap"
                    >
                      SAS
                    </TooltipTh>
                    <TooltipTh
                      colSpan={3}
                      darkSurface
                      tooltip={getStaticColumnTooltip('band-akhir', config, resolvedActiveSubject)}
                      className="px-1.5 py-2 text-center font-semibold bg-slate-900 text-white shadow-[inset_0_2px_0_0_#0284c7] whitespace-nowrap"
                    >
                      Nilai Akhir Rapor
                    </TooltipTh>
                  </tr>

                  {/* Tier 2: Column & TP Headers */}
                  <tr className="bg-slate-50 border-b border-slate-200 text-slate-700 text-[11px]">
                    {/* Kehadiran */}
                    <TooltipTh
                      rowSpan={2}
                      tooltip={getStaticColumnTooltip('sakit', config, resolvedActiveSubject)}
                      showDottedHint
                      className="w-[34px] min-w-[34px] px-1 py-1.5 text-center font-medium border-r border-slate-200 whitespace-nowrap"
                    >
                      S
                    </TooltipTh>
                    <TooltipTh
                      rowSpan={2}
                      tooltip={getStaticColumnTooltip('ijin', config, resolvedActiveSubject)}
                      showDottedHint
                      className="w-[34px] min-w-[34px] px-1 py-1.5 text-center font-medium border-r border-slate-200 whitespace-nowrap"
                    >
                      I
                    </TooltipTh>
                    <TooltipTh
                      rowSpan={2}
                      tooltip={getStaticColumnTooltip('alfa', config, resolvedActiveSubject)}
                      showDottedHint
                      className="w-[34px] min-w-[34px] px-1 py-1.5 text-center font-medium border-r border-slate-200 whitespace-nowrap"
                    >
                      A
                    </TooltipTh>
                    <TooltipTh
                      rowSpan={2}
                      tooltip={getStaticColumnTooltip('hadir', config, resolvedActiveSubject)}
                      showDottedHint
                      className="w-[40px] min-w-[40px] px-1 py-1.5 text-center font-semibold border-r border-slate-200 bg-slate-100/70 whitespace-nowrap"
                    >
                      Hadir
                    </TooltipTh>
                    <TooltipTh
                      rowSpan={2}
                      tooltip={getStaticColumnTooltip('nilai-hadir', config, resolvedActiveSubject)}
                      showDottedHint
                      className="w-[40px] min-w-[40px] px-1 py-1.5 text-center font-semibold border-r border-slate-300 bg-slate-100/70 whitespace-nowrap"
                    >
                      Nilai
                    </TooltipTh>

                    {/* Sikap & Keaktifan */}
                    <TooltipTh
                      rowSpan={2}
                      tooltip={getStaticColumnTooltip('keaktifan', config, resolvedActiveSubject)}
                      showDottedHint
                      className="w-[58px] min-w-[58px] px-1 py-1.5 text-center font-medium border-r border-slate-200 whitespace-nowrap"
                    >
                      Keaktifan
                    </TooltipTh>
                    <TooltipTh
                      rowSpan={2}
                      tooltip={getStaticColumnTooltip('sikap', config, resolvedActiveSubject)}
                      showDottedHint
                      className="w-[54px] min-w-[54px] px-1 py-1.5 text-center font-medium border-r border-slate-300 whitespace-nowrap"
                    >
                      Sikap
                    </TooltipTh>

                    {/* Formatif Dinamis (Header TP & Jumlah KKTP) */}
                    {tpKeys.map((field, tpIdx) => {
                      const count = tpKktpCounts[tpIdx] ?? 1;
                      return (
                        <TooltipTh
                          key={field}
                          colSpan={count > 1 ? count + 1 : 1}
                          tooltip={getTpHeaderTooltip(resolvedActiveSubject, tpIdx, count, config)}
                          className="px-1 py-1 text-center font-semibold border-r border-slate-200 whitespace-nowrap text-sky-950"
                        >
                          <div>TP {tpIdx + 1}</div>
                          <div className="text-[10px] font-normal text-slate-500 tabular-nums">
                            {count} KKTP
                          </div>
                        </TooltipTh>
                      );
                    })}
                    <TooltipTh
                      rowSpan={2}
                      tooltip={getStaticColumnTooltip('rata-f', config, resolvedActiveSubject)}
                      showDottedHint
                      className="w-[42px] min-w-[42px] px-1 py-1.5 text-center font-semibold border-r border-slate-300 bg-sky-50/60 text-sky-950 whitespace-nowrap"
                    >
                      Rata-F
                    </TooltipTh>

                    {/* Sumatif Dinamis */}
                    {slmKeys.map((field, slmIdx) => (
                      <TooltipTh
                        rowSpan={2}
                        key={field}
                        tooltip={getSlmHeaderTooltip(slmIdx, config)}
                        showDottedHint
                        className="w-[40px] min-w-[40px] px-1 py-1.5 text-center font-medium border-r border-slate-200 whitespace-nowrap"
                      >
                        SLM {slmIdx + 1}
                      </TooltipTh>
                    ))}
                    <TooltipTh
                      rowSpan={2}
                      tooltip={getStaticColumnTooltip('rata-s', config, resolvedActiveSubject)}
                      showDottedHint
                      className="w-[42px] min-w-[42px] px-1 py-1.5 text-center font-semibold border-r border-slate-300 bg-teal-50/60 text-teal-950 whitespace-nowrap"
                    >
                      Rata-S
                    </TooltipTh>

                    {/* Nilai Akhir Rapor */}
                    <TooltipTh
                      rowSpan={2}
                      tooltip={getStaticColumnTooltip('akhir', config, resolvedActiveSubject)}
                      showDottedHint
                      className="w-[42px] min-w-[42px] px-1 py-1.5 text-center font-semibold border-r border-slate-200 bg-slate-100 text-slate-900 whitespace-nowrap"
                    >
                      Akhir
                    </TooltipTh>
                    <TooltipTh
                      rowSpan={2}
                      tooltip={getStaticColumnTooltip('pred', config, resolvedActiveSubject)}
                      showDottedHint
                      className="w-[38px] min-w-[38px] px-1 py-1.5 text-center font-semibold border-r border-slate-200 bg-slate-100 text-slate-900 whitespace-nowrap"
                    >
                      Pred
                    </TooltipTh>
                    <TooltipTh
                      rowSpan={2}
                      tooltip={getStaticColumnTooltip('rapor', config, resolvedActiveSubject)}
                      className="w-[50px] min-w-[50px] px-1 py-1.5 text-center font-semibold bg-slate-100 text-slate-900 whitespace-nowrap"
                    >
                      Rapor
                    </TooltipTh>
                  </tr>

                  {/* Tier 3: Sub-Headers KKTP & Rata-rata per TP */}
                  <tr className="bg-slate-50/70 border-b border-slate-300 text-[10px] text-slate-500">
                    {tpKeys.map((field, tpIdx) => {
                      const count = tpKktpCounts[tpIdx] ?? 1;
                      return (
                        <React.Fragment key={field}>
                          {Array.from({ length: count }, (_, kIdx) => (
                            <TooltipTh
                              key={`${field}-k${kIdx}`}
                              tooltip={getKktpCellHeaderTooltip(resolvedActiveSubject, tpIdx, kIdx, count)}
                              showDottedHint
                              className="w-[36px] min-w-[36px] px-0.5 py-1 text-center font-medium border-r border-slate-200 whitespace-nowrap"
                            >
                              K{kIdx + 1}
                            </TooltipTh>
                          ))}
                          {count > 1 && (
                            <TooltipTh
                              tooltip={getTpAverageHeaderTooltip(tpIdx, count)}
                              showDottedHint
                              className="w-[38px] min-w-[38px] px-0.5 py-1 text-center font-semibold border-r border-slate-200 whitespace-nowrap bg-sky-50/60 text-sky-900"
                            >
                              TP{tpIdx + 1}
                            </TooltipTh>
                          )}
                        </React.Fragment>
                      );
                    })}
                  </tr>
                </thead>

                <tbody
                  onMouseDown={handleTableMouseDown}
                  onPointerDown={handleTablePointerDown}
                  className={`divide-y divide-slate-200 bg-white ${
                    isSelectingDrag || (selectionRange && selectionRange.cellCount > 1)
                      ? 'select-none'
                      : ''
                  }`}
                >
                  {rowModels.map(({ student, record, summary }, index) => {
                    const predColor =
                      summary.predikat.kode === 'A'
                        ? 'text-emerald-700'
                        : summary.predikat.kode === 'B'
                          ? 'text-sky-700'
                          : summary.predikat.kode === 'C'
                            ? 'text-amber-700'
                            : summary.predikat.kode === 'D'
                              ? 'text-rose-700'
                              : 'text-slate-400';

                    const isMultiRange = Boolean(selectionRange && selectionRange.cellCount > 1);
                    let colCursor = 0;
                    const nextCellMeta = (isEditableCell: boolean, stickyShadow?: string) => {
                      const col = colCursor;
                      colCursor += 1;
                      const flags = getSelectionEdgeFlags(
                        index,
                        col,
                        selectionRange,
                        selectionAnchor,
                        selectionFocus,
                      );
                      const showCellBox = flags.isSelected && (isMultiRange || !isEditableCell);
                      const boxShadow = showCellBox
                        ? getSelectionCellBoxShadow(flags, stickyShadow)
                        : stickyShadow;
                      const isRangeHighlight = flags.isSelected && isMultiRange && !flags.isAnchor;
                      const isAnchorHighlight =
                        flags.isSelected && flags.isAnchor && (isMultiRange || !isEditableCell);
                      return {
                        col,
                        flags,
                        boxShadow,
                        dataAttrs: {
                          'data-grid-row': index,
                          'data-grid-col': col,
                          'data-grid-selected': isRangeHighlight ? 'true' : undefined,
                          'data-grid-anchor': isAnchorHighlight ? 'true' : undefined,
                        },
                      };
                    };

                    const noMeta = nextCellMeta(false);
                    const nisMeta = nextCellMeta(false);
                    const namaMeta = nextCellMeta(false);
                    const jkMeta = nextCellMeta(false);

                    return (
                      <tr
                        key={student.id}
                        data-testid={`grade-row-${student.nis}`}
                        className="group hover:bg-sky-50/45 focus-within:bg-sky-50/35 transition-colors"
                      >
                        <td
                          data-sticky-column="0"
                          {...noMeta.dataAttrs}
                          style={noMeta.boxShadow ? { boxShadow: noMeta.boxShadow } : undefined}
                          className="md:sticky z-10 h-9 px-1 text-center font-mono tabular-nums text-[11px] text-slate-500 border-r border-slate-200 w-8 bg-white group-hover:bg-sky-50/90 group-focus-within:bg-sky-50 data-[grid-selected=true]:bg-sky-100 data-[grid-anchor=true]:bg-white cursor-cell transition-colors"
                        >
                          {index + 1}
                        </td>
                        <td
                          data-sticky-column="1"
                          {...nisMeta.dataAttrs}
                          style={nisMeta.boxShadow ? { boxShadow: nisMeta.boxShadow } : undefined}
                          className="md:sticky z-10 h-9 px-2 font-mono tabular-nums text-[11px] text-slate-600 border-r border-slate-200 whitespace-nowrap w-[80px] bg-white group-hover:bg-sky-50/90 group-focus-within:bg-sky-50 data-[grid-selected=true]:bg-sky-100 data-[grid-anchor=true]:bg-white cursor-cell transition-colors"
                        >
                          {student.nis}
                        </td>
                        <td
                          data-sticky-column="2"
                          title={student.name}
                          {...namaMeta.dataAttrs}
                          style={namaMeta.boxShadow ? { boxShadow: namaMeta.boxShadow } : undefined}
                          className="sticky z-10 h-9 px-2 font-medium text-slate-900 border-r border-slate-200 whitespace-nowrap w-[144px] sm:w-[164px] max-w-[180px] truncate bg-white group-hover:bg-sky-50/90 group-focus-within:bg-sky-50 data-[grid-selected=true]:bg-sky-100 data-[grid-anchor=true]:bg-white shadow-[4px_0_8px_-4px_rgba(15,23,42,0.12)] md:shadow-none cursor-cell transition-colors"
                        >
                          {student.name}
                        </td>
                        <td
                          data-sticky-column="3"
                          {...jkMeta.dataAttrs}
                          style={jkMeta.boxShadow ? { boxShadow: jkMeta.boxShadow } : undefined}
                          className="md:sticky z-10 h-9 px-1 text-center text-[11px] text-slate-600 border-r border-slate-300 w-8 bg-white group-hover:bg-sky-50/90 group-focus-within:bg-sky-50 data-[grid-selected=true]:bg-sky-100 data-[grid-anchor=true]:bg-white md:shadow-[4px_0_8px_-4px_rgba(15,23,42,0.12)] cursor-cell transition-colors"
                        >
                          {student.gender}
                        </td>

                        {/* Absensi inputs (Excel-style full cell) */}
                        {(['sakit', 'ijin', 'alfa'] as const).map((field) => {
                          const labelMap = { sakit: 'Sakit', ijin: 'Ijin', alfa: 'Alfa' };
                          const meta = nextCellMeta(true);
                          return (
                            <td
                              key={field}
                              {...meta.dataAttrs}
                              style={meta.boxShadow ? { boxShadow: meta.boxShadow } : undefined}
                              className="p-0 border-r border-slate-200 text-center align-middle data-[grid-selected=true]:bg-sky-100 data-[grid-anchor=true]:bg-white"
                            >
                              <input
                                type="number"
                                data-grade-entry
                                data-grade-field={`attendance:${field}`}
                                min={0}
                                max={config.hariEfektif}
                                disabled={!canGradeCurrentSelection}
                                value={record.attendance[field]}
                                aria-label={`${labelMap[field]} - ${student.name}`}
                                onFocus={() => {
                                  if (!isDraggingRef.current) {
                                    setSelectionAnchor({ row: index, col: meta.col });
                                    setSelectionFocus({ row: index, col: meta.col });
                                  }
                                }}
                                onChange={(e) =>
                                  handleAttendanceChange(record, field, e.target.value)
                                }
                                className={`w-full h-9 px-1 text-center font-mono tabular-nums text-xs text-slate-900 bg-transparent border-0 rounded-none cursor-pointer focus:cursor-text caret-sky-800 hover:bg-sky-100/70 hover:ring-1 hover:ring-inset hover:ring-sky-400 focus:outline-none focus:bg-sky-50 focus:ring-2 focus:ring-inset focus:ring-sky-700 ${
                                  isSelectingDrag ? 'pointer-events-none select-none' : ''
                                }`}
                              />
                            </td>
                          );
                        })}

                        {(() => {
                          const hadirMeta = nextCellMeta(false);
                          const nilaiHadirMeta = nextCellMeta(false);
                          return (
                            <>
                              <td
                                data-testid={`hadir-${student.nis}`}
                                {...hadirMeta.dataAttrs}
                                style={hadirMeta.boxShadow ? { boxShadow: hadirMeta.boxShadow } : undefined}
                                className="h-9 px-1.5 text-center font-mono tabular-nums text-slate-700 bg-slate-50/80 group-hover:bg-sky-50/70 data-[grid-selected=true]:bg-sky-100 data-[grid-anchor=true]:bg-sky-50 border-r border-slate-200 cursor-cell transition-colors"
                              >
                                {summary.hadir}
                              </td>
                              <td
                                data-testid={`nilai-hadir-${student.nis}`}
                                {...nilaiHadirMeta.dataAttrs}
                                style={
                                  nilaiHadirMeta.boxShadow
                                    ? { boxShadow: nilaiHadirMeta.boxShadow }
                                    : undefined
                                }
                                className="h-9 px-1.5 text-center font-mono tabular-nums font-semibold text-slate-900 bg-slate-50/80 group-hover:bg-sky-50/70 data-[grid-selected=true]:bg-sky-100 data-[grid-anchor=true]:bg-sky-50 border-r border-slate-300 cursor-cell transition-colors"
                              >
                                {summary.nilaiKehadiran}
                              </td>
                            </>
                          );
                        })()}

                        {/* Keaktifan & Sikap inputs (Excel-style full cell) */}
                        {(() => {
                          const keaktifanMeta = nextCellMeta(true);
                          const sikapMeta = nextCellMeta(true);
                          return (
                            <>
                              <td
                                {...keaktifanMeta.dataAttrs}
                                style={
                                  keaktifanMeta.boxShadow
                                    ? { boxShadow: keaktifanMeta.boxShadow }
                                    : undefined
                                }
                                className="p-0 border-r border-slate-200 text-center align-middle data-[grid-selected=true]:bg-sky-100 data-[grid-anchor=true]:bg-white"
                              >
                                <input
                                  type="number"
                                  data-grade-entry
                                  data-grade-field="participation:keaktifan"
                                  min={0}
                                  max={100}
                                  placeholder="-"
                                  disabled={!canGradeCurrentSelection}
                                  value={record.participation?.keaktifan ?? ''}
                                  aria-label={`Keaktifan dan Partisipasi - ${student.name}`}
                                  onFocus={() => {
                                    if (!isDraggingRef.current) {
                                      setSelectionAnchor({ row: index, col: keaktifanMeta.col });
                                      setSelectionFocus({ row: index, col: keaktifanMeta.col });
                                    }
                                  }}
                                  onChange={(e) =>
                                    handleParticipationChange(record, 'keaktifan', e.target.value)
                                  }
                                  className={`w-full h-9 px-1 text-center font-mono tabular-nums text-xs text-slate-900 bg-transparent border-0 rounded-none placeholder:text-slate-300 cursor-pointer focus:cursor-text caret-sky-800 hover:bg-sky-100/70 hover:ring-1 hover:ring-inset hover:ring-sky-400 focus:outline-none focus:bg-sky-50 focus:ring-2 focus:ring-inset focus:ring-sky-700 ${
                                    isSelectingDrag ? 'pointer-events-none select-none' : ''
                                  }`}
                                />
                              </td>
                              <td
                                {...sikapMeta.dataAttrs}
                                style={sikapMeta.boxShadow ? { boxShadow: sikapMeta.boxShadow } : undefined}
                                className="p-0 border-r border-slate-300 text-center align-middle data-[grid-selected=true]:bg-sky-100 data-[grid-anchor=true]:bg-white"
                              >
                                <input
                                  type="number"
                                  data-grade-entry
                                  data-grade-field="participation:sikap"
                                  min={0}
                                  max={100}
                                  placeholder="-"
                                  disabled={!canGradeCurrentSelection}
                                  value={record.participation?.sikap ?? ''}
                                  aria-label={`Sikap dan Perilaku - ${student.name}`}
                                  onFocus={() => {
                                    if (!isDraggingRef.current) {
                                      setSelectionAnchor({ row: index, col: sikapMeta.col });
                                      setSelectionFocus({ row: index, col: sikapMeta.col });
                                    }
                                  }}
                                  onChange={(e) =>
                                    handleParticipationChange(record, 'sikap', e.target.value)
                                  }
                                  className={`w-full h-9 px-1 text-center font-mono tabular-nums text-xs text-slate-900 bg-transparent border-0 rounded-none placeholder:text-slate-300 cursor-pointer focus:cursor-text caret-sky-800 hover:bg-sky-100/70 hover:ring-1 hover:ring-inset hover:ring-sky-400 focus:outline-none focus:bg-sky-50 focus:ring-2 focus:ring-inset focus:ring-sky-700 ${
                                    isSelectingDrag ? 'pointer-events-none select-none' : ''
                                  }`}
                                />
                              </td>
                            </>
                          );
                        })()}

                        {/* Formatif inputs (KKTP dinamis per TP) */}
                        {tpKeys.map((field, tpIdx) => {
                          const count = tpKktpCounts[tpIdx] ?? 1;
                          const kktpVals = getKktpScoresForTp(record, field, count);
                          const tpAvg = calculateAverage(kktpVals);
                          return (
                            <React.Fragment key={field}>
                              {kktpVals.map((val, kIdx) => {
                                const kMeta = nextCellMeta(true);
                                return (
                                  <td
                                    key={`${field}-k${kIdx}`}
                                    {...kMeta.dataAttrs}
                                    style={kMeta.boxShadow ? { boxShadow: kMeta.boxShadow } : undefined}
                                    className="p-0 border-r border-slate-200 text-center align-middle data-[grid-selected=true]:bg-sky-100 data-[grid-anchor=true]:bg-white"
                                  >
                                    <input
                                      type="number"
                                      data-grade-entry
                                      data-grade-field={`formative:${field}:${kIdx}:${count}`}
                                      min={0}
                                      max={100}
                                      placeholder="-"
                                      disabled={!canGradeCurrentSelection}
                                      value={val ?? ''}
                                      aria-label={`Formatif TP ${tpIdx + 1} KKTP ${kIdx + 1} - ${student.name}`}
                                      onFocus={() => {
                                        if (!isDraggingRef.current) {
                                          setSelectionAnchor({ row: index, col: kMeta.col });
                                          setSelectionFocus({ row: index, col: kMeta.col });
                                        }
                                      }}
                                      onChange={(e) =>
                                        handleKktpChange(record, field, kIdx, count, e.target.value)
                                      }
                                      className={`w-full h-9 px-1 text-center font-mono tabular-nums text-xs text-slate-900 bg-transparent border-0 rounded-none placeholder:text-slate-300 cursor-pointer focus:cursor-text caret-sky-800 hover:bg-sky-100/70 hover:ring-1 hover:ring-inset hover:ring-sky-400 focus:outline-none focus:bg-sky-50 focus:ring-2 focus:ring-inset focus:ring-sky-700 ${
                                        isSelectingDrag ? 'pointer-events-none select-none' : ''
                                      }`}
                                    />
                                  </td>
                                );
                              })}
                              {count > 1 &&
                                (() => {
                                  const tpAvgMeta = nextCellMeta(false);
                                  return (
                                    <td
                                      title={`Rata-rata TP ${tpIdx + 1}`}
                                      {...tpAvgMeta.dataAttrs}
                                      style={
                                        tpAvgMeta.boxShadow
                                          ? { boxShadow: tpAvgMeta.boxShadow }
                                          : undefined
                                      }
                                      className="h-9 px-1 text-center font-mono tabular-nums font-semibold text-[11px] text-sky-900 bg-sky-50/40 group-hover:bg-sky-100/50 data-[grid-selected=true]:bg-sky-100 data-[grid-anchor=true]:bg-sky-50 border-r border-slate-200 cursor-cell transition-colors"
                                    >
                                      {tpAvg ?? '—'}
                                    </td>
                                  );
                                })()}
                            </React.Fragment>
                          );
                        })}
                        {(() => {
                          const rataFMeta = nextCellMeta(false);
                          return (
                            <td
                              data-testid={`rata-formatif-${student.nis}`}
                              {...rataFMeta.dataAttrs}
                              style={rataFMeta.boxShadow ? { boxShadow: rataFMeta.boxShadow } : undefined}
                              className="h-9 px-1.5 text-center font-mono tabular-nums font-semibold text-sky-950 bg-sky-50/60 group-hover:bg-sky-100/60 data-[grid-selected=true]:bg-sky-100 data-[grid-anchor=true]:bg-sky-50 border-r border-slate-300 cursor-cell transition-colors"
                            >
                              {summary.rataFormatif ?? '—'}
                            </td>
                          );
                        })()}

                        {/* Asesmen Sumatif (SLM 1..M) */}
                        {slmKeys.map((field) => {
                          const slmMeta = nextCellMeta(true);
                          return (
                            <td
                              key={field}
                              {...slmMeta.dataAttrs}
                              style={slmMeta.boxShadow ? { boxShadow: slmMeta.boxShadow } : undefined}
                              className="p-0 border-r border-slate-200 text-center align-middle data-[grid-selected=true]:bg-sky-100 data-[grid-anchor=true]:bg-white"
                            >
                              <input
                                type="number"
                                data-grade-entry
                                data-grade-field={`summative:${field}`}
                                min={0}
                                max={100}
                                placeholder="-"
                                disabled={!canGradeCurrentSelection}
                                value={record.summative[field] ?? ''}
                                aria-label={`${field.toUpperCase()} - ${student.name}`}
                                onFocus={() => {
                                  if (!isDraggingRef.current) {
                                    setSelectionAnchor({ row: index, col: slmMeta.col });
                                    setSelectionFocus({ row: index, col: slmMeta.col });
                                  }
                                }}
                                onChange={(e) =>
                                  handleSummativeChange(record, field, e.target.value)
                                }
                                className={`w-full h-9 px-1 text-center font-mono tabular-nums text-xs text-slate-900 bg-transparent border-0 rounded-none placeholder:text-slate-300 cursor-pointer focus:cursor-text caret-teal-800 hover:bg-teal-100/70 hover:ring-1 hover:ring-inset hover:ring-teal-400 focus:outline-none focus:bg-teal-50 focus:ring-2 focus:ring-inset focus:ring-teal-700 ${
                                  isSelectingDrag ? 'pointer-events-none select-none' : ''
                                }`}
                              />
                            </td>
                          );
                        })}
                        {(() => {
                          const rataSMeta = nextCellMeta(false);
                          const sasMeta = nextCellMeta(true);
                          const akhirMeta = nextCellMeta(false);
                          const predMeta = nextCellMeta(false);
                          return (
                            <>
                              <td
                                data-testid={`rata-sumatif-${student.nis}`}
                                {...rataSMeta.dataAttrs}
                                style={
                                  rataSMeta.boxShadow ? { boxShadow: rataSMeta.boxShadow } : undefined
                                }
                                className="h-9 px-1.5 text-center font-mono tabular-nums font-semibold text-teal-950 bg-teal-50/60 group-hover:bg-teal-100/60 data-[grid-selected=true]:bg-sky-100 data-[grid-anchor=true]:bg-sky-50 border-r border-slate-300 cursor-cell transition-colors"
                              >
                                {summary.rataSumatif ?? '—'}
                              </td>

                              {/* SAS (Terpisah dari Asesmen Sumatif) */}
                              <td
                                {...sasMeta.dataAttrs}
                                style={sasMeta.boxShadow ? { boxShadow: sasMeta.boxShadow } : undefined}
                                className="p-0 border-r border-slate-300 text-center align-middle data-[grid-selected=true]:bg-sky-100 data-[grid-anchor=true]:bg-white"
                              >
                                <input
                                  type="number"
                                  data-grade-entry
                                  data-grade-field="summative:sas"
                                  min={0}
                                  max={100}
                                  placeholder="-"
                                  disabled={!canGradeCurrentSelection}
                                  value={record.summative.sas ?? ''}
                                  aria-label={`SAS - ${student.name}`}
                                  onFocus={() => {
                                    if (!isDraggingRef.current) {
                                      setSelectionAnchor({ row: index, col: sasMeta.col });
                                      setSelectionFocus({ row: index, col: sasMeta.col });
                                    }
                                  }}
                                  onChange={(e) =>
                                    handleSummativeChange(record, 'sas', e.target.value)
                                  }
                                  className={`w-full h-9 px-1 text-center font-mono tabular-nums text-xs text-slate-900 bg-transparent border-0 rounded-none placeholder:text-slate-300 cursor-pointer focus:cursor-text caret-indigo-800 hover:bg-indigo-100/70 hover:ring-1 hover:ring-inset hover:ring-indigo-400 focus:outline-none focus:bg-indigo-50 focus:ring-2 focus:ring-inset focus:ring-indigo-700 ${
                                    isSelectingDrag ? 'pointer-events-none select-none' : ''
                                  }`}
                                />
                              </td>

                              {/* Nilai Akhir Rapor */}
                              <td
                                data-testid={`nilai-rapor-${student.nis}`}
                                {...akhirMeta.dataAttrs}
                                style={
                                  akhirMeta.boxShadow ? { boxShadow: akhirMeta.boxShadow } : undefined
                                }
                                className="h-9 px-1.5 text-center font-mono tabular-nums font-bold text-slate-900 bg-slate-100/80 group-hover:bg-slate-200/70 data-[grid-selected=true]:bg-sky-100 data-[grid-anchor=true]:bg-sky-50 border-r border-slate-200 cursor-cell transition-colors"
                              >
                                {summary.nilaiRapor ?? '—'}
                              </td>
                              <td
                                {...predMeta.dataAttrs}
                                style={predMeta.boxShadow ? { boxShadow: predMeta.boxShadow } : undefined}
                                className={`h-9 px-1 text-center font-semibold bg-slate-100/80 group-hover:bg-slate-200/70 data-[grid-selected=true]:bg-sky-100 data-[grid-anchor=true]:bg-sky-50 border-r border-slate-200 cursor-cell transition-colors ${predColor}`}
                              >
                                {summary.predikat.kode}
                              </td>
                            </>
                          );
                        })()}
                        <td className="h-9 px-1 text-center bg-slate-50/70 group-hover:bg-sky-50/70 transition-colors">
                          <button
                            type="button"
                            onClick={() => onOpenStudentRapor(student.id)}
                            aria-label={`Lihat rapor ${student.name}`}
                            className="inline-flex items-center justify-center gap-1 px-2 py-1 text-[11px] font-medium text-sky-800 hover:text-sky-950 hover:bg-sky-100/80 rounded cursor-pointer transition-colors whitespace-nowrap shrink-0"
                          >
                            <FileText className="w-3.5 h-3.5" aria-hidden="true" />
                            PDF
                          </button>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>

                {/* Aligned Class Summary Footer Row */}
                <tfoot>
                  <tr className="bg-slate-100 border-t-2 border-slate-300 text-slate-800 text-[11px] font-semibold">
                    <td
                      colSpan={4}
                      className="md:sticky md:left-0 z-10 h-9 px-2.5 text-left bg-slate-100 border-r border-slate-300 md:shadow-[4px_0_8px_-4px_rgba(15,23,42,0.12)] whitespace-nowrap"
                    >
                      Rata-rata Kelas ({rowModels.length} Murid)
                    </td>
                    <td className="h-9 px-1 text-center font-mono tabular-nums text-slate-600 border-r border-slate-200">
                      {columnAverages.sakit ?? '—'}
                    </td>
                    <td className="h-9 px-1 text-center font-mono tabular-nums text-slate-600 border-r border-slate-200">
                      {columnAverages.ijin ?? '—'}
                    </td>
                    <td className="h-9 px-1 text-center font-mono tabular-nums text-slate-600 border-r border-slate-200">
                      {columnAverages.alfa ?? '—'}
                    </td>
                    <td className="h-9 px-1.5 text-center font-mono tabular-nums text-slate-700 border-r border-slate-200">
                      {columnAverages.hadir ?? '—'}
                    </td>
                    <td className="h-9 px-1.5 text-center font-mono tabular-nums text-slate-900 border-r border-slate-300">
                      {columnAverages.nilaiKehadiran ?? '—'}
                    </td>
                    <td className="h-9 px-1 text-center font-mono tabular-nums text-slate-800 border-r border-slate-200">
                      {columnAverages.keaktifan ?? '—'}
                    </td>
                    <td className="h-9 px-1 text-center font-mono tabular-nums text-slate-800 border-r border-slate-300">
                      {columnAverages.sikap ?? '—'}
                    </td>
                    {tpKeys.map((field, tpIdx) => {
                      const count = tpKktpCounts[tpIdx] ?? 1;
                      const kktpAvgs = columnAverages.tpKktp[tpIdx] || [];
                      return (
                        <React.Fragment key={`foot-${field}`}>
                          {Array.from({ length: count }, (_, kIdx) => (
                            <td
                              key={`foot-${field}-k${kIdx}`}
                              className="h-9 px-1 text-center font-mono tabular-nums text-slate-700 border-r border-slate-200"
                            >
                              {kktpAvgs[kIdx] ?? '—'}
                            </td>
                          ))}
                          {count > 1 && (
                            <td className="h-9 px-1 text-center font-mono tabular-nums text-sky-900 bg-sky-50/50 border-r border-slate-200">
                              {columnAverages.tpAvg[tpIdx] ?? '—'}
                            </td>
                          )}
                        </React.Fragment>
                      );
                    })}
                    <td className="h-9 px-1.5 text-center font-mono tabular-nums text-sky-950 bg-sky-50/70 border-r border-slate-300">
                      {columnAverages.rataFormatif ?? '—'}
                    </td>
                    {slmKeys.map((field, slmIdx) => (
                      <td
                        key={`foot-${field}`}
                        className="h-9 px-1 text-center font-mono tabular-nums text-slate-700 border-r border-slate-200"
                      >
                        {columnAverages.slm[slmIdx] ?? '—'}
                      </td>
                    ))}
                    <td className="h-9 px-1.5 text-center font-mono tabular-nums text-teal-950 bg-teal-50/70 border-r border-slate-300">
                      {columnAverages.rataSumatif ?? '—'}
                    </td>
                    <td className="h-9 px-1 text-center font-mono tabular-nums text-indigo-950 border-r border-slate-300">
                      {columnAverages.sas ?? '—'}
                    </td>
                    <td className="h-9 px-1.5 text-center font-mono tabular-nums font-bold text-slate-900 bg-slate-200/70 border-r border-slate-200">
                      {columnAverages.nilaiRapor ?? '—'}
                    </td>
                    <td className="h-9 px-1 text-center font-semibold text-slate-800 bg-slate-200/70 border-r border-slate-200">
                      {columnAverages.predikat.kode}
                    </td>
                    <td className="h-9 px-1 text-center text-slate-400 bg-slate-100">
                      —
                    </td>
                  </tr>
                </tfoot>
              </table>
            </div>
            </div>
            </TableTooltipProvider>
          </div>
        )}
      </AnimatedSection>
    </div>
  );
};
