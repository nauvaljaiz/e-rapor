import type {
  RombelId,
  SchoolProfile,
  Student,
  SubjectInfo,
  TeachingSchedule,
} from '../types/rapor';
import type {
  DapodikEkskulItem,
  DapodikEkskulMasterItem,
  DapodikJadwalItem,
  DapodikPdExtended,
  DapodikPdKeluarItem,
  DapodikPembelajaranItem,
  DapodikPtkItem,
  DapodikRombelItem,
  DapodikRuangItem,
  DapodikState,
} from '../types/dapodik';
import type { PromotionPreviewItem } from './dapodikValidation';
import {
  compareRombelIds,
  getEffectiveRombelsForSubject,
  getSchoolRombelsFromStudents,
  isValidRombelId,
  normalizeClassProfile,
} from './grading';

const DAY_NUMBER_TO_HARI: Record<number, DapodikJadwalItem['hari'] | undefined> = {
  1: 'Senin',
  2: 'Selasa',
  3: 'Rabu',
  4: 'Kamis',
  5: 'Jumat',
};

function norm(val: string | undefined | null): string {
  return String(val || '').trim().toLowerCase();
}

export function getLiveRombelStudentCountMap(students: Student[]): Map<string, number> {
  const counts = new Map<string, number>();
  for (const s of students) {
    const key = (s.rombel || '').trim();
    if (!key) continue;
    counts.set(key, (counts.get(key) || 0) + 1);
  }
  return counts;
}

export function computeEffectiveRombelMemberCount(
  rombel: DapodikRombelItem,
  students: Student[],
  counts?: Map<string, number>,
): number {
  if (rombel.jenis !== 'Reguler' || (rombel.status_rombel && rombel.status_rombel !== 'Aktif')) {
    return rombel.jumlah_anggota;
  }
  const map = counts || getLiveRombelStudentCountMap(students);
  if (map.has(rombel.nama)) {
    return map.get(rombel.nama) || 0;
  }
  return rombel.jumlah_anggota;
}

export function getAllSchoolRombelIds(
  students: Student[],
  school?: SchoolProfile,
): RombelId[] {
  const keys = new Set<RombelId>(getSchoolRombelsFromStudents(students));
  if (school?.classProfiles) {
    for (const k of Object.keys(school.classProfiles)) {
      if (isValidRombelId(k)) keys.add(k);
    }
  }
  if (school?.homeroomTeachers) {
    for (const [k, v] of Object.entries(school.homeroomTeachers)) {
      if (isValidRombelId(k) && typeof v === 'string' && v.trim().length > 0) {
        keys.add(k);
      }
    }
  }
  return Array.from(keys).sort(compareRombelIds);
}

export function computeUnifiedRegulerRombels(params: {
  rombel: DapodikRombelItem[];
  students: Student[];
  school: SchoolProfile;
  kurikulum: string;
}): DapodikRombelItem[] {
  const { rombel, students, school, kurikulum } = params;
  const counts = getLiveRombelStudentCountMap(students);
  const allSchoolRombels = getAllSchoolRombelIds(students, school);
  const allSchoolRombelSet = new Set(allSchoolRombels);
  const manual = rombel.filter((r) => r.jenis === 'Reguler');

  const merged: DapodikRombelItem[] = manual.map((r) => {
    const isActive = !r.status_rombel || r.status_rombel === 'Aktif';
    if (!isActive) return r;
    const classProf = school.classProfiles?.[r.nama];
    const liveCount =
      counts.has(r.nama) || allSchoolRombelSet.has(r.nama)
        ? counts.get(r.nama) || 0
        : r.jumlah_anggota;
    const liveWali =
      school.homeroomTeachers?.[r.nama]?.trim() ||
      classProf?.homeroomTeacher?.trim() ||
      '';
    const nextWali = liveWali || r.wali_kelas;
    const liveRoom = classProf?.room?.trim() || '';
    const nextRoom = liveRoom || r.ruang;
    const liveCap =
      typeof classProf?.capacity === 'number' && classProf.capacity > 0
        ? classProf.capacity
        : undefined;
    const nextCap = liveCap ?? r.kapasitas;

    if (
      liveCount === r.jumlah_anggota &&
      nextWali === r.wali_kelas &&
      nextRoom === r.ruang &&
      nextCap === r.kapasitas
    ) {
      return r;
    }
    return {
      ...r,
      jumlah_anggota: liveCount,
      wali_kelas: nextWali,
      ruang: nextRoom,
      kapasitas: nextCap,
    };
  });

  for (const rId of allSchoolRombels) {
    if (!merged.some((m) => m.nama === rId)) {
      const classProf = school.classProfiles?.[rId];
      merged.push({
        id: `auto-erapor-${rId}`,
        nama: rId,
        jenis: 'Reguler',
        tingkat: rId.charAt(0),
        kurikulum,
        tahun_ajaran: school.academicYear,
        semester: school.semester,
        wali_kelas:
          school.homeroomTeachers?.[rId]?.trim() ||
          classProf?.homeroomTeacher?.trim() ||
          '-',
        ruang: classProf?.room?.trim() || `Ruang Kelas ${rId}`,
        jumlah_anggota: counts.get(rId) || 0,
        kapasitas: classProf?.capacity || 28,
        status_rombel: 'Aktif',
      });
    }
  }
  return merged;
}

