import {
  collection,
  deleteDoc,
  doc,
  getDoc,
  getDocs,
  limit,
  query,
  serverTimestamp,
  setDoc,
  Timestamp,
  updateDoc,
  where,
} from 'firebase/firestore';
import { db, handleFirestoreError, OperationType } from './firebase';
import {
  PatientContext,
  PrescriptionAnalysisResult,
  SavedPrescriptionRecord,
  SavedSymptomAssessment,
  SymptomAnalysisResult,
  UserProfile,
} from '../types/medner';

function clampStr(val: unknown, maxLen: number, fallback = ''): string {
  const s = typeof val === 'string' ? val.trim() : fallback;
  return s.slice(0, maxLen);
}

function clampList(arr: unknown, maxItems: number, maxLen: number): string[] {
  if (!Array.isArray(arr)) return [];
  return arr
    .filter((item): item is string => typeof item === 'string' && item.trim().length > 0)
    .slice(0, maxItems)
    .map((item) => item.trim().slice(0, maxLen));
}

function sanitizePatientContext(ctx: PatientContext): PatientContext {
  const validSex = ['female', 'male', 'other', 'prefer_not_to_say'].includes(ctx.sex)
    ? ctx.sex
    : 'prefer_not_to_say';
  const validPregnancy = [
    'not_applicable',
    'not_pregnant',
    'pregnant',
    'breastfeeding',
    'unsure',
  ].includes(ctx.pregnancyStatus)
    ? ctx.pregnancyStatus
    : 'not_applicable';
  const ageVal =
    typeof ctx.age === 'number' && Number.isInteger(ctx.age) && ctx.age >= 0 && ctx.age <= 125
      ? ctx.age
      : null;

  return {
    age: ageVal,
    sex: validSex,
    allergies: clampStr(ctx.allergies, 500),
    medicalHistory: clampStr(ctx.medicalHistory, 1000),
    pregnancyStatus: validPregnancy,
  };
}

function timestampToMs(val: unknown): number {
  if (val instanceof Timestamp) return val.toMillis();
  if (val && typeof val === 'object' && 'seconds' in val && typeof (val as { seconds: number }).seconds === 'number') {
    return (val as { seconds: number }).seconds * 1000;
  }
  return 0;
}

export function formatRecordDate(val: unknown): string {
  const ms = timestampToMs(val);
  if (!ms) return 'Just now';
  return new Intl.DateTimeFormat('en-US', {
    month: 'short',
    day: 'numeric',
    year: 'numeric',
    hour: 'numeric',
    minute: '2-digit',
  }).format(new Date(ms));
}

export async function loadUserProfile(uid: string): Promise<UserProfile | null> {
  const path = `users/${uid}`;
  try {
    const snap = await getDoc(doc(db, 'users', uid));
    if (!snap.exists()) return null;
    return snap.data() as UserProfile;
  } catch (error) {
    handleFirestoreError(error, OperationType.GET, path);
  }
}

