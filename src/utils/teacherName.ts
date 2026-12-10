import type { SubjectInfo } from '../types/rapor';

/**
 * Canonical Indonesian front titles (gelar depan) keyed by dot/space-stripped lowercase.
 */
const PREFIX_TITLES: Record<string, string> = {
  prof: 'Prof.',
  dr: 'Dr.',
  drs: 'Drs.',
  dra: 'Dra.',
  drg: 'drg.',
  drh: 'drh.',
  ir: 'Ir.',
  h: 'H.',
  hj: 'Hj.',
  kh: 'K.H.',
  tgh: 'T.G.H.',
  tgk: 'Tgk.',
  ust: 'Ust.',
  ustz: 'Ustz.',
  pdt: 'Pdt.',
  rm: 'R.M.',
  ra: 'R.A.',
  rr: 'R.R.',
  krt: 'K.R.T.',
  kp: 'K.P.',
  kph: 'K.P.H.',
  apt: 'apt.',
  ns: 'Ns.',
};

/**
 * Canonical Indonesian & international back titles (gelar belakang) keyed by
 * dot/space/hyphen-stripped lowercase.
 */
const SUFFIX_TITLES: Record<string, string> = {
  // Diploma (D1 - D4)
  ap: 'A.P.',
  ama: 'A.Ma.',
  amapd: 'A.Ma.Pd.',
  amapdsd: 'A.Ma.Pd.SD.',
  amapdor: 'A.Ma.Pd.OR.',
  amapust: 'A.Ma.Pust.',
  amap: 'A.Ma.P.',
  amd: 'A.Md.',
  amdkeb: 'A.Md.Keb.',
  amdkep: 'A.Md.Kep.',
  amdkom: 'A.Md.Kom.',
  amdak: 'A.Md.Ak.',
  amdfarm: 'A.Md.Farm.',
  amdpar: 'A.Md.Par.',
  amdt: 'A.Md.T.',
  amdpd: 'A.Md.Pd.',
  amdli: 'A.Md.Li.',
  amdkes: 'A.Md.Kes.',
  amdgz: 'A.Md.Gz.',
  str: 'S.Tr.',
  strkom: 'S.Tr.Kom.',
  strt: 'S.Tr.T.',
  strak: 'S.Tr.Ak.',
  strkes: 'S.Tr.Kes.',
  strkeb: 'S.Tr.Keb.',
  strkep: 'S.Tr.Kep.',
  strpar: 'S.Tr.Par.',
  strsos: 'S.Tr.Sos.',
  strsn: 'S.Tr.Sn.',
  strp: 'S.Tr.P.',
  strpel: 'S.Tr.Pel.',
  sst: 'S.S.T.',
  sstp: 'S.STP.',

  // Sarjana (S1)
  spd: 'S.Pd.',
  spdi: 'S.Pd.I.',
  spdsd: 'S.Pd.SD.',
  spdaud: 'S.Pd.AUD.',
  spdk: 'S.Pd.K.',
  spdh: 'S.Pd.H.',
  spdb: 'S.Pd.B.',
  spdor: 'S.Pd.OR.',
  spdjas: 'S.Pd.Jas.',
  spdsi: 'S.Pd.Si.',
  spdt: 'S.Pd.T.',
  spds: 'S.Pd.S.',
  spdkom: 'S.Pd.Kom.',
  sag: 'S.Ag.',
  sh: 'S.H.',
  shi: 'S.H.I.',
  shum: 'S.Hum.',
  ss: 'S.S.',
  se: 'S.E.',
  sei: 'S.E.I.',
  sesy: 'S.E.Sy.',
  sak: 'S.Ak.',
  sm: 'S.M.',
  sab: 'S.A.B.',
  sap: 'S.A.P.',
  sip: 'S.I.P.',
  sipol: 'S.I.Pol.',
  sikom: 'S.I.Kom.',
  skom: 'S.Kom.',
  ssi: 'S.Si.',
  st: 'S.T.',
  stp: 'S.T.P.',
  sp: 'S.P.',
  spt: 'S.Pt.',
  spi: 'S.Pi.',
  shut: 'S.Hut.',
  ssos: 'S.Sos.',
  ssosi: 'S.Sos.I.',
  spsi: 'S.Psi.',
  sfil: 'S.Fil.',
  sfili: 'S.Fil.I.',
  sth: 'S.Th.',
  sthi: 'S.Th.I.',
  stheol: 'S.Th.',
  sor: 'S.Or.',
  ssn: 'S.Sn.',
  sds: 'S.Ds.',
  sars: 'S.Ars.',
  sked: 'S.Ked.',
  skg: 'S.KG.',
  skh: 'S.KH.',
  skep: 'S.Kep.',
  skeb: 'S.Keb.',
  skm: 'S.K.M.',
  sfarm: 'S.Farm.',
  sgz: 'S.Gz.',
  sstat: 'S.Stat.',
  smat: 'S.Mat.',
  sgeo: 'S.Geo.',
  skp: 'S.Kp.',
  spust: 'S.Pust.',
  siip: 'S.I.I.P.',
  sii: 'S.I.I.',
  spar: 'S.Par.',
  spwk: 'S.P.W.K.',
  slh: 'S.L.H.',
  sbiot: 'S.Biot.',
  sli: 'S.Li.',
  slink: 'S.Ling.',
  sling: 'S.Ling.',
  sikl: 'S.I.K.',
  sik: 'S.I.K.',
  sipi: 'S.I.P.',
  skes: 'S.Kes.',
  sadm: 'S.Adm.',
  sbd: 'S.Bd.',
  sksi: 'S.K.Si.',
  lc: 'Lc.',

  // Profesi & Sertifikasi
  gr: 'Gr.',
  ns: 'Ns.',
  apt: 'Apt.',
  ak: 'Ak.',
  ca: 'CA.',
  cpa: 'CPA.',
  psi: 'Psi.',
  bd: 'Bd.',
  bdn: 'Bdn.',
  ipm: 'IPM.',
  ipu: 'IPU.',
  ipp: 'IPP.',
  iai: 'IAI.',
  ars: 'Ars.',
  spog: 'Sp.OG.',
  spa: 'Sp.A.',
  sppd: 'Sp.PD.',
  spb: 'Sp.B.',
  spm: 'Sp.M.',
  spjp: 'Sp.JP.',
  spkk: 'Sp.KK.',
  spkj: 'Sp.KJ.',
  spn: 'Sp.N.',
  span: 'Sp.An.',
  sprad: 'Sp.Rad.',
  spthtkl: 'Sp.THT-KL.',

  // Magister (S2)
  mpd: 'M.Pd.',
  mpdi: 'M.Pd.I.',
  mpdk: 'M.Pd.K.',
  mpdh: 'M.Pd.H.',
  mpdb: 'M.Pd.B.',
  mpdor: 'M.Pd.OR.',
  mpdt: 'M.Pd.T.',
  mpdsi: 'M.Pd.Si.',
  mag: 'M.Ag.',
  mh: 'M.H.',
  mhi: 'M.H.I.',
  mhum: 'M.Hum.',
  mkn: 'M.Kn.',
  mm: 'M.M.',
  me: 'M.E.',
  mei: 'M.E.I.',
  mesy: 'M.E.Sy.',
  mak: 'M.Ak.',
  mba: 'M.B.A.',
  mab: 'M.A.B.',
  map: 'M.A.P.',
  mip: 'M.I.P.',
  mikom: 'M.I.Kom.',
  mkom: 'M.Kom.',
  msi: 'M.Si.',
  msc: 'M.Sc.',
  mt: 'M.T.',
  mtp: 'M.T.P.',
  mp: 'M.P.',
  mpt: 'M.Pt.',
  mpi: 'M.Pi.',
  mhut: 'M.Hut.',
  msos: 'M.Sos.',
  mpsi: 'M.Psi.',
  mfil: 'M.Fil.',
  mth: 'M.Th.',
  mor: 'M.Or.',
  msn: 'M.Sn.',
  mds: 'M.Ds.',
  mars: 'M.A.R.S.',
  mkes: 'M.Kes.',
  mkep: 'M.Kep.',
  mkeb: 'M.Keb.',
  mkm: 'M.K.M.',
  mfarm: 'M.Farm.',
  mgz: 'M.Gz.',
  mstat: 'M.Stat.',
  mmat: 'M.Mat.',
  mgeo: 'M.Geo.',
  mpust: 'M.Pust.',
  mpar: 'M.Par.',
  med: 'M.Ed.',
  meng: 'M.Eng.',
  mtech: 'M.Tech.',
  mapp: 'M.App.',
  ma: 'M.A.',
  ms: 'M.S.',
  llm: 'LL.M.',
  mph: 'M.P.H.',
  mpa: 'M.P.A.',
  mppm: 'M.P.P.M.',
  mbiomed: 'M.Biomed.',
  mhan: 'M.Han.',
  mling: 'M.Ling.',
  madm: 'M.Adm.',
  msiip: 'M.Si.',

  // Doktor / Internasional (S3 & Bachelor luar negeri)
  phd: 'Ph.D.',
  edd: 'Ed.D.',
  dba: 'D.B.A.',
  dsc: 'D.Sc.',
  dphil: 'D.Phil.',
  md: 'M.D.',
  ba: 'B.A.',
  bsc: 'B.Sc.',
  bed: 'B.Ed.',
  bba: 'B.B.A.',
  beng: 'B.Eng.',
};

