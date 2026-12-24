export function capitalizeSubjectName(name: string): string {
  return name.replace(/(^|[\s-])(\p{L})/gu, (_match, separator: string, letter: string) =>
    `${separator}${letter.toUpperCase()}`,
  );
}

export interface CanonicalSubjectField {
  key: string;
  label: string;
}

const CANONICAL_FIELD_ALIASES: Array<{
  key: string;
  label: string;
  aliases: string[];
}> = [
  {
    key: 'matematika',
    label: 'Matematika',
    aliases: ['matematika', 'mtk', 'mat', 'math', 'mathematics'],
  },
  {
    key: 'bahasa_indonesia',
    label: 'Bahasa Indonesia',
    aliases: ['bahasa indonesia', 'b indonesia', 'b indo', 'bindo', 'bin', 'bi', 'bhs indonesia'],
  },
  {
    key: 'pendidikan_pancasila',
    label: 'Pendidikan Pancasila',
    aliases: [
      'pendidikan pancasila',
      'pancasila',
      'ppkn',
      'pkn',
      'pendidikan kewarganegaraan',
      'pendidikan pancasila dan kewarganegaraan',
    ],
  },
  {
    key: 'ipas',
    label: 'IPAS',
    aliases: [
      'ipas',
      'ilmu pengetahuan alam dan sosial',
      'ipa dan ips',
      'ipa ips',
    ],
  },
  {
    key: 'ipa',
    label: 'IPA',
    aliases: ['ipa', 'ilmu pengetahuan alam', 'sains', 'science'],
  },
  {
    key: 'ips',
    label: 'IPS',
    aliases: ['ips', 'ilmu pengetahuan sosial'],
  },
  {
    key: 'pjok',
    label: 'PJOK',
    aliases: [
      'pjok',
      'penjas',
      'penjasorkes',
      'penjaskes',
      'olahraga',
      'pendidikan jasmani',
      'pendidikan jasmani olahraga dan kesehatan',
      'pendidikan jasmani olahraga kesehatan',
    ],
  },
  {
    key: 'pai',
    label: 'Pendidikan Agama Islam',
    aliases: [
      'pai',
      'paibp',
      'pabp',
      'pab',
      'agama islam',
      'pendidikan agama islam',
      'pendidikan agama islam dan budi pekerti',
      'pendidikan agama dan budi pekerti islam',
    ],
  },
  {
    key: 'agama_kristen',
    label: 'Pendidikan Agama Kristen',
    aliases: [
      'pak',
      'agama kristen',
      'pendidikan agama kristen',
      'pendidikan agama kristen dan budi pekerti',
    ],
  },
  {
    key: 'agama_katolik',
    label: 'Pendidikan Agama Katolik',
    aliases: [
      'agama katolik',
      'pendidikan agama katolik',
      'pendidikan agama katolik dan budi pekerti',
    ],
  },
  {
    key: 'agama_hindu',
    label: 'Pendidikan Agama Hindu',
    aliases: [
      'agama hindu',
      'pendidikan agama hindu',
      'pendidikan agama hindu dan budi pekerti',
    ],
  },
  {
    key: 'agama_buddha',
    label: 'Pendidikan Agama Buddha',
    aliases: [
      'agama buddha',
      'agama budha',
      'pendidikan agama buddha',
      'pendidikan agama budha',
      'pendidikan agama buddha dan budi pekerti',
    ],
  },
  {
    key: 'agama_khonghucu',
    label: 'Pendidikan Agama Khonghucu',
    aliases: [
      'agama khonghucu',
      'agama konghucu',
      'pendidikan agama khonghucu',
      'pendidikan agama khonghucu dan budi pekerti',
    ],
  },
  {
    key: 'bahasa_inggris',
    label: 'Bahasa Inggris',
    aliases: ['bahasa inggris', 'b inggris', 'bing', 'inggris', 'english', 'bhs inggris'],
  },
  {
    key: 'seni_budaya',
    label: 'Seni dan Budaya',
    aliases: [
      'seni budaya',
      'seni dan budaya',
      'sbdp',
      'sbk',
      'seni budaya dan prakarya',
      'seni budaya prakarya',
    ],
  },
  {
    key: 'seni_rupa',
    label: 'Seni Rupa',
    aliases: ['seni rupa', 'srupa'],
  },
  {
    key: 'seni_musik',
    label: 'Seni Musik',
    aliases: ['seni musik', 'smusik'],
  },
  {
    key: 'seni_tari',
    label: 'Seni Tari',
    aliases: ['seni tari', 'stari'],
  },
  {
    key: 'seni_teater',
    label: 'Seni Teater',
    aliases: ['seni teater', 'steater'],
  },
  {
    key: 'bahasa_jawa',
    label: 'Bahasa Jawa',
    aliases: ['bahasa jawa', 'b jawa', 'bjawa', 'bhs jawa', 'mulok bahasa jawa'],
  },
  {
    key: 'bahasa_sunda',
    label: 'Bahasa Sunda',
    aliases: ['bahasa sunda', 'b sunda', 'bsunda', 'bhs sunda', 'mulok bahasa sunda'],
  },
  {
    key: 'bahasa_arab',
    label: 'Bahasa Arab',
    aliases: ['bahasa arab', 'b arab', 'barab', 'bhs arab'],
  },
  {
    key: 'informatika',
    label: 'Informatika / TIK',
    aliases: ['informatika', 'tik', 'komputer', 'teknologi informasi dan komunikasi'],
  },
  {
    key: 'btq',
    label: 'BTQ',
    aliases: ['btq', 'bta', 'baca tulis al quran', 'baca tulis quran', 'baca tulis alquran'],
  },
];