export function computeUnifiedEkskulRombels(params: {
  rombel: DapodikRombelItem[];
  ekskulMaster: DapodikEkskulMasterItem[];
  students: Student[];
  school: SchoolProfile;
  kurikulum: string;
}): DapodikRombelItem[] {
  const { rombel, ekskulMaster, students, school, kurikulum } = params;
  const masterByName = new Map(ekskulMaster.map((e) => [norm(e.nama), e]));
  const manual = rombel.filter((r) => r.jenis === 'Ekskul');

  const merged: DapodikRombelItem[] = manual.map((r) => {
    const matched = masterByName.get(norm(r.nama));
    if (!matched) return r;
    const liveCount = countActiveEkskulMembers(matched, students);
    const nextWali = matched.pembina_nama?.trim() || r.wali_kelas;
    const nextRoom = matched.ruang?.trim() || r.ruang;
    const nextStatus: 'Aktif' | 'Ditutup' | 'Arsip' =
      r.status_rombel === 'Arsip'
        ? 'Arsip'
        : matched.status === 'Non-Aktif'
          ? 'Ditutup'
          : 'Aktif';
    if (
      liveCount === r.jumlah_anggota &&
      nextWali === r.wali_kelas &&
      nextRoom === r.ruang &&
      nextStatus === (r.status_rombel || 'Aktif')
    ) {
      return r;
    }
    return {
      ...r,
      jumlah_anggota: liveCount,
      wali_kelas: nextWali,
      ruang: nextRoom,
      status_rombel: nextStatus,
    };
  });

  const existingNames = new Set(merged.map((m) => norm(m.nama)));
  for (const eks of ekskulMaster) {
    if (existingNames.has(norm(eks.nama))) continue;
    merged.push({
      id: `auto-ekskul-${eks.id}`,
      nama: eks.nama,
      jenis: 'Ekskul',
      tingkat: 'Semua',
      kurikulum,
      tahun_ajaran: school.academicYear,
      semester: school.semester,
      wali_kelas: eks.pembina_nama || '-',
      ruang: eks.ruang || '-',
      jumlah_anggota: countActiveEkskulMembers(eks, students),
      kapasitas: 40,
      status_rombel: eks.status === 'Aktif' ? 'Aktif' : 'Ditutup',
    });
    existingNames.add(norm(eks.nama));
  }
  return merged;
}

export function computeRombelSchoolSyncPatch(params: {
  school: SchoolProfile;
  rombel: Partial<DapodikRombelItem>;
  previousName?: string;
}): Partial<SchoolProfile> | null {
  const { school, rombel, previousName } = params;
  const nama = (rombel.nama || '').trim().toUpperCase();
  const isActive = !rombel.status_rombel || rombel.status_rombel === 'Aktif';
  if (rombel.jenis !== 'Reguler' || !isActive || !nama || !isValidRombelId(nama)) {
    return null;
  }

  const nextHomeroomTeachers = { ...(school.homeroomTeachers || {}) };
  const nextClassProfiles = { ...(school.classProfiles || {}) };

  const prevKey = previousName?.trim().toUpperCase();
  const prevProfile =
    (prevKey && nextClassProfiles[prevKey]) || nextClassProfiles[nama];

  if (prevKey && prevKey !== nama && isValidRombelId(prevKey)) {
    delete nextHomeroomTeachers[prevKey];
    delete nextClassProfiles[prevKey];
  }

  const rawWali = (rombel.wali_kelas ?? '').trim();
  const cleanWali = rawWali === '-' ? '' : rawWali;
  const rawRoom = (rombel.ruang ?? '').trim();
  const cleanRoom = rawRoom === '-' ? '' : rawRoom;
  const cleanCap =
    typeof rombel.kapasitas === 'number' && rombel.kapasitas > 0
      ? Math.max(1, Math.min(100, Math.round(rombel.kapasitas)))
      : prevProfile?.capacity;

  const updatedProfile = normalizeClassProfile(nama, {
    ...(prevProfile || {}),
    rombel: nama,
    homeroomTeacher:
      rombel.wali_kelas !== undefined
        ? cleanWali
        : prevProfile?.homeroomTeacher || nextHomeroomTeachers[nama] || '',
    room: rombel.ruang !== undefined ? cleanRoom : prevProfile?.room || '',
    capacity: cleanCap,
  });

  if (updatedProfile.homeroomTeacher) {
    nextHomeroomTeachers[nama] = updatedProfile.homeroomTeacher;
  } else {
    delete nextHomeroomTeachers[nama];
  }
  nextClassProfiles[nama] = updatedProfile;

  const curProf = school.classProfiles?.[nama];
  const curWali = (school.homeroomTeachers?.[nama] || '').trim();
  const changed =
    Boolean(prevKey && prevKey !== nama) ||
    curWali !== (nextHomeroomTeachers[nama] || '') ||
    !curProf ||
    (curProf.homeroomTeacher || '') !== (updatedProfile.homeroomTeacher || '') ||
    (curProf.room || '') !== (updatedProfile.room || '') ||
    curProf.capacity !== updatedProfile.capacity;

  if (!changed) return null;
  return {
    homeroomTeachers: nextHomeroomTeachers,
    classProfiles: nextClassProfiles,
  };
}