/**
 * Short 2-letter keys that could plausibly be a real name/initial unless written with a dot,
 * after a comma, or after another already-recognized suffix title.
 */
const AMBIGUOUS_WITHOUT_SIGNAL = new Set([
  'ap',
  'ba',
  'sh',
  'ss',
  'se',
  'sm',
  'st',
  'sp',
  'ak',
  'ca',
  'bd',
  'ns',
  'mh',
  'mm',
  'me',
  'mt',
  'mp',
  'ma',
  'ms',
  'md',
  'lc',
  'gr',
]);

const LOWERCASE_NAME_PARTICLES = new Set(['bin', 'binti', 'bt', 'al', 'el', 'van', 'de', 'da']);

const SORTED_SUFFIX_KEYS = Object.keys(SUFFIX_TITLES).sort((a, b) => b.length - a.length);

function normalizeKey(token: string): string {
  return token.toLowerCase().replace(/[^a-z]/g, '');
}

/**
 * Splits glued suffix titles such as "S.Pd.Gr", "s.pd.m.pd", or "spdgr" into
 * their canonical array of suffix titles (e.g. ["S.Pd.", "Gr."]).
 */
function matchSuffixSequence(token: string, hasSignal: boolean): string[] | null {
  const cleaned = token.trim();
  if (!cleaned) return null;
  const key = normalizeKey(cleaned);
  if (!key) return null;
  const hasDot = cleaned.includes('.');

  // 1. Direct single title match
  if (SUFFIX_TITLES[key]) {
    if (AMBIGUOUS_WITHOUT_SIGNAL.has(key) && !hasDot && !hasSignal) {
      return null;
    }
    return [SUFFIX_TITLES[key]];
  }

  // 2. Glued multiple titles (e.g. "S.Pd.Gr", "S.Pd.M.Pd", "s.pd.i.m.pd")
  // Only split compound tokens when they contain dots OR have length >= 5
  // and every piece is a valid suffix title.
  if (hasDot || hasSignal || key.length >= 5) {
    const memo = new Map<number, string[] | null>();
    const solve = (idx: number, partsSoFar: number): string[] | null => {
      if (idx === key.length) return [];
      if (memo.has(idx)) return memo.get(idx) ?? null;

      for (const candidate of SORTED_SUFFIX_KEYS) {
        if (!key.startsWith(candidate, idx)) continue;
        // First part of an undotted glued string without comma must be a non-ambiguous >= 3 char title
        if (idx === 0 && !hasDot && !hasSignal && (candidate.length < 3 || AMBIGUOUS_WITHOUT_SIGNAL.has(candidate))) {
          continue;
        }
        // Prevent splitting normal words like "santos" into "s" + ...
        if (partsSoFar === 0 && candidate.length === key.length) continue;
        const rest = solve(idx + candidate.length, partsSoFar + 1);
        if (rest !== null) {
          const res = [SUFFIX_TITLES[candidate], ...rest];
          memo.set(idx, res);
          return res;
        }
      }
      memo.set(idx, null);
      return null;
    };

    const split = solve(0, 0);
    if (split && split.length >= 2) {
      return split;
    }
  }

  return null;
}

