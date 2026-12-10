import { useEffect, useState } from 'react';
import { onAuthStateChanged, signInWithPopup, signOut, type User } from 'firebase/auth';
import { auth, googleProvider, testConnection } from './firebase';
import { ErrorBoundary } from './components/ErrorBoundary';
import { GradebookSheet } from './components/GradebookSheet';
import { RaporPreviewView } from './components/RaporPreviewView';
import { StudentsAndSettingsView } from './components/StudentsAndSettingsView';
import { SubjectSetupModal } from './components/SubjectSetupModal';
import {
  deleteCloudStudent,
  ensureCloudSchoolDoc,
  loadCloudOverrides,
  loadLocalWorkspace,
  resetLocalWorkspace,
  saveCloudGrade,
  saveCloudRaporNote,
  saveCloudSchoolSettings,
  saveCloudStudent,
  saveCloudSubjects,
  saveLocalWorkspace,
  syncCloudStudentsRoster,
  type RaporWorkspaceState,
} from './services/raporStorage';
import type {
  GradingConfig,
  RombelId,
  SchoolProfile,
  Semester,
  Student,
  StudentRaporNote,
  StudentSubjectGrade,
  SubjectInfo,
} from './types/rapor';
import {
  createEmptyGrade,
  formatRombelRangeLabel,
  getAssignedRombels,
  getEffectiveRombelsForSubject,
  getSchoolRombelsFromStudents,
  getSubjectsForRombel,
  isSubjectAssignedToRombel,
  syncSubjectsToAvailableRombels,
  type ParsedCsvRow,
} from './utils/grading';

type ActiveTab = 'gradebook' | 'rapor' | 'settings';

function getTeacherSetupFlagKey(uid: string): string {
  return `erapor_teacher_setup_done_${uid}`;
}

function resolveInitialSelection(
  subjects: SubjectInfo[],
  schoolRombels?: RombelId[],
): {
  rombel: RombelId;
  subjectId: string;
} {
  const assigned = getAssignedRombels(subjects, schoolRombels);
  const rombel = assigned[0] || schoolRombels?.[0] || '';
  const validSubjects = rombel ? getSubjectsForRombel(rombel, subjects) : subjects;
  const subjectId =
    validSubjects.find((s) => s.id === 'mtk')?.id || validSubjects[0]?.id || '';
  return { rombel, subjectId };
}