export function countActiveEkskulMembers(
  ekskul: DapodikEkskulMasterItem,
  students: Student[],
): number {
  if (!Array.isArray(ekskul.anggota_ids) || ekskul.anggota_ids.length === 0) return 0;
  const validIds = new Set(students.map((s) => s.id));
  return ekskul.anggota_ids.filter((id) => validIds.has(id)).length;
}

export function projectEkskulMasterToSekolah(
  ekskulMaster: DapodikEkskulMasterItem[],
  students: Student[],
): DapodikEkskulItem[] {
  const validStudentIds = new Set(students.map((s) => s.id));
  return ekskulMaster
    .filter((it) => it.status === 'Aktif')
    .map((it) => ({
      id: it.id,
      nama: it.nama,
      pembina: it.pembina_nama || '-',
      jadwal: it.jadwal || '-',
      peserta: it.anggota_ids.filter((id) => validStudentIds.has(id)).length,
    }));
}

export function normalizePdExtendedSync(ext: DapodikPdExtended): DapodikPdExtended {
  let changed = false;
  const next: DapodikPdExtended = { ...ext };

  if (ext.ayah) {
    if (ext.ayah.nama !== ext.nama_ayah) {
      next.nama_ayah = ext.ayah.nama;
      changed = true;
    }
    if (ext.ayah.status_hidup && ext.ayah.status_hidup !== ext.status_hidup_ayah) {
      next.status_hidup_ayah = ext.ayah.status_hidup;
      changed = true;
    }
  }
  if (ext.ibu) {
    if (ext.ibu.nama !== ext.nama_ibu) {
      next.nama_ibu = ext.ibu.nama;
      changed = true;
    }
    if (ext.ibu.status_hidup && ext.ibu.status_hidup !== ext.status_hidup_ibu) {
      next.status_hidup_ibu = ext.ibu.status_hidup;
      changed = true;
    }
  }

  if (Array.isArray(ext.periodikHistory) && ext.periodikHistory.length > 0) {
    const latest = [...ext.periodikHistory].sort(
      (a, b) =>
        b.tahun_ajaran.localeCompare(a.tahun_ajaran) ||
        b.semester.localeCompare(a.semester) ||
        b.updated_at.localeCompare(a.updated_at),
    )[0];
    if (latest) {
      if (latest.jarak_rumah_km > 0 && next.jarak_rumah_km !== latest.jarak_rumah_km) {
        next.jarak_rumah_km = latest.jarak_rumah_km;
        changed = true;
      }
      if (
        latest.waktu_tempuh_menit > 0 &&
        next.waktu_tempuh_menit !== latest.waktu_tempuh_menit
      ) {
        next.waktu_tempuh_menit = latest.waktu_tempuh_menit;
        changed = true;
      }
      if (latest.jumlah_saudara > 0 && next.jumlah_saudara !== latest.jumlah_saudara) {
        next.jumlah_saudara = latest.jumlah_saudara;
        changed = true;
      }
    }
  }

  return changed ? next : ext;
}

export interface ReconcileResult {
  nextState: DapodikState;
  changed: boolean;
  changes: string[];
}