function capitalizeWord(word: string, isFirstNameWord: boolean): string {
  const clean = word.trim();
  if (!clean) return '';

  // Keep single-letter initials like "A." or "M."
  if (/^[a-zA-Z]\.$/.test(clean)) {
    return `${clean[0].toUpperCase()}.`;
  }

  const lower = clean.toLowerCase();
  if (!isFirstNameWord && LOWERCASE_NAME_PARTICLES.has(lower)) {
    return lower;
  }

  // Handle hyphenated or apostrophe names (e.g. "ma'ruf", "al-faruq")
  return clean
    .split(/([-'’])/)
    .map((segment, segIdx) => {
      if (segment === '-' || segment === "'" || segment === '’') return segment;
      if (!segment) return '';
      // If segment is after an apostrophe and only 1 char? No, keep lowercase after ' in Ma'ruf
      if (segIdx > 0) {
        const prevSep = clean.split(/([-'’])/)[segIdx - 1];
        if (prevSep === "'" || prevSep === '’') {
          return segment.toLowerCase();
        }
      }
      return segment[0].toUpperCase() + segment.slice(1).toLowerCase();
    })
    .join('');
}

/**
 * Formats a student name into clean Title Case (kapital hanya di huruf depan tiap kata),
 * preserving apostrophes, hyphens, middle initials, and lowercase connector particles (bin/binti).
 * Never converts the whole name to ALL CAPS.
 */
export function formatStudentName(raw: string): string {
  const trimmed = raw.trim().replace(/\s+/g, ' ');
  if (!trimmed) return '';
  return trimmed
    .split(' ')
    .filter(Boolean)
    .map((word, idx) => capitalizeWord(word, idx === 0))
    .join(' ');
}

/**
 * Combines adjacent space-separated dotted/short title fragments like
 * ["S.", "Pd.", "I."] -> ["S.Pd.I."] or ["K.", "H."] -> ["K.H."].
 */
function mergeSpacedTitleFragments(tokens: string[], isPrefixRegion: boolean): string[] {
  const merged: string[] = [];
  let i = 0;
  while (i < tokens.length) {
    let matchedLen = 1;
    let matchedCombined = tokens[i];

    // Try merging up to 4 adjacent tokens (e.g. A. Ma. Pd. SD)
    const maxWindow = Math.min(4, tokens.length - i);
    for (let win = maxWindow; win >= 2; win--) {
      const slice = tokens.slice(i, i + win);
      // Only merge if at least one token has a dot or is short (<= 4 letters)
      const looksFragmented = slice.every(
        (t) => t.includes('.') || normalizeKey(t).length <= 4,
      );
      if (!looksFragmented) continue;

      const combinedKey = slice.map(normalizeKey).join('');
      if (isPrefixRegion) {
        // Only merge single-letter prefix fragments (e.g. "K." + "H." -> "K.H.", "T." + "G." + "H." -> "T.G.H.")
        // so separate complete titles like "Dr." + "H." never merge into "drh.".
        const allSingleLetters = slice.every((t) => normalizeKey(t).length === 1);
        if (allSingleLetters && PREFIX_TITLES[combinedKey]) {
          const hasDot = slice.some((t) => t.includes('.'));
          if (hasDot || combinedKey === 'kh' || combinedKey === 'tgh') {
            matchedLen = win;
            matchedCombined = slice.join('.');
            break;
          }
        }
      } else {
        if (SUFFIX_TITLES[combinedKey]) {
          const hasDot = slice.some((t) => t.includes('.'));
          const firstKey = normalizeKey(slice[0]);
          // Allow merging e.g. "S" "Pd" or "S." "Pd." "SD" or "M" "Pd" or "A" "Ma" "Pd"
          const startsLikeDegree =
            hasDot || firstKey === 's' || firstKey === 'm' || firstKey === 'a' || firstKey === 'b' || firstKey === 'ph';
          if (startsLikeDegree) {
            matchedLen = win;
            matchedCombined = slice.join('.');
            break;
          }
        }
      }
    }

    merged.push(matchedCombined);
    i += matchedLen;
  }
  return merged;
}

/**
 * Autocorrects Indonesian academic, professional, and religious titles (gelar depan & belakang)
 * as well as name capitalization and punctuation per EYD V / PUEBI.
 *
 * Examples:
 * - "budi santoso spd" -> "Budi Santoso, S.Pd."
 * - "dr h ahmad fauzi, s.pd.i, m.pd" -> "Dr. H. Ahmad Fauzi, S.Pd.I., M.Pd."
 * - "siti aminah s.pd.sd gr" -> "Siti Aminah, S.Pd.SD., Gr."
 * - "prof. dr. hj. ratna sari, s. pd., m. pd." -> "Prof. Dr. Hj. Ratna Sari, S.Pd., M.Pd."
 */
export function formatTeacherNameWithTitles(raw: string): string {
  const trimmed = raw.trim();
  if (!trimmed) return '';

  // Never mangle email addresses
  if (/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(trimmed)) {
    return trimmed;
  }

  // Normalize punctuation spacing:
  // - Collapse repeated commas/spaces
  // - Keep commas as explicit separators between name & suffix titles
  const normalized = trimmed
    .replace(/\s*,\s*/g, ' , ')
    .replace(/\.{2,}/g, '.')
    .replace(/\s+/g, ' ')
    .trim();

  // Split by comma segments: first segment contains [prefix titles] + [person name] + [optional comma-less suffix titles]
  // Subsequent segments contain suffix titles (or rarely extra name parts if user misused comma)
  const commaSegments = normalized
    .split(/\s*,\s*/)
    .map((s) => s.trim())
    .filter(Boolean);

  if (commaSegments.length === 0) return '';

  const firstTokensRaw = commaSegments[0].split(/\s+/).filter(Boolean);

  // Step 1: Extract prefix titles from the start of the first segment
  const firstTokensPrefixMerged = mergeSpacedTitleFragments(firstTokensRaw, true);
  const prefixes: string[] = [];
  let cursor = 0;

  while (cursor < firstTokensPrefixMerged.length) {
    const tok = firstTokensPrefixMerged[cursor];
    const key = normalizeKey(tok);
    const hasDot = tok.includes('.');
    const canonicalPrefix = PREFIX_TITLES[key];

    if (!canonicalPrefix) break;

    // Require at least one remaining token after the prefix so a standalone word isn't forced unless dotted
    const remainingCount = firstTokensPrefixMerged.length - cursor - 1;
    if (remainingCount === 0 && !hasDot) break;

    // Single-letter "H" at start is always Haji if followed by a name (e.g. "H Budi", "H. Budi")
    // "apt" / "ns" at start only if dotted or lowercase/standard prefix before a name
    if ((key === 'ra' || key === 'rm' || key === 'rr' || key === 'kp') && !hasDot) {
      break;
    }

    // Preserve lowercase "dr." only if explicitly typed lowercase "dr." and NOT preceded by "Prof."
    if (key === 'dr' && tok === 'dr.' && prefixes.length === 0) {
      prefixes.push('dr.');
    } else {
      prefixes.push(canonicalPrefix);
    }
    cursor++;
  }

  // Step 2: From remaining tokens in segment 0, merge spaced suffix fragments (e.g. "S. Pd. I")
  // and peel recognized suffix titles from the right end of segment 0.
  const remainingFirstTokens = mergeSpacedTitleFragments(
    firstTokensPrefixMerged.slice(cursor),
    false,
  );

  const trailingSuffixesFromFirst: string[] = [];
  let nameEndIdx = remainingFirstTokens.length;

  // Scan backwards from the end of segment 0 to catch titles written without a comma
  // e.g. "Budi Santoso s.pd gr" -> peels "gr" (Wait: "gr" is after "s.pd"!)
  // So do a smart right-to-left scan AND also check if a sequence from some index k..end are ALL suffix titles!
  for (let startIdx = 1; startIdx < remainingFirstTokens.length; startIdx++) {
    const tail = remainingFirstTokens.slice(startIdx);
    const parsedTail: string[] = [];
    let allMatched = true;

    for (let j = 0; j < tail.length; j++) {
      // Once the first token in the tail matches an unambiguous title, subsequent tokens have signal!
      const hasSignal = j > 0 || commaSegments.length > 1;
      const matched = matchSuffixSequence(tail[j], hasSignal);
      if (!matched) {
        allMatched = false;
        break;
      }
      parsedTail.push(...matched);
    }

    if (allMatched && parsedTail.length > 0) {
      nameEndIdx = startIdx;
      trailingSuffixesFromFirst.push(...parsedTail);
      break;
    }
  }

  const nameTokens = remainingFirstTokens.slice(0, nameEndIdx);
  const formattedNameWords = nameTokens.map((w, idx) => capitalizeWord(w, idx === 0));

  // Step 3: Parse all subsequent comma segments as suffix titles
  const suffixes: string[] = [...trailingSuffixesFromFirst];
  for (let segIdx = 1; segIdx < commaSegments.length; segIdx++) {
    const rawSegTokens = commaSegments[segIdx].split(/\s+/).filter(Boolean);
    const mergedSegTokens = mergeSpacedTitleFragments(rawSegTokens, false);

    for (const tok of mergedSegTokens) {
      const matched = matchSuffixSequence(tok, true);
      if (matched) {
        suffixes.push(...matched);
      } else {
        // Unknown custom degree/credential after comma: clean punctuation & preserve sensibly
        const cleanTok = tok.trim();
        if (cleanTok) {
          suffixes.push(cleanTok);
        }
      }
    }
  }

  // Deduplicate exact repeated titles while preserving order
  const uniquePrefixes = Array.from(new Set(prefixes));
  const uniqueSuffixes = Array.from(new Set(suffixes));

  const mainPart = [...uniquePrefixes, ...formattedNameWords].join(' ').trim();
  if (!mainPart) {
    return uniqueSuffixes.join(', ');
  }
  if (uniqueSuffixes.length === 0) {
    return mainPart;
  }
  return `${mainPart}, ${uniqueSuffixes.join(', ')}`;
}

export function isEmailLike(value?: string | null): boolean {
  if (!value) return false;
  return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(value.trim());
}

export function getRememberedTeacherNameKey(uid: string): string {
  return `erapor_teacher_name_${uid}`;
}

export function loadRememberedTeacherName(uid?: string): string {
  if (!uid || typeof window === 'undefined') return '';
  try {
    const stored = window.localStorage.getItem(getRememberedTeacherNameKey(uid));
    return stored ? formatTeacherNameWithTitles(stored) : '';
  } catch {
    return '';
  }
}

export function saveRememberedTeacherName(uid: string | undefined, teacherName: string): void {
  if (!uid || typeof window === 'undefined') return;
  const formatted = formatTeacherNameWithTitles(teacherName);
  if (!formatted || isEmailLike(formatted)) return;
  try {
    window.localStorage.setItem(getRememberedTeacherNameKey(uid), formatted);
  } catch {
    // Ignore storage quota errors
  }
}

export interface AutoTeacherNameInput {
  isTeacherSignedIn: boolean;
  isAdmin?: boolean;
  currentUserUid?: string;
  accountDisplayName?: string | null;
  savedSubjects: SubjectInfo[];
  draftSubjects?: SubjectInfo[];
  rememberedName?: string | null;
}

/**
 * Resolves the best teacher name to auto-fill when the user is signed in.
 * Priority:
 * 1. Most recent non-empty teacherName from subjects authored by this user (drafts, then saved).
 * 2. Remembered teacherName stored for this user account.
 * 3. Non-admin fallback: non-empty teacherName from any of the user's own visible subjects.
 * 4. Signed-in account displayName (never dumping raw email addresses).
 */
export function resolveAutoTeacherName(input: AutoTeacherNameInput): string {
  if (!input.isTeacherSignedIn) return '';

  const allDrafts = input.draftSubjects || [];
  const allSaved = input.savedSubjects || [];
  const uid = input.currentUserUid;

  const findAuthoredTeacher = (list: SubjectInfo[]): string => {
    if (!uid) return '';
    for (let i = list.length - 1; i >= 0; i--) {
      const sub = list[i];
      if (sub.authorId === uid && sub.teacherName?.trim() && !isEmailLike(sub.teacherName)) {
        return formatTeacherNameWithTitles(sub.teacherName);
      }
    }
    return '';
  };

  const fromDraftAuthored = findAuthoredTeacher(allDrafts);
  if (fromDraftAuthored) return fromDraftAuthored;

  const fromSavedAuthored = findAuthoredTeacher(allSaved);
  if (fromSavedAuthored) return fromSavedAuthored;

  if (input.rememberedName?.trim() && !isEmailLike(input.rememberedName)) {
    return formatTeacherNameWithTitles(input.rememberedName);
  }

  // If non-admin (or single-user workspace where subjects have no authorId yet),
  // reuse teacherName from an existing subject they created.
  const findFallbackSubjectTeacher = (list: SubjectInfo[]): string => {
    for (let i = list.length - 1; i >= 0; i--) {
      const sub = list[i];
      if (
        (!input.isAdmin || !sub.authorId) &&
        sub.teacherName?.trim() &&
        !isEmailLike(sub.teacherName)
      ) {
        return formatTeacherNameWithTitles(sub.teacherName);
      }
    }
    return '';
  };

  const fromDraftAny = findFallbackSubjectTeacher(allDrafts);
  if (fromDraftAny) return fromDraftAny;

  const fromSavedAny = findFallbackSubjectTeacher(allSaved);
  if (fromSavedAny) return fromSavedAny;

  if (input.accountDisplayName?.trim() && !isEmailLike(input.accountDisplayName)) {
    return formatTeacherNameWithTitles(input.accountDisplayName);
  }

  return '';
}
