import { useCallback, useEffect, useState } from 'react';
import { onAuthStateChanged, User } from 'firebase/auth';
import { MedicalDashboard } from './components/MedicalDashboard';
import { PatientSafetyContextBar } from './components/PatientSafetyContextBar';
import { PrescriptionWorkbench } from './components/PrescriptionWorkbench';
import { SymptomAssistant } from './components/SymptomAssistant';
import { auth, signInWithGoogle, signOutUser } from './lib/firebase';
import {
  deletePrescriptionRecord,
  deleteSymptomAssessment,
  listPrescriptionRecords,
  listSymptomAssessments,
  loadUserProfile,
  savePrescriptionRecord,
  saveSymptomAssessment,
  updatePrescriptionNotes,
  updateSymptomNotes,
  upsertUserProfile,
} from './lib/records';
import {
  ActiveWorkspaceTab,
  PatientContext,
  PrescriptionAnalysisResult,
  SavedPrescriptionRecord,
  SavedSymptomAssessment,
  SymptomAnalysisResult,
} from './types/medner';

const DEFAULT_PATIENT_CONTEXT: PatientContext = {
  age: null,
  sex: 'prefer_not_to_say',
  allergies: '',
  medicalHistory: '',
  pregnancyStatus: 'not_applicable',
};

