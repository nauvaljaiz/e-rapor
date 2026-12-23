import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertTriangle,
  CheckCircle2,
  ChevronDown,
  ChevronRight,
  Cloud,
  CloudOff,
  Loader2,
  Menu,
  RefreshCw,
  Search,
  X,
  XCircle,
} from 'lucide-react';
import type {
  GradingConfig,
  SchoolProfile,
  Semester,
  Student,
  StudentSubjectGrade,
  SubjectInfo,
} from '../types/rapor';
import type {
  DapodikBangunanItem,
  DapodikJadwalItem,
  DapodikNilaiItem,
  DapodikPdExtended,
  DapodikPdKeluarItem,
  DapodikPesanItem,
  DapodikPtkItem,
  DapodikRombelItem,
  DapodikRouteId,
  DapodikRuangItem,
  DapodikSaranaItem,
  DapodikSekolahData,
  DapodikSettings,
  DapodikState,
  DapodikSyncLogItem,
  DapodikTanahItem,
} from '../types/dapodik';
import {
  DAPODIK_NAVIGATION_TREE,
  DAPODIK_NILAI_ROUTE_MAP,
  DAPODIK_ROMBEL_ROUTE_MAP,
} from '../data/dapodikNavigation';
import { createDefaultDapodikState, createSampleDapodikData } from '../data/dapodikSeed';
import {
  computeDapodikValidation,
  formatDapodikTimestamp,
  loadDapodikState,
  parseDapodikBackupJson,
  saveDapodikState,
} from '../utils/dapodikEngine';
import {
  diffChangedDapodikSections,
  loadCloudDapodikDocs,
  mergeDapodikCloudDocsIntoState,
  resetCloudDapodikData,
  saveCloudDapodikSections,
} from '../services/dapodikStorage';
import { formatCloudErrorMessage } from '../services/raporStorage';
import { notifyError, notifyInfo, notifySuccess, notifyWarning } from '../utils/notifications';
import { DapodikIcon } from './dapodik/DapodikIcon';
import { DapodikDashboardPage } from './dapodik/DapodikDashboardPage';
import { DapodikPesanPage } from './dapodik/DapodikPesanPage';
import { DapodikSekolahPage } from './dapodik/DapodikSekolahPage';
import {
  DapodikAlatAngkutanBukuPage,
  DapodikRuangPage,
  DapodikTanahBangunanPage,
} from './dapodik/DapodikSarprasPage';
import { DapodikGtkPage } from './dapodik/DapodikGtkPage';
import { DapodikPesertaDidikPage } from './dapodik/DapodikPesertaDidikPage';
import { DapodikRombelPage } from './dapodik/DapodikRombelPage';
import { DapodikNilaiPage } from './dapodik/DapodikNilaiPage';
import { DapodikJadwalPage } from './dapodik/DapodikJadwalPage';
import { DapodikValidasiPage } from './dapodik/DapodikValidasiPage';
import { DapodikSinkronisasiPage } from './dapodik/DapodikSinkronisasiPage';
import {
  DapodikPengaturanPage,
  DapodikProfilPage,
  DapodikTentangPage,
  DapodikUnduhanPage,
} from './dapodik/DapodikMiscPages';

interface DapodikHubProps {
  schoolId: string;
  school: SchoolProfile;
  config: GradingConfig;
  students: Student[];
  subjects: SubjectInfo[];
  grades: Record<string, StudentSubjectGrade>;
  selectedSemester: Semester;
  userName: string;
  userEmail: string;
  isAdmin: boolean;
  isSyncingCloud: boolean;
  onSyncCloud: () => Promise<void>;
  onSaveSchoolProfile: (patch: Partial<SchoolProfile>) => Promise<void>;
  onUpdateStudent: (updated: Student) => void;
}