export async function upsertUserProfile(
  uid: string,
  displayName: string,
  email: string,
  context: PatientContext,
): Promise<void> {
  const path = `users/${uid}`;
  const safeCtx = sanitizePatientContext(context);
  try {
    const ref = doc(db, 'users', uid);
    const existingSnap = await getDoc(ref);
    if (!existingSnap.exists()) {
      await setDoc(ref, {
        uid,
        displayName: clampStr(displayName, 120, 'MedNER User'),
        email: clampStr(email, 254),
        ...safeCtx,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    } else {
      await updateDoc(ref, {
        displayName: clampStr(displayName, 120, 'MedNER User'),
        email: clampStr(email, 254),
        ...safeCtx,
        updatedAt: serverTimestamp(),
      });
    }
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

export async function savePrescriptionRecord(
  uid: string,
  analysis: PrescriptionAnalysisResult,
  patientNotes = '',
): Promise<string> {
  const recordId = crypto.randomUUID();
  const path = `prescriptions/${recordId}`;
  try {
    const safeMeds = (analysis.medications ?? []).slice(0, 20).map((m) => ({
      name: clampStr(m.name, 160, 'Unnamed Medication'),
      dosage: clampStr(m.dosage, 120),
      frequency: clampStr(m.frequency, 120),
      duration: clampStr(m.duration, 120),
      purpose: clampStr(m.purpose, 300),
      precautions: clampStr(m.precautions, 500),
    }));

    const payload = {
      userId: uid,
      title: clampStr(analysis.title, 160, 'Prescription Analysis'),
      sourceType: ['handwritten', 'printed', 'mixed'].includes(analysis.sourceType)
        ? analysis.sourceType
        : 'handwritten',
      rawTranscription: clampStr(analysis.rawTranscription, 4000),
      englishTranslation: clampStr(analysis.englishTranslation, 4000),
      overallConfidence: ['high', 'moderate', 'requires_verification'].includes(
        analysis.overallConfidence,
      )
        ? analysis.overallConfidence
        : 'requires_verification',
      verificationFlagged: Boolean(analysis.verificationFlagged),
      diseases: clampList(analysis.diseases, 15, 200),
      symptoms: clampList(analysis.symptoms, 20, 200),
      medications: safeMeds,
      labTests: clampList(analysis.labTests, 15, 200),
      uncertainLines: clampList(analysis.uncertainLines, 20, 400),
      safetyNotes: clampList(analysis.safetyNotes, 15, 500),
      patientNotes: clampStr(patientNotes, 1000),
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    };

    await setDoc(doc(db, 'prescriptions', recordId), payload);
    return recordId;
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, path);
  }
}

export async function listPrescriptionRecords(uid: string): Promise<SavedPrescriptionRecord[]> {
  const path = 'prescriptions';
  try {
    const q = query(collection(db, path), where('userId', '==', uid), limit(50));
    const snap = await getDocs(q);
    const items = snap.docs.map((d) => ({
      id: d.id,
      ...(d.data() as Omit<SavedPrescriptionRecord, 'id'>),
    }));
    return items.sort((a, b) => timestampToMs(b.createdAt) - timestampToMs(a.createdAt));
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, path);
  }
}

export async function updatePrescriptionNotes(
  recordId: string,
  title: string,
  patientNotes: string,
): Promise<void> {
  const path = `prescriptions/${recordId}`;
  try {
    await updateDoc(doc(db, 'prescriptions', recordId), {
      title: clampStr(title, 160, 'Prescription Analysis'),
      patientNotes: clampStr(patientNotes, 1000),
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function deletePrescriptionRecord(recordId: string): Promise<void> {
  const path = `prescriptions/${recordId}`;
  try {
    await deleteDoc(doc(db, 'prescriptions', recordId));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}

export async function saveSymptomAssessment(
  uid: string,
  input: {
    primaryProblem: string;
    symptomsDescription: string;
    duration: string;
    severity: 'mild' | 'moderate' | 'severe';
  },
  analysis: SymptomAnalysisResult,
  patientContext: PatientContext,
  patientNotes = '',
): Promise<string> {
  const assessmentId = crypto.randomUUID();
  const path = `symptomAssessments/${assessmentId}`;
  try {
    const safeConditions = (analysis.possibleConditions ?? []).slice(0, 8).map((c) => ({
      name: clampStr(c.name, 160, 'Condition'),
      likelihood: ['higher', 'moderate', 'lower'].includes(c.likelihood)
        ? c.likelihood
        : 'moderate',
      explanation: clampStr(c.explanation, 600),
      matchingSymptoms: clampList(c.matchingSymptoms, 15, 120),
    }));

    const payload = {
      userId: uid,
      primaryProblem: clampStr(input.primaryProblem, 200, 'Reported Symptoms'),
      symptomsDescription: clampStr(input.symptomsDescription, 2000, 'Symptoms provided'),
      duration: clampStr(input.duration, 80, 'Not specified'),
      severity: ['mild', 'moderate', 'severe'].includes(input.severity) ? input.severity : 'moderate',
      emergencyAlert: Boolean(analysis.emergencyAlert),
      emergencyMessage: clampStr(analysis.emergencyMessage, 600),
      reportedSymptoms: clampList(analysis.reportedSymptoms, 20, 160),
      possibleConditions: safeConditions,
      recommendations: {
        medicineInformation: clampList(analysis.recommendations?.medicineInformation, 10, 500),
        healthcareSuggestions: clampList(analysis.recommendations?.healthcareSuggestions, 10, 400),
        precautions: clampList(analysis.recommendations?.precautions, 10, 400),
        dietarySuggestions: clampList(analysis.recommendations?.dietarySuggestions, 10, 400),
        doctorConsultation: clampList(analysis.recommendations?.doctorConsultation, 10, 400),
      },
      patientContextSnapshot: sanitizePatientContext(patientContext),
      patientNotes: clampStr(patientNotes, 1000),
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    };

    await setDoc(doc(db, 'symptomAssessments', assessmentId), payload);
    return assessmentId;
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, path);
  }
}

export async function listSymptomAssessments(uid: string): Promise<SavedSymptomAssessment[]> {
  const path = 'symptomAssessments';
  try {
    const q = query(collection(db, path), where('userId', '==', uid), limit(50));
    const snap = await getDocs(q);
    const items = snap.docs.map((d) => ({
      id: d.id,
      ...(d.data() as Omit<SavedSymptomAssessment, 'id'>),
    }));
    return items.sort((a, b) => timestampToMs(b.createdAt) - timestampToMs(a.createdAt));
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, path);
  }
}

export async function updateSymptomNotes(
  assessmentId: string,
  patientNotes: string,
): Promise<void> {
  const path = `symptomAssessments/${assessmentId}`;
  try {
    await updateDoc(doc(db, 'symptomAssessments', assessmentId), {
      patientNotes: clampStr(patientNotes, 1000),
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function deleteSymptomAssessment(assessmentId: string): Promise<void> {
  const path = `symptomAssessments/${assessmentId}`;
  try {
    await deleteDoc(doc(db, 'symptomAssessments', assessmentId));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}
