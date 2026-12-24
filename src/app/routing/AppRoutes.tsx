import React, { Suspense, lazy, useEffect } from 'react';
import { AnimatePresence, motion } from 'motion/react';
import { useWorkspace } from '../providers/WorkspaceContext';
import { useAppRouter } from './RouterContext';
import {
  ASSISTANT_TAB_TO_PATH,
  buildAssignmentRoutePath,
  buildClassRoutePath,
  buildRaporRoutePath,
  getDapodikRoutePath,
} from './routeRegistry';
import { canAccessRoutePermission } from '../../core/authorization/roleAccess';
import { SINGLE_SCHOOL_ID } from '../../core/api';
import {
  AccessDeniedState,
  LoadingState,
  NotFoundState,
  pageVariants,
} from '../../shared/components';

const DashboardPage = lazy(() =>
  import('../../features/dashboard/DashboardPage').then((m) => ({ default: m.DashboardPage })),
);
const GradebookSheet = lazy(() =>
  import('../../features/academics/GradebookPage').then((m) => ({ default: m.GradebookSheet })),
);
const SubjectSetupPage = lazy(() =>
  import('../../features/academics/SubjectSetupPage').then((m) => ({
    default: m.SubjectSetupPage,
  })),
);
const MySubjectsPage = lazy(() =>
  import('../../features/academics/MySubjectsPage').then((m) => ({
    default: m.MySubjectsPage,
  })),
);
const SchedulingPage = lazy(() =>
  import('../../features/scheduling/SchedulingPage').then((m) => ({
    default: m.SchedulingPage,
  })),
);
const AdminGradesPanel = lazy(() =>
  import('../../features/academics/AdminGradesPage').then((m) => ({
    default: m.AdminGradesPanel,
  })),
);
const ClassesView = lazy(() =>
  import('../../features/attendance/ClassesPage').then((m) => ({ default: m.ClassesView })),
);
const RaporPreviewView = lazy(() =>
  import('../../features/report-cards/RaporPreviewPage').then((m) => ({
    default: m.RaporPreviewView,
  })),
);
const AnalyticsView = lazy(() =>
  import('../../features/reports/AnalyticsPage').then((m) => ({ default: m.AnalyticsView })),
);
const StudentsView = lazy(() =>
  import('../../features/school-data/StudentsRosterPage').then((m) => ({
    default: m.StudentsView,
  })),
);
const DapodikHub = lazy(() =>
  import('../../features/school-data/DapodikHub').then((m) => ({ default: m.DapodikHub })),
);
const SettingsView = lazy(() =>
  import('../../features/settings/SettingsPage').then((m) => ({ default: m.SettingsView })),
);