export function reconcileDapodikWithCore(params: {
  state: DapodikState;
  school: SchoolProfile;
  students: Student[];
  subjects: SubjectInfo[];
}): ReconcileResult {
  const { state, school, students, subjects } = params;
  const changes: string[] = [];
  let nextState = state;

  const ensureCopy = () => {
    if (nextState === state) {
      nextState = { ...state };
    }
  };

  // 1. Live student counts, homeroom, room, capacity & ekskulMaster sync on active rombels
  const countMap = getLiveRombelStudentCountMap(students);
  const allSchoolRombelSet = new Set(getAllSchoolRombelIds(students, school));
  const ekskulByName = new Map(state.ekskulMaster.map((e) => [norm(e.nama), e]));
  let rombelChanged = false;
  const nextRombel = state.rombel.map((r) => {
    const isActive = !r.status_rombel || r.status_rombel === 'Aktif';
    if (!isActive) return r;

    if (r.jenis === 'Reguler') {
      const classProf = school.classProfiles?.[r.nama];
      const liveCount =
        countMap.has(r.nama) || allSchoolRombelSet.has(r.nama)
          ? countMap.get(r.nama) || 0
          : r.jumlah_anggota;
      const liveWali =
        school.homeroomTeachers?.[r.nama]?.trim() ||
        classProf?.homeroomTeacher?.trim() ||
        '';
      const nextWali = liveWali || r.wali_kelas;
      const liveRoom = classProf?.room?.trim() || '';
      const nextRoom = liveRoom || r.ruang;
      const liveCap =
        typeof classProf?.capacity === 'number' && classProf.capacity > 0
          ? classProf.capacity
          : undefined;
      const nextCap = liveCap ?? r.kapasitas;
      if (
        liveCount !== r.jumlah_anggota ||
        nextWali !== r.wali_kelas ||
        nextRoom !== r.ruang ||
        nextCap !== r.kapasitas
      ) {
        rombelChanged = true;
        return {
          ...r,
          jumlah_anggota: liveCount,
          wali_kelas: nextWali,
          ruang: nextRoom,
          kapasitas: nextCap,
        };
      }
    } else if (r.jenis === 'Ekskul') {
      const matched = ekskulByName.get(norm(r.nama));
      if (matched) {
        const liveCount = countActiveEkskulMembers(matched, students);
        const nextWali = matched.pembina_nama?.trim() || r.wali_kelas;
        const nextRoom = matched.ruang?.trim() || r.ruang;
        const nextStatus: 'Aktif' | 'Ditutup' | 'Arsip' =
          r.status_rombel === 'Arsip'
            ? 'Arsip'
            : matched.status === 'Non-Aktif'
              ? 'Ditutup'
              : 'Aktif';
        if (
          liveCount !== r.jumlah_anggota ||
          nextWali !== r.wali_kelas ||
          nextRoom !== r.ruang ||
          nextStatus !== (r.status_rombel || 'Aktif')
        ) {
          rombelChanged = true;
          return {
            ...r,
            jumlah_anggota: liveCount,
            wali_kelas: nextWali,
            ruang: nextRoom,
            status_rombel: nextStatus,
          };
        }
      }
    }
    return r;
  });
  if (rombelChanged) {
    ensureCopy();
    nextState.rombel = nextRombel;
    changes.push('Sinkronisasi anggota, wali kelas, ruang & kapasitas rombel');
  }

  // 2. Sync PTK display names across penugasan, pembelajaran, ekskulMaster
  const ptkById = new Map(state.ptk.map((p) => [p.id, p]));
  let penugasanChanged = false;
  const nextPenugasan = state.penugasan.map((p) => {
    const linked = p.ptk_id ? ptkById.get(p.ptk_id) : undefined;
    if (linked && linked.nama !== p.ptk_nama) {
      penugasanChanged = true;
      return { ...p, ptk_nama: linked.nama };
    }
    return p;
  });
  if (penugasanChanged) {
    ensureCopy();
    nextState.penugasan = nextPenugasan;
    changes.push('Sinkronisasi nama GTK pada penugasan');
  }

  // 3. Sync Subject names/codes & PTK names into pembelajaran
  const subjectsById = new Map(subjects.map((s) => [s.id, s]));
  let pembelajaranChanged = false;
  const nextPembelajaran = state.pembelajaran.map((p) => {
    let updated = p;
    const sub = p.subject_id ? subjectsById.get(p.subject_id) : undefined;
    if (sub) {
      const nextCode = sub.code || sub.id.toUpperCase().slice(0, 6);
      if (sub.name !== updated.nama_mapel || nextCode !== updated.kode_mapel) {
        updated = { ...updated, nama_mapel: sub.name, kode_mapel: nextCode };
      }
    }
    const linkedPtk = updated.ptk_id ? ptkById.get(updated.ptk_id) : undefined;
    if (linkedPtk && linkedPtk.nama !== updated.guru_nama) {
      updated = { ...updated, guru_nama: linkedPtk.nama };
    }
    if (updated !== p) pembelajaranChanged = true;
    return updated;
  });
  if (pembelajaranChanged) {
    ensureCopy();
    nextState.pembelajaran = nextPembelajaran;
    changes.push('Sinkronisasi mata pelajaran & guru pada pembelajaran');
  }

  // 4. Sync Sarpras parent names (bangunan -> ruang, ruang -> sarana)
  const bangunanById = new Map(state.bangunan.map((b) => [b.id, b]));
  let ruangChanged = false;
  const nextRuang = state.ruang.map((r) => {
    const parent = r.bangunan_id ? bangunanById.get(r.bangunan_id) : undefined;
    if (parent && parent.nama !== r.bangunan) {
      ruangChanged = true;
      return { ...r, bangunan: parent.nama };
    }
    return r;
  });
  if (ruangChanged) {
    ensureCopy();
    nextState.ruang = nextRuang;
    changes.push('Sinkronisasi nama bangunan induk pada ruang');
  }

  const ruangById = new Map((ruangChanged ? nextRuang : state.ruang).map((r) => [r.id, r]));
  let saranaChanged = false;
  const nextSarana = state.sarana.map((s) => {
    const parent = s.ruang_id ? ruangById.get(s.ruang_id) : undefined;
    if (parent && parent.nama !== s.ruang) {
      saranaChanged = true;
      return { ...s, ruang: parent.nama };
    }
    return s;
  });
  if (saranaChanged) {
    ensureCopy();
    nextState.sarana = nextSarana;
    changes.push('Sinkronisasi nama ruang penyimpanan pada sarana');
  }

  // 5. Sync ekskulMaster <-> sekolah.ekskul (non-destructive migration of legacy sekolah.ekskul)
  let ekskulMaster = state.ekskulMaster;
  let ekskulMasterChanged = false;

  if (Array.isArray(state.sekolah.ekskul) && state.sekolah.ekskul.length > 0) {
    const existingNames = new Set(ekskulMaster.map((it) => norm(it.nama)));
    const existingIds = new Set(ekskulMaster.map((it) => it.id));
    const migrated: DapodikEkskulMasterItem[] = [];
    for (const legacy of state.sekolah.ekskul) {
      if (existingIds.has(legacy.id) || existingNames.has(norm(legacy.nama))) continue;
      migrated.push({
        id: legacy.id,
        nama: legacy.nama,
        kategori: 'Pilihan',
        pembina_nama: legacy.pembina || '-',
        jadwal: legacy.jadwal || '-',
        ruang: '',
        anggota_ids: [],
        prestasi: [],
        status: 'Aktif',
      });
    }
    if (migrated.length > 0) {
      ekskulMaster = [...ekskulMaster, ...migrated];
      ekskulMasterChanged = true;
    }
  }

  const syncedEkskulMaster = ekskulMaster.map((it) => {
    const linkedPtk = it.pembina_ptk_id ? ptkById.get(it.pembina_ptk_id) : undefined;
    if (linkedPtk && linkedPtk.nama !== it.pembina_nama) {
      ekskulMasterChanged = true;
      return { ...it, pembina_nama: linkedPtk.nama };
    }
    return it;
  });

  if (ekskulMasterChanged) {
    ensureCopy();
    nextState.ekskulMaster = syncedEkskulMaster;
    changes.push('Sinkronisasi master ekstrakurikuler');
  }

  const projectedEkskul = projectEkskulMasterToSekolah(syncedEkskulMaster, students);
  if (JSON.stringify(projectedEkskul) !== JSON.stringify(state.sekolah.ekskul || [])) {
    ensureCopy();
    nextState.sekolah = {
      ...nextState.sekolah,
      ekskul: projectedEkskul,
    };
    changes.push('Sinkronisasi ringkasan ekstrakurikuler pada Profil Sekolah');
  }

  // 6. Sync pdExtended flat <-> nested parent & latest periodik fields
  let pdExtChanged = false;
  const nextPdExtended: Record<string, DapodikPdExtended> = {};
  for (const [sid, ext] of Object.entries(state.pdExtended || {})) {
    const synced = normalizePdExtendedSync(ext);
    nextPdExtended[sid] = synced;
    if (synced !== ext) pdExtChanged = true;
  }
  if (pdExtChanged) {
    ensureCopy();
    nextState.pdExtended = nextPdExtended;
    changes.push('Sinkronisasi field profil orang tua & data periodik peserta didik');
  }

  return {
    nextState,
    changed: nextState !== state,
    changes,
  };
}

