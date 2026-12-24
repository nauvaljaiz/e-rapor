import type {
  DapodikPenugasanItem,
  DapodikPtkAssignmentHistory,
  DapodikPtkItem,
  DapodikState,
} from '../types/dapodik';
import type {
  RombelId,
  SchoolMemberRecord,
  SchoolProfile,
  SchoolTimetableConfig,
  Semester,
  SubjectInfo,
  TeachingAssignment,
  TeachingSchedule,
} from '../types/rapor';
import {
  compareRombelIds,
  getEffectiveRombelsForSubject,
  normalizeClassProfile,
  sanitizeDocIdSegment,
  syncHomeroomTeachersAndClassProfiles,
} from './grading';
import {
  buildTeachingAssignmentId,
  validateTeachingAssignmentConflict,
} from './teachingAssignments';

export const MANAGED_PTK_UID_PREFIX = 'ptk_';
const AUTO_PENUGASAN_PREFIX = 'auto-gtk-';
const AUTO_HISTORY_PREFIX = 'auto-hist-';

function norm(value: string | undefined | null): string {
  return String(value || '')
    .trim()
    .toLowerCase();
}

export function normalizeTeacherMatchName(raw: string | undefined | null): string {
  return String(raw || '')
    .trim()
    .toLowerCase()
    .replace(/[.,]/g, ' ')
    .replace(/\s+/g, ' ');
}

export function isManagedPtkMemberUid(uid: string | undefined | null): boolean {
  return Boolean(uid && uid.startsWith(MANAGED_PTK_UID_PREFIX));
}

export function buildManagedPtkMemberUid(ptkId: string): string {
  const cleaned = sanitizeDocIdSegment(ptkId).replace(/^ptk_+/i, '');
  return `${MANAGED_PTK_UID_PREFIX}${cleaned || 'guru'}`.slice(0, 100);
}

export function isNonAdminTeacherMember(
  member: SchoolMemberRecord,
  adminUidSet: Set<string>,
  bootstrappedAdminChecker?: (email?: string) => boolean,
): boolean {
  if (bootstrappedAdminChecker?.(member.email)) return false;
  if (adminUidSet.has(member.uid)) return false;
  if (adminUidSet.size === 0 && member.role === 'admin') return false;
  return true;
}

export function findMatchingMemberForPtk(
  ptk: DapodikPtkItem,
  members: ReadonlyArray<SchoolMemberRecord>,
  adminUidSet?: Set<string>,
  bootstrappedAdminChecker?: (email?: string) => boolean,
): SchoolMemberRecord | null {
  const candidates = adminUidSet
    ? members.filter((m) => isNonAdminTeacherMember(m, adminUidSet, bootstrappedAdminChecker))
    : members;

  const ptkEmail = norm(ptk.email);
  const ptkName = normalizeTeacherMatchName(ptk.nama);

  // 1. Prefer real auth account matching by email over a managed placeholder
  if (ptkEmail) {
    const authEmailMatch = candidates.find(
      (m) => !isManagedPtkMemberUid(m.uid) && norm(m.email) === ptkEmail,
    );
    if (authEmailMatch) return authEmailMatch;
  }

  // 2. Direct memberUid link
  if (ptk.memberUid) {
    const direct = candidates.find((m) => m.uid === ptk.memberUid);
    if (direct) return direct;
  }

  // 3. Any email match (including managed member)
  if (ptkEmail) {
    const anyEmailMatch = candidates.find((m) => norm(m.email) === ptkEmail);
    if (anyEmailMatch) return anyEmailMatch;
  }

  // 4. Normalized name match (preferring real auth account)
  if (ptkName) {
    const authNameMatch = candidates.find(
      (m) => !isManagedPtkMemberUid(m.uid) && normalizeTeacherMatchName(m.displayName) === ptkName,
    );
    if (authNameMatch) return authNameMatch;
    const anyNameMatch = candidates.find(
      (m) => normalizeTeacherMatchName(m.displayName) === ptkName,
    );
    if (anyNameMatch) return anyNameMatch;
  }

  return null;
}

