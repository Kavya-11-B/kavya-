import React, { useMemo, useState } from 'react';
import {
  AlertOctagon,
  AlertTriangle,
  Check,
  FileText,
  HeartPulse,
  Loader2,
  LogIn,
  Printer,
  Search,
  Trash2,
} from 'lucide-react';
import { formatRecordDate } from '../lib/records';
import {
  ActiveWorkspaceTab,
  SavedPrescriptionRecord,
  SavedSymptomAssessment,
} from '../types/medner';

interface MedicalDashboardProps {
  isSignedIn: boolean;
  isLoading: boolean;
  prescriptions: SavedPrescriptionRecord[];
  symptomAssessments: SavedSymptomAssessment[];
  onSignIn: () => void;
  onNavigateTab: (tab: ActiveWorkspaceTab) => void;
  onUpdatePrescriptionNotes: (id: string, title: string, notes: string) => Promise<void>;
  onDeletePrescription: (id: string) => Promise<void>;
  onUpdateSymptomNotes: (id: string, notes: string) => Promise<void>;
  onDeleteSymptom: (id: string) => Promise<void>;
}

type DashboardFilter = 'all' | 'prescription' | 'symptom';

type SelectedItem =
  | { kind: 'prescription'; data: SavedPrescriptionRecord }
  | { kind: 'symptom'; data: SavedSymptomAssessment };

