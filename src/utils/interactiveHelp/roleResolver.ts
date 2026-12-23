import type { AssistantContext, AssistantRole, AssistantTabId } from '../assistantKnowledge';
import type { ConversationalRoleFocus, MessageChoice } from './types';

export interface RoleResolutionResult {
  authRole: AssistantRole;
  isAutoDetected: boolean;
  defaultFocus: ConversationalRoleFocus;
  allowedFocusOptions: Array<{
    focus: ConversationalRoleFocus;
    label: string;
    description: string;
  }>;
}

export function resolveUserRoleContext(context: AssistantContext): RoleResolutionResult {
  if (context.screen !== 'workspace' || context.role === 'guest') {
    return {
      authRole: 'guest',
      isAutoDetected: false,
      defaultFocus: 'guest',
      allowedFocusOptions: [
        {
          focus: 'guru_mapel',
          label: 'Guru Mata Pelajaran',
          description: 'Mengisi nilai, mengelola TP/KKTP/SLM, dan memantau capaian kelas.',
        },
        {
          focus: 'wali_kelas',
          label: 'Wali Kelas',
          description: 'Mengisi Ekstrakurikuler, Catatan Wali Kelas, dan mencetak Rapor PDF.',
        },
        {
          focus: 'admin',
          label: 'Admin Sekolah',
          description: 'Mengatur profil sekolah, data siswa, mapel, kelola guru, dan leger.',
        },
      ],
    };
  }

  if (context.role === 'admin') {
    return {
      authRole: 'admin',
      isAutoDetected: true,
      defaultFocus: 'admin',
      allowedFocusOptions: [
        {
          focus: 'admin',
          label: 'Admin Sekolah',
          description: 'Pengaturan sekolah, impor siswa, kelola mapel, kelola guru, dan leger.',
        },
        {
          focus: 'guru_mapel',
          label: 'Fokus Input Nilai Guru',
          description: 'Mengisi dan memeriksa nilai per mata pelajaran dan rombel.',
        },
        {
          focus: 'wali_kelas',
          label: 'Fokus Wali Kelas & Rapor',
          description: 'Mengisi catatan wali kelas, ekstrakurikuler, dan unduh Rapor PDF.',
        },
      ],
    };
  }

  return {
    authRole: 'teacher',
    isAutoDetected: true,
    defaultFocus: context.activeTab === 'rapor' ? 'wali_kelas' : 'guru_mapel',
    allowedFocusOptions: [
      {
        focus: 'guru_mapel',
        label: 'Guru Mata Pelajaran',
        description: 'Mengisi nilai siswa, membuat/mengatur mapel saya, dan melihat analisis nilai.',
      },
      {
        focus: 'wali_kelas',
        label: 'Wali Kelas (Rapor PDF)',
        description: 'Mengisi Ekstrakurikuler, Catatan Wali Kelas, dan mengunduh/cetak Rapor PDF.',
      },
    ],
  };
}

export function isFocusAllowedForAuthRole(
  focus: ConversationalRoleFocus,
  authRole: AssistantRole,
): boolean {
  if (authRole === 'guest') {
    return true; // Exploratory guidance only; workspace actions remain gated by authRole
  }
  if (authRole === 'admin') {
    return focus === 'admin' || focus === 'guru_mapel' || focus === 'wali_kelas';
  }
  // Signed-in teacher cannot elevate to admin features
  return focus === 'guru_mapel' || focus === 'wali_kelas';
}

export function getRoleFocusDisplayName(focus: ConversationalRoleFocus): string {
  switch (focus) {
    case 'admin':
      return 'Admin Sekolah';
    case 'wali_kelas':
      return 'Wali Kelas';
    case 'guru_mapel':
      return 'Guru Mata Pelajaran';
    default:
      return 'Pengguna';
  }
}