export function findMatchingPtkForMember(
  member: SchoolMemberRecord,
  ptkList: ReadonlyArray<DapodikPtkItem>,
): DapodikPtkItem | null {
  const memberEmail = norm(member.email);
  const memberName = normalizeTeacherMatchName(member.displayName);

  // 1. Direct memberUid link
  const direct = ptkList.find((p) => p.memberUid === member.uid);
  if (direct) return direct;

  // 2. Email match
  if (memberEmail) {
    const emailMatch = ptkList.find((p) => norm(p.email) === memberEmail);
    if (emailMatch) return emailMatch;
  }

  // 3. Normalized name match
  if (memberName) {
    const nameMatch = ptkList.find((p) => normalizeTeacherMatchName(p.nama) === memberName);
    if (nameMatch) return nameMatch;
  }

  return null;
}

export function createPtkFromSchoolMember(
  member: SchoolMemberRecord,
  subjects: ReadonlyArray<SubjectInfo>,
): DapodikPtkItem {
  const subjectNames = member.assignedSubjectIds
    .map((id) => subjects.find((s) => s.id === id)?.shortName || subjects.find((s) => s.id === id)?.name)
    .filter((v): v is string => Boolean(v));
  const hasHomeroom = (member.homeroomRombels?.length || 0) > 0;

  return {
    id: `ptk-acc-${sanitizeDocIdSegment(member.uid).slice(0, 48)}`,
    memberUid: member.uid,
    ...(member.referenceCode ? { referenceCode: member.referenceCode } : {}),
    nama: member.displayName,
    nik: '',
    nuptk: '',
    nip: '',
    jk: 'L',
    tempat_lahir: '',
    tgl_lahir: '',
    agama: 'Islam',
    alamat: '',
    telepon: '',
    kategori: 'Guru',
    status_kepegawaian: 'Guru Honor Sekolah',
    jenis_ptk: hasHomeroom ? 'Guru Kelas' : 'Guru Mata Pelajaran',
    pangkat: '',
    golongan: '',
    tmt_tugas: '',
    unit_kerja: '',
    mapel: subjectNames.length > 0 ? subjectNames.join(', ') : hasHomeroom ? 'Guru Kelas' : '-',
    tmt_pns: '',
    sertifikasi: 'Belum',
    email: member.email || '',
    aktif: true,
    alasan_keluar: '',
    tgl_keluar: '',
    pendidikan: {
      jenjang_terakhir: 'S1',
      program_studi: '',
      perguruan_tinggi: '',
      tahun_lulus: '',
      no_ijazah: '',
    },
    kompetensi: {
      bidang_sertifikasi: '',
      tahun_sertifikasi: '',
      no_sertifikat: '',
      riwayat_pelatihan: '',
      lisensi_tambahan: '',
    },
    penugasanHistory: [],
  };
}

export interface ManagedMemberMergePlan {
  fromManagedUid: string;
  toAuthUid: string;
  mergedSubjectIds: string[];
  mergedRombels: RombelId[];
  mergedHomeroomRombels: RombelId[];
}

export interface GtkMembersReconcileResult {
  nextState: DapodikState;
  changed: boolean;
  membersToCreateOrUpdate: Array<{
    uid: string;
    displayName: string;
    email?: string;
    ptkId: string;
  }>;
  managedMerges: ManagedMemberMergePlan[];
}

/**
 * Reconciles Dapodik GTK (`state.ptk`, `state.penugasan`) with app-wide `schoolMembers`,
 * `subjects`, and `teachingAssignments`:
 * 1. Links matching PTK <-> SchoolMemberRecord (and plans upgrading managed `ptk_...` placeholders to real auth accounts when emails match).
 * 2. Backfills any registered teacher account in `schoolMembers` into `state.ptk` (so all teacher accounts appear in GTK -> Guru).
 * 3. Mirrors active assignments (Mapel, Kelas, Wali Kelas) into `state.penugasan` and `ptk.penugasanHistory` without touching manual SK entries.
 * 4. Identifies active GTK Guru profiles missing from `schoolMembers` so WorkspaceContext can upsert them for app-wide visibility.
 */