export function cascadeRenamePtk(
  state: DapodikState,
  ptkId: string,
  oldName: string,
  newName: string,
): DapodikState {
  const cleanNew = newName.trim();
  const cleanOld = oldName.trim();
  if (!cleanNew || norm(cleanOld) === norm(cleanNew)) return state;
  const matchesOld = (val: string | undefined) => norm(val) === norm(cleanOld);

  return {
    ...state,
    penugasan: state.penugasan.map((p) =>
      p.ptk_id === ptkId || matchesOld(p.ptk_nama) ? { ...p, ptk_nama: cleanNew } : p,
    ),
    pembelajaran: state.pembelajaran.map((p) =>
      p.ptk_id === ptkId || matchesOld(p.guru_nama) ? { ...p, guru_nama: cleanNew } : p,
    ),
    rombel: state.rombel.map((r) =>
      matchesOld(r.wali_kelas) ? { ...r, wali_kelas: cleanNew } : r,
    ),
    jadwal: state.jadwal.map((j) =>
      matchesOld(j.guru) ? { ...j, guru: cleanNew } : j,
    ),
    ekskulMaster: state.ekskulMaster.map((e) =>
      e.pembina_ptk_id === ptkId || matchesOld(e.pembina_nama)
        ? { ...e, pembina_nama: cleanNew }
        : e,
    ),
    sekolah: {
      ...state.sekolah,
      operator: matchesOld(state.sekolah.operator) ? cleanNew : state.sekolah.operator,
      ekskul: (state.sekolah.ekskul || []).map((e) =>
        matchesOld(e.pembina) ? { ...e, pembina: cleanNew } : e,
      ),
    },
  };
}

export function cascadeRenameBangunan(
  state: DapodikState,
  bangunanId: string,
  oldName: string,
  newName: string,
): DapodikState {
  const cleanNew = newName.trim();
  const cleanOld = oldName.trim();
  if (!cleanNew || norm(cleanOld) === norm(cleanNew)) return state;
  return {
    ...state,
    ruang: state.ruang.map((r) =>
      r.bangunan_id === bangunanId || norm(r.bangunan) === norm(cleanOld)
        ? { ...r, bangunan: cleanNew }
        : r,
    ),
  };
}

export function cascadeRenameRuang(
  state: DapodikState,
  ruangId: string,
  oldName: string,
  newName: string,
): DapodikState {
  const cleanNew = newName.trim();
  const cleanOld = oldName.trim();
  if (!cleanNew || norm(cleanOld) === norm(cleanNew)) return state;
  const matchesOld = (val: string | undefined) => norm(val) === norm(cleanOld);
  return {
    ...state,
    sarana: state.sarana.map((s) =>
      s.ruang_id === ruangId || matchesOld(s.ruang) ? { ...s, ruang: cleanNew } : s,
    ),
    rombel: state.rombel.map((r) => (matchesOld(r.ruang) ? { ...r, ruang: cleanNew } : r)),
    pembelajaran: state.pembelajaran.map((p) =>
      matchesOld(p.ruang) ? { ...p, ruang: cleanNew } : p,
    ),
    jadwal: state.jadwal.map((j) => (matchesOld(j.ruang) ? { ...j, ruang: cleanNew } : j)),
    ekskulMaster: state.ekskulMaster.map((e) =>
      matchesOld(e.ruang) ? { ...e, ruang: cleanNew } : e,
    ),
  };
}