export function buildGreetingMessageContent(
  context: AssistantContext,
  resolution: RoleResolutionResult,
  activeFocus: ConversationalRoleFocus,
): {
  content: string;
  choices: MessageChoice[];
  isRolePrompt: boolean;
} {
  const cleanName = context.userName?.trim();
  const salutation = cleanName ? `Bapak/Ibu ${cleanName}` : 'Bapak/Ibu';

  if (!resolution.isAutoDetected) {
    return {
      isRolePrompt: true,
      content:
        `Halo ${salutation}! 👋\n\n` +
        `Selamat datang di **Asisten e-Rapor**.\n\n` +
        `Saya siap mendampingi Bapak/Ibu mulai dari masuk akun, pengelolaan data, penginputan nilai, pengaturan rapor, hingga mengatasi kendala teknis langkah demi langkah.\n\n` +
        `Agar saya bisa memberikan panduan yang tepat sesuai kebutuhan, boleh saya tahu Bapak/Ibu menggunakan aplikasi e-Rapor sebagai apa?`,
      choices: [
        {
          id: 'role-guru-mapel',
          label: 'Guru Mata Pelajaran',
          type: 'select_role',
          payload: 'guru_mapel',
        },
        {
          id: 'role-wali-kelas',
          label: 'Wali Kelas',
          type: 'select_role',
          payload: 'wali_kelas',
        },
        {
          id: 'role-admin',
          label: 'Admin Sekolah',
          type: 'select_role',
          payload: 'admin',
        },
        {
          id: 'guide-login-now',
          label: 'Bantu saya masuk / verifikasi akun dulu',
          type: 'start_guide',
          payload: 'guide-guest-login-verifikasi',
        },
      ],
    };
  }

  if (resolution.authRole === 'admin') {
    const contextTabLabel = context.activeTab ? ` di menu **${getTabName(context.activeTab)}**` : '';
    return {
      isRolePrompt: false,
      content:
        `Halo ${salutation}! 👋\n\n` +
        `Saya melihat Bapak/Ibu sedang masuk sebagai **Admin Sekolah**${contextTabLabel}.\n\n` +
        `Saya siap mendampingi Bapak/Ibu untuk pengaturan sekolah & bobot nilai, pengelolaan data siswa (termasuk impor Excel), manajemen mata pelajaran, penugasan guru di **Kelola Guru**, pemeriksaan leger di **Panel Admin**, maupun penyelesaian kendala.\n\n` +
        `Apa yang ingin Bapak/Ibu kerjakan sekarang?`,
      choices: getQuickRoleChoices('admin', 'admin'),
    };
  }

  // Signed-in teacher
  const focusText =
    activeFocus === 'wali_kelas'
      ? 'Guru / Wali Kelas'
      : 'Guru Mata Pelajaran';
  return {
    isRolePrompt: false,
    content:
      `Halo ${salutation}! 👋\n\n` +
      `Selamat datang di **Asisten e-Rapor**. Bapak/Ibu saat ini masuk dengan akun **${focusText}**.\n\n` +
      `Saya bisa mendampingi Bapak/Ibu mengisi dan menyimpan nilai di **Input Nilai**, membuat atau mengatur TP/KKTP/SLM mapel sendiri di **Atur Mapel**, memantau siswa remedial di **Analisis Nilai**, hingga mengisi **Ekstrakurikuler & Catatan Wali Kelas** dan mencetak **Rapor PDF**.\n\n` +
      `Apa yang sedang ingin Bapak/Ibu kerjakan hari ini?`,
    choices: [
      ...getQuickRoleChoices(activeFocus, 'teacher'),
      ...(activeFocus === 'guru_mapel'
        ? [
            {
              id: 'switch-wali-kelas',
              label: 'Saya juga ingin panduan Wali Kelas (Rapor PDF)',
              type: 'select_role' as const,
              payload: 'wali_kelas',
            },
          ]
        : [
            {
              id: 'switch-guru-mapel',
              label: 'Kembali ke panduan Guru Mata Pelajaran',
              type: 'select_role' as const,
              payload: 'guru_mapel',
            },
          ]),
    ],
  };
}