export function reconcileGtkTeachersWithMembers(params: {
  state: DapodikState;
  schoolMembers: ReadonlyArray<SchoolMemberRecord>;
  adminUids?: ReadonlyArray<string>;
  bootstrappedAdminChecker?: (email?: string) => boolean;
  subjects: ReadonlyArray<SubjectInfo>;
  school?: SchoolProfile;
  teachingAssignments?: Record<string, TeachingAssignment>;
}): GtkMembersReconcileResult {
  const {
    state,
    schoolMembers,
    adminUids = [],
    bootstrappedAdminChecker,
    subjects,
    teachingAssignments = {},
  } = params;

  const adminUidSet = new Set(adminUids);
  const teacherMembers = schoolMembers.filter((m) =>
    isNonAdminTeacherMember(m, adminUidSet, bootstrappedAdminChecker),
  );
  const memberByUid = new Map(teacherMembers.map((m) => [m.uid, m]));
  const subjectById = new Map(subjects.map((s) => [s.id, s]));

  const managedMerges: ManagedMemberMergePlan[] = [];
  const membersToCreateOrUpdate: GtkMembersReconcileResult['membersToCreateOrUpdate'] = [];
  const claimedMemberUids = new Set<string>();

  let ptkChanged = false;
  const updatedPtk: DapodikPtkItem[] = state.ptk.map((ptk) => {
    if (ptk.kategori !== 'Guru') return ptk;

    const matched = findMatchingMemberForPtk(ptk, teacherMembers, adminUidSet, bootstrappedAdminChecker);

    // Detect upgrade from managed placeholder `ptk_...` to real auth account
    if (
      matched &&
      ptk.memberUid &&
      ptk.memberUid !== matched.uid &&
      isManagedPtkMemberUid(ptk.memberUid) &&
      !isManagedPtkMemberUid(matched.uid)
    ) {
      const oldManaged = memberByUid.get(ptk.memberUid);
      if (oldManaged) {
        managedMerges.push({
          fromManagedUid: oldManaged.uid,
          toAuthUid: matched.uid,
          mergedSubjectIds: Array.from(
            new Set([...matched.assignedSubjectIds, ...oldManaged.assignedSubjectIds]),
          ),
          mergedRombels: Array.from(
            new Set([...matched.assignedRombels, ...oldManaged.assignedRombels]),
          ).sort(compareRombelIds),
          mergedHomeroomRombels: Array.from(
            new Set([...(matched.homeroomRombels || []), ...(oldManaged.homeroomRombels || [])]),
          ).sort(compareRombelIds),
        });
      }
    }

    if (matched) {
      claimedMemberUids.add(matched.uid);
      if (ptk.memberUid && isManagedPtkMemberUid(ptk.memberUid)) {
        claimedMemberUids.add(ptk.memberUid);
      }

      const subjectNames = matched.assignedSubjectIds
        .map((sid) => subjectById.get(sid)?.shortName || subjectById.get(sid)?.name)
        .filter((v): v is string => Boolean(v));
      const desiredMapel =
        subjectNames.length > 0
          ? subjectNames.join(', ')
          : ptk.mapel || ((matched.homeroomRombels?.length || 0) > 0 ? 'Guru Kelas' : '-');
      const nextEmail = ptk.email?.trim() || matched.email || '';
      const nextRefCode = matched.referenceCode || ptk.referenceCode;

      if (
        ptk.memberUid !== matched.uid ||
        ptk.referenceCode !== nextRefCode ||
        ptk.email !== nextEmail ||
        (subjectNames.length > 0 && (!ptk.mapel || ptk.mapel === '-' || ptk.mapel === 'Guru Kelas') && ptk.mapel !== desiredMapel)
      ) {
        ptkChanged = true;
        return {
          ...ptk,
          memberUid: matched.uid,
          ...(nextRefCode ? { referenceCode: nextRefCode } : {}),
          email: nextEmail,
          mapel:
            subjectNames.length > 0 && (!ptk.mapel || ptk.mapel === '-' || ptk.mapel === 'Guru Kelas')
              ? desiredMapel
              : ptk.mapel,
        };
      }
      return ptk;
    }

    // Active GTK Guru not yet in schoolMembers -> assign deterministic managed UID and request upsert
    if (ptk.aktif) {
      const targetUid =
        ptk.memberUid && isManagedPtkMemberUid(ptk.memberUid)
          ? ptk.memberUid
          : buildManagedPtkMemberUid(ptk.id);
      claimedMemberUids.add(targetUid);
      membersToCreateOrUpdate.push({
        uid: targetUid,
        displayName: ptk.nama,
        email: ptk.email?.trim() || undefined,
        ptkId: ptk.id,
      });
      if (ptk.memberUid !== targetUid) {
        ptkChanged = true;
        return {
          ...ptk,
          memberUid: targetUid,
        };
      }
    }

    return ptk;
  });

  // Backfill any schoolMember (real auth teacher) that has no PTK record yet
  const addedPtk: DapodikPtkItem[] = [];
  for (const member of teacherMembers) {
    if (claimedMemberUids.has(member.uid)) continue;
    // Skip orphaned managed placeholders that have no PTK row anymore
    if (isManagedPtkMemberUid(member.uid)) continue;
    const existing = findMatchingPtkForMember(member, updatedPtk);
    if (existing) continue;
    addedPtk.push(createPtkFromSchoolMember(member, subjects));
  }

  let nextPtk = addedPtk.length > 0 ? [...addedPtk, ...updatedPtk] : updatedPtk;
  if (addedPtk.length > 0) ptkChanged = true;

  // Build auto-synced DapodikPenugasanItem entries & auto-synced penugasanHistory
  const manualPenugasan = (state.penugasan || []).filter(
    (p) => !p.id.startsWith(AUTO_PENUGASAN_PREFIX),
  );
  const autoPenugasan: DapodikPenugasanItem[] = [];
  const todayIso = new Date().toISOString().slice(0, 10);
  const allAssignmentsList = Object.values(teachingAssignments || {});

  const nextPtkWithHistory = nextPtk.map((ptk) => {
    if (ptk.kategori !== 'Guru' || !ptk.aktif) return ptk;
    const linkedMember = ptk.memberUid ? memberByUid.get(ptk.memberUid) : undefined;
    if (!linkedMember) return ptk;

    const autoHistoryEntries: DapodikPtkAssignmentHistory[] = [];
    const homerooms = (linkedMember.homeroomRombels || []).slice().sort(compareRombelIds);
    for (const r of homerooms) {
      autoPenugasan.push({
        id: `${AUTO_PENUGASAN_PREFIX}wali-${ptk.id}-${r}`,
        ptk_id: ptk.id,
        ptk_nama: ptk.nama,
        jenis_penugasan: 'Wali Kelas',
        target_rombel_atau_mapel: `Kelas ${r}`,
        no_sk: 'Sinkron e-Rapor',
        tgl_mulai: todayIso,
        jam_per_minggu: 2,
        status: 'Aktif',
      });
      autoHistoryEntries.push({
        id: `${AUTO_HISTORY_PREFIX}wali-${r}`,
        peran: 'Wali Kelas',
        unit_atau_rombel: `Kelas ${r}`,
        no_sk: 'Sinkron e-Rapor',
        tgl_mulai: todayIso,
        status: 'Aktif',
      });
    }

    const teacherAssignments = allAssignmentsList.filter(
      (a) => a.teacherUid === linkedMember.uid && a.status === 'active',
    );
    const assignedSubIds = Array.from(
      new Set([
        ...linkedMember.assignedSubjectIds,
        ...teacherAssignments.map((a) => a.subjectId),
      ]),
    );

    for (const sid of assignedSubIds) {
      const sub = subjectById.get(sid);
      const subName = sub?.name || sid;
      const rombelsForSub = Array.from(
        new Set([
          ...teacherAssignments.filter((a) => a.subjectId === sid).map((a) => a.rombel),
          ...linkedMember.assignedRombels,
        ]),
      ).sort(compareRombelIds);
      const targetLabel =
        rombelsForSub.length > 0 ? `${subName} (${rombelsForSub.join(', ')})` : subName;
      const jpTotal =
        teacherAssignments
          .filter((a) => a.subjectId === sid)
          .reduce((acc, a) => acc + (a.jpPerWeek || sub?.jpPerWeek || 2), 0) ||
        sub?.jpPerWeek ||
        4;

      autoPenugasan.push({
        id: `${AUTO_PENUGASAN_PREFIX}mapel-${ptk.id}-${sid}`,
        ptk_id: ptk.id,
        ptk_nama: ptk.nama,
        jenis_penugasan: 'Guru Mata Pelajaran',
        target_rombel_atau_mapel: targetLabel,
        no_sk: 'Sinkron e-Rapor',
        tgl_mulai: todayIso,
        jam_per_minggu: jpTotal,
        status: 'Aktif',
      });
      autoHistoryEntries.push({
        id: `${AUTO_HISTORY_PREFIX}mapel-${sid}`,
        peran: 'Guru Mata Pelajaran',
        unit_atau_rombel: targetLabel,
        no_sk: 'Sinkron e-Rapor',
        tgl_mulai: todayIso,
        status: 'Aktif',
      });
    }

    const manualHistory = (ptk.penugasanHistory || []).filter(
      (h) => !h.id.startsWith(AUTO_HISTORY_PREFIX),
    );
    const prevAutoHistory = (ptk.penugasanHistory || []).filter((h) =>
      h.id.startsWith(AUTO_HISTORY_PREFIX),
    );
    // Preserve original tgl_mulai if same auto entry already existed so reconcile is idempotent
    const prevDateById = new Map(prevAutoHistory.map((h) => [h.id, h.tgl_mulai]));
    const stableAutoHistory = autoHistoryEntries.map((h) => ({
      ...h,
      tgl_mulai: prevDateById.get(h.id) || h.tgl_mulai,
    }));

    const nextHistory = [...stableAutoHistory, ...manualHistory];
    if (JSON.stringify(nextHistory) !== JSON.stringify(ptk.penugasanHistory || [])) {
      ptkChanged = true;
      return {
        ...ptk,
        penugasanHistory: nextHistory,
      };
    }
    return ptk;
  });

  nextPtk = nextPtkWithHistory;

  // Preserve tgl_mulai on existing auto-penugasan records so reconcile is 100% idempotent
  const prevAutoPenugasanDate = new Map(
    (state.penugasan || [])
      .filter((p) => p.id.startsWith(AUTO_PENUGASAN_PREFIX))
      .map((p) => [p.id, p.tgl_mulai]),
  );
  const stableAutoPenugasan = autoPenugasan.map((p) => ({
    ...p,
    tgl_mulai: prevAutoPenugasanDate.get(p.id) || p.tgl_mulai,
  }));

  const nextPenugasan = [...stableAutoPenugasan, ...manualPenugasan];
  const penugasanChanged =
    JSON.stringify(nextPenugasan) !== JSON.stringify(state.penugasan || []);

  if (!ptkChanged && !penugasanChanged) {
    return {
      nextState: state,
      changed: false,
      membersToCreateOrUpdate,
      managedMerges,
    };
  }

  return {
    nextState: {
      ...state,
      ...(ptkChanged ? { ptk: nextPtk } : {}),
      ...(penugasanChanged ? { penugasan: nextPenugasan } : {}),
    },
    changed: true,
    membersToCreateOrUpdate,
    managedMerges,
  };
}