export default function App() {
  const [activeTab, setActiveTab] = useState<ActiveWorkspaceTab>('prescription');
  const [authReady, setAuthReady] = useState(false);
  const [user, setUser] = useState<User | null>(null);
  const [authError, setAuthError] = useState<string | null>(null);

  const [patientContext, setPatientContext] = useState<PatientContext>(DEFAULT_PATIENT_CONTEXT);
  const [isSavingProfile, setIsSavingProfile] = useState(false);

  const [isLoadingRecords, setIsLoadingRecords] = useState(false);
  const [prescriptions, setPrescriptions] = useState<SavedPrescriptionRecord[]>([]);
  const [symptomAssessments, setSymptomAssessments] = useState<SavedSymptomAssessment[]>([]);

  const refreshRecords = useCallback(async (uid: string) => {
    setIsLoadingRecords(true);
    try {
      const [rxList, symList] = await Promise.all([
        listPrescriptionRecords(uid),
        listSymptomAssessments(uid),
      ]);
      setPrescriptions(rxList);
      setSymptomAssessments(symList);
    } finally {
      setIsLoadingRecords(false);
    }
  }, []);

  useEffect(() => {
    const unsubscribe = onAuthStateChanged(auth, async (nextUser) => {
      setUser(nextUser);
      setAuthReady(true);

      if (nextUser) {
        try {
          const profile = await loadUserProfile(nextUser.uid);
          if (profile) {
            setPatientContext({
              age: profile.age ?? null,
              sex: profile.sex ?? 'prefer_not_to_say',
              allergies: profile.allergies ?? '',
              medicalHistory: profile.medicalHistory ?? '',
              pregnancyStatus: profile.pregnancyStatus ?? 'not_applicable',
            });
          } else {
            await upsertUserProfile(
              nextUser.uid,
              nextUser.displayName || 'MedNER User',
              nextUser.email || '',
              DEFAULT_PATIENT_CONTEXT,
            );
          }
          await refreshRecords(nextUser.uid);
        } catch (err) {
          console.error('Error loading user profile or records:', err);
        }
      } else {
        setPrescriptions([]);
        setSymptomAssessments([]);
      }
    });

    return () => unsubscribe();
  }, [refreshRecords]);

  const handleSignIn = async () => {
    setAuthError(null);
    try {
      await signInWithGoogle();
    } catch (err) {
      setAuthError(err instanceof Error ? err.message : 'Unable to complete Google sign-in.');
    }
  };

  const handleSignOut = async () => {
    await signOutUser();
  };

  const handleSaveProfile = async (next: PatientContext) => {
    if (!user) return;
    setIsSavingProfile(true);
    try {
      await upsertUserProfile(
        user.uid,
        user.displayName || 'MedNER User',
        user.email || '',
        next,
      );
    } finally {
      setIsSavingProfile(false);
    }
  };

  const handleSavePrescription = async (
    analysis: PrescriptionAnalysisResult,
    notes: string,
  ) => {
    if (!user) return;
    await savePrescriptionRecord(user.uid, analysis, notes);
    await refreshRecords(user.uid);
  };

  const handleSaveSymptomAssessment = async (
    input: {
      primaryProblem: string;
      symptomsDescription: string;
      duration: string;
      severity: 'mild' | 'moderate' | 'severe';
    },
    analysis: SymptomAnalysisResult,
    notes: string,
  ) => {
    if (!user) return;
    await saveSymptomAssessment(user.uid, input, analysis, patientContext, notes);
    await refreshRecords(user.uid);
  };

  const handleUpdatePrescriptionNotes = async (id: string, title: string, notes: string) => {
    await updatePrescriptionNotes(id, title, notes);
    if (user) await refreshRecords(user.uid);
  };

  const handleDeletePrescription = async (id: string) => {
    await deletePrescriptionRecord(id);
    setPrescriptions((prev) => prev.filter((item) => item.id !== id));
  };

  const handleUpdateSymptomNotes = async (id: string, notes: string) => {
    await updateSymptomNotes(id, notes);
    if (user) await refreshRecords(user.uid);
  };

  const handleDeleteSymptom = async (id: string) => {
    await deleteSymptomAssessment(id);
    setSymptomAssessments((prev) => prev.filter((item) => item.id !== id));
  };

  const firstName = user?.displayName?.split(' ')[0] || 'Account';

  return (
    <div className="min-h-screen flex flex-col bg-slate-50 text-slate-900">
      {/* Top Bar Contract: 3 zones separated by gap-8 */}
      <header className="bg-white border-b border-slate-200 sticky top-0 z-30 print:hidden">
        <div className="max-w-7xl mx-auto px-6 h-16 flex items-center justify-between gap-8">
          {/* Zone 1: Single-element brand wordmark */}
          <button
            type="button"
            onClick={() => setActiveTab('prescription')}
            className="text-lg font-bold tracking-tight text-slate-900 whitespace-nowrap shrink-0 cursor-pointer"
          >
            MedNER
          </button>

          {/* Zone 2: Clean single-line text navigation links */}
          <nav
            aria-label="Primary modules"
            className="flex items-center gap-6 overflow-x-auto text-sm font-medium"
          >
            <button
              type="button"
              onClick={() => setActiveTab('prescription')}
              className={`py-5 border-b-2 transition-colors whitespace-nowrap shrink-0 ${
                activeTab === 'prescription'
                  ? 'border-teal-700 text-slate-900'
                  : 'border-transparent text-slate-600 hover:text-slate-900'
              }`}
            >
              Prescription OCR
            </button>
            <button
              type="button"
              onClick={() => setActiveTab('symptoms')}
              className={`py-5 border-b-2 transition-colors whitespace-nowrap shrink-0 ${
                activeTab === 'symptoms'
                  ? 'border-teal-700 text-slate-900'
                  : 'border-transparent text-slate-600 hover:text-slate-900'
              }`}
            >
              Symptom Assistant
            </button>
            <button
              type="button"
              onClick={() => setActiveTab('dashboard')}
              className={`py-5 border-b-2 transition-colors whitespace-nowrap shrink-0 ${
                activeTab === 'dashboard'
                  ? 'border-teal-700 text-slate-900'
                  : 'border-transparent text-slate-600 hover:text-slate-900'
              }`}
            >
              Medical Dashboard
            </button>
          </nav>

          {/* Zone 3: Single primary action */}
          <div className="shrink-0">
            {!authReady ? (
              <span className="text-xs text-slate-400 whitespace-nowrap shrink-0">
                Checking session...
              </span>
            ) : user ? (
              <button
                type="button"
                onClick={handleSignOut}
                className="px-4 py-2 text-xs font-medium text-slate-800 bg-slate-100 hover:bg-slate-200 rounded-md transition-colors whitespace-nowrap shrink-0"
              >
                Sign out ({firstName})
              </button>
            ) : (
              <button
                type="button"
                onClick={handleSignIn}
                className="px-4 py-2 text-xs font-medium text-white bg-teal-700 hover:bg-teal-800 rounded-md transition-colors whitespace-nowrap shrink-0"
              >
                Sign in with Google
              </button>
            )}
          </div>
        </div>
      </header>

      {/* Main Workspace */}
      <main className="flex-1 max-w-7xl w-full mx-auto px-6 py-7 space-y-6">
        {authError && (
          <div className="p-3.5 rounded-md bg-red-50 border border-red-200 text-xs text-red-800">
            {authError}
          </div>
        )}

        {/* Concise Workspace Header */}
        <div className="flex flex-col md:flex-row md:items-end justify-between gap-4 print:hidden">
          <div className="space-y-1 max-w-3xl">
            <h1 className="text-2xl sm:text-3xl font-bold tracking-tight text-slate-900 text-balance">
              {activeTab === 'prescription' &&
                'Prescription Understanding & Medical Named Entity Recognition'}
              {activeTab === 'symptoms' &&
                'AI-Based Symptom Analysis & Preliminary Healthcare Guidance'}
              {activeTab === 'dashboard' && 'Medical Information Dashboard & Saved History'}
            </h1>
            <p className="text-sm text-slate-600 leading-relaxed">
              {activeTab === 'prescription' &&
                'Convert handwritten or printed doctor prescriptions into plain English, extract structured clinical entities, and verify ambiguous handwriting.'}
              {activeTab === 'symptoms' &&
                'Evaluate reported health problems with clinical NLP, identify possible conditions with uncertainty context, and review safe medical guidance.'}
              {activeTab === 'dashboard' &&
                'Review your saved prescription translations, recognized entities, symptom assessments, and personal follow-up notes.'}
            </p>
          </div>

          <div className="text-xs text-slate-500 whitespace-nowrap shrink-0">
            Medical Decision Support · Not a substitute for clinician diagnosis
          </div>
        </div>

        {/* Persistent Patient Safety Context Bar */}
        <div className="print:hidden">
          <PatientSafetyContextBar
            context={patientContext}
            onChange={setPatientContext}
            isSignedIn={Boolean(user)}
            isSavingProfile={isSavingProfile}
            onSaveProfile={handleSaveProfile}
          />
        </div>

        {/* Active Module Viewport */}
        {activeTab === 'prescription' && (
          <PrescriptionWorkbench
            patientContext={patientContext}
            isSignedIn={Boolean(user)}
            onRequireSignIn={handleSignIn}
            onSaveRecord={handleSavePrescription}
          />
        )}

        {activeTab === 'symptoms' && (
          <SymptomAssistant
            patientContext={patientContext}
            isSignedIn={Boolean(user)}
            onRequireSignIn={handleSignIn}
            onSaveAssessment={handleSaveSymptomAssessment}
          />
        )}

        {activeTab === 'dashboard' && (
          <MedicalDashboard
            isSignedIn={Boolean(user)}
            isLoading={isLoadingRecords}
            prescriptions={prescriptions}
            symptomAssessments={symptomAssessments}
            onSignIn={handleSignIn}
            onNavigateTab={setActiveTab}
            onUpdatePrescriptionNotes={handleUpdatePrescriptionNotes}
            onDeletePrescription={handleDeletePrescription}
            onUpdateSymptomNotes={handleUpdateSymptomNotes}
            onDeleteSymptom={handleDeleteSymptom}
          />
        )}
      </main>

      {/* Quiet Clinical Disclaimer Footer */}
      <footer className="border-t border-slate-200 bg-white mt-12 print:hidden">
        <div className="max-w-7xl mx-auto px-6 py-4 flex flex-wrap items-center justify-between gap-4 text-xs text-slate-500">
          <span>
            MedNER — Prescription Image Understanding & Symptom-Based Healthcare Assistance
          </span>
          <span>
            Decision support only. Always verify medications and symptoms with a licensed physician
            or pharmacist.
          </span>
        </div>
      </footer>
    </div>
  );
}