export const AppRoutes: React.FC = () => {
  const { pathname, matched, navigate, goBack } = useAppRouter();
  const {
    workspace,
    schoolRombels,
    selectedRombel,
    selectedSubjectId,
    selectedSemester,
    selectedStudentId,
    setSelectedRombel,
    setSelectedSubjectId,
    setSelectedSemester,
    setSelectedStudentId,
    user,
    verifiedAdmin,
    isSignedIn,
    activeSchoolId,
    currentMember,
    cloudSyncedReady,
    isSyncingCloud,
    adminUsers,
    schoolMembers,
    isRefreshingMembers,
    offlineQueue,
    isOnline,
    isSyncingOffline,
    userAccessProfile,
    visibleSubjects,
    visibleGrades,
    handleRefreshMembers,
    handleManualCloudSync,
    handleUpdateTeacherAssignment,
    handleSyncGtkTeacherToWorkspace,
    handleMergeManagedTeacherMember,
    handleRemoveMember,
    handleAddAdminUser,
    handleRemoveAdminUser,
    handleChangeRombel,
    handleSaveSubjects,
    handleSaveTeachingAssignment,
    handleUpdateTeachingAssignmentStatus,
    handleSaveLearningPlan,
    handleUpdateGrade,
    handleSaveGradesBatch,
    handleUpdateNote,
    handleAddStudent,
    handleDeleteStudent,
    handleUpdateStudent,
    handleBatchUpdateStudents,
    handleImportStudentsBatch,
    handleImportCsvRows,
    handleImportXlsxStudents,
    handleSaveSettings,
    handleSaveSchoolProfilePatch,
    handleSaveSchoolClasses,
    handleSaveClassSettingsOverride,
    handleSaveAttendanceSession,
    handleDeleteAttendanceSession,
    handleSaveSchedule,
    handleDeleteSchedule,
    handleSaveTimetable,
    handleSyncTimetableToTeachingSchedules,
    handleSubmitScheduleChangeRequest,
    handleUpdateScheduleChangeRequestStatus,
    handleSendScheduleNotification,
    handleMarkScheduleNotificationRead,
    handleSaveSubjectAttendanceSession,
    handleSetSubjectAttendanceLock,
    handleDeleteSubjectAttendanceSession,
    handleLoadAuditLogs,
    handleSyncOfflineQueue,
    handleDiscardOfflineItem,
    handleResetDemo,
    handleResetAllSchoolData,
  } = useWorkspace();

  // Synchronize deep-linked /rapor/:rombel/:studentId params into selection state
  useEffect(() => {
    if (matched.route?.view === 'rapor') {
      if (matched.raporRombel && matched.raporRombel !== selectedRombel) {
        setSelectedRombel(matched.raporRombel);
      }
      if (matched.raporStudentId && matched.raporStudentId !== selectedStudentId) {
        setSelectedStudentId(matched.raporStudentId);
      }
    }
  }, [
    matched.route?.view,
    matched.raporRombel,
    matched.raporStudentId,
    selectedRombel,
    selectedStudentId,
    setSelectedRombel,
    setSelectedStudentId,
  ]);

  if (matched.status === 'redirect') {
    return <LoadingState title="Mengarahkan halaman..." />;
  }

  if (matched.status === 'not_found' || !matched.route) {
    return (
      <NotFoundState
        pathname={pathname}
        onBackDashboard={() => navigate('/dashboard')}
        onGoBack={goBack}
      />
    );
  }

  const route = matched.route;

  // Wait for cloud role check before denying access on privileged routes right after login
  if (!cloudSyncedReady && (route.permission === 'admin_only' || route.permission === 'classes_access')) {
    return (
      <LoadingState
        title="Memverifikasi hak akses..."
        description="Menyinkronkan profil peran dan penugasan akun Anda."
      />
    );
  }

  if (!canAccessRoutePermission(route.permission, userAccessProfile)) {
    return (
      <AccessDeniedState
        pathname={pathname}
        roleLabel={userAccessProfile.roleLabel}
        onBackDashboard={() => navigate('/dashboard', { replace: true })}
      />
    );
  }

  const renderView = () => {
    switch (route.view) {
      case 'dashboard':
        return <DashboardPage />;

      case 'gradebook':
        return (
          <GradebookSheet
            students={workspace.students}
            subjects={visibleSubjects}
            grades={visibleGrades}
            config={workspace.config}
            school={workspace.school}
            selectedRombel={selectedRombel}
            selectedSubjectId={selectedSubjectId}
            selectedSemester={selectedSemester}
            onChangeRombel={(r) => handleChangeRombel(r, { enforceGradebookGuard: true })}
            onChangeSubject={setSelectedSubjectId}
            onChangeSemester={setSelectedSemester}
            onUpdateGrade={handleUpdateGrade}
            onSaveGrades={handleSaveGradesBatch}
            onOpenStudentRapor={(studentId) => {
              const st = workspace.students.find((s) => s.id === studentId);
              const rombel = st?.rombel || selectedRombel;
              setSelectedStudentId(studentId);
              navigate(buildRaporRoutePath(rombel, studentId));
            }}
            onOpenSubjectModal={() => navigate('/akademik/mata-pelajaran')}
            onOpenSettings={() => navigate('/data-pokok/siswa')}
            isAdmin={verifiedAdmin}
            isSignedIn={isSignedIn}
            currentMember={isSignedIn ? currentMember : null}
            currentUserUid={user?.uid}
          />
        );

      case 'analytics':
        return (
          <AnalyticsView
            students={workspace.students}
            subjects={visibleSubjects}
            grades={verifiedAdmin ? workspace.grades : visibleGrades}
            notes={workspace.notes}
            attendanceLogs={workspace.attendanceLogs}
            subjectAttendanceSessions={workspace.subjectAttendanceSessions}
            teachingAssignments={workspace.teachingAssignments}
            learningPlans={workspace.learningPlans}
            schedules={workspace.schedules}
            config={workspace.config}
            school={workspace.school}
            selectedSemester={selectedSemester}
            onChangeSemester={setSelectedSemester}
            isAdmin={verifiedAdmin}
            isSignedIn={isSignedIn}
            currentMember={isSignedIn ? currentMember : null}
            currentUserUid={user?.uid}
            onOpenStudentRapor={(studentId) => {
              const targetStudent = workspace.students.find((s) => s.id === studentId);
              const rombel = targetStudent?.rombel || selectedRombel;
              if (targetStudent) setSelectedRombel(targetStudent.rombel);
              setSelectedStudentId(studentId);
              navigate(buildRaporRoutePath(rombel, studentId));
            }}
            onNavigateTab={(tab) => navigate(ASSISTANT_TAB_TO_PATH[tab])}
          />
        );

      case 'subjects':
        if (!verifiedAdmin) {
          return (
            <MySubjectsPage
              currentUserUid={user?.uid || ''}
              teacherName={
                currentMember?.displayName || user?.displayName || user?.email || 'Guru'
              }
              isAdmin={verifiedAdmin}
              academicYear={workspace.school.academicYear}
              selectedSemester={selectedSemester}
              subjects={workspace.subjects}
              students={workspace.students}
              grades={visibleGrades}
              schoolConfig={workspace.config}
              schedules={workspace.schedules}
              assignments={workspace.teachingAssignments}
              learningPlans={workspace.learningPlans}
              selectedAssignmentId={matched.assignmentId}
              onOpenAssignment={(assignmentId) =>
                navigate(buildAssignmentRoutePath(assignmentId))
              }
              onBackToList={() => navigate('/akademik/mata-pelajaran')}
              onSaveLearningPlan={handleSaveLearningPlan}
              onOpenGradebook={(rombel, subjectId) => {
                setSelectedRombel(rombel);
                setSelectedSubjectId(subjectId);
                navigate('/akademik/penilaian');
              }}
              onOpenClassSchedule={(rombel) => {
                setSelectedRombel(rombel);
                navigate(buildClassRoutePath(rombel, 'subject_attendance'));
              }}
            />
          );
        }
        return (
          <SubjectSetupPage
            subjects={workspace.subjects}
            allExistingSubjectIds={workspace.subjects.map((s) => s.id)}
            availableRombels={schoolRombels}
            isTeacherSignedIn={isSignedIn}
            isAdmin={verifiedAdmin}
            currentMember={isSignedIn ? currentMember : null}
            currentUserUid={user?.uid}
            teacherName={currentMember?.displayName || user?.displayName || user?.email}
            schedules={workspace.schedules}
            students={workspace.students}
            grades={workspace.grades}
            school={workspace.school}
            schoolConfig={workspace.config}
            teachingAssignments={workspace.teachingAssignments}
            teachingAssignmentHistory={workspace.teachingAssignmentHistory}
            learningPlans={workspace.learningPlans}
            schoolMembers={schoolMembers}
            adminUsers={adminUsers}
            defaultSemester={selectedSemester}
            academicYear={workspace.school.academicYear}
            onSaveSchedule={handleSaveSchedule}
            onDeleteSchedule={handleDeleteSchedule}
            onSaveTeachingAssignment={handleSaveTeachingAssignment}
            onUpdateTeachingAssignmentStatus={handleUpdateTeachingAssignmentStatus}
            onSaveSchoolSettings={handleSaveSettings}
            onBackToGradebook={() => navigate('/akademik/penilaian')}
            onSaveSubjects={handleSaveSubjects}
          />
        );

      case 'scheduling':
        return (
          <SchedulingPage
            isAdmin={verifiedAdmin}
            currentUserUid={user?.uid || ''}
            currentUserName={
              currentMember?.displayName || user?.displayName || user?.email || 'Guru'
            }
            homeroomRombels={userAccessProfile.homeroomRombels}
            school={workspace.school}
            selectedSemester={selectedSemester}
            onChangeSemester={setSelectedSemester}
            rombels={schoolRombels}
            subjects={workspace.subjects}
            schoolMembers={schoolMembers}
            adminUsers={adminUsers}
            assignments={workspace.teachingAssignments}
            learningPlans={workspace.learningPlans}
            schedules={workspace.schedules}
            timetables={workspace.timetables}
            scheduleChangeRequests={workspace.scheduleChangeRequests || {}}
            scheduleNotifications={workspace.scheduleNotifications || []}
            onSaveTimetable={handleSaveTimetable}
            onSyncTimetableToTeachingSchedules={handleSyncTimetableToTeachingSchedules}
            onSubmitScheduleChangeRequest={handleSubmitScheduleChangeRequest}
            onUpdateScheduleChangeRequestStatus={handleUpdateScheduleChangeRequestStatus}
            onSendScheduleNotification={handleSendScheduleNotification}
            onMarkScheduleNotificationRead={handleMarkScheduleNotificationRead}
            onOpenMySubjects={(assignmentId) =>
              navigate(
                assignmentId
                  ? buildAssignmentRoutePath(assignmentId)
                  : '/akademik/mata-pelajaran',
              )
            }
            onOpenClassAttendance={(rombel) => {
              setSelectedRombel(rombel);
              navigate(buildClassRoutePath(rombel, 'subject_attendance'));
            }}
          />
        );

      case 'rapor': {
        const homeroomSet = new Set(userAccessProfile.homeroomRombels);
        const raporRombelTarget = matched.raporRombel || selectedRombel;
        const isHomeroomForSelected =
          !verifiedAdmin && homeroomSet.size > 0 && homeroomSet.has(raporRombelTarget);
        const raporSubjects = isHomeroomForSelected
          ? workspace.subjects.filter((s) => s.isActive !== false)
          : visibleSubjects;
        const raporGrades =
          !verifiedAdmin && homeroomSet.size > 0
            ? Object.fromEntries(
                Object.entries(workspace.grades).filter(
                  ([key, g]) => key in visibleGrades || homeroomSet.has(g.rombel),
                ),
              )
            : visibleGrades;
        return (
          <RaporPreviewView
            students={workspace.students}
            subjects={raporSubjects}
            grades={raporGrades}
            notes={workspace.notes}
            config={workspace.config}
            school={workspace.school}
            teachingAssignments={workspace.teachingAssignments}
            learningPlans={workspace.learningPlans}
            selectedRombel={raporRombelTarget}
            selectedStudentId={matched.raporStudentId || selectedStudentId}
            selectedSemester={selectedSemester}
            onChangeRombel={(rombel) => {
              handleChangeRombel(rombel);
              navigate(buildRaporRoutePath(rombel));
            }}
            onSelectStudent={(studentId) => {
              setSelectedStudentId(studentId);
              const targetRombel = matched.raporRombel || selectedRombel;
              if (targetRombel) {
                navigate(buildRaporRoutePath(targetRombel, studentId));
              }
            }}
            onChangeSemester={setSelectedSemester}
            onUpdateNote={handleUpdateNote}
            isAdmin={verifiedAdmin}
            onSaveSchool={handleSaveSchoolClasses}
            onOpenClasses={() => navigate('/kelas')}
          />
        );
      }

      case 'students_roster':
        return (
          <StudentsView
            students={workspace.students}
            subjects={workspace.subjects}
            visibleSubjects={visibleSubjects}
            grades={visibleGrades}
            notes={workspace.notes}
            selectedSemester={selectedSemester}
            config={workspace.config}
            school={workspace.school}
            selectedRombel={selectedRombel}
            onChangeRombel={(r) => handleChangeRombel(r)}
            onAddStudent={handleAddStudent}
            onUpdateStudent={handleUpdateStudent}
            onDeleteStudent={handleDeleteStudent}
            onImportCsvRows={handleImportCsvRows}
            onImportXlsxStudents={handleImportXlsxStudents}
            isAdmin={verifiedAdmin}
          />
        );

      case 'classes':
        return user ? (
          <ClassesView
            students={workspace.students}
            subjects={workspace.subjects}
            grades={workspace.grades}
            config={workspace.config}
            school={workspace.school}
            selectedRombel={matched.classId || selectedRombel}
            selectedSemester={selectedSemester}
            routeRombel={matched.classId}
            routeSubView={matched.classSubView}
            onNavigateClassRoute={(rombel, subView) => {
              navigate(buildClassRoutePath(rombel, subView));
            }}
            attendanceLogs={workspace.attendanceLogs}
            schedules={workspace.schedules}
            subjectAttendanceSessions={workspace.subjectAttendanceSessions}
            attendanceAuditLogs={workspace.attendanceAuditLogs}
            offlineQueue={offlineQueue}
            isOnline={isOnline}
            isSyncingOffline={isSyncingOffline}
            schoolMembers={schoolMembers}
            adminUsers={adminUsers}
            currentUserUid={user.uid}
            currentMember={currentMember}
            onChangeRombel={(r) => handleChangeRombel(r)}
            onChangeSemester={setSelectedSemester}
            onSaveSchool={handleSaveSchoolClasses}
            onSaveClassSettingsOverride={handleSaveClassSettingsOverride}
            onSaveAttendanceSession={handleSaveAttendanceSession}
            onDeleteAttendanceSession={handleDeleteAttendanceSession}
            onSaveSchedule={handleSaveSchedule}
            onDeleteSchedule={handleDeleteSchedule}
            onSaveSubjectAttendanceSession={handleSaveSubjectAttendanceSession}
            onSetSubjectAttendanceLock={handleSetSubjectAttendanceLock}
            onDeleteSubjectAttendanceSession={handleDeleteSubjectAttendanceSession}
            onLoadAuditLogs={handleLoadAuditLogs}
            onSyncOfflineQueue={() => handleSyncOfflineQueue()}
            onForceOverwriteOfflineItem={(queueId) => handleSyncOfflineQueue(queueId)}
            onDiscardOfflineItem={handleDiscardOfflineItem}
            onApplyAttendanceToGrades={handleSaveGradesBatch}
            onNavigateTab={(tab) => navigate(ASSISTANT_TAB_TO_PATH[tab])}
            isAdmin={verifiedAdmin}
          />
        ) : null;

      case 'settings_general':
        return (
          <SettingsView
            students={workspace.students}
            subjects={workspace.subjects}
            visibleSubjects={visibleSubjects}
            config={workspace.config}
            school={workspace.school}
            onSaveSettings={handleSaveSettings}
            onOpenSubjectModal={() => navigate('/akademik/mata-pelajaran')}
            onResetDemoData={handleResetDemo}
            onResetAllSchoolData={handleResetAllSchoolData}
            isAdmin={verifiedAdmin}
            canResetCloudData={verifiedAdmin}
            currentUserUid={user?.uid}
            currentUserEmail={user?.email}
            currentMember={currentMember}
            isSyncingCloud={isSyncingCloud}
            onSyncCloud={() => void handleManualCloudSync()}
          />
        );

      case 'admin_grades':
        return user ? (
          <AdminGradesPanel
            currentUserUid={user.uid}
            currentUserEmail={user.email || ''}
            schoolName={workspace.school.schoolName}
            school={workspace.school}
            students={workspace.students}
            subjects={workspace.subjects}
            grades={workspace.grades}
            config={workspace.config}
            teachingAssignments={workspace.teachingAssignments}
            learningPlans={workspace.learningPlans}
            selectedSemester={selectedSemester}
            onChangeSemester={setSelectedSemester}
            onUpdateGrade={handleUpdateGrade}
            onOpenInGradebook={(rombel, subjectId) => {
              setSelectedRombel(rombel);
              setSelectedSubjectId(subjectId);
              setSelectedStudentId(null);
              navigate('/akademik/penilaian');
            }}
            onOpenSubjectModal={() => navigate('/akademik/mata-pelajaran')}
            onOpenSettings={() => navigate('/data-pokok/siswa')}
            onOpenTeacherManagement={() => navigate('/data-pokok/gtk/guru')}
            adminUsers={adminUsers}
            onAddAdminUser={handleAddAdminUser}
            onRemoveAdminUser={handleRemoveAdminUser}
          />
        ) : null;

      case 'dapodik':
        return user ? (
          <DapodikHub
            schoolId={activeSchoolId || SINGLE_SCHOOL_ID}
            school={workspace.school}
            config={workspace.config}
            students={workspace.students}
            subjects={workspace.subjects}
            grades={workspace.grades}
            schedules={Object.values(workspace.schedules || {})}
            schoolMembers={schoolMembers}
            schoolRombels={schoolRombels}
            adminUids={adminUsers.map((a) => a.uid)}
            teachingAssignments={workspace.teachingAssignments}
            isRefreshingMembers={isRefreshingMembers}
            onRefreshMembers={() => void handleRefreshMembers()}
            onOpenSubjectModal={() => navigate('/akademik/mata-pelajaran')}
            onOpenAdminPanel={() => navigate('/akademik/rekap-admin')}
            onUpdateTeacherAssignment={handleUpdateTeacherAssignment}
            onSyncGtkTeacher={handleSyncGtkTeacherToWorkspace}
            onMergeManagedTeacher={handleMergeManagedTeacherMember}
            onRemoveSchoolMember={handleRemoveMember}
            selectedSemester={selectedSemester}
            userName={currentMember?.displayName || user.displayName || user.email || 'Admin'}
            userEmail={user.email || ''}
            isAdmin={verifiedAdmin}
            isSyncingCloud={isSyncingCloud}
            onSyncCloud={() => handleManualCloudSync()}
            onSaveSchoolProfile={handleSaveSchoolProfilePatch}
            onUpdateStudent={handleUpdateStudent}
            onBatchUpdateStudents={handleBatchUpdateStudents}
            onImportStudents={handleImportStudentsBatch}
            routeId={matched.dapodikRoute || 'dashboard'}
            onNavigateRoute={(nextDapodikRoute) => {
              navigate(getDapodikRoutePath(nextDapodikRoute));
            }}
            embeddedInAppShell
          />
        ) : null;

      default:
        return (
          <NotFoundState
            pathname={pathname}
            onBackDashboard={() => navigate('/dashboard')}
            onGoBack={goBack}
          />
        );
    }
  };

  return (
    <Suspense fallback={<LoadingState />}>
      <AnimatePresence mode="wait" initial={false}>
        <motion.div
          key={route.view}
          variants={pageVariants}
          initial="initial"
          animate="animate"
          exit="exit"
        >
          {renderView()}
        </motion.div>
      </AnimatePresence>
    </Suspense>
  );
};