/**
 * Computes updates across core e-Rapor workspace entities when a teacher's profile
 * (name, NIP, jenis_ptk) is edited in Data Pokok Sekolah -> GTK -> Guru.
 */
export function propagateTeacherProfileToWorkspace(params: {
  memberUid: string;
  oldName?: string;
  newName: string;
  nip?: string;
  jenisPtk?: string;
  school: SchoolProfile;
  subjects: SubjectInfo[];
  teachingAssignments: Record<string, TeachingAssignment>;
  schedules: Record<string, TeachingSchedule>;
  timetables: Record<string, SchoolTimetableConfig>;
}): {
  school: SchoolProfile;
  schoolChanged: boolean;
  subjects: SubjectInfo[];
  subjectsChanged: boolean;
  updatedAssignments: TeachingAssignment[];
  updatedSchedules: TeachingSchedule[];
  updatedTimetables: SchoolTimetableConfig[];
} {
  const {
    memberUid,
    oldName,
    newName,
    nip,
    jenisPtk,
    school,
    subjects,
    teachingAssignments,
    schedules,
    timetables,
  } = params;

  const cleanNewName = newName.trim();
  const cleanOldName = (oldName || '').trim();
  const cleanNip = (nip || '').trim();
  const nameChanged =
    Boolean(cleanNewName) &&
    Boolean(cleanOldName) &&
    norm(cleanOldName) !== norm(cleanNewName);
  const matchesOldName = (val?: string) =>
    Boolean(cleanOldName) && norm(val) === norm(cleanOldName);

  // 1. School (classProfiles, homeroomTeachers, headmasterName/Nip)
  let schoolChanged = false;
  let nextSchool: SchoolProfile = school;
  const nextClassProfiles = { ...(school.classProfiles || {}) };
  let profilesMutated = false;

  for (const [rombel, profile] of Object.entries(nextClassProfiles)) {
    const isMatch =
      (memberUid && profile.homeroomTeacherUid === memberUid) ||
      matchesOldName(profile.homeroomTeacher) ||
      (cleanNewName && norm(profile.homeroomTeacher) === norm(cleanNewName));
    if (!isMatch) continue;

    const nextTeacherName = cleanNewName || profile.homeroomTeacher;
    const nextNip = cleanNip || profile.homeroomTeacherNip;
    if (
      profile.homeroomTeacher !== nextTeacherName ||
      (nextNip && profile.homeroomTeacherNip !== nextNip)
    ) {
      nextClassProfiles[rombel] = {
        ...profile,
        homeroomTeacher: nextTeacherName,
        ...(nextNip ? { homeroomTeacherNip: nextNip } : {}),
      };
      profilesMutated = true;
    }
  }

  // Also check homeroomTeachers map entries that didn't yet have classProfiles
  const nextHomerooms = { ...(school.homeroomTeachers || {}) };
  for (const [rombel, waliName] of Object.entries(nextHomerooms)) {
    if (matchesOldName(waliName) && cleanNewName && waliName !== cleanNewName) {
      nextHomerooms[rombel] = cleanNewName;
      const existingProf = nextClassProfiles[rombel] || normalizeClassProfile(rombel, undefined, cleanNewName);
      nextClassProfiles[rombel] = {
        ...existingProf,
        homeroomTeacher: cleanNewName,
        ...(cleanNip ? { homeroomTeacherNip: cleanNip } : {}),
      };
      profilesMutated = true;
    }
  }

  let nextHeadmasterName = school.headmasterName;
  let nextHeadmasterNip = school.headmasterNip;
  const isHeadmaster =
    norm(jenisPtk) === 'kepala sekolah' ||
    matchesOldName(school.headmasterName) ||
    (cleanNewName && norm(school.headmasterName) === norm(cleanNewName));
  if (isHeadmaster && cleanNewName) {
    if (nextHeadmasterName !== cleanNewName) {
      nextHeadmasterName = cleanNewName;
      schoolChanged = true;
    }
    if (cleanNip && nextHeadmasterNip !== cleanNip) {
      nextHeadmasterNip = cleanNip;
      schoolChanged = true;
    }
  }

  if (profilesMutated || schoolChanged) {
    nextSchool = syncHomeroomTeachersAndClassProfiles({
      ...school,
      headmasterName: nextHeadmasterName,
      headmasterNip: nextHeadmasterNip,
      homeroomTeachers: nextHomerooms,
      classProfiles: nextClassProfiles,
    });
    schoolChanged = true;
  }

  // 2. Subjects (teacherName & gradeConfigs[g].teacherName)
  let subjectsChanged = false;
  const nextSubjects = nameChanged
    ? subjects.map((sub) => {
        let mutated = false;
        let nextSub = sub;
        if (matchesOldName(sub.teacherName)) {
          nextSub = { ...nextSub, teacherName: cleanNewName };
          mutated = true;
        }
        if (sub.gradeConfigs) {
          const nextGradeConfigs = { ...sub.gradeConfigs };
          let gcMutated = false;
          for (const [gKey, cfg] of Object.entries(sub.gradeConfigs)) {
            if (cfg && matchesOldName(cfg.teacherName)) {
              nextGradeConfigs[Number(gKey) as 1 | 2 | 3 | 4 | 5 | 6] = {
                ...cfg,
                teacherName: cleanNewName,
              };
              gcMutated = true;
            }
          }
          if (gcMutated) {
            nextSub = { ...nextSub, gradeConfigs: nextGradeConfigs };
            mutated = true;
          }
        }
        if (mutated) subjectsChanged = true;
        return nextSub;
      })
    : subjects;

  // 3. TeachingAssignments
  const updatedAssignments: TeachingAssignment[] = [];
  if (cleanNewName) {
    for (const asg of Object.values(teachingAssignments || {})) {
      if (asg.teacherUid === memberUid && asg.teacherName !== cleanNewName) {
        updatedAssignments.push({ ...asg, teacherName: cleanNewName });
      }
    }
  }

  // 4. TeachingSchedules
  const updatedSchedules: TeachingSchedule[] = [];
  if (cleanNewName) {
    for (const sch of Object.values(schedules || {})) {
      if (sch.teacherUid === memberUid && sch.teacherName !== cleanNewName) {
        updatedSchedules.push({ ...sch, teacherName: cleanNewName });
      }
    }
  }

  // 5. Timetables (teacherLoads & cells)
  const updatedTimetables: SchoolTimetableConfig[] = [];
  if (cleanNewName) {
    for (const tt of Object.values(timetables || {})) {
      let ttMutated = false;
      const nextLoads = (tt.teacherLoads || []).map((row) => {
        if (row.teacherUid === memberUid && row.teacherName !== cleanNewName) {
          ttMutated = true;
          return { ...row, teacherName: cleanNewName };
        }
        return row;
      });
      const nextCells: SchoolTimetableConfig['cells'] = {};
      for (const [k, cell] of Object.entries(tt.cells || {})) {
        if (cell.teacherUid === memberUid && cell.teacherName !== cleanNewName) {
          ttMutated = true;
          nextCells[k] = { ...cell, teacherName: cleanNewName };
        } else {
          nextCells[k] = cell;
        }
      }
      if (ttMutated) {
        updatedTimetables.push({
          ...tt,
          teacherLoads: nextLoads,
          cells: nextCells,
        });
      }
    }
  }

  return {
    school: nextSchool,
    schoolChanged,
    subjects: nextSubjects,
    subjectsChanged,
    updatedAssignments,
    updatedSchedules,
    updatedTimetables,
  };
}

