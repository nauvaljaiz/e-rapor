import { isTabAllowedForContext, type AssistantContext } from '../assistantKnowledge';
import { FAQ_CATALOG } from './faqCatalog';
import { GUIDES_CATALOG } from './guidesCatalog';
import { TROUBLESHOOTING_CATALOG } from './troubleshootingCatalog';
import type {
  ActiveGuideSession,
  ActiveTroubleshootingSession,
  ConversationalRoleFocus,
  FaqEntry,
  GuideDefinition,
  HelpCategoryId,
  TroubleshootingDefinition,
} from './types';

export type IntentMatchResult =
  | {
      kind: 'command_guide_next' | 'command_guide_prev' | 'command_guide_pause' | 'command_guide_cancel' | 'command_guide_resume' | 'command_create_todo';
    }
  | {
      kind: 'role_switch_request';
      requestedFocus: ConversationalRoleFocus;
    }
  | {
      kind: 'troubleshooting_match';
      troubleshooting: TroubleshootingDefinition;
      score: number;
    }
  | {
      kind: 'guide_match';
      guide: GuideDefinition;
      faq?: FaqEntry;
      score: number;
    }
  | {
      kind: 'faq_match';
      faq: FaqEntry;
      score: number;
    }
  | {
      kind: 'clarification';
      candidates: Array<{
        type: 'guide' | 'troubleshooting' | 'faq';
        id: string;
        label: string;
      }>;
    }
  | {
      kind: 'out_of_scope_unknown';
      suggestedCategories: HelpCategoryId[];
    };

