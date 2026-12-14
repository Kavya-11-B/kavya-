export type PatientSex = 'female' | 'male' | 'other' | 'prefer_not_to_say';

export type PregnancyStatus =
  | 'not_applicable'
  | 'not_pregnant'
  | 'pregnant'
  | 'breastfeeding'
  | 'unsure';

export interface PatientContext {
  age: number | null;
  sex: PatientSex;
  allergies: string;
  medicalHistory: string;
  pregnancyStatus: PregnancyStatus;
}

export interface UserProfile extends PatientContext {
  uid: string;
  displayName: string;
  email: string;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export type NerEntityCategory =
  | 'DISEASE'
  | 'SYMPTOM'
  | 'MEDICATION'
  | 'DOSAGE'
  | 'FREQUENCY'
  | 'LAB_TEST'
  | 'PROCEDURE';

export interface NerEntity {
  text: string;
  category: NerEntityCategory;
  normalizedValue: string;
}

export interface PrescriptionLine {
  lineNumber: number;
  rawText: string;
  plainEnglish: string;
  confidence: 'high' | 'medium' | 'uncertain';
  needsVerification: boolean;
  verificationReason: string;
}

export interface PrescriptionAbbreviation {
  abbr: string;
  expanded: string;
  meaning: string;
}

export interface ExtractedMedication {
  name: string;
  dosage: string;
  frequency: string;
  duration: string;
  purpose: string;
  precautions: string;
}

export interface PrescriptionAnalysisResult {
  title: string;
  sourceType: 'handwritten' | 'printed' | 'mixed';
  rawTranscription: string;
  englishTranslation: string;
  overallConfidence: 'high' | 'moderate' | 'requires_verification';
  verificationFlagged: boolean;
  lines: PrescriptionLine[];
  abbreviationsExpanded: PrescriptionAbbreviation[];
  entities: NerEntity[];
  diseases: string[];
  symptoms: string[];
  medications: ExtractedMedication[];
  labTests: string[];
  uncertainLines: string[];
  safetyNotes: string[];
  consultationNote: string;
}

export interface SavedPrescriptionRecord {
  id: string;
  userId: string;
  title: string;
  sourceType: 'handwritten' | 'printed' | 'mixed';
  rawTranscription: string;
  englishTranslation: string;
  overallConfidence: 'high' | 'moderate' | 'requires_verification';
  verificationFlagged: boolean;
  diseases: string[];
  symptoms: string[];
  medications: ExtractedMedication[];
  labTests: string[];
  uncertainLines: string[];
  safetyNotes: string[];
  patientNotes: string;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface PossibleCondition {
  name: string;
  likelihood: 'higher' | 'moderate' | 'lower';
  explanation: string;
  matchingSymptoms: string[];
}

export interface SymptomRecommendations {
  medicineInformation: string[];
  healthcareSuggestions: string[];
  precautions: string[];
  dietarySuggestions: string[];
  doctorConsultation: string[];
}

export interface SymptomAnalysisResult {
  emergencyAlert: boolean;
  emergencyMessage: string;
  reportedSymptoms: string[];
  clinicalSummary: string;
  possibleConditions: PossibleCondition[];
  uncertaintyNote: string;
  recommendations: SymptomRecommendations;
}

export interface SavedSymptomAssessment {
  id: string;
  userId: string;
  primaryProblem: string;
  symptomsDescription: string;
  duration: string;
  severity: 'mild' | 'moderate' | 'severe';
  emergencyAlert: boolean;
  emergencyMessage: string;
  reportedSymptoms: string[];
  possibleConditions: PossibleCondition[];
  recommendations: SymptomRecommendations;
  patientContextSnapshot: PatientContext;
  patientNotes: string;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export type ActiveWorkspaceTab = 'prescription' | 'symptoms' | 'dashboard';