export const MedicalDashboard: React.FC<MedicalDashboardProps> = ({
  isSignedIn,
  isLoading,
  prescriptions,
  symptomAssessments,
  onSignIn,
  onNavigateTab,
  onUpdatePrescriptionNotes,
  onDeletePrescription,
  onUpdateSymptomNotes,
  onDeleteSymptom,
}) => {
  const [filter, setFilter] = useState<DashboardFilter>('all');
  const [searchTerm, setSearchTerm] = useState('');
  const [selectedKey, setSelectedKey] = useState<string | null>(null);
  const [draftNote, setDraftNote] = useState('');
  const [draftTitle, setDraftTitle] = useState('');
  const [isSavingNote, setIsSavingNote] = useState(false);
  const [noteSavedFeedback, setNoteSavedFeedback] = useState(false);

  const combinedItems = useMemo<SelectedItem[]>(() => {
    const rxItems: SelectedItem[] = prescriptions.map((p) => ({
      kind: 'prescription',
      data: p,
    }));
    const symItems: SelectedItem[] = symptomAssessments.map((s) => ({
      kind: 'symptom',
      data: s,
    }));

    const all = [...rxItems, ...symItems];
    return all.filter((item) => {
      if (filter === 'prescription' && item.kind !== 'prescription') return false;
      if (filter === 'symptom' && item.kind !== 'symptom') return false;
      const q = searchTerm.trim().toLowerCase();
      if (!q) return true;
      if (item.kind === 'prescription') {
        return (
          item.data.title.toLowerCase().includes(q) ||
          item.data.englishTranslation.toLowerCase().includes(q) ||
          item.data.medications.some((m) => m.name.toLowerCase().includes(q)) ||
          item.data.diseases.some((d) => d.toLowerCase().includes(q))
        );
      }
      return (
        item.data.primaryProblem.toLowerCase().includes(q) ||
        item.data.symptomsDescription.toLowerCase().includes(q) ||
        item.data.possibleConditions.some((c) => c.name.toLowerCase().includes(q))
      );
    });
  }, [prescriptions, symptomAssessments, filter, searchTerm]);

  const activeItem = useMemo(() => {
    if (combinedItems.length === 0) return null;
    if (selectedKey) {
      const found = combinedItems.find((i) => `${i.kind}:${i.data.id}` === selectedKey);
      if (found) return found;
    }
    return combinedItems[0];
  }, [combinedItems, selectedKey]);

  const handleSelect = (item: SelectedItem) => {
    setSelectedKey(`${item.kind}:${item.data.id}`);
    setDraftNote(item.data.patientNotes || '');
    setDraftTitle(item.kind === 'prescription' ? item.data.title : '');
    setNoteSavedFeedback(false);
  };

  if (!isSignedIn) {
    return (
      <div className="bg-white border border-slate-200 rounded-lg p-10 max-w-2xl mx-auto text-center space-y-4">
        <h2 className="text-xl font-semibold text-slate-900">
          Personal Medical Information Dashboard
        </h2>
        <p className="text-sm text-slate-600 leading-relaxed">
          Sign in with Google to save your prescription OCR translations, recognized medical
          entities, symptom assessments, and personal allergy/safety history across sessions.
        </p>
        <div className="pt-2">
          <button
            type="button"
            onClick={onSignIn}
            className="inline-flex items-center gap-2 px-5 py-2.5 text-sm font-medium text-white bg-teal-700 hover:bg-teal-800 rounded-md transition-colors"
          >
            <LogIn className="w-4 h-4" />
            Sign in with Google
          </button>
        </div>
      </div>
    );
  }

  const flaggedRxCount = prescriptions.filter((p) => p.verificationFlagged).length;
  const emergencyCount = symptomAssessments.filter((s) => s.emergencyAlert).length;

  const currentNoteValue =
    activeItem && selectedKey === `${activeItem.kind}:${activeItem.data.id}`
      ? draftNote
      : activeItem?.data.patientNotes ?? '';

  const currentTitleValue =
    activeItem?.kind === 'prescription'
      ? selectedKey === `${activeItem.kind}:${activeItem.data.id}`
        ? draftTitle
        : activeItem.data.title
      : '';

  return (
    <div className="space-y-6">
      {/* KPI Metrics Strip */}
      <div className="grid grid-cols-2 lg:grid-cols-4 bg-white border border-slate-200 rounded-lg divide-y lg:divide-y-0 lg:divide-x divide-slate-200">
        <div className="p-5">
          <div className="text-xs font-medium text-slate-500">Saved Prescriptions</div>
          <div className="text-2xl font-semibold text-slate-900 font-mono tabular-nums mt-1">
            {prescriptions.length}
          </div>
        </div>
        <div className="p-5">
          <div className="text-xs font-medium text-slate-500">Symptom Assessments</div>
          <div className="text-2xl font-semibold text-slate-900 font-mono tabular-nums mt-1">
            {symptomAssessments.length}
          </div>
        </div>
        <div className="p-5">
          <div className="text-xs font-medium text-slate-500">Rx Verification Flags</div>
          <div className="text-2xl font-semibold text-amber-700 font-mono tabular-nums mt-1">
            {flaggedRxCount}
          </div>
        </div>
        <div className="p-5">
          <div className="text-xs font-medium text-slate-500">Emergency Red-Flag Alerts</div>
          <div className="text-2xl font-semibold text-red-700 font-mono tabular-nums mt-1">
            {emergencyCount}
          </div>
        </div>
      </div>

      {/* Filter & Search Bar */}
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div className="flex items-center gap-1 p-1 bg-slate-200/70 rounded-lg">
          {(
            [
              { id: 'all', label: 'All Records' },
              { id: 'prescription', label: 'Prescriptions' },
              { id: 'symptom', label: 'Symptom Checks' },
            ] as const
          ).map((tab) => (
            <button
              key={tab.id}
              type="button"
              onClick={() => setFilter(tab.id)}
              className={`px-3.5 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 ${
                filter === tab.id
                  ? 'bg-white text-slate-900 shadow-xs'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              {tab.label}
            </button>
          ))}
        </div>

        <div className="relative w-full sm:w-72">
          <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
          <input
            type="search"
            value={searchTerm}
            onChange={(e) => setSearchTerm(e.target.value)}
            placeholder="Search medications, conditions..."
            className="w-full pl-9 pr-3 py-2 text-xs bg-white border border-slate-200 rounded-md focus:outline-none focus:ring-2 focus:ring-teal-600"
          />
        </div>
      </div>

      {/* Master-Detail Content */}
      {isLoading ? (
        <div className="bg-white border border-slate-200 rounded-lg p-8 flex items-center justify-center gap-3 text-sm text-slate-500">
          <Loader2 className="w-4 h-4 animate-spin" />
          Loading your saved medical history...
        </div>
      ) : combinedItems.length === 0 ? (
        <div className="bg-white border border-slate-200 rounded-lg p-10 text-center space-y-4">
          <h3 className="text-base font-semibold text-slate-900">
            No Saved Medical Records Found
          </h3>
          <p className="text-sm text-slate-600 max-w-md mx-auto">
            Analyze a prescription or evaluate your symptoms, then click Save to store structured
            clinical results here.
          </p>
          <div className="flex flex-wrap items-center justify-center gap-3 pt-1">
            <button
              type="button"
              onClick={() => onNavigateTab('prescription')}
              className="px-4 py-2 text-xs font-medium text-white bg-teal-700 hover:bg-teal-800 rounded-md transition-colors"
            >
              Analyze a Prescription
            </button>
            <button
              type="button"
              onClick={() => onNavigateTab('symptoms')}
              className="px-4 py-2 text-xs font-medium text-slate-800 bg-slate-100 hover:bg-slate-200 rounded-md transition-colors"
            >
              Check Symptoms
            </button>
          </div>
        </div>
      ) : (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
          {/* Records List */}
          <div className="lg:col-span-4 bg-white border border-slate-200 rounded-lg divide-y divide-slate-200 overflow-hidden">
            {combinedItems.map((item) => {
              const key = `${item.kind}:${item.data.id}`;
              const isSelected =
                activeItem && `${activeItem.kind}:${activeItem.data.id}` === key;

              return (
                <button
                  key={key}
                  type="button"
                  onClick={() => handleSelect(item)}
                  className={`w-full text-left p-4 transition-colors space-y-1.5 ${
                    isSelected ? 'bg-teal-50/60' : 'hover:bg-slate-50'
                  }`}
                >
                  <div className="flex items-center justify-between gap-2 text-[11px] text-slate-500">
                    <span className="inline-flex items-center gap-1.5 font-medium text-slate-700">
                      {item.kind === 'prescription' ? (
                        <>
                          <FileText className="w-3.5 h-3.5 text-teal-700" />
                          Prescription Rx
                        </>
                      ) : (
                        <>
                          <HeartPulse className="w-3.5 h-3.5 text-sky-700" />
                          Symptom Check
                        </>
                      )}
                    </span>
                    <span className="tabular-nums">{formatRecordDate(item.data.createdAt)}</span>
                  </div>

                  <div className="text-sm font-semibold text-slate-900 truncate">
                    {item.kind === 'prescription' ? item.data.title : item.data.primaryProblem}
                  </div>

                  <div className="text-xs text-slate-600 truncate">
                    {item.kind === 'prescription'
                      ? item.data.medications.map((m) => m.name).join(', ') ||
                        item.data.englishTranslation
                      : item.data.reportedSymptoms.join(' · ')}
                  </div>

                  {item.kind === 'prescription' && item.data.verificationFlagged && (
                    <div className="text-[11px] font-medium text-amber-800 flex items-center gap-1">
                      <AlertTriangle className="w-3 h-3" />
                      Verification recommended
                    </div>
                  )}
                  {item.kind === 'symptom' && item.data.emergencyAlert && (
                    <div className="text-[11px] font-medium text-red-700 flex items-center gap-1">
                      <AlertOctagon className="w-3 h-3" />
                      Emergency alert flagged
                    </div>
                  )}
                </button>
              );
            })}
          </div>

          {/* Record Detail View */}
          {activeItem && (
            <div className="lg:col-span-8 bg-white border border-slate-200 rounded-lg p-6 space-y-5">
              <div className="flex flex-wrap items-start justify-between gap-4 pb-4 border-b border-slate-200">
                <div className="space-y-1">
                  <div className="text-xs text-slate-500">
                    <span>
                      {activeItem.kind === 'prescription'
                        ? 'Saved Prescription Analysis'
                        : 'Saved Symptom Assessment'}
                    </span>
                    <span className="mx-1.5" aria-hidden="true">
                      ·
                    </span>
                    <span className="tabular-nums">
                      {formatRecordDate(activeItem.data.createdAt)}
                    </span>
                  </div>
                  <h3 className="text-xl font-semibold text-slate-900">
                    {activeItem.kind === 'prescription'
                      ? activeItem.data.title
                      : activeItem.data.primaryProblem}
                  </h3>
                </div>

                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => window.print()}
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-slate-700 bg-slate-50 hover:bg-slate-100 border border-slate-200 rounded-md transition-colors"
                  >
                    <Printer className="w-3.5 h-3.5" />
                    Print
                  </button>
                  <button
                    type="button"
                    onClick={async () => {
                      if (activeItem.kind === 'prescription') {
                        await onDeletePrescription(activeItem.data.id);
                      } else {
                        await onDeleteSymptom(activeItem.data.id);
                      }
                      setSelectedKey(null);
                    }}
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-red-700 bg-red-50 hover:bg-red-100 border border-red-200 rounded-md transition-colors"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                    Delete
                  </button>
                </div>
              </div>

              {activeItem.kind === 'prescription' ? (
                <div className="space-y-4">
                  <div>
                    <div className="text-xs font-semibold text-slate-700 mb-1.5">
                      Plain-English Translation
                    </div>
                    <p className="text-sm text-slate-800 leading-relaxed bg-slate-50 p-4 rounded-md border border-slate-200">
                      {activeItem.data.englishTranslation}
                    </p>
                  </div>

                  {activeItem.data.medications.length > 0 && (
                    <div>
                      <div className="text-xs font-semibold text-slate-700 mb-2">
                        Recognized Medications
                      </div>
                      <div className="overflow-x-auto border border-slate-200 rounded-md">
                        <table className="w-full text-left border-collapse text-xs">
                          <thead>
                            <tr className="bg-slate-50 border-b border-slate-200 text-slate-600">
                              <th className="py-2 px-3">Medication</th>
                              <th className="py-2 px-3">Dosage</th>
                              <th className="py-2 px-3">Frequency</th>
                              <th className="py-2 px-3">Duration</th>
                            </tr>
                          </thead>
                          <tbody className="divide-y divide-slate-200">
                            {activeItem.data.medications.map((m, idx) => (
                              <tr key={idx}>
                                <td className="py-2.5 px-3 font-medium text-slate-900">{m.name}</td>
                                <td className="py-2.5 px-3 font-mono tabular-nums">{m.dosage}</td>
                                <td className="py-2.5 px-3">{m.frequency}</td>
                                <td className="py-2.5 px-3 font-mono tabular-nums">
                                  {m.duration}
                                </td>
                              </tr>
                            ))}
                          </tbody>
                        </table>
                      </div>
                    </div>
                  )}

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 text-xs">
                    <div className="p-3.5 bg-slate-50 border border-slate-200 rounded-md">
                      <span className="font-semibold text-slate-800 block mb-1">
                        Diseases / Diagnoses
                      </span>
                      <span className="text-slate-700">
                        {activeItem.data.diseases.length > 0
                          ? activeItem.data.diseases.join(' · ')
                          : 'None recorded'}
                      </span>
                    </div>
                    <div className="p-3.5 bg-slate-50 border border-slate-200 rounded-md">
                      <span className="font-semibold text-slate-800 block mb-1">
                        Ordered Labs / Procedures
                      </span>
                      <span className="text-slate-700">
                        {activeItem.data.labTests.length > 0
                          ? activeItem.data.labTests.join(' · ')
                          : 'None recorded'}
                      </span>
                    </div>
                  </div>
                </div>
              ) : (
                <div className="space-y-4">
                  {activeItem.data.emergencyAlert && (
                    <div className="p-3.5 rounded-md bg-red-50 border border-red-200 text-xs text-red-900">
                      <span className="font-semibold">Emergency Alert: </span>
                      {activeItem.data.emergencyMessage}
                    </div>
                  )}

                  <div className="text-xs text-slate-600">
                    <span>Duration: {activeItem.data.duration}</span>
                    <span className="mx-1.5" aria-hidden="true">
                      ·
                    </span>
                    <span className="capitalize">Severity: {activeItem.data.severity}</span>
                    <span className="mx-1.5" aria-hidden="true">
                      ·
                    </span>
                    <span>Symptoms: {activeItem.data.reportedSymptoms.join(', ')}</span>
                  </div>

                  <div>
                    <div className="text-xs font-semibold text-slate-700 mb-2">
                      Possible Conditions Identified
                    </div>
                    <div className="divide-y divide-slate-200 border border-slate-200 rounded-md">
                      {activeItem.data.possibleConditions.map((cond, idx) => (
                        <div key={idx} className="p-3 text-xs space-y-1">
                          <div className="flex justify-between font-semibold text-slate-900">
                            <span>{cond.name}</span>
                            <span className="capitalize text-teal-800">
                              {cond.likelihood} likelihood
                            </span>
                          </div>
                          <p className="text-slate-600">{cond.explanation}</p>
                        </div>
                      ))}
                    </div>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 text-xs">
                    <div className="p-3.5 bg-slate-50 border border-slate-200 rounded-md space-y-1">
                      <div className="font-semibold text-slate-900">Healthcare Suggestions</div>
                      <ul className="list-disc pl-4 text-slate-700 space-y-0.5">
                        {activeItem.data.recommendations.healthcareSuggestions.map((s, i) => (
                          <li key={i}>{s}</li>
                        ))}
                      </ul>
                    </div>
                    <div className="p-3.5 bg-slate-50 border border-slate-200 rounded-md space-y-1">
                      <div className="font-semibold text-slate-900">Precautions & Doctor Advice</div>
                      <ul className="list-disc pl-4 text-slate-700 space-y-0.5">
                        {activeItem.data.recommendations.precautions.map((s, i) => (
                          <li key={i}>{s}</li>
                        ))}
                        {activeItem.data.recommendations.doctorConsultation.map((s, i) => (
                          <li key={`dc-${i}`}>{s}</li>
                        ))}
                      </ul>
                    </div>
                  </div>
                </div>
              )}

              {/* Editable Title (for Rx) & Personal Notes */}
              <div className="pt-4 border-t border-slate-200 space-y-3">
                {activeItem.kind === 'prescription' && (
                  <div>
                    <label
                      htmlFor="dash-rx-title"
                      className="block text-xs font-medium text-slate-700 mb-1"
                    >
                      Record Title
                    </label>
                    <input
                      id="dash-rx-title"
                      type="text"
                      maxLength={160}
                      value={currentTitleValue}
                      onChange={(e) => {
                        setSelectedKey(`${activeItem.kind}:${activeItem.data.id}`);
                        setDraftTitle(e.target.value);
                      }}
                      className="w-full px-3 py-2 text-xs bg-white border border-slate-300 rounded-md focus:outline-none focus:ring-2 focus:ring-teal-600"
                    />
                  </div>
                )}

                <div>
                  <label
                    htmlFor="dash-notes"
                    className="block text-xs font-medium text-slate-700 mb-1"
                  >
                    Personal Follow-Up Notes
                  </label>
                  <div className="flex flex-col sm:flex-row gap-2">
                    <input
                      id="dash-notes"
                      type="text"
                      maxLength={1000}
                      value={currentNoteValue}
                      onChange={(e) => {
                        setSelectedKey(`${activeItem.kind}:${activeItem.data.id}`);
                        if (activeItem.kind === 'prescription' && !draftTitle) {
                          setDraftTitle(activeItem.data.title);
                        }
                        setDraftNote(e.target.value);
                      }}
                      placeholder="Add follow-up observations or doctor feedback..."
                      className="flex-1 px-3 py-2 text-xs bg-white border border-slate-300 rounded-md focus:outline-none focus:ring-2 focus:ring-teal-600"
                    />
                    <button
                      type="button"
                      disabled={isSavingNote}
                      onClick={async () => {
                        setIsSavingNote(true);
                        try {
                          if (activeItem.kind === 'prescription') {
                            await onUpdatePrescriptionNotes(
                              activeItem.data.id,
                              currentTitleValue || activeItem.data.title,
                              currentNoteValue,
                            );
                          } else {
                            await onUpdateSymptomNotes(activeItem.data.id, currentNoteValue);
                          }
                          setNoteSavedFeedback(true);
                          setTimeout(() => setNoteSavedFeedback(false), 2000);
                        } finally {
                          setIsSavingNote(false);
                        }
                      }}
                      className="inline-flex items-center justify-center gap-1.5 px-4 py-2 text-xs font-medium text-white bg-teal-700 hover:bg-teal-800 disabled:opacity-60 rounded-md transition-colors whitespace-nowrap shrink-0"
                    >
                      {noteSavedFeedback ? (
                        <>
                          <Check className="w-3.5 h-3.5" />
                          Saved
                        </>
                      ) : isSavingNote ? (
                        'Saving...'
                      ) : (
                        'Update Note'
                      )}
                    </button>
                  </div>
                </div>
              </div>
            </div>
          )}
        </div>
      )}
    </div>
  );
};
