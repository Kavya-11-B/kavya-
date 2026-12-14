import React, { useState } from 'react';
import { Check, ChevronDown, ChevronUp, ShieldAlert } from 'lucide-react';
import { PatientContext, PatientSex, PregnancyStatus } from '../types/medner';

interface PatientSafetyContextBarProps {
  context: PatientContext;
  onChange: (next: PatientContext) => void;
  isSignedIn: boolean;
  isSavingProfile: boolean;
  onSaveProfile: (next: PatientContext) => Promise<void>;
}

const SEX_LABELS: Record<PatientSex, string> = {
  female: 'Female',
  male: 'Male',
  other: 'Other',
  prefer_not_to_say: 'Not specified',
};

const PREGNANCY_LABELS: Record<PregnancyStatus, string> = {
  not_applicable: 'Not applicable',
  not_pregnant: 'Not pregnant',
  pregnant: 'Pregnant',
  breastfeeding: 'Breastfeeding',
  unsure: 'Unsure',
};

export const PatientSafetyContextBar: React.FC<PatientSafetyContextBarProps> = ({
  context,
  onChange,
  isSignedIn,
  isSavingProfile,
  onSaveProfile,
}) => {
  const [expanded, setExpanded] = useState(false);
  const [savedNotice, setSavedNotice] = useState(false);

  const summaryParts = [
    context.age !== null ? `Age ${context.age}` : 'Age not set',
    SEX_LABELS[context.sex],
    context.pregnancyStatus !== 'not_applicable'
      ? PREGNANCY_LABELS[context.pregnancyStatus]
      : null,
    context.allergies.trim() ? `Allergies: ${context.allergies.trim()}` : 'No known allergies',
    context.medicalHistory.trim()
      ? `History: ${context.medicalHistory.trim()}`
      : 'No chronic conditions noted',
  ].filter(Boolean);

  const handleSave = async () => {
    await onSaveProfile(context);
    setSavedNotice(true);
    setTimeout(() => setSavedNotice(false), 2400);
  };

  return (
    <section
      aria-label="Patient safety context"
      className="bg-white border border-slate-200 rounded-lg transition-colors"
    >
      <div className="px-5 py-3.5 flex flex-wrap items-center justify-between gap-4">
        <div className="flex items-center gap-3 min-w-0">
          <ShieldAlert className="w-4 h-4 text-teal-700 shrink-0" />
          <div className="flex flex-wrap items-center gap-x-2 gap-y-1 text-sm text-slate-700 min-w-0">
            <span className="font-medium text-slate-900 whitespace-nowrap">
              Patient Safety Context
            </span>
            <span className="text-slate-300" aria-hidden="true">
              /
            </span>
            <span className="text-slate-600 truncate max-w-2xl">
              {summaryParts.join(' · ')}
            </span>
          </div>
        </div>

        <button
          type="button"
          onClick={() => setExpanded((prev) => !prev)}
          className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-slate-700 hover:text-slate-900 bg-slate-50 hover:bg-slate-100 border border-slate-200 rounded-md transition-colors whitespace-nowrap shrink-0"
        >
          {expanded ? 'Hide Safety Factors' : 'Update Safety Factors'}
          {expanded ? <ChevronUp className="w-3.5 h-3.5" /> : <ChevronDown className="w-3.5 h-3.5" />}
        </button>
      </div>

      {expanded && (
        <div className="px-5 pb-5 pt-4 border-t border-slate-200 space-y-4">
          <p className="text-xs text-slate-600 leading-relaxed">
            MedNER incorporates age, sex, allergies, medical history, and pregnancy status into
            every prescription check and symptom recommendation to flag contraindications.
          </p>

          <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
            <div>
              <label
                htmlFor="ctx-age"
                className="block text-xs font-medium text-slate-700 mb-1.5"
              >
                Age (years)
              </label>
              <input
                id="ctx-age"
                type="number"
                min={0}
                max={125}
                value={context.age ?? ''}
                onChange={(e) => {
                  const val = e.target.value.trim();
                  const parsed = val === '' ? null : Math.max(0, Math.min(125, parseInt(val, 10)));
                  onChange({
                    ...context,
                    age: Number.isNaN(parsed) ? null : parsed,
                  });
                }}
                placeholder="e.g., 28"
                className="w-full px-3 py-2 text-sm bg-white border border-slate-300 rounded-md focus:outline-none focus:ring-2 focus:ring-teal-600 focus:border-teal-600 tabular-nums"
              />
            </div>

            <div>
              <label
                htmlFor="ctx-sex"
                className="block text-xs font-medium text-slate-700 mb-1.5"
              >
                Biological Sex
              </label>
              <select
                id="ctx-sex"
                value={context.sex}
                onChange={(e) => onChange({ ...context, sex: e.target.value as PatientSex })}
                className="w-full px-3 py-2 text-sm bg-white border border-slate-300 rounded-md focus:outline-none focus:ring-2 focus:ring-teal-600 focus:border-teal-600"
              >
                <option value="prefer_not_to_say">Prefer not to say</option>
                <option value="female">Female</option>
                <option value="male">Male</option>
                <option value="other">Other</option>
              </select>
            </div>

            <div>
              <label
                htmlFor="ctx-pregnancy"
                className="block text-xs font-medium text-slate-700 mb-1.5"
              >
                Pregnancy / Lactation Status
              </label>
              <select
                id="ctx-pregnancy"
                value={context.pregnancyStatus}
                onChange={(e) =>
                  onChange({
                    ...context,
                    pregnancyStatus: e.target.value as PregnancyStatus,
                  })
                }
                className="w-full px-3 py-2 text-sm bg-white border border-slate-300 rounded-md focus:outline-none focus:ring-2 focus:ring-teal-600 focus:border-teal-600"
              >
                <option value="not_applicable">Not applicable</option>
                <option value="not_pregnant">Not pregnant</option>
                <option value="pregnant">Pregnant</option>
                <option value="breastfeeding">Breastfeeding</option>
                <option value="unsure">Unsure</option>
              </select>
            </div>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <div>
              <label
                htmlFor="ctx-allergies"
                className="block text-xs font-medium text-slate-700 mb-1.5"
              >
                Known Drug or Food Allergies
              </label>
              <input
                id="ctx-allergies"
                type="text"
                maxLength={500}
                value={context.allergies}
                onChange={(e) => onChange({ ...context, allergies: e.target.value })}
                placeholder="e.g., Penicillin, Sulfa drugs, NSAIDs (leave blank if none)"
                className="w-full px-3 py-2 text-sm bg-white border border-slate-300 rounded-md focus:outline-none focus:ring-2 focus:ring-teal-600 focus:border-teal-600"
              />
            </div>

            <div>
              <label
                htmlFor="ctx-history"
                className="block text-xs font-medium text-slate-700 mb-1.5"
              >
                Relevant Medical History
              </label>
              <input
                id="ctx-history"
                type="text"
                maxLength={1000}
                value={context.medicalHistory}
                onChange={(e) => onChange({ ...context, medicalHistory: e.target.value })}
                placeholder="e.g., Asthma, Hypertension, Type 2 Diabetes, Kidney disease"
                className="w-full px-3 py-2 text-sm bg-white border border-slate-300 rounded-md focus:outline-none focus:ring-2 focus:ring-teal-600 focus:border-teal-600"
              />
            </div>
          </div>

          <div className="flex flex-wrap items-center justify-between gap-3 pt-1">
            <span className="text-xs text-slate-500">
              {isSignedIn
                ? 'Changes apply immediately and can be saved to your private account profile.'
                : 'Sign in with Google in the header to persist your safety profile across sessions.'}
            </span>
            {isSignedIn && (
              <button
                type="button"
                disabled={isSavingProfile}
                onClick={handleSave}
                className="inline-flex items-center gap-2 px-4 py-2 text-xs font-medium text-white bg-teal-700 hover:bg-teal-800 disabled:opacity-60 rounded-md transition-colors whitespace-nowrap shrink-0"
              >
                {savedNotice ? (
                  <>
                    <Check className="w-3.5 h-3.5" />
                    Profile Saved
                  </>
                ) : isSavingProfile ? (
                  'Saving Profile...'
                ) : (
                  'Save Safety Profile'
                )}
              </button>
            )}
          </div>
        </div>
      )}
    </section>
  );
};
