import React, { useState } from 'react';
import {
  Activity,
  AlertOctagon,
  AlertTriangle,
  Apple,
  BookmarkCheck,
  ClipboardCheck,
  HeartPulse,
  Loader2,
  Pill,
  ShieldCheck,
  Stethoscope,
} from 'lucide-react';
import { PatientContext, SymptomAnalysisResult } from '../types/medner';

interface SymptomAssistantProps {
  patientContext: PatientContext;
  isSignedIn: boolean;
  onRequireSignIn: () => void;
  onSaveAssessment: (
    input: {
      primaryProblem: string;
      symptomsDescription: string;
      duration: string;
      severity: 'mild' | 'moderate' | 'severe';
    },
    analysis: SymptomAnalysisResult,
    notes: string,
  ) => Promise<void>;
}

const COMMON_SYMPTOMS = [
  'Fever',
  'Headache',
  'Body pain',
  'Tiredness',
  'Sore throat',
  'Dry cough',
  'Runny nose',
  'Nausea',
  'Dizziness',
  'Shortness of breath',
];

const EXAMPLE_CASES = [
  {
    id: 'mvp-fever',
    label: 'Fever & Body Pain',
    primaryProblem: 'Fever',
    symptomsDescription: 'Headache, body pain, mild chills, and tiredness since yesterday.',
    durationAmount: '2',
    durationUnit: 'days',
    severity: 'moderate' as const,
  },
  {
    id: 'respiratory',
    label: 'Cough & Throat',
    primaryProblem: 'Persistent cough and sore throat',
    symptomsDescription: 'Dry cough worse at night, scratchy sore throat, and mild nasal congestion.',
    durationAmount: '5',
    durationUnit: 'days',
    severity: 'mild' as const,
  },
  {
    id: 'red-flag',
    label: 'Urgent Chest Check',
    primaryProblem: 'Chest tightness and breathlessness',
    symptomsDescription:
      'Sudden chest pressure radiating to left arm, shortness of breath at rest, and cold sweat.',
    durationAmount: '2',
    durationUnit: 'hours',
    severity: 'severe' as const,
  },
];