export function cascadeRenameKurikulum(
  state: DapodikState,
  oldName: string,
  newName: string,
): DapodikState {
  const cleanNew = newName.trim();
  const cleanOld = oldName.trim();
  if (!cleanNew || norm(cleanOld) === norm(cleanNew)) return state;
  const matchesOld = (val: string | undefined) => norm(val) === norm(cleanOld);
  return {
    ...state,
    sekolah: {
      ...state.sekolah,
      kurikulum: matchesOld(state.sekolah.kurikulum) ? cleanNew : state.sekolah.kurikulum,
    },
    rombel: state.rombel.map((r) =>
      matchesOld(r.kurikulum) ? { ...r, kurikulum: cleanNew } : r,
    ),
    pembelajaran: state.pembelajaran.map((p) =>
      matchesOld(p.kurikulum) ? { ...p, kurikulum: cleanNew } : p,
    ),
  };
}

export function cascadeRenameRombel(
  state: DapodikState,
  oldName: string,
  newName: string,
): DapodikState {
  const cleanNew = newName.trim();
  const cleanOld = oldName.trim();
  if (!cleanNew || norm(cleanOld) === norm(cleanNew)) return state;
  const matchesOld = (val: string | undefined) => norm(val) === norm(cleanOld);
  return {
    ...state,
    pembelajaran: state.pembelajaran.map((p) =>
      matchesOld(p.rombel) ? { ...p, rombel: cleanNew } : p,
    ),
    jadwal: state.jadwal.map((j) =>
      matchesOld(j.rombel) ? { ...j, rombel: cleanNew } : j,
    ),
    nilai: state.nilai.map((n) =>
      matchesOld(n.rombel) ? { ...n, rombel: cleanNew } : n,
    ),
  };
}

export function buildContinueSemesterRombels(params: {
  rombel: DapodikRombelItem[];
  jenis: DapodikRombelItem['jenis'];
  school: SchoolProfile;
}): {
  nextRombel: DapodikRombelItem[];
  addedCount: number;
  targetTa: string;
  targetSemester: '1' | '2';
} {
  const { rombel, jenis, school } = params;
  const currentTa = school.academicYear || '2026/2027';
  const currentSem: '1' | '2' = school.semester === '2' ? '2' : '1';
  let targetTa = currentTa;
  let targetSemester: '1' | '2' = '2';

  if (currentSem === '2') {
    targetSemester = '1';
    const match = currentTa.match(/^(\d{4})\/(\d{4})$/);
    if (match) {
      targetTa = `${Number(match[1]) + 1}/${Number(match[2]) + 1}`;
    }
  }

  const existingTargetKeys = new Set(
    rombel
      .filter((r) => r.jenis === jenis)
      .map((r) => `${norm(r.nama)}|${r.tahun_ajaran || ''}|${r.semester || ''}`),
  );

  const clones: DapodikRombelItem[] = [];
  const stamp = Date.now();
  const nextList = rombel.map((r, idx) => {
    if (r.jenis !== jenis || (r.status_rombel && r.status_rombel !== 'Aktif')) return r;
    const key = `${norm(r.nama)}|${targetTa}|${targetSemester}`;
    if (!existingTargetKeys.has(key)) {
      clones.push({
        ...r,
        id: `rmb-lan-${stamp}-${idx}`,
        tahun_ajaran: targetTa,
        semester: targetSemester,
        status_rombel: 'Aktif',
      });
      existingTargetKeys.add(key);
    }
    return r;
  });

  if (clones.length === 0) {
    return { nextRombel: rombel, addedCount: 0, targetTa, targetSemester };
  }

  const archived = nextList.map((r) =>
    r.jenis === jenis &&
    (!r.status_rombel || r.status_rombel === 'Aktif') &&
    (r.tahun_ajaran !== targetTa || r.semester !== targetSemester)
      ? { ...r, status_rombel: 'Arsip' as const }
      : r,
  );

  return {
    nextRombel: [...clones, ...archived],
    addedCount: clones.length,
    targetTa,
    targetSemester,
  };
}

export function getDeleteDependentSummary(
  state: DapodikState,
  key: string,
  id: string,
  label: string,
): string | null {
  if (key === 'tanah') {
    const count = state.bangunan.filter((b) => b.tanah_id === id).length;
    return count > 0 ? `${count} bangunan yang terhubung ke tanah ini akan berstatus belum tertaut.` : null;
  }
  if (key === 'bangunan') {
    const count = state.ruang.filter(
      (r) => r.bangunan_id === id || (!r.bangunan_id && norm(r.bangunan) === norm(label)),
    ).length;
    return count > 0 ? `${count} ruang yang terhubung ke bangunan ini akan berstatus belum tertaut.` : null;
  }
  if (key === 'ruang') {
    const count = state.sarana.filter(
      (s) => s.ruang_id === id || (!s.ruang_id && norm(s.ruang) === norm(label)),
    ).length;
    return count > 0 ? `${count} sarana/alat/buku di ruang ini akan berstatus belum tertaut.` : null;
  }
  if (key === 'ptk') {
    const pen = state.penugasan.filter((p) => p.ptk_id === id).length;
    const pmb = state.pembelajaran.filter((p) => p.ptk_id === id || norm(p.guru_nama) === norm(label)).length;
    const eks = state.ekskulMaster.filter((e) => e.pembina_ptk_id === id).length;
    const parts: string[] = [];
    if (pen > 0) parts.push(`${pen} penugasan`);
    if (pmb > 0) parts.push(`${pmb} pembelajaran`);
    if (eks > 0) parts.push(`${eks} ekskul`);
    return parts.length > 0
      ? `Relasi GTK akan dilepas dari ${parts.join(', ')} (nama historis tetap tersimpan).`
      : null;
  }
  if (key === 'rombel') {
    const pmb = state.pembelajaran.filter((p) => norm(p.rombel) === norm(label)).length;
    const jdw = state.jadwal.filter((j) => norm(j.rombel) === norm(label)).length;
    const parts: string[] = [];
    if (pmb > 0) parts.push(`${pmb} pembelajaran`);
    if (jdw > 0) parts.push(`${jdw} jadwal`);
    return parts.length > 0
      ? `Rombel ini masih dirujuk oleh ${parts.join(' dan ')}. Data siswa di menu Siswa tidak ikut terhapus.`
      : 'Data siswa dan riwayat nilai di e-Rapor tidak ikut terhapus.';
  }
  return null;
}

