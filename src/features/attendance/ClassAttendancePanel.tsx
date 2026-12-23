import React, { useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import {
  CalendarDays,
  CheckCheck,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  ChevronUp,
  Download,
  FileCheck2,
  RotateCcw,
  Save,
  Search,
  Trash2,
  Users,
} from 'lucide-react';
import { ConfirmModal } from '../../shared/components/ConfirmModal';
import { AnimatedBanner, AnimatedTabPanel, SlidingTabIndicator } from '../../shared/components/MotionPrimitives';
import { formatCloudErrorMessage } from '../../services/raporStorage';
import type {
  AttendanceStatus,
  ClassAttendanceSession,
  DailyStudentAttendanceEntry,
  GradingConfig,
  RombelId,
  Semester,
  Student,
  StudentSubjectGrade,
  SubjectInfo,
} from '../../types/rapor';
import {
  applyAttendanceRecapToSubjectGrades,
  areDailyDraftsEqual,
  ATTENDANCE_STATUS_META,
  ATTENDANCE_STATUS_ORDER,
  buildAttendanceSessionId,
  buildClassAttendanceCsvExport,
  buildInitialDailyDraft,
  computeDailyAttendanceCounts,
  computeSemesterStudentAttendanceRecap,
  formatIndonesianAttendanceDate,
  formatShortAttendanceDateParts,
  formatWeekRangeLabel,
  getClassAttendanceSessions,
  getEffectiveWeekDates,
  getNextAttendanceStatus,
  getTodayLocalIsoDate,
  getWeekStartMonday,
  groupSessionsByWeek,
  isValidAttendanceDate,
  mergeDraftSessionsForRecap,
  parseAttendanceCodeKey,
  shiftIsoDate,
} from '../../utils/attendance';
import { notifyError, notifySuccess } from '../../utils/notifications';

interface ClassAttendancePanelProps {
  rombel: RombelId;
  semester: Semester;
  students: Student[];
  subjects: SubjectInfo[];
  grades: Record<string, StudentSubjectGrade>;
  config: GradingConfig;
  schoolName: string;
  academicYear: string;
  attendanceLogs: Record<string, ClassAttendanceSession>;
  canEdit?: boolean;
  pendingOfflineCount?: number;
  onChangeSemester?: (semester: Semester) => void;
  onSaveAttendanceSession: (
    session: ClassAttendanceSession,
    meta?: { baseUpdatedAt?: string },
  ) => Promise<{ savedOffline?: boolean } | void>;
  onDeleteAttendanceSession: (
    sessionId: string,
    meta?: { rombel: RombelId; semester: Semester; academicYear: string; date: string },
  ) => Promise<void>;
  onApplyAttendanceToGrades?: (records: StudentSubjectGrade[]) => Promise<void>;
  onNavigateTab?: (tab: 'gradebook' | 'students' | 'rapor' | 'subjects') => void;
}

type AttendancePanelMode = 'weekly' | 'recap';

const CELL_STATUS_TEXT_CLASSES: Record<AttendanceStatus, string> = {
  H: 'text-emerald-800',
  S: 'text-sky-900 bg-sky-50/80 font-bold',
  I: 'text-amber-900 bg-amber-50/80 font-bold',
  A: 'text-rose-900 bg-rose-50/80 font-bold',
};

export const ClassAttendancePanel: React.FC<ClassAttendancePanelProps> = ({
  rombel,
  semester,
  students,
  subjects,
  grades,
  config,
  schoolName,
  academicYear,
  attendanceLogs,
  canEdit = true,
  pendingOfflineCount = 0,
  onChangeSemester,
  onSaveAttendanceSession,
  onDeleteAttendanceSession,
  onApplyAttendanceToGrades,
  onNavigateTab,
}) => {
  const [panelMode, setPanelMode] = useState<AttendancePanelMode>('weekly');
  const [recapMonthFilter, setRecapMonthFilter] = useState<string>('');
  const [currentTodayIso, setCurrentTodayIso] = useState<string>(() => getTodayLocalIsoDate());
  const currentWeekStart = useMemo(
    () => getWeekStartMonday(currentTodayIso),
    [currentTodayIso],
  );

  const [selectedWeekStart, setSelectedWeekStart] = useState<string>(() =>
    getWeekStartMonday(getTodayLocalIsoDate()),
  );
  const [selectedDate, setSelectedDate] = useState<string>(() => getTodayLocalIsoDate());
  const [searchQuery, setSearchQuery] = useState('');
  const [draftByDate, setDraftByDate] = useState<
    Record<string, Record<string, DailyStudentAttendanceEntry>>
  >({});
  const [focusedCell, setFocusedCell] = useState<{ studentId: string; date: string } | null>(null);
  const [expandedArchiveWeek, setExpandedArchiveWeek] = useState<string | null>(null);

  const [formError, setFormError] = useState<string | null>(null);
  const [statusMessage, setStatusMessage] = useState<string | null>(null);

  const [confirmSaveOpen, setConfirmSaveOpen] = useState(false);
  const [isSaving, setIsSaving] = useState(false);

  const [confirmDeleteOpen, setConfirmDeleteOpen] = useState(false);
  const [isDeleting, setIsDeleting] = useState(false);

  const [confirmSyncGradesOpen, setConfirmSyncGradesOpen] = useState(false);
  const [isSyncingGrades, setIsSyncingGrades] = useState(false);

  const attendanceTableRef = useRef<HTMLTableElement>(null);

  const classSessions = useMemo(
    () =>
      getClassAttendanceSessions(attendanceLogs, rombel, semester, {
        academicYear: academicYear || undefined,
      }),
    [attendanceLogs, rombel, semester, academicYear],
  );

  const filteredRecapSessions = useMemo(
    () =>
      getClassAttendanceSessions(attendanceLogs, rombel, semester, {
        academicYear: academicYear || undefined,
        monthPrefix: recapMonthFilter || undefined,
      }),
    [attendanceLogs, rombel, semester, academicYear, recapMonthFilter],
  );

  const savedSessionByDate = useMemo(() => {
    const map = new Map<string, ClassAttendanceSession>();
    for (const sess of classSessions) {
      map.set(sess.date, sess);
    }
    return map;
  }, [classSessions]);

  const baselineByDate = useMemo(() => {
    const map: Record<string, Record<string, DailyStudentAttendanceEntry>> = {};
    for (const sess of classSessions) {
      map[sess.date] = buildInitialDailyDraft(students, sess);
    }
    return map;
  }, [students, classSessions]);

  useEffect(() => {
    setDraftByDate(baselineByDate);
    setFormError(null);
    setConfirmSaveOpen(false);
    setConfirmDeleteOpen(false);
  }, [baselineByDate, rombel, semester]);

  useEffect(() => {
    const today = getTodayLocalIsoDate();
    setCurrentTodayIso(today);
    setSelectedWeekStart(getWeekStartMonday(today));
    setSelectedDate(today);
    setFocusedCell(null);
    setExpandedArchiveWeek(null);
    setStatusMessage(null);
  }, [rombel, semester]);

  const weekDates = useMemo(
    () => getEffectiveWeekDates(selectedWeekStart, classSessions),
    [selectedWeekStart, classSessions],
  );

  const dirtyDates = useMemo(() => {
    if (students.length === 0) return [];
    const list: string[] = [];
    for (const [date, draft] of Object.entries(draftByDate)) {
      if (!isValidAttendanceDate(date)) continue;
      const saved = savedSessionByDate.get(date);
      if (saved) {
        const baseline = buildInitialDailyDraft(students, saved);
        if (!areDailyDraftsEqual(draft, baseline)) {
          list.push(date);
        }
      } else {
        const hasRecords = students.some((st) => Boolean(draft[st.id]));
        if (hasRecords) {
          list.push(date);
        }
      }
    }
    return list.sort((a, b) => a.localeCompare(b));
  }, [students, draftByDate, savedSessionByDate]);

  const isDirty = dirtyDates.length > 0;

  // Automatic week switch when system clock enters a new week
  useEffect(() => {
    const checkWeekRollover = () => {
      const nextToday = getTodayLocalIsoDate();
      if (nextToday === currentTodayIso) return;
      const prevWeek = getWeekStartMonday(currentTodayIso);
      const nextWeek = getWeekStartMonday(nextToday);
      setCurrentTodayIso(nextToday);
      if (nextWeek !== prevWeek && selectedWeekStart === prevWeek && !isDirty) {
        setSelectedWeekStart(nextWeek);
        setSelectedDate(nextToday);
        setFocusedCell(null);
        setStatusMessage(
          `Memasuki minggu baru (${formatWeekRangeLabel(nextWeek)}). Tabel absen otomatis diperbarui.`,
        );
      }
    };

    const timer = window.setInterval(checkWeekRollover, 60_000);
    window.addEventListener('focus', checkWeekRollover);
    document.addEventListener('visibilitychange', checkWeekRollover);
    return () => {
      window.clearInterval(timer);
      window.removeEventListener('focus', checkWeekRollover);
      document.removeEventListener('visibilitychange', checkWeekRollover);
    };
  }, [currentTodayIso, selectedWeekStart, isDirty]);

  const effectiveSessionsForRecap = useMemo(
    () =>
      mergeDraftSessionsForRecap({
        rombel,
        semester,
        students,
        savedSessions: classSessions,
        draftByDate,
      }),
    [rombel, semester, students, classSessions, draftByDate],
  );

  const filteredStudents = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    if (!q) return students;
    return students.filter(
      (s) => s.name.toLowerCase().includes(q) || s.nis.toLowerCase().includes(q),
    );
  }, [students, searchQuery]);

  const recapRows = useMemo(
    () => computeSemesterStudentAttendanceRecap(students, effectiveSessionsForRecap, config),
    [students, effectiveSessionsForRecap, config],
  );

  const monthFilteredRecapRows = useMemo(
    () =>
      computeSemesterStudentAttendanceRecap(
        students,
        recapMonthFilter ? filteredRecapSessions : effectiveSessionsForRecap,
        config,
      ),
    [students, recapMonthFilter, filteredRecapSessions, effectiveSessionsForRecap, config],
  );

  const recapByStudentId = useMemo(() => {
    const map = new Map<string, (typeof recapRows)[number]>();
    for (const row of recapRows) {
      map.set(row.student.id, row);
    }
    return map;
  }, [recapRows]);

  const weeklyArchive = useMemo(
    () =>
      groupSessionsByWeek(
        recapMonthFilter ? filteredRecapSessions : classSessions,
        students,
      ),
    [classSessions, filteredRecapSessions, recapMonthFilter, students],
  );

  const activeSavedSession = savedSessionByDate.get(selectedDate) || null;
  const activeDraft = draftByDate[selectedDate];
  const isActiveDateRecordedOrDrafted = Boolean(activeDraft);

  const activeDailyCounts = useMemo(
    () =>
      activeDraft
        ? computeDailyAttendanceCounts(students, activeDraft)
        : { totalStudents: students.length, hadir: 0, sakit: 0, ijin: 0, alfa: 0, presentPct: 0 },
    [students, activeDraft],
  );

  const footerSummary = useMemo(() => {
    const perDateCounts = weekDates.map((date) => {
      const records = draftByDate[date];
      if (!records) return null;
      return computeDailyAttendanceCounts(students, records);
    });
    const totalSakit = recapRows.reduce((acc, r) => acc + r.sakit, 0);
    const totalIjin = recapRows.reduce((acc, r) => acc + r.ijin, 0);
    const totalAlfa = recapRows.reduce((acc, r) => acc + r.alfa, 0);
    const totalHadir = recapRows.reduce((acc, r) => acc + r.hadirDays, 0);
    const avgPct =
      recapRows.length > 0
        ? Math.round(recapRows.reduce((acc, r) => acc + r.presentPct, 0) / recapRows.length)
        : 100;
    const avgNilai =
      recapRows.length > 0
        ? Math.round(recapRows.reduce((acc, r) => acc + r.nilaiKehadiran, 0) / recapRows.length)
        : 100;
    return {
      perDateCounts,
      totalHadir,
      totalSakit,
      totalIjin,
      totalAlfa,
      avgPct,
      avgNilai,
    };
  }, [weekDates, draftByDate, students, recapRows]);

  const syncPreview = useMemo(
    () =>
      applyAttendanceRecapToSubjectGrades({
        rombel,
        semester,
        students,
        subjects,
        existingGrades: grades,
        sessions: classSessions,
      }),
    [rombel, semester, students, subjects, grades, classSessions],
  );

  useLayoutEffect(() => {
    if (panelMode !== 'weekly') return;
    const table = attendanceTableRef.current;
    if (!table) return;

    const headerCells = Array.from(
      table.querySelectorAll<HTMLElement>('thead tr:first-child [data-sticky-column]'),
    );
    const stickyCells = Array.from(table.querySelectorAll<HTMLElement>('[data-sticky-column]'));

    const updateStickyOffsets = () => {
      headerCells.forEach((cell) => {
        cell.style.left = '';
      });

      const stickyOffsets = new Map<string, number>();
      let runningLeft = 0;
      for (const cell of headerCells) {
        const colId = cell.dataset.stickyColumn ?? '';
        if (window.getComputedStyle(cell).position === 'sticky') {
          stickyOffsets.set(colId, runningLeft);
          runningLeft += cell.getBoundingClientRect().width;
        }
      }

      stickyCells.forEach((cell) => {
        const colId = cell.dataset.stickyColumn ?? '';
        const offset = stickyOffsets.get(colId);
        cell.style.left = offset !== undefined ? `${offset}px` : '';
      });
    };

    updateStickyOffsets();
    const observer = new ResizeObserver(updateStickyOffsets);
    observer.observe(table);
    headerCells.forEach((cell) => observer.observe(cell));
    return () => observer.disconnect();
  }, [panelMode, filteredStudents.length, weekDates.length, rombel, semester]);

  const handleJumpToWeek = (targetWeekStart: string, focusDate?: string) => {
    const cleanWeek = getWeekStartMonday(targetWeekStart);
    setSelectedWeekStart(cleanWeek);
    const targetDates = getEffectiveWeekDates(cleanWeek, classSessions);
    const nextDate =
      focusDate && targetDates.includes(focusDate)
        ? focusDate
        : targetDates.includes(currentTodayIso)
          ? currentTodayIso
          : targetDates[0];
    setSelectedDate(nextDate);
    setFocusedCell(null);
    setFormError(null);
    setStatusMessage(null);
  };

  const handleShiftWeek = (deltaWeeks: number) => {
    const nextWeekStart = shiftIsoDate(selectedWeekStart, deltaWeeks * 7);
    handleJumpToWeek(nextWeekStart);
  };

  const handleReturnToCurrentWeek = () => {
    const today = getTodayLocalIsoDate();
    setCurrentTodayIso(today);
    handleJumpToWeek(getWeekStartMonday(today), today);
  };

  const handlePickDateJump = (nextDate: string) => {
    if (!isValidAttendanceDate(nextDate)) return;
    handleJumpToWeek(getWeekStartMonday(nextDate), nextDate);
  };

  const handleSetCellStatus = (date: string, studentId: string, status: AttendanceStatus) => {
    if (!canEdit) return;
    setFormError(null);
    setStatusMessage(null);
    setDraftByDate((prev) => {
      const dateMap =
        prev[date] || buildInitialDailyDraft(students, savedSessionByDate.get(date) || null);
      const existing = dateMap[studentId];
      return {
        ...prev,
        [date]: {
          ...dateMap,
          [studentId]: {
            status,
            ...(existing?.note ? { note: existing.note } : {}),
          },
        },
      };
    });
  };

  const handleSetStudentNote = (date: string, studentId: string, rawNote: string) => {
    if (!canEdit) return;
    setFormError(null);
    setStatusMessage(null);
    const trimmedMax = rawNote.slice(0, 120);
    setDraftByDate((prev) => {
      const dateMap =
        prev[date] || buildInitialDailyDraft(students, savedSessionByDate.get(date) || null);
      const existing = dateMap[studentId] || { status: 'H' as AttendanceStatus };
      return {
        ...prev,
        [date]: {
          ...dateMap,
          [studentId]: {
            status: existing.status,
            ...(trimmedMax ? { note: trimmedMax } : {}),
          },
        },
      };
    });
  };

  const handleMarkAllPresentForActiveDate = () => {
    if (!canEdit || !isValidAttendanceDate(selectedDate)) return;
    setFormError(null);
    setStatusMessage(null);
    const next: Record<string, DailyStudentAttendanceEntry> = {};
    for (const s of students) {
      next[s.id] = { status: 'H' };
    }
    setDraftByDate((prev) => ({
      ...prev,
      [selectedDate]: next,
    }));
  };

  const handleResetDraft = () => {
    setDraftByDate(baselineByDate);
    setFormError(null);
    setStatusMessage('Draf absensi dikembalikan ke data tersimpan.');
  };

  const handleTableKeyDown = (event: React.KeyboardEvent<HTMLTableElement>) => {
    const target = event.target;
    if (!(target instanceof HTMLInputElement)) return;
    const isStatusCell = target.hasAttribute('data-att-entry');
    const isNoteCell = target.hasAttribute('data-att-note');
    if (!isStatusCell && !isNoteCell) return;

    const studentId = target.dataset.attStudent || '';
    const date = target.dataset.attDate || '';

    if (isStatusCell && studentId && date) {
      if (!event.ctrlKey && !event.metaKey && !event.altKey && event.key.length === 1) {
        if (event.key === ' ') {
          event.preventDefault();
          const current = draftByDate[date]?.[studentId]?.status;
          handleSetCellStatus(date, studentId, current ? getNextAttendanceStatus(current) : 'H');
          return;
        }
        const parsed = parseAttendanceCodeKey(event.key);
        if (parsed) {
          event.preventDefault();
          handleSetCellStatus(date, studentId, parsed);
          return;
        }
        if (/[a-zA-Z0-9]/.test(event.key)) {
          event.preventDefault();
          setFormError('Gunakan kode huruf H (Hadir), S (Sakit), I (Ijin), atau A (Alfa).');
          return;
        }
      }
    }

    if (!['Enter', 'ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight'].includes(event.key)) {
      return;
    }

    if (isNoteCell && (event.key === 'ArrowLeft' || event.key === 'ArrowRight')) {
      return;
    }

    event.preventDefault();
    const table = attendanceTableRef.current;
    const row = target.closest<HTMLTableRowElement>('tr');
    if (!table || !row) return;

    const bodyRows = Array.from(table.querySelectorAll<HTMLTableRowElement>('tbody tr'));
    const rowIdx = bodyRows.indexOf(row);
    if (rowIdx < 0) return;

    if (event.key === 'Enter' || event.key === 'ArrowDown' || event.key === 'ArrowUp') {
      const targetRow = bodyRows[rowIdx + (event.key === 'ArrowUp' ? -1 : 1)];
      if (!targetRow) return;
      const selector = isStatusCell ? '[data-att-entry]' : '[data-att-note]';
      const currentCells = Array.from(row.querySelectorAll<HTMLInputElement>(selector));
      const targetCells = Array.from(targetRow.querySelectorAll<HTMLInputElement>(selector));
      const colIdx = currentCells.indexOf(target);
      const nextInput = targetCells[colIdx];
      if (nextInput) {
        nextInput.focus();
        nextInput.select();
      }
      return;
    }

    const rowInputs = Array.from(
      row.querySelectorAll<HTMLInputElement>('[data-att-entry], [data-att-note]'),
    );
    const colIdx = rowInputs.indexOf(target);
    const nextInput = rowInputs[colIdx + (event.key === 'ArrowRight' ? 1 : -1)];
    if (nextInput) {
      nextInput.focus();
      nextInput.select();
    }
  };

  const handleTablePaste = (event: React.ClipboardEvent<HTMLTableElement>) => {
    const input = event.target;
    if (!(input instanceof HTMLInputElement) || !input.hasAttribute('data-att-entry')) return;

    const text = event.clipboardData.getData('text/plain');
    if (!/[\t\r\n]/.test(text)) return;
    event.preventDefault();

    const rowsData = text.split(/\r\n|\n|\r/).map((line) => line.split('\t'));
    if (
      rowsData.length > 1 &&
      rowsData[rowsData.length - 1].length === 1 &&
      rowsData[rowsData.length - 1][0] === ''
    ) {
      rowsData.pop();
    }

    const bodyRows = Array.from(event.currentTarget.querySelectorAll('tbody tr'));
    const startRow = bodyRows.indexOf(input.closest('tr') as HTMLTableRowElement);
    if (startRow < 0) return;
    const startCol = Array.from(
      bodyRows[startRow].querySelectorAll<HTMLInputElement>('[data-att-entry]'),
    ).indexOf(input);
    if (startCol < 0) return;

    const patches: Array<{ date: string; studentId: string; status: AttendanceStatus }> = [];
    for (let r = 0; r < rowsData.length; r += 1) {
      const targetRow = bodyRows[startRow + r];
      if (!targetRow) break;
      const inputs = Array.from(targetRow.querySelectorAll<HTMLInputElement>('[data-att-entry]'));
      for (let c = 0; c < rowsData[r].length; c += 1) {
        const targetInput = inputs[startCol + c];
        if (!targetInput) continue;
        const raw = rowsData[r][c].trim();
        if (!raw || raw === '-') continue;
        const parsed = parseAttendanceCodeKey(raw);
        if (!parsed) {
          const msg = `Kode absensi "${raw}" tidak valid. Gunakan huruf H, S, I, atau A.`;
          setFormError(msg);
          notifyError(msg);
          return;
        }
        const date = targetInput.dataset.attDate || '';
        const studentId = targetInput.dataset.attStudent || '';
        if (date && studentId) {
          patches.push({ date, studentId, status: parsed });
        }
      }
    }

    if (patches.length === 0) return;
    setFormError(null);
    setDraftByDate((prev) => {
      const next = { ...prev };
      for (const patch of patches) {
        const baseMap =
          next[patch.date] ||
          buildInitialDailyDraft(students, savedSessionByDate.get(patch.date) || null);
        const existing = baseMap[patch.studentId];
        next[patch.date] = {
          ...baseMap,
          [patch.studentId]: {
            status: patch.status,
            ...(existing?.note ? { note: existing.note } : {}),
          },
        };
      }
      return next;
    });
    notifySuccess(`Berhasil menempelkan ${patches.length} data kehadiran.`);
  };

  const handleRequestSave = () => {
    setFormError(null);
    setStatusMessage(null);
    if (students.length === 0) {
      const msg = `Kelas ${rombel} belum memiliki siswa terdaftar.`;
      setFormError(msg);
      notifyError(msg);
      return;
    }
    if (dirtyDates.length === 0) return;
    setConfirmSaveOpen(true);
  };

  const handleConfirmSave = async () => {
    if (dirtyDates.length === 0 || !canEdit) return;
    setIsSaving(true);
    setFormError(null);
    try {
      let offlineSavedCount = 0;
      for (const date of dirtyDates) {
        const rawRecords = draftByDate[date] || {};
        const normalizedRecords: Record<string, DailyStudentAttendanceEntry> = {};
        for (const st of students) {
          const entry = rawRecords[st.id];
          const status = entry?.status || 'H';
          const note = entry?.note?.trim().slice(0, 120) || '';
          normalizedRecords[st.id] = {
            status,
            ...(note ? { note } : {}),
          };
        }
        const existing = savedSessionByDate.get(date);
        const res = await onSaveAttendanceSession(
          {
            id: buildAttendanceSessionId(semester, rombel, date),
            rombel,
            semester,
            academicYear: academicYear || '2025/2026',
            date,
            records: normalizedRecords,
          },
          { baseUpdatedAt: existing?.updatedAt },
        );
        if (res && res.savedOffline) offlineSavedCount++;
      }
      setConfirmSaveOpen(false);
      const msg =
        offlineSavedCount > 0
          ? `Anda sedang offline. ${offlineSavedCount} hari absensi Kelas ${rombel} disimpan ke antrean lokal dan akan disinkronkan otomatis saat online.`
          : dirtyDates.length === 1
            ? `Absensi Kelas ${rombel} tanggal ${formatIndonesianAttendanceDate(dirtyDates[0])} berhasil disimpan.`
            : `Absensi Kelas ${rombel} untuk ${dirtyDates.length} hari berhasil disimpan.`;
      setStatusMessage(msg);
      notifySuccess(msg);
    } catch (error) {
      const msg = `Gagal menyimpan absensi: ${formatCloudErrorMessage(error)}`;
      setFormError(msg);
      notifyError(msg);
    } finally {
      setIsSaving(false);
    }
  };

  const handleConfirmDeleteSession = async () => {
    if (!activeSavedSession || !canEdit) return;
    setIsDeleting(true);
    setFormError(null);
    try {
      await onDeleteAttendanceSession(activeSavedSession.id, {
        rombel,
        semester,
        academicYear: academicYear || '2025/2026',
        date: selectedDate,
      });
      setConfirmDeleteOpen(false);
      const msg = `Catatan absensi Kelas ${rombel} tanggal ${formatIndonesianAttendanceDate(selectedDate)} dihapus.`;
      setStatusMessage(msg);
      notifySuccess(msg);
    } catch (error) {
      const msg = `Gagal menghapus absensi: ${formatCloudErrorMessage(error)}`;
      setFormError(msg);
      notifyError(msg);
    } finally {
      setIsDeleting(false);
    }
  };

  const handleConfirmSyncGrades = async () => {
    if (!onApplyAttendanceToGrades) return;
    setIsSyncingGrades(true);
    setFormError(null);
    try {
      if (syncPreview.updatedRecords.length > 0) {
        await onApplyAttendanceToGrades(syncPreview.updatedRecords);
      }
      setConfirmSyncGradesOpen(false);
      const msg =
        syncPreview.updatedRecords.length > 0
          ? `Rekap S/I/A Semester ${semester} berhasil diterapkan ke ${syncPreview.totalStudentsAffected} siswa (${syncPreview.totalSubjectsAffected} mapel) di Input Nilai & Rapor.`
          : `Data S/I/A di Input Nilai & Rapor Kelas ${rombel} sudah sama dengan rekap absensi.`;
      setStatusMessage(msg);
      notifySuccess(msg);
    } catch (error) {
      const msg = `Gagal menerapkan rekap absensi ke nilai: ${formatCloudErrorMessage(error)}`;
      setFormError(msg);
      notifyError(msg);
    } finally {
      setIsSyncingGrades(false);
    }
  };

  const handleDownloadCsv = () => {
    const csv = buildClassAttendanceCsvExport({
      rombel,
      semester,
      schoolName,
      academicYear,
      sessions: effectiveSessionsForRecap,
      recapRows,
    });
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const anchor = document.createElement('a');
    anchor.href = url;
    anchor.download = `Rekap_Absensi_Kelas_${rombel}_Sem${semester}.csv`;
    document.body.appendChild(anchor);
    anchor.click();
    document.body.removeChild(anchor);
    URL.revokeObjectURL(url);
    notifySuccess(`File CSV rekap absensi Kelas ${rombel} berhasil diunduh.`);
  };

  if (students.length === 0) {
    return (
      <div
        data-testid="attendance-empty-students"
        className="py-12 px-4 text-center space-y-3 border border-slate-200 rounded-xl bg-slate-50/50"
      >
        <div className="w-11 h-11 rounded-xl bg-white border border-slate-200 text-slate-500 flex items-center justify-center mx-auto">
          <Users className="w-5 h-5" aria-hidden="true" />
        </div>
        <h3 className="text-sm sm:text-base font-semibold text-slate-900">
          Belum Ada Siswa di Kelas {rombel}
        </h3>
        <p className="text-xs sm:text-sm text-slate-500 max-w-md mx-auto leading-relaxed">
          Tambahkan atau impor daftar siswa untuk Kelas {rombel} terlebih dahulu di menu Siswa agar
          dapat mengisi tabel absensi mingguan.
        </p>
        {onNavigateTab && (
          <button
            type="button"
            onClick={() => onNavigateTab('students')}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-medium text-white bg-sky-800 rounded-lg hover:bg-sky-900 whitespace-nowrap"
          >
            Buka Menu Siswa
          </button>
        )}
      </div>
    );
  }

  const isViewingCurrentWeek = selectedWeekStart === currentWeekStart;
  const activeWeekLabel = formatWeekRangeLabel(selectedWeekStart, weekDates[weekDates.length - 1]);
  const activeShort = formatShortAttendanceDateParts(selectedDate);
  const focusedStudent = focusedCell
    ? students.find((s) => s.id === focusedCell.studentId) || null
    : null;

  return (
    <div className="space-y-3.5" data-testid="class-attendance-panel">
      {/* Sub-Mode Bar: Tabel Mingguan vs Rekap Absen */}
      <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-2.5">
        <div className="grid grid-cols-1 sm:grid-cols-12 lg:flex lg:items-center gap-2 w-full lg:w-auto">
          <div
            role="tablist"
            aria-label="Tampilan absensi mingguan dan rekap"
            className="sm:col-span-8 lg:w-auto grid grid-cols-2 lg:inline-flex items-center gap-1 p-1 bg-slate-100 rounded-lg"
          >
            <button
              type="button"
              role="tab"
              aria-selected={panelMode === 'weekly'}
              data-testid="attendance-subtab-weekly"
              onClick={() => setPanelMode('weekly')}
              className={`relative min-h-[40px] lg:min-h-0 px-2.5 sm:px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap inline-flex items-center justify-center ${
                panelMode === 'weekly'
                  ? 'text-slate-900 font-semibold'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              {panelMode === 'weekly' && (
                <SlidingTabIndicator layoutId="class-attendance-tab-indicator" />
              )}
              <span className="relative z-10">Tabel Mingguan</span>
            </button>
            <button
              type="button"
              role="tab"
              aria-selected={panelMode === 'recap'}
              data-testid="attendance-subtab-recap"
              onClick={() => setPanelMode('recap')}
              className={`relative min-h-[40px] lg:min-h-0 px-2.5 sm:px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap tabular-nums inline-flex items-center justify-center ${
                panelMode === 'recap'
                  ? 'text-slate-900 font-semibold'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              {panelMode === 'recap' && (
                <SlidingTabIndicator layoutId="class-attendance-tab-indicator" />
              )}
              <span className="relative z-10">
                Rekap Absen{' '}
                <span className="sm:hidden">({weeklyArchive.length})</span>
                <span className="hidden sm:inline">
                  ({weeklyArchive.length} minggu · {classSessions.length} hari)
                </span>
              </span>
            </button>
          </div>

          {onChangeSemester && (
            <select
              id="attendance-semester-select"
              aria-label="Pilih Semester Absensi"
              data-testid="attendance-semester-select"
              value={semester}
              onChange={(e) => onChangeSemester(e.target.value === '2' ? '2' : '1')}
              className="sm:col-span-4 lg:w-auto w-full h-10 lg:h-9 px-3 text-xs sm:text-sm bg-white border border-slate-200 hover:border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-sky-700"
            >
              <option value="1">Semester 1</option>
              <option value="2">Semester 2</option>
            </select>
          )}
        </div>

        <div className="grid grid-cols-2 lg:flex lg:items-center gap-2 w-full lg:w-auto shrink-0">
          <button
            type="button"
            data-testid="download-attendance-csv-btn"
            onClick={handleDownloadCsv}
            className={`${
              onApplyAttendanceToGrades && classSessions.length > 0 ? 'col-span-1' : 'col-span-2'
            } lg:w-auto inline-flex items-center justify-center gap-1.5 h-10 lg:h-9 px-3 text-xs font-medium text-slate-700 bg-white border border-slate-200 hover:border-slate-300 rounded-lg hover:bg-slate-50 whitespace-nowrap`}
          >
            <Download className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
            <span>Unduh CSV</span>
          </button>

          {onApplyAttendanceToGrades && classSessions.length > 0 && (
            <button
              type="button"
              data-testid="sync-attendance-grades-btn"
              onClick={() => setConfirmSyncGradesOpen(true)}
              className="col-span-1 lg:w-auto inline-flex items-center justify-center gap-1.5 h-10 lg:h-9 px-3 text-xs font-medium text-sky-900 bg-sky-50 border border-sky-200 rounded-lg hover:bg-sky-100 whitespace-nowrap"
            >
              <FileCheck2 className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
              <span className="truncate">Terapkan S/I/A ke Rapor</span>
            </button>
          )}
        </div>
      </div>

      <AnimatedBanner show={Boolean(formError)} bannerKey="att-error">
        <div
          role="alert"
          className="bg-rose-50 border border-rose-200 text-rose-900 px-3 py-2 rounded-lg text-xs font-medium"
        >
          {formError}
        </div>
      </AnimatedBanner>

      <AnimatedBanner show={Boolean(statusMessage)} bannerKey="att-status">
        <div
          role="status"
          className="bg-emerald-50 border border-emerald-200 text-emerald-900 px-3 py-2 rounded-lg text-xs font-medium"
        >
          {statusMessage}
        </div>
      </AnimatedBanner>

      {!canEdit && (
        <div className="bg-amber-50 border border-amber-200 text-amber-900 px-3.5 py-2 rounded-lg text-xs font-medium">
          Mode Lihat Saja (Read-Only): Anda tidak memiliki kewenangan mengubah absensi kelas ini.
        </div>
      )}

      {pendingOfflineCount > 0 && (
        <div className="bg-amber-50 border border-amber-200 text-amber-900 px-3.5 py-2 rounded-lg text-xs font-medium">
          Terdapat {pendingOfflineCount} draf absensi kelas yang menunggu sinkronisasi atau penyelesaian konflik.
        </div>
      )}

      {/* ===================================================================== */}
      {/* TAB 1: TABEL ABSENSI MINGGUAN (OTOMATIS MASUK MINGGU BARU)           */}
      {/* ===================================================================== */}
      <AnimatedTabPanel panelKey={panelMode}>
      {panelMode === 'weekly' && (
        <div className="space-y-3" data-testid="attendance-weekly-section">
          {/* Bar Navigasi Minggu + Cari + Semua Hadir + Simpan */}
          <div className="flex flex-col xl:flex-row xl:items-center justify-between gap-2.5 bg-slate-50/80 border border-slate-200 rounded-xl p-3 sm:p-3.5">
            <div className="grid grid-cols-2 sm:flex sm:items-center gap-2 w-full xl:w-auto">
              <div className="col-span-2 sm:flex-1 xl:flex-initial flex items-center justify-between border border-slate-300 rounded-lg bg-white overflow-hidden">
                <button
                  type="button"
                  data-testid="attendance-prev-week-btn"
                  onClick={() => handleShiftWeek(-1)}
                  title="Minggu Sebelumnya"
                  aria-label="Minggu sebelumnya"
                  className="h-10 xl:h-9 w-10 xl:w-9 inline-flex items-center justify-center text-slate-700 hover:bg-slate-50 border-r border-slate-200 shrink-0"
                >
                  <ChevronLeft className="w-4 h-4" aria-hidden="true" />
                </button>
                <div className="flex-1 px-2.5 sm:px-3 h-10 xl:h-9 inline-flex items-center justify-center gap-1.5 text-xs font-semibold text-slate-900 tabular-nums whitespace-nowrap min-w-0">
                  <CalendarDays className="w-3.5 h-3.5 text-sky-800 shrink-0" aria-hidden="true" />
                  <span className="truncate">{activeWeekLabel}</span>
                  <span className="text-[11px] font-normal text-slate-500 shrink-0">
                    {isViewingCurrentWeek ? '· Minggu Ini' : '· Arsip'}
                  </span>
                </div>
                <button
                  type="button"
                  data-testid="attendance-next-week-btn"
                  onClick={() => handleShiftWeek(1)}
                  title="Minggu Berikutnya"
                  aria-label="Minggu berikutnya"
                  className="h-10 xl:h-9 w-10 xl:w-9 inline-flex items-center justify-center text-slate-700 hover:bg-slate-50 border-l border-slate-200 shrink-0"
                >
                  <ChevronRight className="w-4 h-4" aria-hidden="true" />
                </button>
              </div>

              {!isViewingCurrentWeek && (
                <button
                  type="button"
                  data-testid="attendance-current-week-btn"
                  onClick={handleReturnToCurrentWeek}
                  className="col-span-1 sm:w-auto h-10 xl:h-9 inline-flex items-center justify-center px-3 text-xs font-medium text-sky-900 bg-sky-50 border border-sky-200 rounded-lg hover:bg-sky-100 whitespace-nowrap shrink-0"
                >
                  Ke Minggu Ini
                </button>
              )}

              <input
                type="date"
                aria-label="Lompat ke tanggal minggu"
                data-testid="attendance-date-input"
                value={selectedDate}
                onChange={(e) => handlePickDateJump(e.target.value)}
                title="Pilih tanggal untuk membuka minggu tersebut"
                className={`${
                  !isViewingCurrentWeek ? 'col-span-1' : 'col-span-2'
                } sm:w-[152px] xl:w-auto h-10 xl:h-9 px-3 xl:px-2.5 text-xs font-mono tabular-nums bg-white border border-slate-200 hover:border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-sky-700`}
              />
            </div>

            <div className="grid grid-cols-2 sm:grid-cols-12 xl:flex xl:items-center gap-2 w-full xl:w-auto">
              <div className="col-span-2 sm:col-span-4 xl:w-[190px] relative">
                <Search
                  className="w-3.5 h-3.5 text-slate-400 absolute left-3 xl:left-2.5 top-1/2 -translate-y-1/2 pointer-events-none"
                  aria-hidden="true"
                />
                <input
                  type="text"
                  aria-label="Cari siswa pada tabel absensi mingguan"
                  data-testid="attendance-search-input"
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  placeholder="Cari nama / NIS..."
                  className="w-full h-10 xl:h-9 pl-9 xl:pl-8 pr-2.5 text-xs bg-white border border-slate-200 hover:border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-sky-700"
                />
              </div>

              <button
                type="button"
                data-testid="attendance-mark-all-present-btn"
                disabled={!canEdit}
                onClick={handleMarkAllPresentForActiveDate}
                className="col-span-1 sm:col-span-4 xl:w-auto inline-flex items-center justify-center gap-1.5 h-10 xl:h-9 px-2.5 sm:px-3 text-xs font-medium text-emerald-900 bg-emerald-50 border border-emerald-200 rounded-lg hover:bg-emerald-100 disabled:opacity-50 disabled:cursor-not-allowed whitespace-nowrap"
              >
                <CheckCheck className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                <span className="truncate">Semua Hadir ({activeShort.dayMonth})</span>
              </button>

              <button
                type="button"
                data-testid="save-attendance-btn"
                disabled={!canEdit || !isDirty || isSaving}
                onClick={handleRequestSave}
                className="col-span-1 sm:col-span-4 xl:w-auto inline-flex items-center justify-center gap-1.5 h-10 xl:h-9 px-2.5 sm:px-3.5 text-xs font-medium text-white bg-emerald-700 rounded-lg hover:bg-emerald-800 disabled:bg-slate-200 disabled:text-slate-500 whitespace-nowrap"
              >
                <Save className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                <span className="truncate">
                  {isSaving
                    ? 'Menyimpan...'
                    : dirtyDates.length > 1
                      ? `Simpan (${dirtyDates.length} hari)`
                      : 'Simpan Absensi'}
                </span>
              </button>
            </div>
          </div>

          {/* Spreadsheet Table Container */}
          <div className="border border-slate-200 rounded-xl overflow-hidden bg-white">
            {/* Compact Context & Quick-Status Bar */}
            <div className="px-3.5 sm:px-4 py-2.5 bg-slate-50/70 border-b border-slate-200 flex flex-col lg:flex-row lg:items-center lg:justify-between gap-2 text-xs">
              <div className="flex flex-wrap items-center justify-between sm:justify-start gap-x-2.5 gap-y-1 text-slate-600 tabular-nums">
                <div className="flex flex-wrap items-center gap-x-2 gap-y-1">
                  <span className="font-semibold text-slate-900">
                    {formatIndonesianAttendanceDate(selectedDate)}
                  </span>
                  <span className="text-slate-300" aria-hidden="true">
                    ·
                  </span>
                  {isActiveDateRecordedOrDrafted ? (
                    <span className="inline-flex items-center gap-2">
                      <span
                        data-testid="attendance-count-hadir"
                        className="text-emerald-800 font-medium"
                      >
                        H: {activeDailyCounts.hadir}
                      </span>
                      <span
                        data-testid="attendance-count-sakit"
                        className="text-sky-800 font-medium"
                      >
                        S: {activeDailyCounts.sakit}
                      </span>
                      <span
                        data-testid="attendance-count-ijin"
                        className="text-amber-800 font-medium"
                      >
                        I: {activeDailyCounts.ijin}
                      </span>
                      <span
                        data-testid="attendance-count-alfa"
                        className="text-rose-800 font-medium"
                      >
                        A: {activeDailyCounts.alfa}
                      </span>
                    </span>
                  ) : (
                    <span className="text-slate-500">
                      Belum diisi (klik Semua Hadir atau ketik di sel)
                    </span>
                  )}
                </div>
                <span className="hidden sm:inline text-slate-300" aria-hidden="true">
                  ·
                </span>
                <span
                  data-testid="attendance-date-save-status"
                  className={`font-medium ${
                    activeSavedSession && !dirtyDates.includes(selectedDate)
                      ? 'text-emerald-800'
                      : isActiveDateRecordedOrDrafted
                        ? 'text-amber-700'
                        : 'text-slate-500'
                  }`}
                >
                  {activeSavedSession && !dirtyDates.includes(selectedDate)
                    ? 'Tersimpan'
                    : isActiveDateRecordedOrDrafted
                      ? 'Belum disimpan'
                      : 'Kosong'}
                </span>
              </div>

              <div className="flex flex-wrap items-center gap-x-3 gap-y-1.5 text-[11px] text-slate-500">
                {focusedStudent && focusedCell ? (
                  <div className="flex flex-col sm:flex-row sm:items-center gap-2 w-full lg:w-auto">
                    <span className="text-slate-700 font-medium truncate sm:max-w-[180px]">
                      {focusedStudent.name} (
                      {formatShortAttendanceDateParts(focusedCell.date).dayMonth}):
                    </span>
                    <div className="grid grid-cols-4 sm:inline-flex items-center gap-1.5 w-full sm:w-auto">
                      {ATTENDANCE_STATUS_ORDER.map((code) => {
                        const current = draftByDate[focusedCell.date]?.[focusedCell.studentId]?.status;
                        const isActive = current === code;
                        return (
                          <button
                            key={code}
                            type="button"
                            onMouseDown={(e) => e.preventDefault()}
                            onClick={() =>
                              handleSetCellStatus(focusedCell.date, focusedCell.studentId, code)
                            }
                            className={`min-h-[36px] sm:min-h-0 px-2 py-1 rounded border text-[11px] font-medium transition-colors whitespace-nowrap inline-flex items-center justify-center ${
                              isActive
                                ? 'bg-sky-800 text-white border-sky-800'
                                : 'bg-white text-slate-700 border-slate-300 hover:bg-slate-100'
                            }`}
                          >
                            {code} {ATTENDANCE_STATUS_META[code].shortLabel}
                          </button>
                        );
                      })}
                    </div>
                  </div>
                ) : (
                  <span>
                    Ketik <strong className="text-slate-700">H / S / I / A</strong> atau ketuk 2× di
                    sel · Kolom kosong bertanda <strong className="text-slate-700">-</strong> tidak
                    terhitung sebelum diisi
                  </span>
                )}
              </div>
            </div>

            {filteredStudents.length === 0 ? (
              <div className="py-10 px-4 text-center space-y-2">
                <p className="text-xs sm:text-sm font-medium text-slate-700">
                  Tidak ada siswa yang cocok dengan pencarian &ldquo;{searchQuery}&rdquo;.
                </p>
                <button
                  type="button"
                  onClick={() => setSearchQuery('')}
                  className="text-xs font-medium text-sky-800 hover:underline"
                >
                  Reset Pencarian
                </button>
              </div>
            ) : (
              <div className="overflow-x-auto">
                <table
                  ref={attendanceTableRef}
                  onKeyDown={handleTableKeyDown}
                  onPaste={handleTablePaste}
                  className="w-full border-collapse text-xs"
                >
                  <thead>
                    <tr className="bg-slate-100 border-b border-slate-200 text-slate-700 text-[11px]">
                      <th
                        rowSpan={2}
                        data-sticky-column="0"
                        className="md:sticky z-30 w-8 min-w-[32px] px-1 py-2 text-center font-semibold border-r border-slate-200 bg-slate-100"
                      >
                        No
                      </th>
                      <th
                        rowSpan={2}
                        data-sticky-column="1"
                        className="md:sticky z-30 w-[80px] min-w-[80px] px-2 py-2 text-left font-semibold border-r border-slate-200 whitespace-nowrap bg-slate-100"
                      >
                        NIS
                      </th>
                      <th
                        rowSpan={2}
                        data-sticky-column="2"
                        className="sticky z-30 w-[144px] sm:w-[164px] min-w-[144px] sm:min-w-[164px] max-w-[180px] px-2 py-2 text-left font-semibold border-r border-slate-200 whitespace-nowrap bg-slate-100 shadow-[4px_0_8px_-4px_rgba(15,23,42,0.12)] md:shadow-none"
                      >
                        Nama Murid
                      </th>
                      <th
                        rowSpan={2}
                        data-sticky-column="3"
                        className="md:sticky z-30 w-8 min-w-[32px] px-1 py-2 text-center font-semibold border-r border-slate-300 bg-slate-100 md:shadow-[4px_0_8px_-4px_rgba(15,23,42,0.12)]"
                      >
                        JK
                      </th>
                      <th
                        colSpan={weekDates.length}
                        className="px-2 py-2 text-center font-semibold border-r border-slate-300 bg-slate-100 text-slate-800 shadow-[inset_0_2px_0_0_#10b981] whitespace-nowrap"
                      >
                        Absensi Mingguan ({activeWeekLabel})
                      </th>
                      <th
                        rowSpan={2}
                        className="w-[150px] min-w-[140px] px-2 py-2 text-left font-semibold border-r border-slate-300 bg-slate-100 text-slate-800 whitespace-nowrap"
                      >
                        Catatan ({activeShort.dayMonth})
                      </th>
                      <th
                        colSpan={6}
                        className="px-2 py-2 text-center font-semibold bg-slate-900 text-white shadow-[inset_0_2px_0_0_#0284c7] whitespace-nowrap"
                      >
                        Total Semester {semester}
                      </th>
                    </tr>

                    <tr className="bg-slate-50 border-b border-slate-300 text-slate-700 text-[11px]">
                      {weekDates.map((dateStr) => {
                        const { dayMonth, weekdayShort } = formatShortAttendanceDateParts(dateStr);
                        const isActive = dateStr === selectedDate;
                        const isToday = dateStr === currentTodayIso;
                        const isSaved = savedSessionByDate.has(dateStr);
                        const isDateDirty = dirtyDates.includes(dateStr);

                        return (
                          <th
                            key={dateStr}
                            className={`p-0 w-[56px] min-w-[56px] border-r border-slate-200 whitespace-nowrap transition-colors ${
                              isActive
                                ? 'bg-sky-100/90 text-sky-950'
                                : isToday
                                  ? 'bg-emerald-50/70 text-emerald-950'
                                  : 'bg-slate-50 hover:bg-slate-100'
                            }`}
                          >
                            <button
                              type="button"
                              onClick={() => setSelectedDate(dateStr)}
                              title={`${formatIndonesianAttendanceDate(dateStr)}${
                                isToday ? ' (Hari Ini)' : ''
                              } — Klik untuk memilih hari ini`}
                              className="w-full py-1 px-1 text-center focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-sky-700"
                            >
                              <div className="text-[10px] font-semibold uppercase tracking-wide text-slate-500 leading-tight">
                                {weekdayShort}
                                {isToday ? ' ·' : ''}
                              </div>
                              <div className="font-mono font-semibold tabular-nums leading-tight">
                                {dayMonth}
                                {isDateDirty && (
                                  <span className="text-amber-600 ml-0.5">*</span>
                                )}
                                {!isDateDirty && isSaved && (
                                  <span className="text-emerald-700 ml-0.5 text-[10px]">✓</span>
                                )}
                              </div>
                            </button>
                          </th>
                        );
                      })}

                      <th className="w-[38px] min-w-[38px] px-1 py-1.5 text-center font-semibold border-r border-slate-200 bg-slate-100/70 text-emerald-800 whitespace-nowrap">
                        H
                      </th>
                      <th className="w-[38px] min-w-[38px] px-1 py-1.5 text-center font-semibold border-r border-slate-200 bg-slate-100/70 text-sky-800 whitespace-nowrap">
                        S
                      </th>
                      <th className="w-[38px] min-w-[38px] px-1 py-1.5 text-center font-semibold border-r border-slate-200 bg-slate-100/70 text-amber-800 whitespace-nowrap">
                        I
                      </th>
                      <th className="w-[38px] min-w-[38px] px-1 py-1.5 text-center font-semibold border-r border-slate-200 bg-slate-100/70 text-rose-800 whitespace-nowrap">
                        A
                      </th>
                      <th className="w-[44px] min-w-[44px] px-1 py-1.5 text-center font-semibold border-r border-slate-200 bg-slate-100 text-slate-700 whitespace-nowrap">
                        %
                      </th>
                      <th className="w-[46px] min-w-[46px] px-1 py-1.5 text-center font-semibold bg-slate-100 text-slate-900 whitespace-nowrap">
                        Nilai
                      </th>
                    </tr>
                  </thead>

                  <tbody className="divide-y divide-slate-200 bg-white">
                    {filteredStudents.map((st, idx) => {
                      const recap = recapByStudentId.get(st.id);
                      const activeNote = activeDraft?.[st.id]?.note || '';

                      return (
                        <tr
                          key={st.id}
                          data-testid={`attendance-row-${st.id}`}
                          className="group hover:bg-sky-50/45 focus-within:bg-sky-50/35 transition-colors"
                        >
                          <td
                            data-sticky-column="0"
                            className="md:sticky z-10 h-10 md:h-9 px-1 text-center font-mono tabular-nums text-[11px] text-slate-500 border-r border-slate-200 w-8 bg-white group-hover:bg-sky-50/90 group-focus-within:bg-sky-50 transition-colors"
                          >
                            {idx + 1}
                          </td>
                          <td
                            data-sticky-column="1"
                            className="md:sticky z-10 h-10 md:h-9 px-2 font-mono tabular-nums text-[11px] text-slate-600 border-r border-slate-200 whitespace-nowrap w-[80px] bg-white group-hover:bg-sky-50/90 group-focus-within:bg-sky-50 transition-colors"
                          >
                            {st.nis}
                          </td>
                          <td
                            data-sticky-column="2"
                            title={st.name}
                            className="sticky z-10 h-10 md:h-9 px-2 font-medium text-slate-900 border-r border-slate-200 whitespace-nowrap w-[144px] sm:w-[164px] max-w-[180px] truncate bg-white group-hover:bg-sky-50/90 group-focus-within:bg-sky-50 shadow-[4px_0_8px_-4px_rgba(15,23,42,0.12)] md:shadow-none transition-colors"
                          >
                            {st.name}
                          </td>
                          <td
                            data-sticky-column="3"
                            className="md:sticky z-10 h-10 md:h-9 px-1 text-center text-[11px] text-slate-600 border-r border-slate-300 w-8 bg-white group-hover:bg-sky-50/90 group-focus-within:bg-sky-50 md:shadow-[4px_0_8px_-4px_rgba(15,23,42,0.12)] transition-colors"
                          >
                            {st.gender}
                          </td>

                          {weekDates.map((dateStr, dateIdx) => {
                            const dateMap = draftByDate[dateStr];
                            const status = dateMap?.[st.id]?.status || '';
                            const isActiveDate = dateStr === selectedDate;
                            const isLastDateCol = dateIdx === weekDates.length - 1;
                            const cellColorClass = status
                              ? CELL_STATUS_TEXT_CLASSES[status]
                              : isActiveDate
                                ? 'bg-sky-50/35 text-slate-400'
                                : 'bg-transparent text-slate-400';

                            return (
                              <td
                                key={dateStr}
                                className={`p-0 text-center align-middle ${
                                  isLastDateCol
                                    ? 'border-r border-slate-300'
                                    : 'border-r border-slate-200'
                                }`}
                              >
                                <input
                                  type="text"
                                  maxLength={2}
                                  placeholder="-"
                                  data-att-entry
                                  disabled={!canEdit}
                                  data-att-date={dateStr}
                                  data-att-student={st.id}
                                  data-testid={`attendance-cell-${st.id}-${dateStr}`}
                                  aria-label={`Kehadiran ${st.name} tanggal ${dateStr}`}
                                  title={`${st.name} · ${formatIndonesianAttendanceDate(dateStr)} — Ketik H, S, I, atau A (atau ketuk 2× untuk ubah)`}
                                  value={status}
                                  onFocus={(e) => {
                                    e.currentTarget.select();
                                    setFocusedCell({ studentId: st.id, date: dateStr });
                                    if (dateStr !== selectedDate) {
                                      setSelectedDate(dateStr);
                                    }
                                  }}
                                  onDoubleClick={() =>
                                    handleSetCellStatus(
                                      dateStr,
                                      st.id,
                                      status ? getNextAttendanceStatus(status) : 'H',
                                    )
                                  }
                                  onChange={(e) => {
                                    const raw = e.target.value;
                                    const lastChar = raw.slice(-1);
                                    const parsed = parseAttendanceCodeKey(lastChar);
                                    if (parsed) {
                                      handleSetCellStatus(dateStr, st.id, parsed);
                                    }
                                  }}
                                  className={`w-full h-10 md:h-9 px-1 text-center font-mono tabular-nums text-xs uppercase border-0 rounded-none placeholder:text-slate-300 cursor-pointer focus:cursor-text caret-sky-800 hover:ring-1 hover:ring-inset hover:ring-sky-400 focus:outline-none focus:ring-2 focus:ring-inset focus:ring-sky-700 ${cellColorClass}`}
                                />
                              </td>
                            );
                          })}

                          <td className="p-0 border-r border-slate-300 align-middle">
                            <input
                              type="text"
                              data-att-note
                              disabled={!canEdit}
                              data-att-date={selectedDate}
                              data-att-student={st.id}
                              maxLength={120}
                              aria-label={`Catatan ${st.name} tanggal ${selectedDate}`}
                              data-testid={`attendance-note-${st.id}`}
                              value={activeNote}
                              onChange={(e) =>
                                handleSetStudentNote(selectedDate, st.id, e.target.value)
                              }
                              placeholder="-"
                              className="w-full h-10 md:h-9 px-2 text-xs text-slate-800 bg-transparent border-0 rounded-none placeholder:text-slate-300 hover:bg-sky-50/70 focus:outline-none focus:bg-sky-50 focus:ring-2 focus:ring-inset focus:ring-sky-700"
                            />
                          </td>

                          <td className="h-10 md:h-9 px-1.5 text-center font-mono tabular-nums font-medium text-emerald-800 bg-slate-50/80 border-r border-slate-200">
                            {recap?.hadirDays ?? 0}
                          </td>
                          <td
                            className={`h-10 md:h-9 px-1.5 text-center font-mono tabular-nums bg-slate-50/80 border-r border-slate-200 ${
                              (recap?.sakit ?? 0) > 0
                                ? 'font-semibold text-sky-900 bg-sky-50/70'
                                : 'text-slate-500'
                            }`}
                          >
                            {recap?.sakit ?? 0}
                          </td>
                          <td
                            className={`h-10 md:h-9 px-1.5 text-center font-mono tabular-nums bg-slate-50/80 border-r border-slate-200 ${
                              (recap?.ijin ?? 0) > 0
                                ? 'font-semibold text-amber-900 bg-amber-50/70'
                                : 'text-slate-500'
                            }`}
                          >
                            {recap?.ijin ?? 0}
                          </td>
                          <td
                            className={`h-10 md:h-9 px-1.5 text-center font-mono tabular-nums bg-slate-50/80 border-r border-slate-200 ${
                              (recap?.alfa ?? 0) > 0
                                ? 'font-semibold text-rose-900 bg-rose-50/70'
                                : 'text-slate-500'
                            }`}
                          >
                            {recap?.alfa ?? 0}
                          </td>
                          <td className="h-10 md:h-9 px-1.5 text-center font-mono tabular-nums text-slate-700 bg-slate-100/60 border-r border-slate-200">
                            {recap?.presentPct ?? 100}%
                          </td>
                          <td className="h-10 md:h-9 px-1.5 text-center font-mono tabular-nums font-bold text-slate-900 bg-slate-100/80">
                            {recap?.nilaiKehadiran ?? 100}
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>

                  <tfoot>
                    <tr className="bg-slate-100 border-t-2 border-slate-300 text-[11px] font-semibold text-slate-700">
                      <td
                        colSpan={4}
                        className="px-2.5 py-2 text-left border-r border-slate-300 bg-slate-100 whitespace-nowrap"
                      >
                        Ringkasan Kelas ({students.length} murid)
                      </td>
                      {footerSummary.perDateCounts.map((counts, idx) => {
                        const isLastDateCol = idx === footerSummary.perDateCounts.length - 1;
                        if (!counts) {
                          return (
                            <td
                              key={weekDates[idx]}
                              className={`px-1 py-2 text-center font-mono tabular-nums text-slate-400 ${
                                isLastDateCol
                                  ? 'border-r border-slate-300'
                                  : 'border-r border-slate-200'
                              }`}
                            >
                              —
                            </td>
                          );
                        }
                        const absenCount = counts.sakit + counts.ijin + counts.alfa;
                        return (
                          <td
                            key={weekDates[idx]}
                            title={`Hadir ${counts.hadir}, Sakit ${counts.sakit}, Ijin ${counts.ijin}, Alfa ${counts.alfa}`}
                            className={`px-1 py-2 text-center font-mono tabular-nums ${
                              isLastDateCol
                                ? 'border-r border-slate-300'
                                : 'border-r border-slate-200'
                            } ${absenCount > 0 ? 'text-amber-800' : 'text-emerald-800'}`}
                          >
                            {counts.presentPct}%
                          </td>
                        );
                      })}
                      <td className="px-2 py-2 text-left text-[10px] font-normal text-slate-500 border-r border-slate-300">
                        Total S/I/A semester
                      </td>
                      <td className="px-1 py-2 text-center font-mono tabular-nums text-emerald-800 border-r border-slate-200">
                        {footerSummary.totalHadir}
                      </td>
                      <td className="px-1 py-2 text-center font-mono tabular-nums text-sky-800 border-r border-slate-200">
                        {footerSummary.totalSakit}
                      </td>
                      <td className="px-1 py-2 text-center font-mono tabular-nums text-amber-800 border-r border-slate-200">
                        {footerSummary.totalIjin}
                      </td>
                      <td className="px-1 py-2 text-center font-mono tabular-nums text-rose-800 border-r border-slate-200">
                        {footerSummary.totalAlfa}
                      </td>
                      <td className="px-1 py-2 text-center font-mono tabular-nums text-slate-800 border-r border-slate-200">
                        {footerSummary.avgPct}%
                      </td>
                      <td className="px-1 py-2 text-center font-mono tabular-nums text-slate-900">
                        {footerSummary.avgNilai}
                      </td>
                    </tr>
                  </tfoot>
                </table>
              </div>
            )}
          </div>

          {(activeSavedSession || isDirty) && (
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2.5 text-xs">
              <div className="grid grid-cols-2 sm:flex sm:items-center gap-2 w-full sm:w-auto">
                {activeSavedSession && canEdit && (
                  <button
                    type="button"
                    data-testid="delete-attendance-btn"
                    onClick={() => setConfirmDeleteOpen(true)}
                    className={`${
                      isDirty ? 'col-span-1' : 'col-span-2'
                    } sm:w-auto inline-flex items-center justify-center gap-1.5 min-h-[40px] sm:min-h-0 px-3 py-1.5 text-xs font-medium text-rose-700 bg-rose-50 border border-rose-200 rounded-lg hover:bg-rose-100 whitespace-nowrap`}
                  >
                    <Trash2 className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                    <span>Hapus Tanggal {activeShort.dayMonth}</span>
                  </button>
                )}
                {isDirty && (
                  <button
                    type="button"
                    onClick={handleResetDraft}
                    className={`${
                      activeSavedSession ? 'col-span-1' : 'col-span-2'
                    } sm:w-auto inline-flex items-center justify-center gap-1.5 min-h-[40px] sm:min-h-0 px-3 py-1.5 text-xs font-medium text-slate-700 bg-white border border-slate-200 hover:border-slate-300 rounded-lg hover:bg-slate-50 whitespace-nowrap`}
                  >
                    <RotateCcw className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                    <span>Reset Draf</span>
                  </button>
                )}
              </div>
              <span className="text-[11px] text-slate-500 tabular-nums">
                Rumus Nilai: Hari Efektif {config.hariEfektif} hari (S: -{config.potonganSakit}, I:
                -{config.potonganIjin}, A: -{config.potonganAlfa})
              </span>
            </div>
          )}
        </div>
      )}

      {/* ===================================================================== */}
      {/* TAB 2: REKAP ABSEN (SEMESTER + ARSIP MINGGU-MINGGU SEBELUMNYA)         */}
      {/* ===================================================================== */}
      {panelMode === 'recap' && (
        <div className="space-y-5" data-testid="attendance-recap-section">
          {classSessions.length === 0 ? (
            <div className="border border-slate-200 rounded-xl bg-white py-10 px-4 text-center space-y-2.5">
              <p className="text-xs sm:text-sm font-medium text-slate-800">
                Belum ada riwayat absensi pada Semester {semester} untuk Kelas {rombel}.
              </p>
              <p className="text-xs text-slate-500 max-w-md mx-auto leading-relaxed">
                Catat absensi di tab Tabel Mingguan agar arsip mingguan dan rekap semester tampil
                di sini.
              </p>
              <button
                type="button"
                onClick={() => setPanelMode('weekly')}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-medium text-white bg-emerald-700 rounded-lg hover:bg-emerald-800"
              >
                Buka Tabel Mingguan
              </button>
            </div>
          ) : (
            <>
              {/* Filter Bulan & Tahun Ajaran untuk Rekap Absensi Kelas */}
              <div className="flex flex-wrap items-center justify-between gap-2 bg-slate-50/80 border border-slate-200 rounded-xl px-3.5 py-2.5 text-xs">
                <div className="flex flex-wrap items-center gap-2">
                  <span className="font-semibold text-slate-800">
                    TA {academicYear || '-'} · Semester {semester}
                  </span>
                  <span className="text-slate-300" aria-hidden="true">·</span>
                  <label htmlFor="class-att-month-filter" className="text-slate-600">
                    Filter Bulan:
                  </label>
                  <input
                    id="class-att-month-filter"
                    type="month"
                    value={recapMonthFilter}
                    onChange={(e) => setRecapMonthFilter(e.target.value)}
                    className="h-8 px-2 text-xs font-mono bg-white border border-slate-200 hover:border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-sky-700"
                  />
                  {recapMonthFilter && (
                    <button
                      type="button"
                      onClick={() => setRecapMonthFilter('')}
                      className="text-[11px] font-medium text-sky-800 hover:underline"
                    >
                      Semua Bulan
                    </button>
                  )}
                </div>
                <span className="text-[11px] text-slate-500 tabular-nums">
                  Menampilkan {(recapMonthFilter ? filteredRecapSessions : classSessions).length} hari tercatat
                </span>
              </div>

              {/* 1. Arsip Absen Per Minggu (Lihat Absen Minggu Lama & Minggu Aktif) */}
              <div className="border border-slate-200 rounded-xl overflow-hidden bg-white">
                <div className="px-4 py-2.5 bg-slate-50/70 border-b border-slate-200 flex flex-wrap items-center justify-between gap-2 text-xs">
                  <span className="font-semibold text-slate-900">
                    Arsip Absensi Per Minggu ({weeklyArchive.length} minggu tercatat)
                  </span>
                  <span className="text-[11px] text-slate-500">
                    Klik <strong>Lihat Tabel</strong> untuk memeriksa rincian minggu lama, atau{' '}
                    <strong>Edit Mingguan</strong> untuk mengubah
                  </span>
                </div>

                <div className="overflow-x-auto">
                  <table className="w-full text-left border-collapse text-xs">
                    <thead>
                      <tr className="bg-slate-100 border-b border-slate-200 text-[11px] font-semibold text-slate-700">
                        <th className="py-2 px-3 min-w-[180px]">Periode Minggu</th>
                        <th className="py-2 px-3 text-center">Hari Tercatat</th>
                        <th className="py-2 px-3 text-right text-emerald-800">Hadir</th>
                        <th className="py-2 px-3 text-right text-sky-800">Sakit</th>
                        <th className="py-2 px-3 text-right text-amber-800">Ijin</th>
                        <th className="py-2 px-3 text-right text-rose-800">Alfa</th>
                        <th className="py-2 px-3 text-right min-w-[190px]">Aksi</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-200">
                      {weeklyArchive.map((group) => {
                        const isCurrent = group.weekStart === currentWeekStart;
                        const isExpanded = expandedArchiveWeek === group.weekStart;
                        const sessionByDateInGroup = new Map(
                          group.sessions.map((s) => [s.date, s] as const),
                        );

                        return (
                          <React.Fragment key={group.weekStart}>
                            <tr
                              data-testid={`archive-week-row-${group.weekStart}`}
                              className="hover:bg-sky-50/40"
                            >
                              <td className="py-2.5 px-3">
                                <div className="font-semibold text-slate-900 tabular-nums">
                                  {group.label}
                                </div>
                                <div className="text-[11px] text-slate-500">
                                  {isCurrent ? 'Minggu Berjalan' : 'Arsip Minggu Lalu'} ·{' '}
                                  {group.sessions
                                    .map((s) => formatShortAttendanceDateParts(s.date).weekdayShort)
                                    .join(', ')}
                                </div>
                              </td>
                              <td className="py-2.5 px-3 text-center font-mono tabular-nums font-medium text-slate-700">
                                {group.recordedDaysCount} hari
                              </td>
                              <td className="py-2.5 px-3 text-right font-mono tabular-nums font-medium text-emerald-800">
                                {group.hadirTotal}
                              </td>
                              <td className="py-2.5 px-3 text-right font-mono tabular-nums font-medium text-sky-800">
                                {group.sakitTotal}
                              </td>
                              <td className="py-2.5 px-3 text-right font-mono tabular-nums font-medium text-amber-800">
                                {group.ijinTotal}
                              </td>
                              <td className="py-2.5 px-3 text-right font-mono tabular-nums font-medium text-rose-800">
                                {group.alfaTotal}
                              </td>
                              <td className="py-2.5 px-3 text-right">
                                <div className="inline-flex items-center gap-2 justify-end">
                                  <button
                                    type="button"
                                    data-testid={`archive-toggle-week-${group.weekStart}`}
                                    onClick={() =>
                                      setExpandedArchiveWeek(isExpanded ? null : group.weekStart)
                                    }
                                    className="inline-flex items-center gap-1 px-2.5 py-1 text-xs font-medium text-slate-700 bg-white border border-slate-300 rounded-md hover:bg-slate-50 whitespace-nowrap"
                                  >
                                    {isExpanded ? (
                                      <>
                                        Tutup
                                        <ChevronUp className="w-3.5 h-3.5" aria-hidden="true" />
                                      </>
                                    ) : (
                                      <>
                                        Lihat Tabel
                                        <ChevronDown className="w-3.5 h-3.5" aria-hidden="true" />
                                      </>
                                    )}
                                  </button>
                                  <button
                                    type="button"
                                    data-testid={`archive-open-week-${group.weekStart}`}
                                    onClick={() => {
                                      handleJumpToWeek(
                                        group.weekStart,
                                        group.sessions[group.sessions.length - 1]?.date,
                                      );
                                      setPanelMode('weekly');
                                    }}
                                    className="px-2.5 py-1 text-xs font-medium text-sky-900 bg-sky-50 border border-sky-200 rounded-md hover:bg-sky-100 whitespace-nowrap"
                                  >
                                    Buka / Edit
                                  </button>
                                </div>
                              </td>
                            </tr>

                            {isExpanded && (
                              <tr>
                                <td colSpan={7} className="p-3 bg-slate-50/80 border-t border-slate-200">
                                  <div className="border border-slate-200 rounded-lg overflow-x-auto bg-white">
                                    <table className="w-full border-collapse text-xs">
                                      <thead>
                                        <tr className="bg-slate-100 border-b border-slate-200 text-[11px] font-semibold text-slate-700">
                                          <th className="py-1.5 px-2 w-8 text-center border-r border-slate-200">
                                            No
                                          </th>
                                          <th className="py-1.5 px-2 text-left border-r border-slate-200 min-w-[150px]">
                                            Nama Siswa
                                          </th>
                                          {group.dates.map((d) => {
                                            const parts = formatShortAttendanceDateParts(d);
                                            return (
                                              <th
                                                key={d}
                                                className="py-1.5 px-1.5 text-center border-r border-slate-200 min-w-[52px] font-mono tabular-nums"
                                              >
                                                <div>{parts.weekdayShort}</div>
                                                <div className="text-[10px] font-normal text-slate-500">
                                                  {parts.dayMonth}
                                                </div>
                                              </th>
                                            );
                                          })}
                                          <th className="py-1.5 px-2 text-left min-w-[140px]">
                                            Catatan
                                          </th>
                                        </tr>
                                      </thead>
                                      <tbody className="divide-y divide-slate-100">
                                        {students.map((st, sIdx) => {
                                          const notes = group.dates
                                            .map((d) => {
                                              const entry = sessionByDateInGroup.get(d)?.records?.[st.id];
                                              if (!entry?.note) return null;
                                              return `${formatShortAttendanceDateParts(d).dayMonth}: ${entry.note}`;
                                            })
                                            .filter(Boolean)
                                            .join(' · ');

                                          return (
                                            <tr key={st.id} className="hover:bg-slate-50/70">
                                              <td className="py-1.5 px-2 text-center font-mono text-slate-400 tabular-nums border-r border-slate-200">
                                                {sIdx + 1}
                                              </td>
                                              <td className="py-1.5 px-2 font-medium text-slate-900 border-r border-slate-200">
                                                {st.name}
                                              </td>
                                              {group.dates.map((d) => {
                                                const sess = sessionByDateInGroup.get(d);
                                                const status = sess?.records?.[st.id]?.status;
                                                return (
                                                  <td
                                                    key={d}
                                                    className={`py-1.5 px-1 text-center font-mono tabular-nums border-r border-slate-200 ${
                                                      status
                                                        ? CELL_STATUS_TEXT_CLASSES[status]
                                                        : 'text-slate-300'
                                                    }`}
                                                  >
                                                    {status || '-'}
                                                  </td>
                                                );
                                              })}
                                              <td className="py-1.5 px-2 text-[11px] text-slate-600">
                                                {notes || '-'}
                                              </td>
                                            </tr>
                                          );
                                        })}
                                      </tbody>
                                    </table>
                                  </div>
                                </td>
                              </tr>
                            )}
                          </React.Fragment>
                        );
                      })}
                    </tbody>
                  </table>
                </div>
              </div>

              {/* 2. Rekap Akumulasi Per Siswa Semester */}
              <div className="border border-slate-200 rounded-xl overflow-hidden bg-white">
                <div className="px-4 py-2.5 bg-slate-50/70 border-b border-slate-200 flex flex-wrap items-center justify-between gap-2 text-xs">
                  <span className="font-semibold text-slate-900">
                    Rekap Kehadiran Siswa — Semester {semester} ({classSessions.length} hari tercatat)
                  </span>
                  <span className="text-[11px] text-slate-500 tabular-nums">
                    Hari Efektif {config.hariEfektif} · Potongan S:-{config.potonganSakit} I:-
                    {config.potonganIjin} A:-{config.potonganAlfa}
                  </span>
                </div>

                <div className="overflow-x-auto">
                  <table className="w-full text-left border-collapse text-xs">
                    <thead>
                      <tr className="bg-slate-100 border-b border-slate-200 text-[11px] font-semibold text-slate-700">
                        <th className="py-2 px-2 w-9 text-center border-r border-slate-200">No</th>
                        <th className="py-2 px-2.5 w-[86px] border-r border-slate-200">NIS</th>
                        <th className="py-2 px-3 min-w-[160px] border-r border-slate-200">
                          Nama Siswa
                        </th>
                        <th className="py-2 px-2 w-10 text-center border-r border-slate-300">JK</th>
                        <th className="py-2 px-2.5 text-right border-r border-slate-200">Hari</th>
                        <th className="py-2 px-2.5 text-right text-emerald-800 border-r border-slate-200">
                          Hadir
                        </th>
                        <th className="py-2 px-2.5 text-right text-sky-800 border-r border-slate-200">
                          Sakit
                        </th>
                        <th className="py-2 px-2.5 text-right text-amber-800 border-r border-slate-200">
                          Ijin
                        </th>
                        <th className="py-2 px-2.5 text-right text-rose-800 border-r border-slate-200">
                          Alfa
                        </th>
                        <th className="py-2 px-2.5 text-right border-r border-slate-200">% Hadir</th>
                        <th className="py-2 px-2.5 text-right">Nilai</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-200">
                      {monthFilteredRecapRows.map((row, idx) => (
                        <tr key={row.student.id} className="hover:bg-sky-50/40">
                          <td className="py-2 px-2 font-mono text-slate-400 tabular-nums text-center border-r border-slate-200">
                            {idx + 1}
                          </td>
                          <td className="py-2 px-2.5 font-mono tabular-nums text-slate-600 border-r border-slate-200">
                            {row.student.nis}
                          </td>
                          <td className="py-2 px-3 font-medium text-slate-900 border-r border-slate-200">
                            {row.student.name}
                          </td>
                          <td className="py-2 px-2 text-center text-slate-600 border-r border-slate-300">
                            {row.student.gender}
                          </td>
                          <td className="py-2 px-2.5 text-right font-mono tabular-nums text-slate-600 border-r border-slate-200">
                            {row.recordedDays}
                          </td>
                          <td className="py-2 px-2.5 text-right font-mono tabular-nums font-medium text-emerald-800 border-r border-slate-200">
                            {row.hadirDays}
                          </td>
                          <td className="py-2 px-2.5 text-right font-mono tabular-nums font-medium text-sky-800 border-r border-slate-200">
                            {row.sakit}
                          </td>
                          <td className="py-2 px-2.5 text-right font-mono tabular-nums font-medium text-amber-800 border-r border-slate-200">
                            {row.ijin}
                          </td>
                          <td className="py-2 px-2.5 text-right font-mono tabular-nums font-medium text-rose-800 border-r border-slate-200">
                            {row.alfa}
                          </td>
                          <td className="py-2 px-2.5 text-right font-mono tabular-nums text-slate-700 border-r border-slate-200">
                            {row.presentPct}%
                          </td>
                          <td className="py-2 px-2.5 text-right font-mono tabular-nums font-bold text-slate-900">
                            {row.nilaiKehadiran}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </div>
            </>
          )}
        </div>
      )}
      </AnimatedTabPanel>

      {/* Confirm Save Attendance */}
      <ConfirmModal
        isOpen={confirmSaveOpen}
        title={`Simpan Absensi Kelas ${rombel}?`}
        description={
          <span>
            {dirtyDates.length === 1 ? (
              <>
                Absensi tanggal <strong>{formatIndonesianAttendanceDate(dirtyDates[0])}</strong> (
                <strong>
                  Hadir: {computeDailyAttendanceCounts(students, draftByDate[dirtyDates[0]] || {}).hadir}
                </strong>
                , Sakit: {computeDailyAttendanceCounts(students, draftByDate[dirtyDates[0]] || {}).sakit}
                , Ijin: {computeDailyAttendanceCounts(students, draftByDate[dirtyDates[0]] || {}).ijin}
                , Alfa: {computeDailyAttendanceCounts(students, draftByDate[dirtyDates[0]] || {}).alfa}
                ) untuk Kelas <strong>{rombel}</strong> Semester {semester} akan disimpan.
              </>
            ) : (
              <>
                Perubahan absensi untuk <strong>{dirtyDates.length} hari</strong> (
                {dirtyDates.map((d) => formatShortAttendanceDateParts(d).dayMonth).join(', ')}) pada
                Kelas <strong>{rombel}</strong> Semester {semester} akan disimpan.
              </>
            )}
          </span>
        }
        variant="success"
        confirmLabel="Ya, Simpan Absensi"
        isProcessing={isSaving}
        confirmTestId="confirm-save-attendance-btn"
        onCancel={() => {
          if (!isSaving) setConfirmSaveOpen(false);
        }}
        onConfirm={handleConfirmSave}
      />

      {/* Confirm Delete Attendance Date */}
      <ConfirmModal
        isOpen={confirmDeleteOpen}
        title={`Hapus Absensi Tanggal ${selectedDate}?`}
        description={
          <span>
            Catatan absensi Kelas <strong>{rombel}</strong> untuk tanggal{' '}
            <strong>{formatIndonesianAttendanceDate(selectedDate)}</strong> akan dihapus dari
            riwayat semester {semester}.
          </span>
        }
        variant="danger"
        confirmLabel="Ya, Hapus Absensi"
        isProcessing={isDeleting}
        confirmTestId="confirm-delete-attendance-btn"
        onCancel={() => {
          if (!isDeleting) setConfirmDeleteOpen(false);
        }}
        onConfirm={handleConfirmDeleteSession}
      />

      {/* Confirm Sync Rekap S/I/A to Gradebook & Rapor */}
      <ConfirmModal
        isOpen={confirmSyncGradesOpen}
        title="Terapkan Rekap S/I/A ke Nilai & Rapor?"
        description={
          <span>
            Akumulasi jumlah <strong>Sakit, Ijin, dan Alfa</strong> dari{' '}
            <strong>{classSessions.length} hari tercatat</strong> di Kelas{' '}
            <strong>{rombel}</strong> (Semester {semester}) akan diterapkan ke{' '}
            <strong>{syncPreview.totalSubjectsAffected} mata pelajaran</strong> aktif pada
            halaman Input Nilai &amp; Rapor PDF tanpa mengubah nilai formatif, sumatif, atau SAS.
          </span>
        }
        variant="success"
        confirmLabel="Ya, Terapkan ke Nilai & Rapor"
        isProcessing={isSyncingGrades}
        confirmTestId="confirm-sync-attendance-grades-btn"
        onCancel={() => {
          if (!isSyncingGrades) setConfirmSyncGradesOpen(false);
        }}
        onConfirm={handleConfirmSyncGrades}
      />
    </div>
  );
};