export const SymptomAssistant: React.FC<SymptomAssistantProps> = ({
  patientContext,
  isSignedIn,
  onRequireSignIn,
  onSaveAssessment,
}) => {
  const [primaryProblem, setPrimaryProblem] = useState('Fever');
  const [symptomsDescription, setSymptomsDescription] = useState(
    'Headache, body pain, and tiredness',
  );
  const [durationAmount, setDurationAmount] = useState('2');
  const [durationUnit, setDurationUnit] = useState<'hours' | 'days' | 'weeks'>('days');
  const [severity, setSeverity] = useState<'mild' | 'moderate' | 'severe'>('moderate');

  const [isAnalyzing, setIsAnalyzing] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [analysis, setAnalysis] = useState<SymptomAnalysisResult | null>(null);

  const [patientNotes, setPatientNotes] = useState('');
  const [isSaving, setIsSaving] = useState(false);
  const [savedSuccess, setSavedSuccess] = useState(false);

  const durationText = `${durationAmount.trim() || '1'} ${durationUnit}`;

  const appendSymptom = (symptom: string) => {
    const current = symptomsDescription.trim();
    const lower = current.toLowerCase();
    if (lower.includes(symptom.toLowerCase())) return;
    setSymptomsDescription(current ? `${current}, ${symptom.toLowerCase()}` : symptom);
  };

  const loadExample = (ex: (typeof EXAMPLE_CASES)[number]) => {
    setPrimaryProblem(ex.primaryProblem);
    setSymptomsDescription(ex.symptomsDescription);
    setDurationAmount(ex.durationAmount);
    setDurationUnit(ex.durationUnit as 'hours' | 'days' | 'weeks');
    setSeverity(ex.severity);
    setAnalysis(null);
    setErrorMsg(null);
    setSavedSuccess(false);
  };

  const handleAnalyze = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!primaryProblem.trim() || !symptomsDescription.trim()) {
      setErrorMsg('Please enter both your primary health problem and a symptom description.');
      return;
    }

    setIsAnalyzing(true);
    setErrorMsg(null);
    setSavedSuccess(false);

    try {
      const res = await fetch('/api/symptoms/analyze', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          primaryProblem: primaryProblem.trim(),
          symptomsDescription: symptomsDescription.trim(),
          duration: durationText,
          severity,
          patientContext,
        }),
      });
      const payload = await res.json();
      if (!res.ok) {
        throw new Error(payload?.error || 'Symptom analysis failed.');
      }
      setAnalysis(payload as SymptomAnalysisResult);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Unable to analyze symptoms.');
    } finally {
      setIsAnalyzing(false);
    }
  };

  const handleSave = async () => {
    if (!analysis) return;
    if (!isSignedIn) {
      onRequireSignIn();
      return;
    }
    setIsSaving(true);
    try {
      await onSaveAssessment(
        {
          primaryProblem: primaryProblem.trim(),
          symptomsDescription: symptomsDescription.trim(),
          duration: durationText,
          severity,
        },
        analysis,
        patientNotes,
      );
      setSavedSuccess(true);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Failed to save assessment.');
    } finally {
      setIsSaving(false);
    }
  };

  return (
    <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
      {/* Left Column: Symptom Intake */}
      <form
        onSubmit={handleAnalyze}
        className="lg:col-span-5 bg-white border border-slate-200 rounded-lg p-6 space-y-5"
      >
        <div>
          <h2 className="text-lg font-semibold text-slate-900">
            01. Symptom Intake & Clinical Context
          </h2>
          <p className="text-sm text-slate-600 mt-1">
            Describe your health problem in plain English. MedNER analyzes symptoms, flags red-flag
            warnings, and provides safety-checked guidance.
          </p>
        </div>

        {/* Example Cases */}
        <div>
          <div className="text-xs font-medium text-slate-500 mb-2">Load Sample Case</div>
          <div className="grid grid-cols-3 gap-2">
            {EXAMPLE_CASES.map((ex) => (
              <button
                key={ex.id}
                type="button"
                onClick={() => loadExample(ex)}
                className="px-2.5 py-2 text-xs font-medium text-slate-700 bg-slate-50 hover:bg-slate-100 border border-slate-200 rounded-md transition-colors text-center truncate"
              >
                {ex.label}
              </button>
            ))}
          </div>
        </div>

        <div>
          <label
            htmlFor="sym-problem"
            className="block text-xs font-medium text-slate-700 mb-1.5"
          >
            Primary Health Problem
          </label>
          <input
            id="sym-problem"
            type="text"
            maxLength={200}
            value={primaryProblem}
            onChange={(e) => setPrimaryProblem(e.target.value)}
            placeholder="e.g., Fever, Stomach ache, Persistent cough"
            className="w-full px-3 py-2 text-sm bg-white border border-slate-300 rounded-md focus:outline-none focus:ring-2 focus:ring-teal-600 focus:border-teal-600"
            required
          />
        </div>

        <div>
          <label
            htmlFor="sym-description"
            className="block text-xs font-medium text-slate-700 mb-1.5"
          >
            Describe Your Symptoms in Plain English
          </label>
          <textarea
            id="sym-description"
            rows={4}
            maxLength={2000}
            value={symptomsDescription}
            onChange={(e) => setSymptomsDescription(e.target.value)}
            placeholder="Describe how you feel, when symptoms worsen, and any related discomfort..."
            className="w-full px-3 py-2 text-sm bg-white border border-slate-300 rounded-md focus:outline-none focus:ring-2 focus:ring-teal-600 focus:border-teal-600 resize-y"
            required
          />
          <div className="mt-2">
            <div className="text-[11px] text-slate-500 mb-1.5">Quick-add common symptoms:</div>
            <div className="flex flex-wrap gap-1.5">
              {COMMON_SYMPTOMS.map((sym) => (
                <button
                  key={sym}
                  type="button"
                  onClick={() => appendSymptom(sym)}
                  className="px-2.5 py-1 text-[11px] font-medium text-slate-700 bg-slate-100 hover:bg-slate-200 rounded transition-colors"
                >
                  + {sym}
                </button>
              ))}
            </div>
          </div>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          <div>
            <label
              htmlFor="sym-duration"
              className="block text-xs font-medium text-slate-700 mb-1.5"
            >
              Duration
            </label>
            <div className="flex gap-2">
              <input
                id="sym-duration"
                type="number"
                min={1}
                max={365}
                value={durationAmount}
                onChange={(e) => setDurationAmount(e.target.value)}
                className="w-20 px-3 py-2 text-sm bg-white border border-slate-300 rounded-md focus:outline-none focus:ring-2 focus:ring-teal-600 tabular-nums"
              />
              <select
                aria-label="Duration unit"
                value={durationUnit}
                onChange={(e) => setDurationUnit(e.target.value as 'hours' | 'days' | 'weeks')}
                className="flex-1 px-3 py-2 text-sm bg-white border border-slate-300 rounded-md focus:outline-none focus:ring-2 focus:ring-teal-600"
              >
                <option value="hours">Hours</option>
                <option value="days">Days</option>
                <option value="weeks">Weeks</option>
              </select>
            </div>
          </div>

          <div>
            <span className="block text-xs font-medium text-slate-700 mb-1.5">
              Symptom Severity
            </span>
            <div className="grid grid-cols-3 gap-1 p-1 bg-slate-100 rounded-md">
              {(['mild', 'moderate', 'severe'] as const).map((level) => (
                <button
                  key={level}
                  type="button"
                  onClick={() => setSeverity(level)}
                  className={`py-1.5 text-xs font-medium rounded capitalize transition-colors ${
                    severity === level
                      ? level === 'severe'
                        ? 'bg-red-700 text-white'
                        : 'bg-white text-slate-900 shadow-xs'
                      : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  {level}
                </button>
              ))}
            </div>
          </div>
        </div>

        <div className="p-3.5 rounded-md bg-slate-50 border border-slate-200 text-xs text-slate-600 leading-relaxed">
          <span className="font-semibold text-slate-900">Safety Notice: </span>
          MedNER provides preliminary medical decision support only. It does not confirm diagnoses,
          prescribe medicines, or recommend personalized dosages.
        </div>

        {errorMsg && (
          <div className="p-3.5 rounded-md bg-red-50 border border-red-200 text-xs text-red-800 flex items-start gap-2.5">
            <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5 text-red-700" />
            <span>{errorMsg}</span>
          </div>
        )}

        <button
          type="submit"
          disabled={isAnalyzing}
          className="w-full inline-flex items-center justify-center gap-2 px-4 py-2.5 text-sm font-medium text-white bg-teal-700 hover:bg-teal-800 disabled:opacity-60 rounded-md transition-colors"
        >
          {isAnalyzing ? (
            <>
              <Loader2 className="w-4 h-4 animate-spin" />
              Analyzing Symptoms...
            </>
          ) : (
            <>
              <Activity className="w-4 h-4" />
              Analyze Symptoms & Generate Guidance
            </>
          )}
        </button>
      </form>

      {/* Right Column: Disease Identification & 6-Pillar Recommendations */}
      <div className="lg:col-span-7 space-y-6">
        {!analysis && !isAnalyzing && (
          <div className="bg-white border border-slate-200 rounded-lg p-8 space-y-4">
            <div className="flex items-center gap-2.5 text-teal-800">
              <HeartPulse className="w-5 h-5" />
              <h3 className="text-base font-semibold text-slate-900">
                Symptom Analysis & Clinical Decision Support
              </h3>
            </div>
            <p className="text-sm text-slate-600 leading-relaxed max-w-xl">
              Enter your symptoms, duration, and severity on the left and submit to view normalized
              symptom entities, possible health conditions with uncertainty context, and structured
              healthcare recommendations.
            </p>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 pt-2 border-t border-slate-100 text-xs text-slate-600">
              <div>
                <div className="font-semibold text-slate-900 mb-1">
                  Possible Conditions & Uncertainty
                </div>
                Reviews matching symptoms across likelihood tiers without issuing a formal
                diagnosis.
              </div>
              <div>
                <div className="font-semibold text-slate-900 mb-1">
                  6-Pillar Safe Guidance
                </div>
                Covers non-prescriptive medicine info, self-care, diet, precautions, doctor advice,
                and emergency red flags.
              </div>
            </div>
          </div>
        )}

        {isAnalyzing && (
          <div className="bg-white border border-slate-200 rounded-lg p-6 space-y-5 animate-pulse">
            <div className="h-6 bg-slate-200 rounded w-2/3" />
            <div className="h-20 bg-slate-100 rounded w-full" />
            <div className="h-40 bg-slate-100 rounded w-full" />
            <div className="grid grid-cols-2 gap-4">
              <div className="h-28 bg-slate-100 rounded" />
              <div className="h-28 bg-slate-100 rounded" />
            </div>
          </div>
        )}

        {analysis && !isAnalyzing && (
          <div className="space-y-5">
            {/* Emergency Alert Banner (Module 5.6) */}
            {analysis.emergencyAlert && (
              <div
                role="alert"
                className="p-5 rounded-lg bg-red-50 border border-red-300 text-red-950 space-y-2"
              >
                <div className="flex items-center gap-2.5 text-red-800 font-semibold text-base">
                  <AlertOctagon className="w-5 h-5 shrink-0" />
                  Emergency Warning Signs Detected — Seek Immediate Medical Care
                </div>
                <p className="text-sm text-red-900 leading-relaxed">
                  {analysis.emergencyMessage ||
                    'Your reported symptoms may indicate a serious medical emergency. Contact emergency services (911) or proceed to the nearest emergency department immediately.'}
                </p>
              </div>
            )}

            {/* Reported Symptoms & Clinical Synthesis */}
            <div className="bg-white border border-slate-200 rounded-lg p-6 space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <h3 className="text-lg font-semibold text-slate-900">
                  Reported Symptoms & Assessment Summary
                </h3>
                <div className="text-xs text-slate-500">
                  <span>Duration: {durationText}</span>
                  <span className="mx-1.5" aria-hidden="true">
                    ·
                  </span>
                  <span className="capitalize">Severity: {severity}</span>
                </div>
              </div>

              <div className="text-sm text-slate-800">
                <span className="font-medium text-slate-500 mr-2">Normalized Symptoms:</span>
                <span className="font-medium text-slate-900">
                  {analysis.reportedSymptoms.join(' · ')}
                </span>
              </div>

              <p className="text-sm text-slate-700 leading-relaxed bg-slate-50 p-4 rounded-md border border-slate-200">
                {analysis.clinicalSummary}
              </p>
            </div>

            {/* Possible Health Conditions (Module 4) */}
            <div className="bg-white border border-slate-200 rounded-lg overflow-hidden">
              <div className="px-6 py-4 border-b border-slate-200 flex items-center justify-between gap-2">
                <div className="flex items-center gap-2">
                  <Stethoscope className="w-4 h-4 text-teal-700" />
                  <h4 className="text-sm font-semibold text-slate-900">
                    Possible Health Conditions (Preliminary Differential)
                  </h4>
                </div>
                <span className="text-xs text-slate-500">Not a confirmed diagnosis</span>
              </div>

              <div className="divide-y divide-slate-200">
                {analysis.possibleConditions.map((cond, idx) => (
                  <div key={idx} className="p-5 space-y-2">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <h5 className="text-sm font-semibold text-slate-900">{cond.name}</h5>
                      <span
                        className={`text-xs font-medium ${
                          cond.likelihood === 'higher'
                            ? 'text-teal-800'
                            : cond.likelihood === 'moderate'
                              ? 'text-sky-800'
                              : 'text-slate-600'
                        }`}
                      >
                        {cond.likelihood === 'higher'
                          ? 'Higher Likelihood'
                          : cond.likelihood === 'moderate'
                            ? 'Moderate Possibility'
                            : 'Lower / Rule-Out'}
                      </span>
                    </div>
                    <p className="text-xs text-slate-700 leading-relaxed">{cond.explanation}</p>
                    {cond.matchingSymptoms.length > 0 && (
                      <div className="text-[11px] text-slate-500">
                        Matching indicators: {cond.matchingSymptoms.join(' · ')}
                      </div>
                    )}
                  </div>
                ))}
              </div>

              {analysis.uncertaintyNote && (
                <div className="px-6 py-3.5 bg-slate-50 border-t border-slate-200 text-xs text-slate-600">
                  <span className="font-semibold text-slate-800">Diagnostic Uncertainty: </span>
                  {analysis.uncertaintyNote}
                </div>
              )}
            </div>

            {/* 6-Pillar Medical Recommendations & Assistance (Module 5) */}
            <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
              {/* 1. Medicine Information */}
              <div className="md:col-span-2 bg-white border border-slate-200 rounded-lg p-5 space-y-2.5">
                <div className="flex items-center justify-between gap-2">
                  <div className="flex items-center gap-2 text-sm font-semibold text-slate-900">
                    <Pill className="w-4 h-4 text-teal-700" />
                    Medicine Information (General Reference Only)
                  </div>
                  <span className="text-[11px] text-amber-800 font-medium">
                    Not a prescription or dosage order
                  </span>
                </div>
                <ul className="list-disc pl-5 text-xs text-slate-700 space-y-1.5 leading-relaxed">
                  {analysis.recommendations.medicineInformation.map((item, i) => (
                    <li key={i}>{item}</li>
                  ))}
                </ul>
              </div>

              {/* 2. General Healthcare Suggestions */}
              <div className="bg-white border border-slate-200 rounded-lg p-5 space-y-2.5">
                <div className="flex items-center gap-2 text-sm font-semibold text-slate-900">
                  <ClipboardCheck className="w-4 h-4 text-teal-700" />
                  General Healthcare Suggestions
                </div>
                <ul className="list-disc pl-5 text-xs text-slate-700 space-y-1.5 leading-relaxed">
                  {analysis.recommendations.healthcareSuggestions.map((item, i) => (
                    <li key={i}>{item}</li>
                  ))}
                </ul>
              </div>

              {/* 3. Precautionary Measures */}
              <div className="bg-white border border-slate-200 rounded-lg p-5 space-y-2.5">
                <div className="flex items-center gap-2 text-sm font-semibold text-slate-900">
                  <ShieldCheck className="w-4 h-4 text-amber-700" />
                  Precautionary Measures
                </div>
                <ul className="list-disc pl-5 text-xs text-slate-700 space-y-1.5 leading-relaxed">
                  {analysis.recommendations.precautions.map((item, i) => (
                    <li key={i}>{item}</li>
                  ))}
                </ul>
              </div>

              {/* 4. Dietary Suggestions */}
              <div className="bg-white border border-slate-200 rounded-lg p-5 space-y-2.5">
                <div className="flex items-center gap-2 text-sm font-semibold text-slate-900">
                  <Apple className="w-4 h-4 text-emerald-700" />
                  Dietary & Hydration Suggestions
                </div>
                <ul className="list-disc pl-5 text-xs text-slate-700 space-y-1.5 leading-relaxed">
                  {analysis.recommendations.dietarySuggestions.map((item, i) => (
                    <li key={i}>{item}</li>
                  ))}
                </ul>
              </div>

              {/* 5. Doctor Consultation */}
              <div className="bg-white border border-slate-200 rounded-lg p-5 space-y-2.5">
                <div className="flex items-center gap-2 text-sm font-semibold text-slate-900">
                  <Stethoscope className="w-4 h-4 text-sky-700" />
                  When to Consult a Doctor
                </div>
                <ul className="list-disc pl-5 text-xs text-slate-700 space-y-1.5 leading-relaxed">
                  {analysis.recommendations.doctorConsultation.map((item, i) => (
                    <li key={i}>{item}</li>
                  ))}
                </ul>
              </div>
            </div>

            {/* Save Assessment */}
            <div className="bg-white border border-slate-200 rounded-lg p-5 space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div>
                  <div className="text-sm font-semibold text-slate-900">
                    Save Symptom Assessment
                  </div>
                  <div className="text-xs text-slate-500">
                    Keep this analysis and guidance in your Medical Dashboard history.
                  </div>
                </div>
                <button
                  type="button"
                  disabled={isSaving || savedSuccess}
                  onClick={handleSave}
                  className="inline-flex items-center gap-2 px-4 py-2 text-xs font-medium text-white bg-teal-700 hover:bg-teal-800 disabled:opacity-60 rounded-md transition-colors whitespace-nowrap shrink-0"
                >
                  <BookmarkCheck className="w-4 h-4" />
                  {savedSuccess
                    ? 'Saved to Dashboard'
                    : isSaving
                      ? 'Saving...'
                      : isSignedIn
                        ? 'Save to Medical Dashboard'
                        : 'Sign in & Save'}
                </button>
              </div>
              <input
                type="text"
                maxLength={1000}
                value={patientNotes}
                onChange={(e) => setPatientNotes(e.target.value)}
                placeholder="Optional note (e.g., measured temp 101.2°F at 8 PM)..."
                className="w-full px-3 py-2 text-xs bg-slate-50 border border-slate-200 rounded-md focus:outline-none focus:ring-2 focus:ring-teal-600"
              />
            </div>
          </div>
        )}
      </div>
    </div>
  );
};