export function cascadeClearDeletedLinks(
  state: DapodikState,
  key: string,
  id: string,
): DapodikState {
  if (key === 'tanah') {
    return {
      ...state,
      bangunan: state.bangunan.map((b) => (b.tanah_id === id ? { ...b, tanah_id: '' } : b)),
    };
  }
  if (key === 'bangunan') {
    return {
      ...state,
      ruang: state.ruang.map((r) => (r.bangunan_id === id ? { ...r, bangunan_id: undefined } : r)),
    };
  }
  if (key === 'ruang') {
    return {
      ...state,
      sarana: state.sarana.map((s) => (s.ruang_id === id ? { ...s, ruang_id: undefined } : s)),
    };
  }
  if (key === 'ptk') {
    return {
      ...state,
      penugasan: state.penugasan.map((p) => (p.ptk_id === id ? { ...p, ptk_id: '' } : p)),
      pembelajaran: state.pembelajaran.map((p) =>
        p.ptk_id === id ? { ...p, ptk_id: undefined } : p,
      ),
      ekskulMaster: state.ekskulMaster.map((e) =>
        e.pembina_ptk_id === id ? { ...e, pembina_ptk_id: undefined } : e,
      ),
    };
  }
  if (key === 'ekskulMaster') {
    return {
      ...state,
      sekolah: {
        ...state.sekolah,
        ekskul: (state.sekolah.ekskul || []).filter((e) => e.id !== id),
      },
    };
  }
  return state;
}

export function buildPembelajaranFromSubjects(params: {
  subjects: SubjectInfo[];
  students: Student[];
  school: SchoolProfile;
  ptk: DapodikPtkItem[];
  ruang: DapodikRuangItem[];
  kurikulumName: string;
  existing: DapodikPembelajaranItem[];
}): Array<Omit<DapodikPembelajaranItem, 'id'>> {
  const { subjects, students, school, ptk, ruang, kurikulumName, existing } = params;
  const activeRombels = getSchoolRombelsFromStudents(students);
  const targetRombels: RombelId[] = activeRombels.length > 0 ? activeRombels : ['1A'];
  const guruList = ptk.filter((p) => p.aktif && p.kategori === 'Guru');
  const existingKeys = new Set(
    existing.map((p) => `${p.tahun_ajaran}|${p.semester}|${p.rombel}|${p.subject_id || norm(p.nama_mapel)}`),
  );

  const toCreate: Array<Omit<DapodikPembelajaranItem, 'id'>> = [];

  for (const s of subjects) {
    const allowedRombels = getEffectiveRombelsForSubject(s, targetRombels);
    const effectiveRombels = allowedRombels.filter((r) => targetRombels.includes(r));
    const list = effectiveRombels.length > 0 ? effectiveRombels : targetRombels;

    for (const r of list) {
      const idKey = `${school.academicYear}|${school.semester}|${r}|${s.id}`;
      const nameKey = `${school.academicYear}|${school.semester}|${r}|${norm(s.name)}`;
      if (existingKeys.has(idKey) || existingKeys.has(nameKey)) continue;

      const gradeLvl = Number(r.charAt(0)) as 1 | 2 | 3 | 4 | 5 | 6;
      const gradeTeacher = s.gradeConfigs?.[gradeLvl]?.teacherName?.trim();
      const chosenTeacher =
        gradeTeacher ||
        s.teacherName?.trim() ||
        school.homeroomTeachers?.[r]?.trim() ||
        guruList[0]?.nama ||
        '';
      const matchedPtk = guruList.find((g) => norm(g.nama) === norm(chosenTeacher));
      const matchedRuang = ruang.find(
        (rm) => norm(rm.nama) === norm(`Ruang Kelas ${r}`) || norm(rm.nama).includes(norm(r)),
      );
      const classProfRoom = school.classProfiles?.[r]?.room?.trim();

      toCreate.push({
        tahun_ajaran: school.academicYear,
        semester: school.semester,
        rombel: r,
        subject_id: s.id,
        kode_mapel: s.code || s.id.toUpperCase().slice(0, 6),
        nama_mapel: s.name,
        kurikulum: kurikulumName || 'Kurikulum Merdeka',
        guru_nama: matchedPtk?.nama || chosenTeacher,
        ...(matchedPtk ? { ptk_id: matchedPtk.id } : {}),
        ruang: classProfRoom || matchedRuang?.nama || `Ruang Kelas ${r}`,
        alokasi_jp: 4,
        status: 'Aktif',
      });
      existingKeys.add(idKey);
      existingKeys.add(nameKey);
    }
  }

  return toCreate;
}

