import {
  collection,
  deleteDoc,
  doc,
  getDocs,
  serverTimestamp,
  setDoc,
  writeBatch,
} from 'firebase/firestore';
import { auth, db, handleFirestoreError, OperationType } from '../firebase';
import type { DapodikState } from '../types/dapodik';
import {
  DAPODIK_SECTIONS,
  diffChangedDapodikSections,
  extractDapodikSectionPayload,
  mergeDapodikCloudDocsIntoState,
  stripUndefinedForFirestore,
  type DapodikSectionId,
} from '../utils/dapodikEngine';
import { sanitizeDocIdSegment, validateCloudActorUid } from '../utils/grading';

export {
  DAPODIK_SECTIONS,
  diffChangedDapodikSections,
  extractDapodikSectionPayload,
  mergeDapodikCloudDocsIntoState,
  stripUndefinedForFirestore,
  type DapodikSectionId,
};

export const DAPODIK_SCHEMA_VERSION = 1;

function sanitizeSchoolId(raw: string): string {
  const cleaned = sanitizeDocIdSegment((raw || '').trim());
  return cleaned || 'main_school';
}

function getVerifiedActorUid(): string {
  const current = auth.currentUser;
  if (!current || !current.emailVerified) {
    throw new Error(
      'Sesi akun belum terverifikasi atau telah berakhir. Silakan login ulang dengan email terverifikasi.',
    );
  }
  return validateCloudActorUid(current.uid);
}

export async function loadCloudDapodikDocs(
  targetSchoolIdRaw: string,
): Promise<{
  hasCloudData: boolean;
  docsBySection: Partial<Record<DapodikSectionId, Record<string, unknown>>>;
}> {
  const schoolId = sanitizeSchoolId(targetSchoolIdRaw);
  const path = `schools/${schoolId}/dapodik`;
  try {
    const snap = await getDocs(collection(db, 'schools', schoolId, 'dapodik'));
    const docsBySection: Partial<Record<DapodikSectionId, Record<string, unknown>>> = {};
    snap.forEach((d) => {
      const id = d.id as DapodikSectionId;
      if (!DAPODIK_SECTIONS.includes(id)) return;
      const data = d.data();
      if (data && typeof data.payload === 'object' && data.payload !== null) {
        docsBySection[id] = data.payload as Record<string, unknown>;
      }
    });
    return {
      hasCloudData: Object.keys(docsBySection).length > 0,
      docsBySection,
    };
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, path);
  }
}

export async function saveCloudDapodikSection(
  targetSchoolIdRaw: string,
  section: DapodikSectionId,
  state: DapodikState,
): Promise<void> {
  const schoolId = sanitizeSchoolId(targetSchoolIdRaw);
  const actorUid = getVerifiedActorUid();
  const path = `schools/${schoolId}/dapodik/${section}`;
  try {
    await setDoc(doc(db, 'schools', schoolId, 'dapodik', section), {
      section,
      payload: extractDapodikSectionPayload(state, section),
      schemaVersion: DAPODIK_SCHEMA_VERSION,
      updatedBy: actorUid,
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

export async function saveCloudDapodikSections(
  targetSchoolIdRaw: string,
  state: DapodikState,
  sections: DapodikSectionId[] = [...DAPODIK_SECTIONS],
): Promise<void> {
  if (sections.length === 0) return;
  const schoolId = sanitizeSchoolId(targetSchoolIdRaw);
  const actorUid = getVerifiedActorUid();
  const path = `schools/${schoolId}/dapodik`;
  try {
    const batch = writeBatch(db);
    for (const section of sections) {
      batch.set(doc(db, 'schools', schoolId, 'dapodik', section), {
        section,
        payload: extractDapodikSectionPayload(state, section),
        schemaVersion: DAPODIK_SCHEMA_VERSION,
        updatedBy: actorUid,
        updatedAt: serverTimestamp(),
      });
    }
    await batch.commit();
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

export async function resetCloudDapodikData(targetSchoolIdRaw: string): Promise<void> {
  const schoolId = sanitizeSchoolId(targetSchoolIdRaw);
  getVerifiedActorUid();
  const path = `schools/${schoolId}/dapodik`;
  try {
    await Promise.all(
      DAPODIK_SECTIONS.map((section) =>
        deleteDoc(doc(db, 'schools', schoolId, 'dapodik', section)).catch(() => undefined),
      ),
    );
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}