export function buildRoleSelectedReply(
  focus: ConversationalRoleFocus,
  authRole: AssistantRole,
  userName?: string,
): {
  content: string;
  choices: MessageChoice[];
  effectiveFocus: ConversationalRoleFocus;
} {
  const salutation = userName?.trim() ? `Bapak/Ibu ${userName.trim()}` : 'Bapak/Ibu';

  if (focus === 'admin' && authRole === 'teacher') {
    return {
      effectiveFocus: 'guru_mapel',
      content:
        `Terima kasih atas konfirmasinya, ${salutation}.\n\n` +
        `Saat ini akun yang aktif login berstatus **Guru**, sehingga menu khusus Admin (**Siswa**, **Pengaturan**, **Kelola Guru**, dan **Panel Admin**) dibatasi oleh sistem sekolah dan hanya dapat diakses menggunakan akun **Admin Sekolah**.\n\n` +
        `Namun saya tetap bisa mendampingi pekerjaan Bapak/Ibu sebagai Guru (menginput nilai, mengatur mapel sendiri, analisis nilai, atau mengisi catatan & cetak **Rapor PDF**), atau membantu menjelaskan apa yang perlu dimintakan ke Admin sekolah.`,
      choices: getQuickRoleChoices('guru_mapel', 'teacher'),
    };
  }

  if (focus === 'admin') {
    return {
      effectiveFocus: 'admin',
      content:
        `Baik, ${salutation}. Saya akan mendampingi dari sisi **Admin Sekolah**.\n\n` +
        `Saya bisa membantu Bapak/Ibu langkah demi langkah untuk:\n` +
        `- Melengkapi **Identitas Sekolah**, **Bobot Nilai & KKM** di **Pengaturan**, serta **Tanda Tangan Rapor** di **Rapor PDF**\n` +
        `- Mengimpor atau mengelola daftar siswa di **Siswa**\n` +
        `- Mengatur daftar kelas/rombel, wali kelas, pendamping, dan ruang di **Kelas**\n` +
        `- Menyiapkan mata pelajaran, TP, KKTP, dan SLM di **Atur Mapel**\n` +
        `- Menugaskan mapel & kelas ke guru di **Kelola Guru**\n` +
        `- Memeriksa leger nilai & admin tambahan di **Panel Admin**\n\n` +
        `Silakan pilih pekerjaan yang ingin didampingi sekarang, atau tulis langsung kendala Bapak/Ibu.`,
      choices: getQuickRoleChoices('admin', authRole),
    };
  }

  if (focus === 'wali_kelas') {
    return {
      effectiveFocus: 'wali_kelas',
      content:
        `Baik, ${salutation}. Saya akan membantu dari sisi **Wali Kelas**.\n\n` +
        `Di aplikasi e-Rapor SD ini, tugas Wali Kelas berpusat pada menu **Rapor PDF** (sementara nama Wali Kelas tiap rombel diatur oleh Admin di **Pengaturan**). Saya bisa mendampingi Bapak/Ibu untuk:\n` +
        `- Memeriksa kelengkapan nilai dan nama penanda tangan rapor\n` +
        `- Mengisi **Ekstrakurikuler** dan **Catatan Wali Kelas**\n` +
        `- Menyimpan catatan rapor dengan aman dan mengunduh PDF per siswa atau satu kelas\n` +
        `- Mengatasi kendala PDF atau catatan yang tidak tersimpan\n\n` +
        `Apa yang ingin Bapak/Ibu kerjakan terlebih dahulu?`,
      choices: getQuickRoleChoices('wali_kelas', authRole),
    };
  }

  return {
    effectiveFocus: 'guru_mapel',
    content:
      `Baik, ${salutation}. Saya akan membantu dari sisi **Guru Mata Pelajaran**.\n\n` +
      `Saya bisa mendampingi Bapak/Ibu secara bertahap untuk:\n` +
      `- Menginput & menyimpan nilai siswa (Absensi, Sikap, TP/KKTP, SLM, dan SAS)\n` +
      `- Membuat atau mengatur mapel, rombel, dan jumlah TP/KKTP/SLM\n` +
      `- Memeriksa siswa remedial di **Analisis Nilai**\n` +
      `- Mengatasi nilai yang tidak muncul atau tidak tersimpan\n\n` +
      `Apa yang sedang ingin Bapak/Ibu kerjakan hari ini?`,
    choices: getQuickRoleChoices('guru_mapel', authRole),
  };
}