export function buildJadwalFromTeachingSchedules(params: {
  teachingSchedules: TeachingSchedule[];
  subjects: SubjectInfo[];
  rombel: DapodikRombelItem[];
  school: SchoolProfile;
  existing: DapodikJadwalItem[];
}): Array<Omit<DapodikJadwalItem, 'id'>> {
  const { teachingSchedules, subjects, rombel, school, existing } = params;
  const subjectsById = new Map(subjects.map((s) => [s.id, s]));
  const existingKeys = new Set(
    existing.map(
      (j) =>
        `${j.hari}|${j.jam.replace(/\s+/g, '')}|${norm(j.rombel)}|${norm(j.mapel)}`,
    ),
  );

  const toCreate: Array<Omit<DapodikJadwalItem, 'id'>> = [];
  for (const ts of teachingSchedules) {
    if (!ts.isActive) continue;
    const hari = DAY_NUMBER_TO_HARI[ts.dayOfWeek];
    if (!hari) continue;
    const jam = `${ts.startTime} - ${ts.endTime}`;
    const mapelName = subjectsById.get(ts.subjectId)?.name || ts.subjectId;
    const key = `${hari}|${jam.replace(/\s+/g, '')}|${norm(ts.rombel)}|${norm(mapelName)}`;
    if (existingKeys.has(key)) continue;

    const matchedRombel = rombel.find((r) => r.jenis === 'Reguler' && r.nama === ts.rombel);
    const room =
      matchedRombel?.ruang ||
      school.classProfiles?.[ts.rombel]?.room ||
      `Ruang Kelas ${ts.rombel}`;

    toCreate.push({
      hari,
      jam,
      rombel: ts.rombel,
      mapel: mapelName,
      guru: ts.teacherName || '',
      ruang: room,
      semester: ts.semester,
      tahun_ajaran: ts.academicYear,
    });
    existingKeys.add(key);
  }
  return toCreate;
}

export function syncGraduatedStudentsToPdKeluar(params: {
  items: PromotionPreviewItem[];
  students: Student[];
  pdExtended: Record<string, DapodikPdExtended>;
  existingPdKeluar: DapodikPdKeluarItem[];
  todayIso: string;
}): DapodikPdKeluarItem[] {
  const { items, students, pdExtended, existingPdKeluar, todayIso } = params;
  const existingIds = new Set(existingPdKeluar.map((k) => k.studentId).filter(Boolean));
  const added: DapodikPdKeluarItem[] = [];

  for (const it of items) {
    if (it.action !== 'Lulus') continue;
    if (existingIds.has(it.studentId)) continue;
    const st = students.find((s) => s.id === it.studentId);
    if (!st) continue;
    const ext = pdExtended[st.id];
    added.push({
      id: `pdk-lulus-${Date.now()}-${st.id.slice(0, 6)}`,
      studentId: st.id,
      nama: st.name,
      nisn: ext?.nisn || '',
      nik: st.nik || '',
      jk: st.gender,
      tempat_lahir: ext?.tempat_lahir || '',
      tgl_lahir: ext?.tgl_lahir || '',
      agama: ext?.agama || '-',
      rombel: it.fromRombel,
      alasan_keluar: 'Lulus',
      tgl_keluar: todayIso,
      keterangan_keluar: it.note || `Lulus dari rombel ${it.fromRombel}`,
    });
    existingIds.add(st.id);
  }

  return added.length > 0 ? [...added, ...existingPdKeluar] : existingPdKeluar;
}

export function mergeStudentChanges(
  students: Student[],
  updates: Map<string, Partial<Student>>,
): Student[] {
  if (updates.size === 0) return students;
  return students.map((s) => {
    const patch = updates.get(s.id);
    return patch ? { ...s, ...patch } : s;
  });
}

export function buildImportedStudents(params: {
  validRows: Array<Record<string, string>>;
  existingStudents: Student[];
  existingPrefix?: string;
}): {
  newStudents: Student[];
  pdExtendedDrafts: Record<string, Partial<DapodikPdExtended>>;
} {
  const { validRows, existingStudents, existingPrefix = 'stu-dpk' } = params;
  const existingNis = new Set(existingStudents.map((s) => norm(s.nis)));
  const newStudents: Student[] = [];
  const pdExtendedDrafts: Record<string, Partial<DapodikPdExtended>> = {};
  const stamp = Date.now();

  validRows.forEach((r, idx) => {
    const nis = (r.nis || '').trim();
    const name = (r.nama || r.name || '').trim();
    if (!nis || !name || existingNis.has(norm(nis))) return;
    const id = `${existingPrefix}-${stamp}-${idx}`;
    const rawGender = (r.jk || '').trim().toUpperCase();
    const gender: 'L' | 'P' = rawGender === 'P' ? 'P' : 'L';
    const rombel = (r.rombel || '1A').trim().toUpperCase() as RombelId;
    const nik = (r.nik || '').replace(/\s+/g, '').trim();

    newStudents.push({
      id,
      nis,
      name,
      gender,
      rombel,
      ...(nik ? { nik } : {}),
    });
    if (r.nisn) {
      pdExtendedDrafts[id] = { nisn: r.nisn.trim() };
    }
    existingNis.add(norm(nis));
  });

  return { newStudents, pdExtendedDrafts };
}