function AppShell() {
  const [workspace, setWorkspace] = useState<RaporWorkspaceState>(() => loadLocalWorkspace());
  const schoolRombels = getSchoolRombelsFromStudents(workspace.students);
  const [activeTab, setActiveTab] = useState<ActiveTab>('gradebook');
  const [selectedRombel, setSelectedRombel] = useState<RombelId>(
    () =>
      resolveInitialSelection(
        workspace.subjects,
        getSchoolRombelsFromStudents(workspace.students),
      ).rombel,
  );
  const [selectedSubjectId, setSelectedSubjectId] = useState<string>(
    () =>
      resolveInitialSelection(
        workspace.subjects,
        getSchoolRombelsFromStudents(workspace.students),
      ).subjectId,
  );
  const [selectedSemester, setSelectedSemester] = useState<Semester>('1');
  const [selectedStudentId, setSelectedStudentId] = useState<string | null>(null);

  const [user, setUser] = useState<User | null>(null);
  const [authReady, setAuthReady] = useState(false);
  const [isAuthenticating, setIsAuthenticating] = useState(false);
  const [cloudNotice, setCloudNotice] = useState<string | null>(null);
  const [isSubjectModalOpen, setIsSubjectModalOpen] = useState(false);

  useEffect(() => {
    void testConnection();
    const unsubscribe = onAuthStateChanged(auth, (currentUser) => {
      setUser(currentUser);
      setAuthReady(true);
    });
    return unsubscribe;
  }, []);

  useEffect(() => {
    if (!authReady || !user || !user.emailVerified) return;
    let cancelled = false;

    const syncFromCloud = async () => {
      try {
        await user.getIdToken();
        if (cancelled || !auth.currentUser || auth.currentUser.uid !== user.uid) return;

        const { school, config } = await ensureCloudSchoolDoc(
          user.uid,
          workspace.school,
          workspace.config,
        );
        if (cancelled || !auth.currentUser || auth.currentUser.uid !== user.uid) return;

        const overrides = await loadCloudOverrides(user.uid);
        if (cancelled) return;

        let activeSubjects = workspace.subjects;
        let nextSchoolRombels = schoolRombels;
        setWorkspace((prev) => {
          const mergedStudents = [...prev.students];
          for (const cloudStudent of overrides.students) {
            const idx = mergedStudents.findIndex((s) => s.id === cloudStudent.id);
            if (idx >= 0) mergedStudents[idx] = cloudStudent;
            else mergedStudents.push(cloudStudent);
          }

          activeSubjects = overrides.subjects.length > 0 ? overrides.subjects : prev.subjects;
          nextSchoolRombels = getSchoolRombelsFromStudents(mergedStudents);

          const next: RaporWorkspaceState = {
            students: mergedStudents,
            subjects: activeSubjects,
            grades: { ...prev.grades, ...overrides.grades },
            notes: { ...prev.notes, ...overrides.notes },
            school,
            config,
          };
          saveLocalWorkspace(next);
          return next;
        });

        const assigned = getAssignedRombels(activeSubjects, nextSchoolRombels);
        const targetRombel = assigned.includes(selectedRombel)
          ? selectedRombel
          : assigned[0] || selectedRombel;
        if (targetRombel !== selectedRombel) {
          setSelectedRombel(targetRombel);
          setSelectedStudentId(null);
        }
        const validForRombel = getSubjectsForRombel(targetRombel, activeSubjects);
        if (validForRombel.length > 0 && !validForRombel.some((s) => s.id === selectedSubjectId)) {
          setSelectedSubjectId(validForRombel[0].id);
        }

        if (
          overrides.subjects.length === 0 &&
          !localStorage.getItem(getTeacherSetupFlagKey(user.uid))
        ) {
          setIsSubjectModalOpen(true);
        }
        setCloudNotice(`Tersinkron dengan akun ${user.email || 'Guru'}`);
      } catch (err) {
        if (!cancelled) {
          console.warn('Sinkronisasi cloud tertunda, menggunakan data lokal:', err);
          setCloudNotice('Mode lokal aktif (sinkronisasi cloud tertunda)');
        }
      }
    };

    void syncFromCloud();
    return () => {
      cancelled = true;
    };
    // Run only when authenticated user changes
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [authReady, user?.uid]);

  const handleChangeRombel = (rombel: RombelId) => {
    const validSubjects = getSubjectsForRombel(rombel, workspace.subjects);
    if (activeTab === 'gradebook' && workspace.subjects.length > 0 && validSubjects.length === 0) {
      return;
    }
    setSelectedRombel(rombel);
    if (validSubjects.length > 0 && !validSubjects.some((s) => s.id === selectedSubjectId)) {
      setSelectedSubjectId(validSubjects[0].id);
    }
    setSelectedStudentId(null);
  };

  const handleSaveSubjects = (nextSubjects: SubjectInfo[]) => {
    const previousIds = new Set(workspace.subjects.map((s) => s.id));
    const newlyAdded = nextSubjects.find((s) => !previousIds.has(s.id));

    setWorkspace((prev) => {
      const next: RaporWorkspaceState = {
        ...prev,
        subjects: nextSubjects,
      };
      saveLocalWorkspace(next);
      return next;
    });

    // Enforce selection strictly within the teacher's assigned rombels & subjects
    const assigned = getAssignedRombels(nextSubjects, schoolRombels);
    if (newlyAdded) {
      const allowedRombels = getEffectiveRombelsForSubject(newlyAdded, schoolRombels);
      if (allowedRombels.includes(selectedRombel)) {
        setSelectedSubjectId(newlyAdded.id);
      } else if (allowedRombels.length > 0) {
        setSelectedRombel(allowedRombels[0]);
        setSelectedSubjectId(newlyAdded.id);
        setSelectedStudentId(null);
      }
    } else {
      const nextRombel = assigned.includes(selectedRombel)
        ? selectedRombel
        : assigned[0] || selectedRombel;
      if (nextRombel !== selectedRombel) {
        setSelectedRombel(nextRombel);
        setSelectedStudentId(null);
      }
      const validForCurrent = getSubjectsForRombel(nextRombel, nextSubjects);
      if (validForCurrent.length > 0 && !validForCurrent.some((s) => s.id === selectedSubjectId)) {
        setSelectedSubjectId(validForCurrent[0].id);
      }
    }

    if (user && user.emailVerified) {
      localStorage.setItem(getTeacherSetupFlagKey(user.uid), '1');
      void saveCloudSubjects(user.uid, nextSubjects).catch(() => {
        setCloudNotice('Perubahan tersimpan di lokal; sinkronisasi cloud tertunda.');
      });
    }
    setIsSubjectModalOpen(false);
  };

  const handleCloseSubjectModal = () => {
    if (user && user.emailVerified) {
      localStorage.setItem(getTeacherSetupFlagKey(user.uid), '1');
    }
    setIsSubjectModalOpen(false);
  };

  const handleUpdateGrade = (updated: StudentSubjectGrade) => {
    if (!isSubjectAssignedToRombel(updated.subjectId, updated.rombel, workspace.subjects)) {
      return;
    }
    setWorkspace((prev) => {
      const next: RaporWorkspaceState = {
        ...prev,
        grades: {
          ...prev.grades,
          [updated.id]: updated,
        },
      };
      saveLocalWorkspace(next);
      return next;
    });
    if (user && user.emailVerified) {
      void saveCloudGrade(user.uid, updated).catch(() => {
        setCloudNotice('Perubahan tersimpan di lokal; sinkronisasi cloud tertunda.');
      });
    }
  };

  const handleUpdateNote = (note: StudentRaporNote) => {
    setWorkspace((prev) => {
      const next: RaporWorkspaceState = {
        ...prev,
        notes: {
          ...prev.notes,
          [note.id]: note,
        },
      };
      saveLocalWorkspace(next);
      return next;
    });
    if (user && user.emailVerified) {
      void saveCloudRaporNote(user.uid, note, selectedSemester).catch(() => {
        setCloudNotice('Perubahan tersimpan di lokal; sinkronisasi cloud tertunda.');
      });
    }
  };

  const handleAddStudent = (
    student: Student,
    initialAttendance?: { sakit: number; ijin: number; alfa: number },
  ) => {
    const prevRombels = getSchoolRombelsFromStudents(workspace.students);
    const nextStudents = [...workspace.students, student];
    const nextRombels = getSchoolRombelsFromStudents(nextStudents);
    const nextSubjects = syncSubjectsToAvailableRombels(
      workspace.subjects,
      nextRombels,
      prevRombels,
    );

    const nextGrades = { ...workspace.grades };
    if (initialAttendance && selectedSubjectId) {
      const gKey = `${selectedSemester}_${student.rombel}_${selectedSubjectId}_${student.id}`;
      const empty = createEmptyGrade(
        student.id,
        student.rombel,
        selectedSubjectId,
        selectedSemester,
      );
      nextGrades[gKey] = {
        ...empty,
        attendance: initialAttendance,
      };
    }

    const nextState: RaporWorkspaceState = {
      ...workspace,
      students: nextStudents,
      subjects: nextSubjects,
      grades: nextGrades,
    };
    saveLocalWorkspace(nextState);
    setWorkspace(nextState);

    setSelectedRombel(student.rombel);
    const validForStudent = getSubjectsForRombel(student.rombel, nextSubjects);
    if (validForStudent.length > 0 && !validForStudent.some((s) => s.id === selectedSubjectId)) {
      setSelectedSubjectId(validForStudent[0].id);
    }

    if (user && user.emailVerified) {
      void saveCloudStudent(user.uid, student).catch(() => {
        setCloudNotice('Perubahan tersimpan di lokal; sinkronisasi cloud tertunda.');
      });
      if (nextSubjects.length > 0) {
        void saveCloudSubjects(user.uid, nextSubjects).catch(() => {
          setCloudNotice('Perubahan tersimpan di lokal; sinkronisasi cloud tertunda.');
        });
      }
    }
  };

  const handleDeleteStudent = (studentId: string) => {
    setWorkspace((prev) => {
      const next: RaporWorkspaceState = {
        ...prev,
        students: prev.students.filter((s) => s.id !== studentId),
      };
      saveLocalWorkspace(next);
      return next;
    });
    if (user && user.emailVerified) {
      void deleteCloudStudent(user.uid, studentId).catch(() => {
        setCloudNotice('Perubahan tersimpan di lokal; sinkronisasi cloud tertunda.');
      });
    }
  };

  const handleImportCsvRows = (rombel: RombelId, rows: ParsedCsvRow[]) => {
    const nextStudents = [...workspace.students];
    const nextGrades = { ...workspace.grades };
    const touchedStudents: Student[] = [];
    const touchedGrades: StudentSubjectGrade[] = [];

    for (const row of rows) {
      let existing = nextStudents.find(
        (s) => s.rombel === rombel && s.nis === row.nis,
      );
      if (!existing) {
        existing = {
          id: `${rombel}_${row.nis}`,
          nis: row.nis,
          name: row.name,
          gender: row.gender,
          rombel,
        };
        nextStudents.push(existing);
      } else {
        existing.name = row.name;
        existing.gender = row.gender;
      }
      touchedStudents.push(existing);

      if (selectedSubjectId && isSubjectAssignedToRombel(selectedSubjectId, rombel, workspace.subjects)) {
        const gKey = `${selectedSemester}_${rombel}_${selectedSubjectId}_${existing.id}`;
        const base =
          nextGrades[gKey] ||
          createEmptyGrade(existing.id, rombel, selectedSubjectId, selectedSemester);
        const updatedGrade: StudentSubjectGrade = {
          ...base,
          attendance: row.attendance,
        };
        nextGrades[gKey] = updatedGrade;
        touchedGrades.push(updatedGrade);
      }
    }

    const next: RaporWorkspaceState = {
      ...workspace,
      students: nextStudents,
      grades: nextGrades,
    };
    saveLocalWorkspace(next);
    setWorkspace(next);

    if (user && user.emailVerified) {
      for (const st of touchedStudents) {
        void saveCloudStudent(user.uid, st).catch(() => {
          setCloudNotice('Perubahan tersimpan di lokal; sinkronisasi cloud tertunda.');
        });
      }
      for (const gr of touchedGrades) {
        void saveCloudGrade(user.uid, gr).catch(() => {
          setCloudNotice('Perubahan tersimpan di lokal; sinkronisasi cloud tertunda.');
        });
      }
    }
  };

  const handleImportXlsxStudents = (
    importedStudents: Student[],
    mode: 'replace' | 'merge',
  ) => {
    if (importedStudents.length === 0) return;

    const prevSchoolRombels = getSchoolRombelsFromStudents(workspace.students);
    let nextStudents: Student[];
    if (mode === 'replace') {
      nextStudents = importedStudents;
    } else {
      const merged = [...workspace.students];
      for (const imp of importedStudents) {
        const idx = merged.findIndex(
          (s) => s.id === imp.id || (s.rombel === imp.rombel && s.nis === imp.nis),
        );
        if (idx >= 0) {
          merged[idx] = imp;
        } else {
          merged.push(imp);
        }
      }
      nextStudents = merged;
    }

    const nextSchoolRombels = getSchoolRombelsFromStudents(nextStudents);
    const nextSubjects = syncSubjectsToAvailableRombels(
      workspace.subjects,
      nextSchoolRombels,
      prevSchoolRombels,
    );

    const nextState: RaporWorkspaceState = {
      ...workspace,
      students: nextStudents,
      subjects: nextSubjects,
    };
    saveLocalWorkspace(nextState);
    setWorkspace(nextState);

    const assignedAfter = getAssignedRombels(nextSubjects, nextSchoolRombels);
    const targetRombel =
      mode === 'replace'
        ? assignedAfter[0] || nextSchoolRombels[0] || selectedRombel
        : assignedAfter.includes(selectedRombel)
          ? selectedRombel
          : assignedAfter[0] || nextSchoolRombels[0] || selectedRombel;
    setSelectedRombel(targetRombel);
    setSelectedStudentId(null);
    const validForTarget = getSubjectsForRombel(targetRombel, nextSubjects);
    if (validForTarget.length > 0 && !validForTarget.some((s) => s.id === selectedSubjectId)) {
      setSelectedSubjectId(validForTarget[0].id);
    }

    if (user && user.emailVerified) {
      void syncCloudStudentsRoster(user.uid, nextStudents, mode === 'replace').catch(() => {
        setCloudNotice('Perubahan tersimpan di lokal; sinkronisasi cloud tertunda.');
      });
      if (nextSubjects.length > 0) {
        void saveCloudSubjects(user.uid, nextSubjects).catch(() => {
          setCloudNotice('Perubahan tersimpan di lokal; sinkronisasi cloud tertunda.');
        });
      }
    }
  };

  const handleUpdateConfig = (nextConfig: GradingConfig) => {
    setWorkspace((prev) => {
      const next = { ...prev, config: nextConfig };
      saveLocalWorkspace(next);
      return next;
    });
    if (user && user.emailVerified) {
      void saveCloudSchoolSettings(user.uid, workspace.school, nextConfig).catch(() => {
        setCloudNotice('Perubahan tersimpan di lokal; sinkronisasi cloud tertunda.');
      });
    }
  };

  const handleUpdateSchool = (nextSchool: SchoolProfile) => {
    setWorkspace((prev) => {
      const next = { ...prev, school: nextSchool };
      saveLocalWorkspace(next);
      return next;
    });
    if (user && user.emailVerified) {
      void saveCloudSchoolSettings(user.uid, nextSchool, workspace.config).catch(() => {
        setCloudNotice('Perubahan tersimpan di lokal; sinkronisasi cloud tertunda.');
      });
    }
  };

  const handleResetDemo = () => {
    const fresh = resetLocalWorkspace();
    setWorkspace(fresh);
    setSelectedRombel('');
    setSelectedSubjectId('');
    setSelectedStudentId(null);
  };

  const handleGoogleAuth = async () => {
    if (isAuthenticating) return;
    setIsAuthenticating(true);
    try {
      if (user) {
        await signOut(auth);
        setCloudNotice(null);
        return;
      }
      await signInWithPopup(auth, googleProvider);
    } catch (err) {
      const code = (err as { code?: string })?.code;
      if (code === 'auth/cancelled-popup-request') {
        return;
      }
      if (code === 'auth/popup-closed-by-user') {
        setCloudNotice('Login Google dibatalkan.');
        return;
      }
      if (code === 'auth/popup-blocked') {
        setCloudNotice('Pop-up login terblokir browser. Izinkan pop-up lalu coba lagi.');
        return;
      }
      console.warn('Login Google tidak selesai:', err);
      setCloudNotice('Tidak dapat membuka jendela login Google.');
    } finally {
      setIsAuthenticating(false);
    }
  };

  return (
    <div className="min-h-screen bg-slate-50 text-slate-900 flex flex-col">
      {/* Strict 3-Zone Top Bar Contract (md+) with clean mobile nav strip (<md) */}
      <header className="no-print bg-white border-b border-slate-200">
        <div className="max-w-[1440px] mx-auto px-4 sm:px-6 h-14 sm:h-16 flex items-center justify-between gap-4 sm:gap-8">
          {/* Zone 1: Single-element brand wordmark */}
          <a
            href="#top"
            onClick={(e) => {
              e.preventDefault();
              setActiveTab('gradebook');
            }}
            className="font-display text-lg font-bold tracking-tight text-slate-900 whitespace-nowrap shrink-0"
          >
            e-Rapor SD
          </a>

          {/* Zone 2: Clean single-line text nav tabs (desktop) */}
          <nav
            aria-label="Navigasi Utama"
            className="hidden md:flex items-center gap-6 text-sm font-medium"
          >
            <button
              type="button"
              onClick={() => setActiveTab('gradebook')}
              className={`py-5 border-b-2 transition-colors whitespace-nowrap shrink-0 ${
                activeTab === 'gradebook'
                  ? 'border-sky-800 text-sky-900 font-semibold'
                  : 'border-transparent text-slate-600 hover:text-slate-900'
              }`}
            >
              Input Nilai
            </button>
            <button
              type="button"
              onClick={() => setActiveTab('rapor')}
              className={`py-5 border-b-2 transition-colors whitespace-nowrap shrink-0 ${
                activeTab === 'rapor'
                  ? 'border-sky-800 text-sky-900 font-semibold'
                  : 'border-transparent text-slate-600 hover:text-slate-900'
              }`}
            >
              Rapor PDF
            </button>
            <button
              type="button"
              onClick={() => setActiveTab('settings')}
              className={`py-5 border-b-2 transition-colors whitespace-nowrap shrink-0 ${
                activeTab === 'settings'
                  ? 'border-sky-800 text-sky-900 font-semibold'
                  : 'border-transparent text-slate-600 hover:text-slate-900'
              }`}
            >
              Siswa & Pengaturan
            </button>
          </nav>

          {/* Zone 3: 1 primary action */}
          <div className="flex items-center shrink-0">
            <button
              type="button"
              onClick={handleGoogleAuth}
              disabled={isAuthenticating}
              className="px-3.5 sm:px-4 py-2 text-xs font-medium text-white bg-sky-800 rounded-lg hover:bg-sky-900 disabled:opacity-60 transition-colors whitespace-nowrap shrink-0"
            >
              {isAuthenticating && !user
                ? 'Menghubungkan...'
                : user
                  ? `Keluar (${user.displayName?.split(' ')[0] || 'Guru'})`
                  : 'Masuk Akun Guru'}
            </button>
          </div>
        </div>

        {/* Mobile navigation row (< md) */}
        <nav
          aria-label="Navigasi Mobile"
          className="md:hidden border-t border-slate-100 px-4 flex items-center justify-between gap-2 text-xs font-medium"
        >
          <button
            type="button"
            onClick={() => setActiveTab('gradebook')}
            className={`flex-1 py-2.5 text-center border-b-2 transition-colors whitespace-nowrap ${
              activeTab === 'gradebook'
                ? 'border-sky-800 text-sky-900 font-semibold'
                : 'border-transparent text-slate-600'
            }`}
          >
            Input Nilai
          </button>
          <button
            type="button"
            onClick={() => setActiveTab('rapor')}
            className={`flex-1 py-2.5 text-center border-b-2 transition-colors whitespace-nowrap ${
              activeTab === 'rapor'
                ? 'border-sky-800 text-sky-900 font-semibold'
                : 'border-transparent text-slate-600'
            }`}
          >
            Rapor PDF
          </button>
          <button
            type="button"
            onClick={() => setActiveTab('settings')}
            className={`flex-1 py-2.5 text-center border-b-2 transition-colors whitespace-nowrap ${
              activeTab === 'settings'
                ? 'border-sky-800 text-sky-900 font-semibold'
                : 'border-transparent text-slate-600'
            }`}
          >
            Siswa & Pengaturan
          </button>
        </nav>
      </header>

      <main className="flex-1 max-w-[1440px] w-full mx-auto px-4 sm:px-6 py-6 space-y-5">
        <div className="no-print flex flex-col sm:flex-row sm:items-baseline justify-between gap-2">
          <div>
            <h1 className="text-xl sm:text-2xl font-bold text-slate-900 tracking-tight">
              {workspace.school.schoolName}
            </h1>
            <p className="text-xs text-slate-500 mt-0.5">
              Tahun Ajaran {workspace.school.academicYear} · Semester {selectedSemester} · {formatRombelRangeLabel(schoolRombels)}
              {cloudNotice ? ` · ${cloudNotice}` : ''}
            </p>
          </div>
        </div>

        {activeTab === 'gradebook' && (
          <GradebookSheet
            students={workspace.students}
            subjects={workspace.subjects}
            grades={workspace.grades}
            config={workspace.config}
            school={workspace.school}
            selectedRombel={selectedRombel}
            selectedSubjectId={selectedSubjectId}
            selectedSemester={selectedSemester}
            onChangeRombel={handleChangeRombel}
            onChangeSubject={setSelectedSubjectId}
            onChangeSemester={setSelectedSemester}
            onUpdateGrade={handleUpdateGrade}
            onOpenStudentRapor={(studentId) => {
              setSelectedStudentId(studentId);
              setActiveTab('rapor');
            }}
            onOpenSubjectModal={() => setIsSubjectModalOpen(true)}
            onOpenSettings={() => setActiveTab('settings')}
          />
        )}

        {activeTab === 'rapor' && (
          <RaporPreviewView
            students={workspace.students}
            subjects={workspace.subjects}
            grades={workspace.grades}
            notes={workspace.notes}
            config={workspace.config}
            school={workspace.school}
            selectedRombel={selectedRombel}
            selectedStudentId={selectedStudentId}
            selectedSemester={selectedSemester}
            onChangeRombel={handleChangeRombel}
            onSelectStudent={setSelectedStudentId}
            onChangeSemester={setSelectedSemester}
            onUpdateNote={handleUpdateNote}
          />
        )}

        {activeTab === 'settings' && (
          <StudentsAndSettingsView
            students={workspace.students}
            subjects={workspace.subjects}
            config={workspace.config}
            school={workspace.school}
            selectedRombel={selectedRombel}
            onChangeRombel={handleChangeRombel}
            onAddStudent={handleAddStudent}
            onDeleteStudent={handleDeleteStudent}
            onImportCsvRows={handleImportCsvRows}
            onImportXlsxStudents={handleImportXlsxStudents}
            onUpdateConfig={handleUpdateConfig}
            onUpdateSchool={handleUpdateSchool}
            onOpenSubjectModal={() => setIsSubjectModalOpen(true)}
            onResetDemoData={handleResetDemo}
          />
        )}
      </main>

      <SubjectSetupModal
        isOpen={isSubjectModalOpen}
        subjects={workspace.subjects}
        availableRombels={schoolRombels}
        isTeacherSignedIn={Boolean(user && user.emailVerified)}
        teacherName={user?.displayName || user?.email}
        onClose={handleCloseSubjectModal}
        onSaveSubjects={handleSaveSubjects}
      />
    </div>
  );
}

export default function App() {
  return (
    <ErrorBoundary>
      <AppShell />
    </ErrorBoundary>
  );
}