export const DapodikHub: React.FC<DapodikHubProps> = ({
  schoolId,
  school,
  config,
  students,
  subjects,
  grades,
  selectedSemester,
  userName,
  userEmail,
  isAdmin,
  isSyncingCloud,
  onSyncCloud,
  onSaveSchoolProfile,
  onUpdateStudent,
}) => {
  const [state, setState] = useState<DapodikState>(() => loadDapodikState(schoolId));
  const [activeRoute, setActiveRoute] = useState<DapodikRouteId>('dashboard');
  const [mobileNavOpen, setMobileNavOpen] = useState(false);
  const [quickFilter, setQuickFilter] = useState('');
  const [cloudStatus, setCloudStatus] = useState<'loading' | 'synced' | 'saving' | 'error'>('loading');
  const [cloudErrorMsg, setCloudErrorMsg] = useState<string | null>(null);
  const lastSyncedStateRef = useRef<DapodikState | null>(null);
  const skipNextCloudSaveRef = useRef(true);
  const saveTimerRef = useRef<number | null>(null);
  const [expandedGroups, setExpandedGroups] = useState<Record<string, boolean>>({
    'sarpras-group': true,
    'gtk-group': false,
    'pd-group': false,
    'rombel-group': false,
    'nilai-group': false,
    'validasi-group': false,
  });

  const pullDapodikFromCloud = useCallback(
    async (silent = true) => {
      if (!schoolId || !isAdmin) {
        setCloudStatus('error');
        return;
      }
      setCloudStatus('loading');
      setCloudErrorMsg(null);
      try {
        const localBase = loadDapodikState(schoolId);
        const { hasCloudData, docsBySection } = await loadCloudDapodikDocs(schoolId);
        if (hasCloudData) {
          const merged = mergeDapodikCloudDocsIntoState(localBase, docsBySection);
          skipNextCloudSaveRef.current = true;
          lastSyncedStateRef.current = merged;
          setState(merged);
          saveDapodikState(merged, schoolId);
          setCloudStatus('synced');
          if (!silent) {
            notifySuccess('Data Dapodik berhasil ditarik dari Cloud Firestore.');
          }
        } else {
          lastSyncedStateRef.current = localBase;
          skipNextCloudSaveRef.current = true;
          setState(localBase);
          setCloudStatus('synced');
          if (!silent) {
            notifyInfo('Belum ada data Dapodik di Cloud. Perubahan Anda akan otomatis tersimpan ke Cloud.');
          }
        }
      } catch (err) {
        const msg = formatCloudErrorMessage(err);
        setCloudStatus('error');
        setCloudErrorMsg(msg);
        if (!silent) {
          notifyWarning(`Gagal menarik data Dapodik dari cloud (${msg}).`);
        }
      }
    },
    [schoolId, isAdmin],
  );

  useEffect(() => {
    void pullDapodikFromCloud(true);
  }, [pullDapodikFromCloud]);

  useEffect(() => {
    saveDapodikState(state, schoolId);

    if (!schoolId || !isAdmin) return;
    if (skipNextCloudSaveRef.current) {
      skipNextCloudSaveRef.current = false;
      return;
    }

    const baseline = lastSyncedStateRef.current;
    const changedSections = baseline
      ? diffChangedDapodikSections(baseline, state)
      : undefined;
    if (changedSections && changedSections.length === 0) return;

    if (saveTimerRef.current) {
      window.clearTimeout(saveTimerRef.current);
    }
    setCloudStatus('saving');
    const snapshot = state;
    saveTimerRef.current = window.setTimeout(() => {
      void saveCloudDapodikSections(schoolId, snapshot, changedSections)
        .then(() => {
          lastSyncedStateRef.current = snapshot;
          setCloudStatus('synced');
          setCloudErrorMsg(null);
        })
        .catch((err) => {
          const msg = formatCloudErrorMessage(err);
          setCloudStatus('error');
          setCloudErrorMsg(msg);
          notifyWarning(`Data Dapodik tersimpan di lokal; sinkron cloud tertunda (${msg}).`);
        });
    }, 600);

    return () => {
      if (saveTimerRef.current) {
        window.clearTimeout(saveTimerRef.current);
      }
    };
  }, [state, schoolId, isAdmin]);

  const validation = useMemo(
    () =>
      computeDapodikValidation({
        state,
        school,
        students,
        isCloudConnected: Boolean(schoolId),
      }),
    [state, school, students, schoolId],
  );

  const unreadMessages = useMemo(
    () => state.pesan.filter((m) => !m.dibaca).length,
    [state.pesan],
  );

  const filteredTree = useMemo(() => {
    const q = quickFilter.trim().toLowerCase();
    if (!q) return DAPODIK_NAVIGATION_TREE;
    return DAPODIK_NAVIGATION_TREE.map((item) => {
      if (item.children) {
        const matched = item.children.filter((c) => c.label.toLowerCase().includes(q));
        if (item.label.toLowerCase().includes(q) || matched.length > 0) {
          return { ...item, children: matched.length > 0 ? matched : item.children };
        }
        return null;
      }
      return item.label.toLowerCase().includes(q) ? item : null;
    }).filter((x): x is NonNullable<typeof x> => x !== null);
  }, [quickFilter]);

  const activeBreadcrumb = useMemo(() => {
    for (const item of DAPODIK_NAVIGATION_TREE) {
      if (item.id === activeRoute) return { parent: null as string | null, label: item.label };
      if (item.children) {
        const child = item.children.find((c) => c.id === activeRoute);
        if (child) return { parent: item.label, label: child.label };
      }
    }
    return { parent: null, label: 'Beranda' };
  }, [activeRoute]);

  const navigate = (route: DapodikRouteId) => {
    setActiveRoute(route);
    setMobileNavOpen(false);
  };

  const toggleGroup = (id: string) => {
    setExpandedGroups((prev) => ({ ...prev, [id]: !prev[id] }));
  };

  type DapodikCollectionKey =
    | 'tanah'
    | 'bangunan'
    | 'ruang'
    | 'sarana'
    | 'ptk'
    | 'pdKeluar'
    | 'rombel'
    | 'nilai'
    | 'jadwal'
    | 'pesan';

  const addCollectionItem = <K extends DapodikCollectionKey>(
    key: K,
    item: Omit<DapodikState[K][number], 'id'>,
    msg = 'Data berhasil ditambahkan.',
  ) => {
    const newItem = {
      ...(item as Record<string, unknown>),
      id: `${key}-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
    } as DapodikState[K][number];
    setState((prev) => ({
      ...prev,
      [key]: [newItem, ...prev[key]] as unknown as DapodikState[K],
    }));
    notifySuccess(msg);
  };

  const updateCollectionItem = <K extends DapodikCollectionKey>(
    key: K,
    id: string,
    patch: Partial<DapodikState[K][number]>,
    msg = 'Perubahan data berhasil disimpan.',
  ) => {
    setState((prev) => ({
      ...prev,
      [key]: (prev[key] as Array<{ id: string }>).map((it) =>
        it.id === id ? { ...it, ...(patch as Record<string, unknown>) } : it,
      ) as unknown as DapodikState[K],
    }));
    notifySuccess(msg);
  };

  const deleteCollectionItem = <K extends DapodikCollectionKey>(
    key: K,
    id: string,
    msg = 'Data berhasil dihapus.',
  ) => {
    setState((prev) => ({
      ...prev,
      [key]: (prev[key] as Array<{ id: string }>).filter(
        (it) => it.id !== id,
      ) as unknown as DapodikState[K],
    }));
    notifyInfo(msg);
  };

  const handleLoadSampleData = () => {
    const sample = createSampleDapodikData();
    setState((prev) => ({
      ...prev,
      sekolah: { ...sample.sekolah },
      tanah: sample.tanah,
      bangunan: sample.bangunan,
      ruang: sample.ruang,
      sarana: sample.sarana,
      ptk: sample.ptk,
      rombel: sample.rombel,
      nilai: sample.nilai,
      jadwal: sample.jadwal,
    }));
    notifySuccess('Contoh data Dapodik v2027 berhasil dimuat.');
  };

  const handleResetDapodikData = () => {
    const emptyState = createDefaultDapodikState();
    skipNextCloudSaveRef.current = true;
    lastSyncedStateRef.current = emptyState;
    setState(emptyState);
    if (schoolId && isAdmin) {
      setCloudStatus('saving');
      void resetCloudDapodikData(schoolId)
        .then(() => {
          setCloudStatus('synced');
          setCloudErrorMsg(null);
          notifyInfo('Data modul Dapodik di lokal & Cloud Firestore telah dikosongkan.');
        })
        .catch((err) => {
          const msg = formatCloudErrorMessage(err);
          setCloudStatus('error');
          setCloudErrorMsg(msg);
          notifyWarning(`Data lokal dikosongkan; penghapusan cloud tertunda (${msg}).`);
        });
    } else {
      notifyInfo('Data lokal modul Dapodik dikosongkan ke kondisi awal.');
    }
  };

  const handleImportBackupJson = (raw: string) => {
    const parsed = parseDapodikBackupJson(raw);
    if (!parsed) {
      notifyError('File JSON backup Dapodik tidak valid.');
      return;
    }
    setState(parsed);
    notifySuccess('Backup JSON Dapodik berhasil dipulihkan.');
  };

  const handleAddSyncLog = (log: Omit<DapodikSyncLogItem, 'id' | 'waktu'>) => {
    const ts = formatDapodikTimestamp();
    setState((prev) => ({
      ...prev,
      lastSync: ts,
      syncLogs: [{ id: `syn-${Date.now()}`, waktu: ts, ...log }, ...prev.syncLogs],
    }));
    notifySuccess(`${log.jenis} selesai (${log.status}).`);
  };

  const handleSavePdExtended = (studentId: string, ext: DapodikPdExtended, nikUpdate?: string) => {
    setState((prev) => ({
      ...prev,
      pdExtended: {
        ...prev.pdExtended,
        [studentId]: ext,
      },
    }));
    const target = students.find((s) => s.id === studentId);
    if (target && nikUpdate !== undefined && nikUpdate !== (target.nik || '')) {
      onUpdateStudent({ ...target, nik: nikUpdate || undefined });
    }
    notifySuccess('Data Dapodik peserta didik berhasil disimpan.');
  };

  const handleMoveStudentToKeluar = (
    student: Student,
    ext: DapodikPdExtended | undefined,
    alasan: string,
    tgl: string,
    ket: string,
  ) => {
    addCollectionItem(
      'pdKeluar',
      {
        studentId: student.id,
        nama: student.name,
        nisn: ext?.nisn || '',
        nik: student.nik || '',
        jk: student.gender,
        tempat_lahir: ext?.tempat_lahir || '',
        tgl_lahir: ext?.tgl_lahir || '',
        agama: ext?.agama || '-',
        rombel: student.rombel,
        alasan_keluar: alasan,
        tgl_keluar: tgl,
        keterangan_keluar: ket,
      },
      `${student.name} dicatat ke daftar PD Keluar.`,
    );
  };

  const renderSidebar = () => (
    <div className="flex flex-col h-full bg-slate-900 text-slate-200 select-none">
      <div className="px-4 py-3.5 bg-slate-950/60 border-b border-white/10 flex items-center gap-3 shrink-0">
        <img
          src="/images/dapodik/logo_dapodik_kotak.png"
          alt="Dapodik"
          className="w-8 h-8 object-contain rounded-lg bg-white/10 p-0.5 shrink-0"
        />
        <div className="min-w-0 leading-tight">
          <div className="text-xs font-bold text-white truncate">Data Pokok (Dapodik)</div>
          <div className="text-[10px] text-slate-400 truncate">Modul v{state.appVersion}</div>
        </div>
      </div>

      <div className="px-3 py-2.5 border-b border-white/5 shrink-0">
        <div className="relative">
          <Search className="w-3.5 h-3.5 text-slate-400 absolute left-2.5 top-1/2 -translate-y-1/2" />
          <input
            type="text"
            value={quickFilter}
            onChange={(e) => setQuickFilter(e.target.value)}
            placeholder="Cari menu Dapodik..."
            className="w-full pl-8 pr-2.5 py-1.5 rounded-lg bg-slate-800 border border-white/10 text-xs text-slate-100 placeholder:text-slate-400 focus:outline-none focus:border-sky-400"
          />
        </div>
      </div>

      <nav className="flex-1 overflow-y-auto py-2 px-1.5 space-y-0.5">
        {filteredTree.map((item) => {
          const hasChildren = Array.isArray(item.children);
          const isOpen = Boolean(quickFilter.trim()) || expandedGroups[item.id];
          const isChildActive = hasChildren && item.children!.some((c) => c.id === activeRoute);
          const isActive = !hasChildren && activeRoute === item.id;

          return (
            <div key={item.id}>
              <button
                type="button"
                onClick={() =>
                  hasChildren ? toggleGroup(item.id) : navigate(item.id as DapodikRouteId)
                }
                className={`w-full flex items-center gap-2.5 px-3 py-2 rounded-lg text-xs transition cursor-pointer relative ${
                  isActive
                    ? 'bg-sky-700 text-white font-semibold'
                    : isChildActive
                      ? 'bg-slate-800 text-white font-medium'
                      : 'text-slate-300 hover:bg-slate-800 hover:text-white'
                }`}
              >
                <DapodikIcon name={item.icon} className="w-4 h-4 shrink-0 opacity-90" />
                <span className="flex-1 text-left truncate flex items-center gap-1.5">
                  <span>{item.label}</span>
                  {item.badge && (
                    <sup className="text-[9px] font-extrabold text-rose-400">{item.badge}</sup>
                  )}
                </span>

                {item.id === 'pesan' && unreadMessages > 0 && (
                  <span className="px-1.5 py-0.5 text-[10px] font-bold rounded-full bg-rose-500 text-white tabular-nums">
                    {unreadMessages}
                  </span>
                )}
                {item.id === 'validasi-group' && validation.invalidCount > 0 && (
                  <span className="px-1.5 py-0.5 text-[10px] font-bold rounded-full bg-rose-500 text-white tabular-nums">
                    {validation.invalidCount}
                  </span>
                )}
                {hasChildren &&
                  (isOpen ? (
                    <ChevronDown className="w-3.5 h-3.5 text-slate-400 shrink-0" />
                  ) : (
                    <ChevronRight className="w-3.5 h-3.5 text-slate-400 shrink-0" />
                  ))}
              </button>

              {hasChildren && isOpen && (
                <div className="mt-0.5 ml-4 pl-2.5 border-l border-white/10 space-y-0.5">
                  {item.children!.map((child) => {
                    const cActive = activeRoute === child.id;
                    return (
                      <button
                        key={child.id}
                        type="button"
                        onClick={() => navigate(child.id as DapodikRouteId)}
                        className={`w-full flex items-center gap-2 px-2.5 py-1.5 rounded-lg text-[12px] transition cursor-pointer ${
                          cActive
                            ? 'bg-sky-700 text-white font-semibold'
                            : child.danger
                              ? 'text-rose-400 hover:bg-slate-800 hover:text-rose-300'
                              : 'text-slate-300/90 hover:bg-slate-800 hover:text-white'
                        }`}
                      >
                        <DapodikIcon name={child.icon} className="w-3.5 h-3.5 shrink-0 opacity-85" />
                        <span className="truncate flex items-center gap-1">
                          <span>{child.label}</span>
                          {child.badge && (
                            <sup className="text-[9px] font-extrabold text-rose-400">
                              {child.badge}
                            </sup>
                          )}
                        </span>
                      </button>
                    );
                  })}
                </div>
              )}
            </div>
          );
        })}
      </nav>
    </div>
  );

  const renderContent = () => {
    const rombelJenis = DAPODIK_ROMBEL_ROUTE_MAP[activeRoute];
    if (rombelJenis) {
      return (
        <DapodikRombelPage
          key={activeRoute}
          jenis={rombelJenis}
          kurikulum={state.sekolah.kurikulum}
          school={school}
          students={students}
          ptk={state.ptk}
          rombel={state.rombel}
          onAdd={(item: Omit<DapodikRombelItem, 'id'>) => addCollectionItem('rombel', item)}
          onUpdate={(id, patch) => updateCollectionItem('rombel', id, patch)}
          onDelete={(id) => deleteCollectionItem('rombel', id)}
          onContinueSemester={(j, count) =>
            notifySuccess(`Simulasi: ${count} rombel ${j} dilanjutkan ke semester aktif.`)
          }
        />
      );
    }

    const nilaiJenis = DAPODIK_NILAI_ROUTE_MAP[activeRoute];
    if (nilaiJenis) {
      return (
        <DapodikNilaiPage
          key={activeRoute}
          jenis={nilaiJenis}
          semester={selectedSemester}
          students={students}
          subjects={subjects}
          grades={grades}
          config={config}
          pdExtended={state.pdExtended}
          nilai={state.nilai}
          onAdd={(item: Omit<DapodikNilaiItem, 'id'>) => addCollectionItem('nilai', item)}
          onUpdate={(id, patch) => updateCollectionItem('nilai', id, patch)}
          onDelete={(id) => deleteCollectionItem('nilai', id)}
        />
      );
    }

    switch (activeRoute) {
      case 'dashboard':
        return (
          <DapodikDashboardPage
            state={state}
            school={school}
            students={students}
            validation={validation}
            onNavigate={navigate}
            onLoadSampleData={handleLoadSampleData}
          />
        );
      case 'pesan':
        return (
          <DapodikPesanPage
            messages={state.pesan}
            onMarkRead={(id) =>
              setState((prev) => ({
                ...prev,
                pesan: prev.pesan.map((m) => (m.id === id ? { ...m, dibaca: true } : m)),
              }))
            }
            onAddMessage={(msg: Omit<DapodikPesanItem, 'id'>) =>
              addCollectionItem('pesan', msg, 'Pengumuman baru berhasil ditambahkan.')
            }
            onDeleteMessage={(id) => deleteCollectionItem('pesan', id, 'Pesan dihapus.')}
          />
        );
      case 'Sekolah':
        return (
          <DapodikSekolahPage
            sekolah={state.sekolah}
            schoolProfile={school}
            onUpdateSekolah={(next: DapodikSekolahData) => {
              setState((prev) => ({ ...prev, sekolah: next }));
              notifySuccess('Data sekolah Dapodik berhasil disimpan.');
            }}
            onSyncSchoolProfile={onSaveSchoolProfile}
          />
        );
      case 'TanahBangunan':
        return (
          <DapodikTanahBangunanPage
            tanah={state.tanah}
            bangunan={state.bangunan}
            locked={state.settings.lockTanahBangunan}
            onAddTanah={(item: Omit<DapodikTanahItem, 'id'>) => addCollectionItem('tanah', item)}
            onUpdateTanah={(id, patch) => updateCollectionItem('tanah', id, patch)}
            onDeleteTanah={(id) => deleteCollectionItem('tanah', id)}
            onAddBangunan={(item: Omit<DapodikBangunanItem, 'id'>) => addCollectionItem('bangunan', item)}
            onUpdateBangunan={(id, patch) => updateCollectionItem('bangunan', id, patch)}
            onDeleteBangunan={(id) => deleteCollectionItem('bangunan', id)}
          />
        );
      case 'Ruang':
        return (
          <DapodikRuangPage
            ruang={state.ruang}
            onAdd={(item: Omit<DapodikRuangItem, 'id'>) => addCollectionItem('ruang', item)}
            onUpdate={(id, patch) => updateCollectionItem('ruang', id, patch)}
            onDelete={(id) => deleteCollectionItem('ruang', id)}
          />
        );
      case 'AlatAngkutanBuku':
        return (
          <DapodikAlatAngkutanBukuPage
            sarana={state.sarana}
            onAdd={(item: Omit<DapodikSaranaItem, 'id'>) => addCollectionItem('sarana', item)}
            onUpdate={(id, patch) => updateCollectionItem('sarana', id, patch)}
            onDelete={(id) => deleteCollectionItem('sarana', id)}
          />
        );
      case 'Guru':
      case 'Tendik':
      case 'PtkNonAktif':
        return (
          <DapodikGtkPage
            key={activeRoute}
            mode={activeRoute}
            ptk={state.ptk}
            onAdd={(item: Omit<DapodikPtkItem, 'id'>) => addCollectionItem('ptk', item)}
            onUpdate={(id, patch) => updateCollectionItem('ptk', id, patch)}
            onDelete={(id) => deleteCollectionItem('ptk', id)}
          />
        );
      case 'PesertaDidik':
      case 'PesertaDidikKeluar':
        return (
          <DapodikPesertaDidikPage
            key={activeRoute}
            keluar={activeRoute === 'PesertaDidikKeluar'}
            students={students}
            pdExtended={state.pdExtended}
            pdKeluar={state.pdKeluar}
            onSavePdExtended={handleSavePdExtended}
            onMoveStudentToKeluar={handleMoveStudentToKeluar}
            onAddPdKeluar={(item: Omit<DapodikPdKeluarItem, 'id'>) => addCollectionItem('pdKeluar', item)}
            onUpdatePdKeluar={(id, patch) => updateCollectionItem('pdKeluar', id, patch)}
            onDeletePdKeluar={(id) => deleteCollectionItem('pdKeluar', id)}
          />
        );
      case 'Jadwal':
        return (
          <DapodikJadwalPage
            jadwal={state.jadwal}
            students={students}
            subjects={subjects}
            ptk={state.ptk}
            onAdd={(item: Omit<DapodikJadwalItem, 'id'>) => addCollectionItem('jadwal', item)}
            onUpdate={(id, patch) => updateCollectionItem('jadwal', id, patch)}
            onDelete={(id) => deleteCollectionItem('jadwal', id)}
          />
        );
      case 'Validasi':
      case 'ValidasiPusat':
        return (
          <DapodikValidasiPage
            pusat={activeRoute === 'ValidasiPusat'}
            validation={validation}
            onNavigate={navigate}
            onNotifyRecheck={() =>
              notifySuccess(
                `Validasi selesai: ${validation.invalidCount} Invalid, ${validation.warningCount} Warning, ${validation.validCount} Valid.`,
              )
            }
          />
        );
      case 'Sinkronisasi':
      case 'TarikData':
        return (
          <DapodikSinkronisasiPage
            key={activeRoute}
            mode={activeRoute === 'TarikData' ? 'tarikdata' : 'sinkronisasi'}
            state={state}
            studentCount={students.length}
            validation={validation}
            onNavigate={navigate}
            onAddLog={handleAddSyncLog}
            onCloudSync={async () => {
              await onSyncCloud();
              await pullDapodikFromCloud(true);
            }}
            isSyncingCloud={isSyncingCloud || cloudStatus === 'saving' || cloudStatus === 'loading'}
          />
        );
      case 'Unduhan':
        return (
          <DapodikUnduhanPage
            state={state}
            school={school}
            onNotify={(msg) => notifySuccess(msg)}
          />
        );
      case 'ProfilPengguna':
        return (
          <DapodikProfilPage
            state={state}
            school={school}
            userName={userName}
            userEmail={userEmail}
            isAdmin={isAdmin}
            onSelectPreviewRole={(roleId) => {
              setState((prev) => ({ ...prev, activeRolePreviewId: roleId }));
              notifyInfo('Label peran tampilan diperbarui.');
            }}
          />
        );
      case 'Pengaturan':
        return (
          <DapodikPengaturanPage
            state={state}
            school={school}
            onUpdateSettings={(patch: Partial<DapodikSettings>) => {
              setState((prev) => ({
                ...prev,
                settings: { ...prev.settings, ...patch },
              }));
              notifySuccess('Pengaturan Dapodik diperbarui.');
            }}
            onLoadSampleData={handleLoadSampleData}
            onResetDapodikData={handleResetDapodikData}
            onImportBackupJson={handleImportBackupJson}
            onNotify={(msg) => notifySuccess(msg)}
          />
        );
      case 'Tentang':
        return <DapodikTentangPage state={state} />;
      default:
        return null;
    }
  };

  return (
    <div className="rounded-2xl border border-slate-200/90 bg-slate-100/70 overflow-hidden shadow-xs flex min-h-[760px]">
      {/* Desktop Sidebar */}
      <aside className="hidden lg:block w-[250px] shrink-0 border-r border-slate-800">
        <div className="h-full">{renderSidebar()}</div>
      </aside>

      {/* Mobile Drawer */}
      {mobileNavOpen && (
        <div className="fixed inset-0 z-50 lg:hidden flex">
          <div className="w-[265px] h-full shadow-2xl">{renderSidebar()}</div>
          <div
            className="flex-1 bg-slate-900/50 relative"
            onClick={() => setMobileNavOpen(false)}
          >
            <button
              type="button"
              onClick={() => setMobileNavOpen(false)}
              aria-label="Tutup menu Dapodik"
              className="absolute top-3 right-3 p-2 rounded-full bg-white text-slate-900 shadow-md"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        </div>
      )}

      {/* Content Area */}
      <div className="flex-1 flex flex-col min-w-0">
        <div className="px-4 py-3 bg-white border-b border-slate-200 flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2.5 min-w-0">
            <button
              type="button"
              onClick={() => setMobileNavOpen(true)}
              className="lg:hidden p-1.5 rounded-lg bg-slate-100 hover:bg-slate-200 text-slate-700 cursor-pointer"
              aria-label="Buka menu Dapodik"
            >
              <Menu className="w-4 h-4" />
            </button>
            <div className="text-xs sm:text-sm font-bold text-slate-900 truncate flex items-center gap-1.5">
              {activeBreadcrumb.parent && (
                <>
                  <span className="text-slate-400 font-normal hidden sm:inline">
                    {activeBreadcrumb.parent}
                  </span>
                  <span className="text-slate-300 hidden sm:inline">/</span>
                </>
              )}
              <span>{activeBreadcrumb.label}</span>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={() => void pullDapodikFromCloud(false)}
              disabled={cloudStatus === 'loading' || cloudStatus === 'saving'}
              title={
                cloudErrorMsg ||
                'Klik untuk menarik ulang data Dapodik terbaru dari Cloud Firestore'
              }
              className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-[11px] font-semibold border transition cursor-pointer disabled:opacity-60 ${
                cloudStatus === 'synced'
                  ? 'bg-emerald-50 text-emerald-700 border-emerald-200 hover:bg-emerald-100'
                  : cloudStatus === 'error'
                    ? 'bg-rose-50 text-rose-700 border-rose-200 hover:bg-rose-100'
                    : 'bg-sky-50 text-sky-800 border-sky-200'
              }`}
            >
              {cloudStatus === 'loading' || cloudStatus === 'saving' ? (
                <Loader2 className="w-3.5 h-3.5 animate-spin" />
              ) : cloudStatus === 'error' ? (
                <CloudOff className="w-3.5 h-3.5" />
              ) : (
                <Cloud className="w-3.5 h-3.5" />
              )}
              <span>
                {cloudStatus === 'loading'
                  ? 'Memuat Cloud...'
                  : cloudStatus === 'saving'
                    ? 'Menyimpan Cloud...'
                    : cloudStatus === 'error'
                      ? 'Cloud Tertunda'
                      : 'Cloud Tersinkron'}
              </span>
              {cloudStatus === 'synced' && <RefreshCw className="w-3 h-3 opacity-60" />}
            </button>

            <button
              type="button"
              onClick={() => navigate('Validasi')}
              className="inline-flex items-center gap-2.5 px-3 py-1 rounded-full bg-slate-900 text-white text-[11px] font-semibold hover:bg-slate-800 cursor-pointer"
            >
              <span className="inline-flex items-center gap-1 text-rose-300 tabular-nums">
                <XCircle className="w-3.5 h-3.5" /> {validation.invalidCount}
              </span>
              <span className="inline-flex items-center gap-1 text-amber-300 tabular-nums">
                <AlertTriangle className="w-3.5 h-3.5" /> {validation.warningCount}
              </span>
              <span className="inline-flex items-center gap-1 text-emerald-300 tabular-nums">
                <CheckCircle2 className="w-3.5 h-3.5" /> {validation.validCount}
              </span>
            </button>
          </div>
        </div>

        {cloudStatus === 'error' && cloudErrorMsg && (
          <div className="mx-4 sm:mx-5 mt-4 p-3 rounded-xl bg-amber-50 border border-amber-200 text-xs text-amber-900 flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-start gap-2 min-w-0">
              <AlertTriangle className="w-4 h-4 text-amber-600 shrink-0 mt-0.5" />
              <span className="break-words">
                Data Dapodik aman tersimpan di perangkat ini, namun sinkronisasi ke Cloud Firestore
                belum berhasil: <strong>{cloudErrorMsg}</strong>
              </span>
            </div>
            <button
              type="button"
              onClick={() => {
                setCloudStatus('saving');
                void saveCloudDapodikSections(schoolId, state)
                  .then(() => {
                    lastSyncedStateRef.current = state;
                    setCloudStatus('synced');
                    setCloudErrorMsg(null);
                    notifySuccess('Seluruh data Dapodik berhasil disimpan ke Cloud Firestore.');
                  })
                  .catch((err) => {
                    const msg = formatCloudErrorMessage(err);
                    setCloudStatus('error');
                    setCloudErrorMsg(msg);
                    notifyError(`Gagal menyimpan ke Cloud Firestore: ${msg}`);
                  });
              }}
              className="px-3 py-1.5 rounded-lg bg-amber-600 text-white text-[11px] font-bold hover:bg-amber-700 shrink-0 cursor-pointer"
            >
              Coba Simpan ke Cloud
            </button>
          </div>
        )}

        <div className="flex-1 p-4 sm:p-5 overflow-x-hidden">{renderContent()}</div>
      </div>
    </div>
  );
};
