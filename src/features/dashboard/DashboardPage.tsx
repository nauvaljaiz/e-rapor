import React, { useMemo } from 'react';
import {
  AlertTriangle,
  ArrowUpRight,
  BarChart3,
  BookOpen,
  CalendarCheck2,
  CalendarDays,
  ClipboardList,
  Database,
  FileText,
  GraduationCap,
  Settings,
  Users,
  WifiOff,
} from 'lucide-react';
import { useWorkspace } from '../../app/providers/WorkspaceContext';
import { useAppRouter } from '../../app/routing/RouterContext';
import { buildClassRoutePath } from '../../app/routing/routeRegistry';
import {
  AnimatedSection,
  BTN_PRIMARY,
  BTN_SECONDARY,
  PageContainer,
  PageHeader,
  StatStrip,
  StatusBadge,
} from '../../shared/components';
import {
  computeGradeSummary,
  formatRombelRangeLabel,
  getSubjectsForRombel,
  resolveSubjectForRombel,
} from '../../utils/grading';
import {
  getIsoWeekdayFromDate,
  getIsoWeekdayLabel,
  getTeacherSchedulesForUser,
} from '../../utils/attendanceAccess';
import { getTodayLocalIsoDate } from '../../utils/attendance';

export const DashboardPage: React.FC = () => {
  const {
    workspace,
    schoolRombels,
    selectedSemester,
    user,
    currentMember,
    verifiedAdmin,
    schoolMembers,
    visibleSubjects,
    visibleGrades,
    accessCtx,
    userAccessProfile,
    offlineQueue,
    isOnline,
    isSyncingCloud,
    handleManualCloudSync,
  } = useWorkspace();
  const { navigate } = useAppRouter();

  const displayName =
    currentMember?.displayName || user?.displayName || user?.email?.split('@')[0] || 'Pengguna';

  const todayIso = getTodayLocalIsoDate();
  const todayWeekday = getIsoWeekdayFromDate(todayIso);

  // Scoped metrics strictly respecting user role
  const metrics = useMemo(() => {
    const scopedRombels = verifiedAdmin
      ? schoolRombels
      : Array.from(
          new Set([
            ...userAccessProfile.homeroomRombels,
            ...visibleSubjects.flatMap((s) => s.rombels || []),
          ]),
        );

    const scopedStudents = verifiedAdmin
      ? workspace.students
      : workspace.students.filter((st) => scopedRombels.includes(st.rombel));

    let totalGradeSlots = 0;
    let completedGradeSlots = 0;
    for (const st of scopedStudents) {
      const rombelSubjects = getSubjectsForRombel(st.rombel, visibleSubjects);
      for (const sub of rombelSubjects) {
        totalGradeSlots++;
        const key = `${selectedSemester}_${st.rombel}_${sub.id}_${st.id}`;
        const rec = visibleGrades[key];
        if (rec) {
          const resolved = resolveSubjectForRombel(sub, st.rombel);
          const summary = computeGradeSummary(st.name, resolved, rec, workspace.config);
          if (summary.nilaiRapor !== null) completedGradeSlots++;
        }
      }
    }
    const completionPct =
      totalGradeSlots > 0 ? Math.round((completedGradeSlots / totalGradeSlots) * 100) : 0;

    const activeSchedules = getTeacherSchedulesForUser(accessCtx, {
      activeOnly: true,
      semester: selectedSemester,
      academicYear: workspace.school.academicYear,
    });
    const todaySchedules = activeSchedules.filter((s) => s.dayOfWeek === todayWeekday);

    const homeroomStudents = workspace.students.filter((st) =>
      userAccessProfile.homeroomRombels.includes(st.rombel),
    );
    const homeroomSessionsCount = Object.values(workspace.attendanceLogs).filter(
      (log) =>
        log.semester === selectedSemester &&
        (verifiedAdmin || userAccessProfile.homeroomRombels.includes(log.rombel)),
    ).length;

    const unassignedTeachersCount = verifiedAdmin
      ? schoolMembers.filter(
          (m) =>
            m.role !== 'admin' &&
            m.assignedSubjectIds.length === 0 &&
            (m.homeroomRombels?.length || 0) === 0,
        ).length
      : 0;

    const rombelsWithoutHomeroom = verifiedAdmin
      ? schoolRombels.filter((r) => !workspace.school.homeroomTeachers?.[r]?.trim())
      : [];

    const pendingOfflineCount = offlineQueue.filter(
      (i) => i.status === 'pending_sync' || i.status === 'conflict',
    ).length;

    return {
      scopedRombels,
      scopedStudentsCount: scopedStudents.length,
      totalGradeSlots,
      completedGradeSlots,
      completionPct,
      activeSchedules,
      todaySchedules,
      homeroomStudentsCount: homeroomStudents.length,
      homeroomSessionsCount,
      unassignedTeachersCount,
      rombelsWithoutHomeroom,
      pendingOfflineCount,
    };
  }, [
    verifiedAdmin,
    schoolRombels,
    userAccessProfile.homeroomRombels,
    visibleSubjects,
    workspace.students,
    workspace.config,
    workspace.school.academicYear,
    workspace.school.homeroomTeachers,
    workspace.attendanceLogs,
    selectedSemester,
    visibleGrades,
    accessCtx,
    todayWeekday,
    schoolMembers,
    offlineQueue,
  ]);

  const quickActions = useMemo(() => {
    const items: Array<{
      title: string;
      description: string;
      path: string;
      icon: React.ComponentType<{ className?: string }>;
      badge?: string;
    }> = [
      {
        title: 'Input Nilai',
        description: 'Isi nilai harian (TP/KKTP), sumatif (SLM/SAS), kehadiran, dan sikap.',
        path: '/akademik/penilaian',
        icon: ClipboardList,
        badge: `${metrics.completionPct}% terisi`,
      },
      {
        title: 'Preview & Cetak Rapor',
        description: 'Kelola catatan wali kelas, ekstrakurikuler, dan ekspor PDF rapor.',
        path: '/rapor',
        icon: FileText,
      },
      {
        title: 'Analisis Nilai & Capaian',
        description: 'Pantau distribusi predikat, daftar remedial, dan korelasi kehadiran.',
        path: '/laporan/analisis',
        icon: BarChart3,
      },
      {
        title: verifiedAdmin ? 'Katalog Mapel & Penugasan' : 'Mata Pelajaran Saya',
        description: verifiedAdmin
          ? 'Kelola master mata pelajaran, referensi CP, dan penugasan guru per rombel.'
          : 'Lihat mata pelajaran yang ditugaskan serta kelola TP, KKTP, materi, dan jadwal.',
        path: '/akademik/mata-pelajaran',
        icon: BookOpen,
        badge: `${visibleSubjects.length} mapel`,
      },
      {
        title: verifiedAdmin ? 'Penjadwalan Guru' : 'Jadwal Mengajar Saya',
        description: verifiedAdmin
          ? 'Susun matriks jadwal pelajaran sekolah, pembagian jam guru, deteksi bentrok, dan cetak jadwal.'
          : 'Lihat jadwal mengajar mingguan per hari, cetak jadwal pribadi, dan pantau kelas binaan.',
        path: '/akademik/jadwal',
        icon: CalendarDays,
        badge:
          metrics.activeSchedules.length > 0
            ? `${metrics.activeSchedules.length} sesi`
            : undefined,
      },
    ];

    if (userAccessProfile.canOpenClasses) {
      const firstClass = userAccessProfile.homeroomRombels[0] || schoolRombels[0];
      const targetSub = userAccessProfile.isHomeroomTeacher
        ? 'class_attendance'
        : verifiedAdmin
          ? 'info'
          : 'subject_attendance';
      items.splice(1, 0, {
        title: userAccessProfile.isHomeroomTeacher
          ? 'Kelas Binaan & Absensi Kelas'
          : verifiedAdmin
            ? 'Kelas & Kehadiran'
            : 'Jadwal & Absensi Mapel',
        description: userAccessProfile.isHomeroomTeacher
          ? 'Catat absensi harian kelas binaan dan tinjau administrasi wali kelas.'
          : verifiedAdmin
            ? 'Kelola rombel, wali kelas, jadwal mengajar, dan rekap absensi.'
            : 'Isi absensi mata pelajaran sesuai jadwal mengajar aktif Anda.',
        path: firstClass ? buildClassRoutePath(firstClass, targetSub) : '/kelas',
        icon: CalendarCheck2,
      });
    }

    if (verifiedAdmin) {
      items.push(
        {
          title: 'Data Pokok Sekolah',
          description: 'Profil sekolah, peserta didik Dapodik, GTK, sarpras, validasi, & impor.',
          path: '/data-pokok',
          icon: Database,
        },
        {
          title: 'Daftar & Impor Siswa',
          description: 'Tambah siswa baru, edit biodata cepat, atau impor Excel/CSV.',
          path: '/data-pokok/siswa',
          icon: Users,
          badge: `${workspace.students.length} siswa`,
        },
        {
          title: 'Data Guru & Penugasan (GTK)',
          description: 'Kelola profil GTK guru, pengampu mata pelajaran, rombel, dan wali kelas terpusat.',
          path: '/data-pokok/gtk/guru',
          icon: GraduationCap,
          badge: `${schoolMembers.length} guru`,
        },
        {
          title: 'Pengaturan Sekolah',
          description: 'Identitas sekolah, tahun ajaran, bobot nilai, dan pemulihan data.',
          path: '/pengaturan/umum',
          icon: Settings,
        },
      );
    }

    return items;
  }, [
    metrics.completionPct,
    metrics.activeSchedules.length,
    visibleSubjects.length,
    userAccessProfile.canOpenClasses,
    userAccessProfile.homeroomRombels,
    userAccessProfile.isHomeroomTeacher,
    schoolRombels,
    verifiedAdmin,
    workspace.students.length,
    schoolMembers.length,
  ]);

  const summaryCards = useMemo(() => {
    if (verifiedAdmin) {
      return [
        {
          label: 'Peserta Didik',
          value: workspace.students.length,
          hint: formatRombelRangeLabel(schoolRombels),
        },
        {
          label: 'Mata Pelajaran',
          value: workspace.subjects.length,
          hint: `${schoolRombels.length} rombongan belajar aktif`,
        },
        {
          label: 'Progres Penilaian',
          value: `${metrics.completionPct}%`,
          hint: `${metrics.completedGradeSlots} / ${metrics.totalGradeSlots} entri nilai Sem ${selectedSemester}`,
        },
        {
          label: 'Akun Guru & Admin',
          value: schoolMembers.length,
          hint:
            metrics.unassignedTeachersCount > 0
              ? `${metrics.unassignedTeachersCount} menunggu penugasan`
              : 'Seluruh akun telah ditugaskan',
        },
      ];
    }

    if (userAccessProfile.isHomeroomTeacher) {
      return [
        {
          label: 'Kelas Binaan',
          value: userAccessProfile.homeroomRombels.join(', '),
          hint: `${metrics.homeroomStudentsCount} siswa binaan`,
        },
        {
          label: 'Absensi Kelas Tercatat',
          value: metrics.homeroomSessionsCount,
          hint: `Sesi tercatat pada Semester ${selectedSemester}`,
        },
        {
          label: 'Mapel Diampu',
          value: visibleSubjects.length,
          hint: `${metrics.scopedRombels.length} rombel terhubung`,
        },
        {
          label: 'Progres Nilai Diampu',
          value: `${metrics.completionPct}%`,
          hint: `${metrics.completedGradeSlots} / ${metrics.totalGradeSlots} nilai terisi`,
        },
      ];
    }

    return [
      {
        label: 'Mata Pelajaran Diampu',
        value: visibleSubjects.length,
        hint: `${metrics.scopedRombels.length} rombel ajar`,
      },
      {
        label: 'Progres Penilaian',
        value: `${metrics.completionPct}%`,
        hint: `${metrics.completedGradeSlots} / ${metrics.totalGradeSlots} nilai Sem ${selectedSemester}`,
      },
      {
        label: 'Jadwal Aktif',
        value: metrics.activeSchedules.length,
        hint:
          metrics.todaySchedules.length > 0
            ? `${metrics.todaySchedules.length} sesi hari ini (${todayWeekday ? getIsoWeekdayLabel(todayWeekday) : '-'})`
            : 'Tidak ada jadwal mapel hari ini',
      },
      {
        label: 'Peserta Didik Diampu',
        value: metrics.scopedStudentsCount,
        hint: `TA ${workspace.school.academicYear} · Sem ${selectedSemester}`,
      },
    ];
  }, [
    verifiedAdmin,
    workspace.students.length,
    workspace.subjects.length,
    workspace.school.academicYear,
    schoolRombels,
    metrics,
    selectedSemester,
    schoolMembers.length,
    userAccessProfile.isHomeroomTeacher,
    userAccessProfile.homeroomRombels,
    visibleSubjects.length,
    todayWeekday,
  ]);

  return (
    <PageContainer testId="dashboard-page">
      <PageHeader
        title={`Selamat datang, ${displayName}`}
        description={`Ringkasan aktivitas ${workspace.school.schoolName} untuk Tahun Ajaran ${workspace.school.academicYear} Semester ${selectedSemester}.`}
        meta={
          <>
            <StatusBadge tone="sky">{userAccessProfile.roleLabel}</StatusBadge>
            <span className="text-slate-300" aria-hidden="true">·</span>
            <span className="tabular-nums">TA {workspace.school.academicYear}</span>
            <span className="text-slate-300" aria-hidden="true">·</span>
            <span>Semester {selectedSemester}</span>
            {!isOnline && (
              <>
                <span className="text-slate-300" aria-hidden="true">·</span>
                <StatusBadge tone="amber">Mode Offline</StatusBadge>
              </>
            )}
          </>
        }
        actions={
          <>
            <button
              type="button"
              onClick={() => navigate('/akademik/penilaian')}
              className={BTN_PRIMARY}
            >
              <ClipboardList className="w-3.5 h-3.5" aria-hidden="true" />
              <span>Buka Input Nilai</span>
            </button>
            <button
              type="button"
              onClick={() => void handleManualCloudSync()}
              disabled={isSyncingCloud}
              className={BTN_SECONDARY}
            >
              <span>{isSyncingCloud ? 'Menyinkronkan...' : 'Sinkronkan Cloud'}</span>
            </button>
          </>
        }
      />

      {/* Contextual Alerts */}
      {(metrics.pendingOfflineCount > 0 ||
        (verifiedAdmin &&
          (metrics.unassignedTeachersCount > 0 || metrics.rombelsWithoutHomeroom.length > 0)) ||
        (!verifiedAdmin && visibleSubjects.length === 0 && !userAccessProfile.isHomeroomTeacher)) && (
        <AnimatedSection delay={0.04} className="space-y-2.5">
          {metrics.pendingOfflineCount > 0 && (
            <div className="p-3.5 rounded-lg bg-amber-50/80 border border-amber-200/80 text-xs text-amber-900 flex flex-wrap items-center justify-between gap-3">
              <div className="flex items-center gap-2">
                <WifiOff className="w-4 h-4 text-amber-700 shrink-0" aria-hidden="true" />
                <span>
                  Terdapat <strong>{metrics.pendingOfflineCount} draf absensi offline</strong> menunggu sinkronisasi atau penyelesaian konflik.
                </span>
              </div>
              <button
                type="button"
                onClick={() => navigate('/kelas')}
                className="text-xs font-semibold text-amber-900 underline underline-offset-2 hover:text-amber-700 cursor-pointer"
              >
                Tinjau di Kelas & Kehadiran
              </button>
            </div>
          )}

          {verifiedAdmin && metrics.unassignedTeachersCount > 0 && (
            <div className="p-3.5 rounded-lg bg-sky-50/80 border border-sky-200/80 text-xs text-sky-900 flex flex-wrap items-center justify-between gap-3">
              <div className="flex items-center gap-2">
                <AlertTriangle className="w-4 h-4 text-sky-800 shrink-0" aria-hidden="true" />
                <span>
                  Ada <strong>{metrics.unassignedTeachersCount} akun guru</strong> yang belum mendapat penugasan mata pelajaran atau wali kelas.
                </span>
              </div>
              <button
                type="button"
                onClick={() => navigate('/data-pokok/gtk/guru')}
                className="text-xs font-semibold text-sky-900 underline underline-offset-2 hover:text-sky-700 cursor-pointer"
              >
                Atur di Data Pokok → GTK → Guru
              </button>
            </div>
          )}

          {verifiedAdmin && metrics.rombelsWithoutHomeroom.length > 0 && (
            <div className="p-3.5 rounded-lg bg-slate-100/80 border border-slate-200 text-xs text-slate-700 flex flex-wrap items-center justify-between gap-3">
              <span>
                Rombel belum memiliki nama wali kelas:{' '}
                <strong className="text-slate-900">
                  {metrics.rombelsWithoutHomeroom.slice(0, 6).join(', ')}
                  {metrics.rombelsWithoutHomeroom.length > 6
                    ? ` (+${metrics.rombelsWithoutHomeroom.length - 6} lainnya)`
                    : ''}
                </strong>
              </span>
              <button
                type="button"
                onClick={() => navigate('/kelas')}
                className="text-xs font-semibold text-sky-900 underline underline-offset-2 hover:text-sky-700 cursor-pointer"
              >
                Lengkapi di Kelas & Kehadiran
              </button>
            </div>
          )}

          {!verifiedAdmin &&
            visibleSubjects.length === 0 &&
            !userAccessProfile.isHomeroomTeacher && (
              <div className="p-3.5 rounded-lg bg-amber-50/80 border border-amber-200/80 text-xs text-amber-900">
                Akun guru Anda belum mendapat penugasan mata pelajaran atau rombel dari Operator/Admin Sekolah. Hubungi Operator/Admin untuk penetapan penugasan resmi, lalu pantau statusnya di{' '}
                <button
                  type="button"
                  onClick={() => navigate('/akademik/mata-pelajaran')}
                  className="font-semibold underline underline-offset-2 cursor-pointer"
                >
                  Mata Pelajaran Saya
                </button>
                .
              </div>
            )}
        </AnimatedSection>
      )}

      {/* Role-Scoped Metric Strip (Unified Single-Elevation Hairline Grid) */}
      <StatStrip items={summaryCards} columns={4} delay={0.06} />

      {/* Task-Oriented Quick Access Grid */}
      <AnimatedSection delay={0.08} className="space-y-3">
        <div className="flex items-center justify-between gap-2">
          <div>
            <h3 className="text-sm font-semibold text-slate-900">Akses Cepat Modul</h3>
            <p className="text-xs text-slate-500 mt-0.5">
              Pilih modul sesuai pekerjaan yang ingin Anda selesaikan.
            </p>
          </div>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-3.5">
          {quickActions.map((item) => {
            const Icon = item.icon;
            return (
              <button
                key={item.path}
                type="button"
                onClick={() => navigate(item.path)}
                className="group text-left bg-white border border-slate-200/80 rounded-xl p-4 hover:border-slate-300 hover:bg-slate-50/70 transition-colors flex flex-col justify-between gap-3 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-sky-700"
              >
                <div className="flex items-start justify-between gap-3">
                  <div className="w-9 h-9 rounded-lg bg-sky-50 border border-sky-200/70 text-sky-900 flex items-center justify-center shrink-0">
                    <Icon className="w-4 h-4" aria-hidden="true" />
                  </div>
                  <div className="flex items-center gap-1.5">
                    {item.badge && <StatusBadge tone="neutral">{item.badge}</StatusBadge>}
                    <ArrowUpRight
                      className="w-4 h-4 text-slate-400 group-hover:text-sky-800 transition-colors"
                      aria-hidden="true"
                    />
                  </div>
                </div>
                <div>
                  <div className="text-sm font-semibold text-slate-900 group-hover:text-sky-900">
                    {item.title}
                  </div>
                  <p className="text-xs text-slate-500 mt-1 leading-relaxed">
                    {item.description}
                  </p>
                </div>
              </button>
            );
          })}
        </div>
      </AnimatedSection>

      {/* Today's Teaching Schedule Strip (for teachers/admins with schedules) */}
      {metrics.todaySchedules.length > 0 && (
        <AnimatedSection delay={0.1} className="bg-white border border-slate-200/80 rounded-xl p-4 sm:p-5 space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <h3 className="text-sm font-semibold text-slate-900">
                Jadwal Mengajar Hari Ini ({todayWeekday ? getIsoWeekdayLabel(todayWeekday) : ''})
              </h3>
              <p className="text-xs text-slate-500 mt-0.5">
                Klik kelas untuk langsung membuka Absensi Mata Pelajaran.
              </p>
            </div>
            <StatusBadge tone="sky">{metrics.todaySchedules.length} sesi</StatusBadge>
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2.5">
            {metrics.todaySchedules.map((sch) => {
              const subName =
                workspace.subjects.find((s) => s.id === sch.subjectId)?.name || sch.subjectId;
              return (
                <button
                  key={sch.id}
                  type="button"
                  onClick={() => navigate(buildClassRoutePath(sch.rombel, 'subject_attendance'))}
                  className="text-left p-3 rounded-lg border border-slate-200/80 bg-slate-50/60 hover:bg-sky-50/60 hover:border-sky-200 transition-colors cursor-pointer"
                >
                  <div className="flex items-center justify-between gap-2 text-xs">
                    <span className="font-semibold text-sky-900">Kelas {sch.rombel}</span>
                    <span className="font-mono text-[11px] text-slate-500 tabular-nums">
                      {sch.startTime}–{sch.endTime}
                    </span>
                  </div>
                  <div className="text-xs font-medium text-slate-800 mt-1 truncate">
                    {subName}
                  </div>
                </button>
              );
            })}
          </div>
        </AnimatedSection>
      )}
    </PageContainer>
  );
};