function normalizeText(text: string): string {
  return text
    .toLowerCase()
    .replace(/[^\p{L}\p{N}\s./]/gu, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

function tokenize(text: string): string[] {
  return normalizeText(text)
    .split(' ')
    .filter((w) => w.length >= 2);
}

function scoreKeywords(
  normalizedQuery: string,
  queryTokens: string[],
  keywords: string[],
  title: string,
  extraPhrases: string[] = [],
): number {
  let score = 0;

  for (const kw of keywords) {
    const cleanKw = normalizeText(kw);
    if (!cleanKw) continue;
    if (normalizedQuery.includes(cleanKw)) {
      score += cleanKw.includes(' ') ? 16 : 9;
    } else {
      const kwTokens = cleanKw.split(' ');
      const overlap = kwTokens.filter((t) => queryTokens.includes(t)).length;
      if (overlap > 0) {
        score += overlap * 4;
      }
    }
  }

  const titleTokens = tokenize(title);
  for (const tok of queryTokens) {
    if (titleTokens.includes(tok)) score += 3;
  }

  for (const phrase of extraPhrases) {
    const cleanP = normalizeText(phrase);
    if (!cleanP) continue;
    if (normalizedQuery === cleanP) {
      score += 45;
    } else {
      const pTokens = tokenize(cleanP);
      const overlap = queryTokens.filter((t) => pTokens.includes(t)).length;
      if (pTokens.length > 0 && overlap >= Math.min(3, pTokens.length)) {
        score += overlap * 4;
      }
    }
  }

  return score;
}

const UNSUPPORTED_FEATURE_PATTERNS = [
  /kirim.*whatsapp/i,
  /\bwa\s+otomatis\b/i,
  /export.*word|\.docx/i,
  /sinkron.*dapodik/i,
  /erapor.*kemdikbud|kemendikdasmen.*langsung/i,
  /foto\s+profil\s+siswa/i,
  /tanda\s+tangan\s+digital\s+qr/i,
];

export function isExplicitlyUnsupportedRequest(query: string): boolean {
  return UNSUPPORTED_FEATURE_PATTERNS.some((p) => p.test(query));
}

export function matchUserIntent(params: {
  query: string;
  context: AssistantContext;
  roleFocus: ConversationalRoleFocus;
  activeGuide?: ActiveGuideSession | null;
  activeTroubleshooting?: ActiveTroubleshootingSession | null;
}): IntentMatchResult {
  const raw = params.query.trim();
  const normalized = normalizeText(raw);
  const tokens = tokenize(raw);

  // 1. Conversational control intents when a guide is active/paused
  if (params.activeGuide && (params.activeGuide.status === 'active' || params.activeGuide.status === 'paused')) {
    if (/^(lanjut|lanjutkan|berikutnya|step selanjutnya|selanjutnya)$/i.test(normalized)) {
      return { kind: 'command_guide_next' };
    }
    if (/^(sebelumnya|kembali|balik langkah)$/i.test(normalized)) {
      return { kind: 'command_guide_prev' };
    }
    if (/^(berhenti|jeda|nanti saja|hentikan sementara|pause|stop dulu)$/i.test(normalized)) {
      return { kind: 'command_guide_pause' };
    }
    if (/^(batal|batalkan|akhiri panduan|keluar panduan)$/i.test(normalized)) {
      return { kind: 'command_guide_cancel' };
    }
    if (/^(simpan.*to-?do|jadikan\s+to-?do|buat\s+to-?do|masukkan\s+daftar\s+kerja)$/i.test(normalized)) {
      return { kind: 'command_create_todo' };
    }
    if (
      params.activeGuide.status === 'paused' &&
      /(lanjutkan panduan|teruskan panduan|resume)/i.test(normalized)
    ) {
      return { kind: 'command_guide_resume' };
    }
  }

  if (/(simpan|jadikan|buat).*(to-?do|daftar\s+(pekerjaan|tugas))/i.test(normalized)) {
    return { kind: 'command_create_todo' };
  }

  // 2. Explicit role switch requests
  if (/(saya\s+(sebagai\s+)?wali\s+kelas|bantu.*wali\s+kelas|ganti.*wali\s+kelas)/i.test(normalized)) {
    return { kind: 'role_switch_request', requestedFocus: 'wali_kelas' };
  }
  if (/(saya\s+(sebagai\s+)?guru\s+mapel|ganti.*guru\s+mata\s+pelajaran)/i.test(normalized)) {
    return { kind: 'role_switch_request', requestedFocus: 'guru_mapel' };
  }
  if (/(saya\s+(sebagai\s+)?admin\b|ganti.*admin)/i.test(normalized)) {
    return { kind: 'role_switch_request', requestedFocus: 'admin' };
  }

  // 3. Explicit unsupported capability detection -> never hallucinate
  if (isExplicitlyUnsupportedRequest(normalized)) {
    return {
      kind: 'out_of_scope_unknown',
      suggestedCategories: ['rapor', 'pengelolaan_data', 'penggunaan'],
    };
  }

  const isProblemSignal =
    /(tidak|nggak|gak|belum|gagal|error|salah|kosong|hilang|terkunci|kenapa|mengapa|kendala|masalah|tidak muncul|tidak bisa|tidak tersimpan|tidak sesuai)/i.test(
      normalized,
    );

  // 4. Score Troubleshooting Catalog (filter to permitted or explainable entries)
  const tsScored = TROUBLESHOOTING_CATALOG.filter(
    (ts) => ts.allowedRoles.includes(params.context.role) || params.context.role === 'teacher',
  ).map((ts) => {
    let score = scoreKeywords(normalized, tokens, ts.keywords, ts.title, ts.symptoms);
    if (isProblemSignal) score += 8;
    if (params.context.activeTab && ts.targetTab === params.context.activeTab) score += 5;
    // Contextual follow-up: user asks "kalau nilainya kosong?" during gradebook guide
    if (
      params.activeGuide?.guideId === 'guide-guru-input-nilai' &&
      /kosong|tidak muncul|tidak tersimpan/i.test(normalized)
    ) {
      if (ts.id === 'ts-tabel-nilai-kosong' && /kosong|tidak muncul/i.test(normalized)) score += 14;
      if (ts.id === 'ts-nilai-tidak-tersimpan' && /tersimpan|hilang/i.test(normalized)) score += 14;
    }
    return { item: ts, score };
  });

  // 5. Score Guides Catalog
  const guideScored = GUIDES_CATALOG.map((guide) => {
    const allowed = guide.allowedRoles.includes(params.context.role);
    const guideKeywords = [
      guide.title,
      guide.summary,
      ...(guide.steps.map((s) => s.title)),
    ];
    let score = scoreKeywords(normalized, tokens, guideKeywords, guide.title);
    if (params.context.activeTab && guide.targetTab === params.context.activeTab) score += 4;
    if (guide.roleFocusHints?.includes(params.roleFocus)) score += 4;
    // Penalize admin-only guides when logged in as teacher unless specifically asked why
    if (!allowed && !isProblemSignal) score = Math.max(0, score - 8);
    return { item: guide, score };
  });

  // 6. Score FAQ Catalog
  const faqScored = FAQ_CATALOG.map((faq) => {
    const allowed = faq.allowedRoles.includes(params.context.role);
    let score = scoreKeywords(normalized, tokens, faq.keywords, faq.title, faq.questionVariants);
    if (params.context.activeTab && faq.tabHint === params.context.activeTab) score += 6;
    if (!allowed) score = Math.max(0, score - 8);
    return { item: faq, score };
  });

  tsScored.sort((a, b) => b.score - a.score);
  guideScored.sort((a, b) => b.score - a.score);
  faqScored.sort((a, b) => b.score - a.score);

  const topTs = tsScored[0];
  const topGuide = guideScored[0];
  const topFaq = faqScored[0];

  // Very low confidence across all sources -> honest unknown
  const bestOverallScore = Math.max(topTs?.score || 0, topGuide?.score || 0, topFaq?.score || 0);
  if (bestOverallScore < 10) {
    return {
      kind: 'out_of_scope_unknown',
      suggestedCategories: inferSuggestedCategories(normalized, params.context),
    };
  }

  // Troubleshooting wins when problem signal + strong match
  if (topTs && topTs.score >= 16 && (isProblemSignal || topTs.score >= (topFaq?.score || 0))) {
    // Check if there are multiple closely competing troubleshooting causes with ambiguous phrasing
    const secondTs = tsScored[1];
    if (secondTs && secondTs.score >= 14 && topTs.score - secondTs.score <= 3 && tokens.length <= 4) {
      return {
        kind: 'clarification',
        candidates: [
          { type: 'troubleshooting', id: topTs.item.id, label: topTs.item.title },
          { type: 'troubleshooting', id: secondTs.item.id, label: secondTs.item.title },
        ],
      };
    }
    return {
      kind: 'troubleshooting_match',
      troubleshooting: topTs.item,
      score: topTs.score,
    };
  }

  // Exact/strong FAQ match (possibly paired with a guide)
  if (topFaq && topFaq.score >= (topGuide?.score || 0)) {
    const secondFaq = faqScored[1];
    // Disambiguate if very short ambiguous query matches 2 distinct topics equally
    if (
      secondFaq &&
      secondFaq.score >= 14 &&
      topFaq.score - secondFaq.score <= 2 &&
      tokens.length <= 3
    ) {
      return {
        kind: 'clarification',
        candidates: [
          { type: 'faq', id: topFaq.item.id, label: topFaq.item.title },
          { type: 'faq', id: secondFaq.item.id, label: secondFaq.item.title },
        ],
      };
    }

    const linkedGuide = topFaq.item.relatedGuideId
      ? GUIDES_CATALOG.find((g) => g.id === topFaq.item.relatedGuideId)
      : undefined;

    // If user asked "panduan / langkah / cara" and a linked guide exists, still return faq_match with relatedGuideId so user gets quick answer + 1-click "Mulai Panduan Bertahap" & "Simpan sebagai To-Do"
    if (
      linkedGuide &&
      /(panduan|bimbing|langkah demi langkah|checklist)/i.test(normalized)
    ) {
      return {
        kind: 'guide_match',
        guide: linkedGuide,
        faq: topFaq.item,
        score: topFaq.score,
      };
    }

    return {
      kind: 'faq_match',
      faq: topFaq.item,
      score: topFaq.score,
    };
  }

  if (topGuide && topGuide.score >= 10) {
    return {
      kind: 'guide_match',
      guide: topGuide.item,
      score: topGuide.score,
    };
  }

  return {
    kind: 'out_of_scope_unknown',
    suggestedCategories: inferSuggestedCategories(normalized, params.context),
  };
}

function inferSuggestedCategories(
  normalized: string,
  context: AssistantContext,
): HelpCategoryId[] {
  if (/nilai|tp|slm|sas|kktp|remedial/i.test(normalized)) {
    return ['penilaian', 'troubleshooting', 'rapor'];
  }
  if (/rapor|pdf|ekskul|catatan/i.test(normalized)) {
    return ['rapor', 'penggunaan', 'troubleshooting'];
  }
  if (/siswa|excel|impor|ekspor|mapel/i.test(normalized)) {
    return ['pengelolaan_data', 'penilaian', 'troubleshooting'];
  }
  if (context.screen !== 'workspace' || /login|masuk|sandi|akun|admin|guru/i.test(normalized)) {
    return ['akun_pengaturan', 'penggunaan', 'troubleshooting'];
  }
  return ['penggunaan', 'penilaian', 'troubleshooting'];
}

export function filterAllowedActionsForContext(
  faq: FaqEntry,
  context: AssistantContext,
) {
  return (faq.suggestedActions || []).filter((action) =>
    isTabAllowedForContext(action.targetTab, context),
  );
}