const ALIAS_LOOKUP = new Map<string, CanonicalSubjectField>();
for (const entry of CANONICAL_FIELD_ALIASES) {
  for (const alias of entry.aliases) {
    ALIAS_LOOKUP.set(alias, { key: entry.key, label: entry.label });
  }
}

/**
 * Strips class/rombel/phase/grade/teacher qualifiers from a raw subject name
 * so "Matematika Kelas 4", "Matematika (4A)", "Matematika - Fase B", and "MTK"
 * all map cleanly to the same single subject field ("matematika").
 */
function stripSubjectQualifiers(raw: string): string {
  return raw
    .toLowerCase()
    // Remove parenthetical suffixes like "(4A)", "(Kelas 1)", "(Bu Ani)", "(Wajib)"
    .replace(/\([^)]*\)/g, ' ')
    // Normalize punctuation to spaces
    .replace(/[/\\|_,.;:&–—-]+/g, ' ')
    // Remove "kelas 1", "kelas 4a", "kls 2b", "tingkat 3", "fase a/b/c", "semester 1/2"
    .replace(/\b(kelas|kls|tingkat|fase|sem|semester|rombel)\s*[a-z0-9]+\b/gi, ' ')
    // Remove standalone rombel codes like "1a", "4b", "6c" or trailing single digits "1".."6" or Roman I..VI
    .replace(/\b[1-6][a-z]\b/gi, ' ')
    .replace(/\b(sd|wajib|pilihan|mulok|muatan lokal)\b/gi, ' ')
    .replace(/\s+\b([1-6]|i|ii|iii|iv|v|vi)\b\s*$/gi, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

export function getCanonicalSubjectField(
  name: string,
  code?: string,
): CanonicalSubjectField {
  const strippedName = stripSubjectQualifiers(name || '');
  if (strippedName) {
    const direct = ALIAS_LOOKUP.get(strippedName);
    if (direct) return direct;
  }

  const strippedCode = stripSubjectQualifiers(code || '');
  if (strippedCode) {
    const byCode = ALIAS_LOOKUP.get(strippedCode);
    if (byCode) {
      // Only let code match when name is empty OR also generic/matching that alias
      // (prevents e.g. a brand-new subject named "Bahasa Bali" with temp code "MP1" from misclassifying)
      if (!strippedName || ALIAS_LOOKUP.get(strippedName)?.key === byCode.key) {
        return byCode;
      }
      // If someone named it "Matematika Khusus" with code "MTK", code confirms bidang Matematika
      if (strippedName.includes(byCode.label.toLowerCase())) {
        return byCode;
      }
    }
  }

  // Also check if strippedName starts with a known canonical field name + extra qualifier
  // e.g., "matematika dasar", "matematika lanjutan" -> still bidang Matematika (only 1 per bidang)
  if (strippedName) {
    for (const entry of CANONICAL_FIELD_ALIASES) {
      for (const alias of entry.aliases) {
        if (alias.length >= 4 && strippedName.startsWith(`${alias} `)) {
          return { key: entry.key, label: entry.label };
        }
      }
    }
  }

  const fallbackBase = strippedName || strippedCode || (name || code || '').trim().toLowerCase();
  const slug = fallbackBase.replace(/[^a-z0-9]+/g, '_').replace(/^_+|_+$/g, '');
  return {
    key: slug || 'unknown',
    label: capitalizeSubjectName(fallbackBase || name || code || 'Mata Pelajaran'),
  };
}

export interface DuplicateSubjectFieldGroup<T extends { id: string; code: string; name: string }> {
  fieldKey: string;
  fieldLabel: string;
  reason: 'same_field' | 'same_code';
  subjects: T[];
}

/**
 * Finds all subject groups that violate the "1 subject per bidang/field" rule
 * (including duplicate codes or multiple entries in the same subject field like 2x Matematika).
 */
export function findDuplicateSubjectFieldGroups<
  T extends { id: string; code: string; name: string },
>(subjects: ReadonlyArray<T>): DuplicateSubjectFieldGroup<T>[] {
  const byField = new Map<string, { label: string; items: T[] }>();
  const byCode = new Map<string, T[]>();

  for (const s of subjects) {
    const cleanName = (s.name || '').trim();
    const cleanCode = (s.code || '').trim().toUpperCase();
    if (cleanName) {
      const field = getCanonicalSubjectField(cleanName, cleanCode);
      if (field.key && field.key !== 'unknown') {
        const bucket = byField.get(field.key) || { label: field.label, items: [] };
        bucket.items.push(s);
        byField.set(field.key, bucket);
      }
    }
    if (cleanCode) {
      const list = byCode.get(cleanCode) || [];
      list.push(s);
      byCode.set(cleanCode, list);
    }
  }

  const results: DuplicateSubjectFieldGroup<T>[] = [];
  const reportedPairs = new Set<string>();

  for (const [fieldKey, bucket] of byField.entries()) {
    if (bucket.items.length > 1) {
      results.push({
        fieldKey,
        fieldLabel: bucket.label,
        reason: 'same_field',
        subjects: bucket.items,
      });
      const pairSig = bucket.items
        .map((x) => x.id)
        .sort()
        .join('|');
      reportedPairs.add(pairSig);
    }
  }

  for (const [code, items] of byCode.entries()) {
    if (items.length > 1) {
      const pairSig = items
        .map((x) => x.id)
        .sort()
        .join('|');
      if (!reportedPairs.has(pairSig)) {
        results.push({
          fieldKey: `code_${code.toLowerCase()}`,
          fieldLabel: `Kode ${code}`,
          reason: 'same_code',
          subjects: items,
        });
      }
    }
  }

  return results;
}