/**
 * Computes conflict-safe TeachingAssignment upserts & deactivations for the active period
 * when Admin saves a teacher's assignedSubjectIds & assignedRombels in GTK -> Guru.
 * This keeps `MySubjectsPage`, `TeachingAssignmentManagerPanel`, and `SchedulingPage`
 * automatically synchronized with GTK -> Guru assignments.
 */
export function computeTeachingAssignmentSyncOps(params: {
  teacherUid: string;
  teacherName: string;
  assignedSubjectIds: ReadonlyArray<string>;
  assignedRombels: ReadonlyArray<RombelId>;
  subjects: ReadonlyArray<SubjectInfo>;
  schoolRombels: ReadonlyArray<RombelId>;
  existingAssignments: Record<string, TeachingAssignment>;
  academicYear: string;
  semester: Semester;
  todayIso?: string;
}): {
  toUpsert: Array<
    Omit<TeachingAssignment, 'assignedByUid' | 'assignedByName'>
  >;
  toDeactivate: TeachingAssignment[];
} {
  const {
    teacherUid,
    teacherName,
    assignedSubjectIds,
    assignedRombels,
    subjects,
    schoolRombels,
    existingAssignments,
    academicYear,
    semester,
    todayIso = new Date().toISOString().slice(0, 10),
  } = params;

  const subjectById = new Map(subjects.map((s) => [s.id, s]));
  const existingList = Object.values(existingAssignments || {});
  const desiredPairs = new Map<string, { subjectId: string; rombel: RombelId; subject: SubjectInfo }>();

  for (const subjectId of assignedSubjectIds) {
    const sub = subjectById.get(subjectId);
    if (!sub) continue;
    const subRombels = getEffectiveRombelsForSubject(sub, [...schoolRombels]);
    const effectiveRombels =
      assignedRombels.length > 0
        ? assignedRombels.filter((r) => subRombels.length === 0 || subRombels.includes(r))
        : subRombels;

    for (const rombel of effectiveRombels) {
      desiredPairs.set(`${subjectId}::${rombel}`, { subjectId, rombel, subject: sub });
    }
  }

  const toUpsert: Array<Omit<TeachingAssignment, 'assignedByUid' | 'assignedByName'>> = [];
  const toDeactivate: TeachingAssignment[] = [];

  // 1. Deactivate current-period active assignments of this teacher that are no longer desired
  for (const existing of existingList) {
    if (
      existing.teacherUid !== teacherUid ||
      existing.status !== 'active' ||
      existing.academicYear.trim() !== academicYear.trim() ||
      existing.semester !== semester
    ) {
      continue;
    }
    const pairKey = `${existing.subjectId}::${existing.rombel}`;
    if (!desiredPairs.has(pairKey)) {
      toDeactivate.push(existing);
    }
  }

  // Build simulated list after deactivations for conflict checks
  const deactivatedIds = new Set(toDeactivate.map((a) => a.id));
  const simulatedExisting = existingList.map((a) =>
    deactivatedIds.has(a.id) ? { ...a, status: 'inactive' as const } : a,
  );

  // 2. Create or reactivate desired assignments (conflict-safe: never overwrites another teacher)
  for (const { subjectId, rombel, subject } of desiredPairs.values()) {
    const deterministicId = buildTeachingAssignmentId({
      academicYear,
      semester,
      rombel,
      subjectId,
      teacherUid,
    });

    const existingSame = existingList.find(
      (a) =>
        a.id === deterministicId ||
        (a.teacherUid === teacherUid &&
          a.subjectId === subjectId &&
          a.rombel === rombel &&
          a.academicYear.trim() === academicYear.trim() &&
          a.semester === semester),
    );

    if (existingSame && existingSame.status === 'active') {
      // Already active; update name only if stale
      if (existingSame.teacherName !== teacherName) {
        toUpsert.push({
          ...existingSame,
          teacherName,
        });
      }
      continue;
    }

    const candidateId = existingSame?.id || deterministicId;
    const conflict = validateTeachingAssignmentConflict(simulatedExisting, {
      id: candidateId,
      teacherUid,
      subjectId,
      rombel,
      academicYear,
      semester,
      status: 'active',
      allowCoTeaching: existingSame?.allowCoTeaching || false,
    });
    if (conflict.blocking) {
      continue;
    }

    toUpsert.push({
      id: candidateId,
      ...(existingSame?.referenceCode ? { referenceCode: existingSame.referenceCode } : {}),
      teacherUid,
      teacherName,
      subjectId,
      rombel,
      curriculum: existingSame?.curriculum || subject.curriculum || 'Kurikulum Merdeka',
      academicYear,
      semester,
      jpPerWeek: existingSame?.jpPerWeek || subject.jpPerWeek || 4,
      status: 'active',
      startDate: existingSame?.startDate || todayIso,
      allowCoTeaching: existingSame?.allowCoTeaching || false,
      notes: existingSame?.notes || 'Disinkronkan dari Data Pokok GTK -> Guru',
    });
  }

  return { toUpsert, toDeactivate };
}