export function getQuickRoleChoices(
  focus: ConversationalRoleFocus,
  authRole: AssistantRole,
): MessageChoice[] {
  if (focus === 'admin' && (authRole === 'admin' || authRole === 'guest')) {
    return [
      {
        id: 'act-admin-setup',
        label: 'Panduan Pengaturan Awal & Bobot (100%)',
        type: 'start_guide',
        payload: 'guide-admin-setup-awal',
      },
      {
        id: 'act-admin-import',
        label: 'Panduan Impor Siswa dari Excel (.xlsx)',
        type: 'start_guide',
        payload: 'guide-admin-impor-siswa',
      },
      {
        id: 'act-admin-teachers',
        label: 'Panduan Menugaskan Mapel ke Guru',
        type: 'start_guide',
        payload: 'guide-admin-kelola-guru',
      },
      {
        id: 'act-admin-ts-import',
        label: 'Mengatasi Impor / Pengaturan Gagal',
        type: 'start_troubleshooting',
        payload: 'ts-impor-siswa-gagal',
      },
    ];
  }

  if (focus === 'wali_kelas') {
    return [
      {
        id: 'act-wali-rapor',
        label: 'Panduan Isi Catatan, Ekskul & Cetak Rapor PDF',
        type: 'start_guide',
        payload: 'guide-wali-rapor',
      },
      {
        id: 'act-wali-rekap',
        label: 'Panduan Unduh Rekap Excel Semua Kelas',
        type: 'start_guide',
        payload: 'guide-ekspor-rekap',
      },
      {
        id: 'act-wali-ts',
        label: 'Kendala Catatan / Tanda Tangan Rapor Kosong',
        type: 'start_troubleshooting',
        payload: 'ts-rapor-catatan-pdf-kendala',
      },
    ];
  }

  return [
    {
      id: 'act-guru-input',
      label: 'Panduan Mengisi & Menyimpan Nilai Siswa',
      type: 'start_guide',
      payload: 'guide-guru-input-nilai',
    },
    {
      id: 'act-guru-mapel',
      label: 'Panduan Atur Mapel, TP, KKTP & SLM',
      type: 'start_guide',
      payload: 'guide-guru-atur-mapel',
    },
    {
      id: 'act-guru-analisis',
      label: 'Panduan Cek Siswa Remedial (Analisis Nilai)',
      type: 'start_guide',
      payload: 'guide-analisis-remedial',
    },
    {
      id: 'act-guru-ts-save',
      label: 'Mengatasi Nilai Tidak Muncul / Tidak Tersimpan',
      type: 'start_troubleshooting',
      payload: 'ts-nilai-tidak-tersimpan',
    },
  ];
}

function getTabName(tab: AssistantTabId): string {
  const map: Record<AssistantTabId, string> = {
    gradebook: 'Input Nilai',
    analytics: 'Analisis Nilai',
    subjects: 'Atur Mapel',
    rapor: 'Rapor PDF',
    students: 'Siswa',
    classes: 'Kelas',
    settings: 'Pengaturan',
    teachers: 'Kelola Guru',
    admin: 'Panel Admin',
    dapodik: 'Data Pokok',
  };
  return map[tab] || 'Ruang Kerja';
}
