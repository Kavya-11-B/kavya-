import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertTriangle,
  BookmarkCheck,
  CheckCircle2,
  FileImage,
  FileText,
  FlaskConical,
  Loader2,
  Pill,
  RotateCw,
  ScanText,
  SlidersHorizontal,
  Stethoscope,
  Upload,
} from 'lucide-react';
import {
  NerEntity,
  NerEntityCategory,
  PatientContext,
  PrescriptionAnalysisResult,
} from '../types/medner';

interface PrescriptionWorkbenchProps {
  patientContext: PatientContext;
  isSignedIn: boolean;
  onRequireSignIn: () => void;
  onSaveRecord: (analysis: PrescriptionAnalysisResult, notes: string) => Promise<void>;
}

const SAMPLE_PRESCRIPTIONS = [
  {
    id: 'handwritten',
    label: 'Handwritten Clinic Rx',
    caption: 'Dr. Reid · Acute Tonsillitis',
    src: '/src/assets/images/sample_handwritten_rx_1797233087563.jpg',
  },
  {
    id: 'printed',
    label: 'Printed Outpatient Rx',
    caption: 'City General · Viral URI',
    src: '/src/assets/images/sample_printed_rx_1797233087094.jpg',
  },
];

type EntityFilter = 'ALL' | 'MEDICATION' | 'DOSAGE_FREQ' | 'DISEASE' | 'SYMPTOM' | 'LAB_TEST';

const ENTITY_STYLE: Record<NerEntityCategory, string> = {
  MEDICATION: 'bg-teal-50 text-teal-900 border-b-2 border-teal-600 px-1 rounded-t-xs font-medium',
  DOSAGE: 'bg-sky-50 text-sky-900 border-b-2 border-sky-600 px-1 rounded-t-xs font-mono text-[0.92em]',
  FREQUENCY: 'bg-sky-50 text-sky-900 border-b-2 border-sky-600 px-1 rounded-t-xs',
  DISEASE: 'bg-amber-50 text-amber-950 border-b-2 border-amber-600 px-1 rounded-t-xs font-medium',
  SYMPTOM: 'bg-rose-50 text-rose-950 border-b-2 border-rose-600 px-1 rounded-t-xs',
  LAB_TEST: 'bg-indigo-50 text-indigo-950 border-b-2 border-indigo-600 px-1 rounded-t-xs',
  PROCEDURE: 'bg-indigo-50 text-indigo-950 border-b-2 border-indigo-600 px-1 rounded-t-xs',
};

function matchesFilter(cat: NerEntityCategory, filter: EntityFilter): boolean {
  if (filter === 'ALL') return true;
  if (filter === 'DOSAGE_FREQ') return cat === 'DOSAGE' || cat === 'FREQUENCY';
  if (filter === 'LAB_TEST') return cat === 'LAB_TEST' || cat === 'PROCEDURE';
  return cat === filter;
}

function renderAnnotatedText(
  text: string,
  entities: NerEntity[],
  filter: EntityFilter,
): React.ReactNode {
  if (!text) return null;
  const activeEntities = entities.filter(
    (e) => e.text && e.text.trim().length >= 2 && matchesFilter(e.category, filter),
  );
  if (activeEntities.length === 0) return text;

  const sorted = [...activeEntities].sort((a, b) => b.text.length - a.text.length);
  const escapedTerms = Array.from(
    new Set(sorted.map((e) => e.text.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'))),
  );
  if (escapedTerms.length === 0) return text;

  const regex = new RegExp(`(${escapedTerms.join('|')})`, 'gi');
  const parts = text.split(regex);

  return parts.map((part, idx) => {
    const matched = sorted.find((e) => e.text.toLowerCase() === part.toLowerCase());
    if (!matched) return <React.Fragment key={idx}>{part}</React.Fragment>;
    return (
      <span
        key={idx}
        title={`${matched.category}: ${matched.normalizedValue}`}
        className={ENTITY_STYLE[matched.category]}
      >
        {part}
      </span>
    );
  });
}

export const PrescriptionWorkbench: React.FC<PrescriptionWorkbenchProps> = ({
  patientContext,
  isSignedIn,
  onRequireSignIn,
  onSaveRecord,
}) => {
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const loadedImgRef = useRef<HTMLImageElement | null>(null);

  const [imageSrc, setImageSrc] = useState<string>(SAMPLE_PRESCRIPTIONS[0].src);
  const [imageName, setImageName] = useState<string>(SAMPLE_PRESCRIPTIONS[0].label);
  const [imageLoaded, setImageLoaded] = useState(false);

  // OpenCV-style client-side image preprocessing state
  const [grayscale, setGrayscale] = useState(false);
  const [binarize, setBinarize] = useState(false);
  const [contrast, setContrast] = useState(115);
  const [rotationDeg, setRotationDeg] = useState(0);
  const [showOriginal, setShowOriginal] = useState(false);

  const [isAnalyzing, setIsAnalyzing] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [analysis, setAnalysis] = useState<PrescriptionAnalysisResult | null>(null);
  const [entityFilter, setEntityFilter] = useState<EntityFilter>('ALL');

  const [patientNotes, setPatientNotes] = useState('');
  const [isSaving, setIsSaving] = useState(false);
  const [savedSuccess, setSavedSuccess] = useState(false);

  // Load image into memory whenever imageSrc changes
  useEffect(() => {
    let active = true;
    setImageLoaded(false);
    const img = new Image();
    img.crossOrigin = 'anonymous';
    img.onload = () => {
      if (!active) return;
      loadedImgRef.current = img;
      setImageLoaded(true);
    };
    img.onerror = () => {
      if (!active) return;
      setErrorMsg('Unable to load the selected prescription image.');
    };
    img.src = imageSrc;
    return () => {
      active = false;
    };
  }, [imageSrc]);

  // Render preprocessed image onto canvas
  useEffect(() => {
    const img = loadedImgRef.current;
    const canvas = canvasRef.current;
    if (!imageLoaded || !img || !canvas) return;

    const maxDim = 1280;
    const scale = Math.min(1, maxDim / Math.max(img.naturalWidth, img.naturalHeight));
    const drawW = Math.round(img.naturalWidth * scale);
    const drawH = Math.round(img.naturalHeight * scale);

    const rad = (rotationDeg * Math.PI) / 180;
    const sin = Math.abs(Math.sin(rad));
    const cos = Math.abs(Math.cos(rad));
    const outW = Math.max(1, Math.round(drawW * cos + drawH * sin));
    const outH = Math.max(1, Math.round(drawW * sin + drawH * cos));

    canvas.width = outW;
    canvas.height = outH;
    const ctx = canvas.getContext('2d', { willReadFrequently: true });
    if (!ctx) return;

    ctx.fillStyle = '#ffffff';
    ctx.fillRect(0, 0, outW, outH);
    ctx.save();
    ctx.translate(outW / 2, outH / 2);
    if (!showOriginal) {
      ctx.rotate(rad);
    }
    ctx.drawImage(img, -drawW / 2, -drawH / 2, drawW, drawH);
    ctx.restore();

    if (!showOriginal && (grayscale || binarize || contrast !== 100)) {
      const frame = ctx.getImageData(0, 0, outW, outH);
      const data = frame.data;
      const contrastFactor = (259 * (contrast - 100 + 255)) / (255 * (259 - (contrast - 100)));

      for (let i = 0; i < data.length; i += 4) {
        let r = data[i];
        let g = data[i + 1];
        let b = data[i + 2];

        if (grayscale || binarize) {
          const lum = 0.299 * r + 0.587 * g + 0.114 * b;
          r = lum;
          g = lum;
          b = lum;
        }

        if (contrast !== 100) {
          r = Math.min(255, Math.max(0, contrastFactor * (r - 128) + 128));
          g = Math.min(255, Math.max(0, contrastFactor * (g - 128) + 128));
          b = Math.min(255, Math.max(0, contrastFactor * (b - 128) + 128));
        }

        if (binarize) {
          const lum = 0.299 * r + 0.587 * g + 0.114 * b;
          const v = lum > 142 ? 255 : 18;
          r = v;
          g = v;
          b = v;
        }

        data[i] = r;
        data[i + 1] = g;
        data[i + 2] = b;
      }
      ctx.putImageData(frame, 0, 0);
    }
  }, [imageLoaded, grayscale, binarize, contrast, rotationDeg, showOriginal]);

  const handleFileUpload = (file: File) => {
    if (!file.type.startsWith('image/')) {
      setErrorMsg('Please upload a PNG, JPG, or WEBP prescription image.');
      return;
    }
    setErrorMsg(null);
    setAnalysis(null);
    setSavedSuccess(false);
    setImageName(file.name);
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === 'string') {
        setImageSrc(reader.result);
      }
    };
    reader.readAsDataURL(file);
  };

  const resetPreprocessing = () => {
    setGrayscale(false);
    setBinarize(false);
    setContrast(115);
    setRotationDeg(0);
    setShowOriginal(false);
  };

  const handleAnalyze = async () => {
    if (!canvasRef.current || !imageLoaded) return;
    setIsAnalyzing(true);
    setErrorMsg(null);
    setSavedSuccess(false);

    try {
      const dataUrl = canvasRef.current.toDataURL('image/jpeg', 0.92);
      const res = await fetch('/api/prescription/analyze', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          imageBase64: dataUrl,
          mimeType: 'image/jpeg',
          patientContext,
        }),
      });
      const payload = await res.json();
      if (!res.ok) {
        throw new Error(payload?.error || 'Prescription analysis failed.');
      }
      setAnalysis(payload as PrescriptionAnalysisResult);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Unable to process prescription.');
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
      await onSaveRecord(analysis, patientNotes);
      setSavedSuccess(true);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Failed to save prescription record.');
    } finally {
      setIsSaving(false);
    }
  };

  const entityCounts = useMemo(() => {
    if (!analysis) return { med: 0, dos: 0, dis: 0, sym: 0, lab: 0 };
    return {
      med: analysis.entities.filter((e) => e.category === 'MEDICATION').length,
      dos: analysis.entities.filter((e) => e.category === 'DOSAGE' || e.category === 'FREQUENCY')
        .length,
      dis: analysis.entities.filter((e) => e.category === 'DISEASE').length,
      sym: analysis.entities.filter((e) => e.category === 'SYMPTOM').length,
      lab: analysis.entities.filter((e) => e.category === 'LAB_TEST' || e.category === 'PROCEDURE')
        .length,
    };
  }, [analysis]);

  return (
    <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
      {/* Left Column: Upload & Preprocessing Lab */}
      <div className="lg:col-span-5 bg-white border border-slate-200 rounded-lg p-6 space-y-5">
        <div>
          <h2 className="text-lg font-semibold text-slate-900">
            01. Prescription Document & Preprocessing
          </h2>
          <p className="text-sm text-slate-600 mt-1">
            Upload a handwritten or printed prescription, enhance contrast or alignment, and run
            clinical OCR with Medical NER.
          </p>
        </div>

        {/* Sample Prescriptions */}
        <div>
          <div className="text-xs font-medium text-slate-500 mb-2">
            Sample Prescriptions for Quick Testing
          </div>
          <div className="grid grid-cols-2 gap-2.5">
            {SAMPLE_PRESCRIPTIONS.map((sample) => {
              const active = imageSrc === sample.src;
              return (
                <button
                  key={sample.id}
                  type="button"
                  onClick={() => {
                    setImageSrc(sample.src);
                    setImageName(sample.label);
                    setAnalysis(null);
                    setErrorMsg(null);
                    setSavedSuccess(false);
                  }}
                  className={`text-left px-3 py-2.5 rounded-md border transition-colors ${
                    active
                      ? 'bg-teal-50/70 border-teal-600 text-slate-900'
                      : 'bg-slate-50 border-slate-200 text-slate-700 hover:bg-slate-100'
                  }`}
                >
                  <div className="text-xs font-semibold truncate">{sample.label}</div>
                  <div className="text-[11px] text-slate-500 truncate mt-0.5">{sample.caption}</div>
                </button>
              );
            })}
          </div>
        </div>

        {/* Upload Dropzone */}
        <div
          onDragOver={(e) => e.preventDefault()}
          onDrop={(e) => {
            e.preventDefault();
            const file = e.dataTransfer.files?.[0];
            if (file) handleFileUpload(file);
          }}
          className="border border-dashed border-slate-300 rounded-md p-4 bg-slate-50/60 flex items-center justify-between gap-4"
        >
          <div className="flex items-center gap-3 min-w-0">
            <FileImage className="w-5 h-5 text-teal-700 shrink-0" />
            <div className="min-w-0">
              <div className="text-xs font-medium text-slate-900 truncate">{imageName}</div>
              <div className="text-[11px] text-slate-500">PNG, JPG, or WEBP up to 10 MB</div>
            </div>
          </div>
          <input
            ref={fileInputRef}
            type="file"
            accept="image/png,image/jpeg,image/webp"
            className="hidden"
            onChange={(e) => {
              const file = e.target.files?.[0];
              if (file) handleFileUpload(file);
            }}
          />
          <button
            type="button"
            onClick={() => fileInputRef.current?.click()}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-slate-800 bg-white border border-slate-300 hover:bg-slate-50 rounded-md transition-colors whitespace-nowrap shrink-0"
          >
            <Upload className="w-3.5 h-3.5" />
            Upload File
          </button>
        </div>

        {/* Live Canvas Viewport */}
        <div className="border border-slate-200 rounded-md bg-slate-100 overflow-hidden">
          <div className="px-3 py-2 bg-white border-b border-slate-200 flex items-center justify-between gap-2">
            <span className="text-xs font-medium text-slate-700">
              {showOriginal ? 'Original Capture' : 'Preprocessed Input'}
            </span>
            <div className="flex items-center gap-1 p-0.5 bg-slate-100 rounded-md">
              <button
                type="button"
                onClick={() => setShowOriginal(false)}
                className={`px-2.5 py-1 text-[11px] font-medium rounded transition-colors ${
                  !showOriginal ? 'bg-white text-slate-900 shadow-xs' : 'text-slate-600'
                }`}
              >
                Enhanced
              </button>
              <button
                type="button"
                onClick={() => setShowOriginal(true)}
                className={`px-2.5 py-1 text-[11px] font-medium rounded transition-colors ${
                  showOriginal ? 'bg-white text-slate-900 shadow-xs' : 'text-slate-600'
                }`}
              >
                Original
              </button>
            </div>
          </div>

          <div className="relative flex items-center justify-center p-3 min-h-[260px] max-h-[380px] overflow-auto">
            {!imageLoaded && (
              <div className="text-xs text-slate-500 flex items-center gap-2">
                <Loader2 className="w-4 h-4 animate-spin" />
                Loading prescription image...
              </div>
            )}
            <canvas
              ref={canvasRef}
              className={`max-w-full max-h-[340px] object-contain rounded ${
                imageLoaded ? 'block' : 'hidden'
              }`}
            />
          </div>
        </div>

        {/* Preprocessing Controls */}
        <div className="space-y-3 pt-1">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-2 text-xs font-medium text-slate-800">
              <SlidersHorizontal className="w-3.5 h-3.5 text-teal-700" />
              Image Enhancement Controls
            </div>
            <button
              type="button"
              onClick={resetPreprocessing}
              className="text-xs text-slate-500 hover:text-slate-800 underline underline-offset-2"
            >
              Reset
            </button>
          </div>

          <div className="grid grid-cols-2 gap-2.5">
            <button
              type="button"
              onClick={() => setGrayscale((g) => !g)}
              className={`px-3 py-2 text-xs font-medium rounded-md border transition-colors ${
                grayscale
                  ? 'bg-teal-50 border-teal-600 text-teal-900'
                  : 'bg-white border-slate-200 text-slate-700 hover:bg-slate-50'
              }`}
            >
              Grayscale: {grayscale ? 'On' : 'Off'}
            </button>
            <button
              type="button"
              onClick={() => setBinarize((b) => !b)}
              className={`px-3 py-2 text-xs font-medium rounded-md border transition-colors ${
                binarize
                  ? 'bg-teal-50 border-teal-600 text-teal-900'
                  : 'bg-white border-slate-200 text-slate-700 hover:bg-slate-50'
              }`}
            >
              High-Contrast Ink: {binarize ? 'On' : 'Off'}
            </button>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 pt-1">
            <div>
              <div className="flex justify-between text-xs text-slate-600 mb-1">
                <span>Contrast</span>
                <span className="font-mono tabular-nums">{contrast}%</span>
              </div>
              <input
                type="range"
                min={80}
                max={200}
                step={5}
                value={contrast}
                onChange={(e) => setContrast(Number(e.target.value))}
                className="w-full accent-teal-700"
              />
            </div>

            <div>
              <div className="flex justify-between text-xs text-slate-600 mb-1">
                <span>Rotation</span>
                <div className="flex items-center gap-2">
                  <span className="font-mono tabular-nums">{rotationDeg}°</span>
                  <button
                    type="button"
                    onClick={() => setRotationDeg((r) => (r + 90) % 360)}
                    title="Rotate 90 degrees"
                    className="text-slate-600 hover:text-slate-900"
                  >
                    <RotateCw className="w-3.5 h-3.5" />
                  </button>
                </div>
              </div>
              <input
                type="range"
                min={-15}
                max={15}
                step={1}
                value={rotationDeg <= 15 ? rotationDeg : 0}
                onChange={(e) => setRotationDeg(Number(e.target.value))}
                className="w-full accent-teal-700"
              />
            </div>
          </div>
        </div>

        {errorMsg && (
          <div className="p-3.5 rounded-md bg-red-50 border border-red-200 text-xs text-red-800 flex items-start gap-2.5">
            <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5 text-red-700" />
            <span>{errorMsg}</span>
          </div>
        )}

        <button
          type="button"
          disabled={!imageLoaded || isAnalyzing}
          onClick={handleAnalyze}
          className="w-full inline-flex items-center justify-center gap-2 px-4 py-2.5 text-sm font-medium text-white bg-teal-700 hover:bg-teal-800 disabled:opacity-60 rounded-md transition-colors"
        >
          {isAnalyzing ? (
            <>
              <Loader2 className="w-4 h-4 animate-spin" />
              Running OCR & Medical NER...
            </>
          ) : (
            <>
              <ScanText className="w-4 h-4" />
              Analyze Prescription
            </>
          )}
        </button>
      </div>

      {/* Right Column: OCR Translation & Medical NER Results */}
      <div className="lg:col-span-7 space-y-6">
        {!analysis && !isAnalyzing && (
          <div className="bg-white border border-slate-200 rounded-lg p-8 text-left space-y-4">
            <div className="flex items-center gap-2.5 text-teal-800">
              <FileText className="w-5 h-5" />
              <h3 className="text-base font-semibold text-slate-900">
                Prescription OCR & Clinical NER Output
              </h3>
            </div>
            <p className="text-sm text-slate-600 leading-relaxed max-w-xl">
              Select a sample prescription or upload your own document on the left, adjust contrast
              or deskew if needed, and click <strong className="text-slate-900">Analyze Prescription</strong>.
              MedNER will extract raw text, expand medical abbreviations into plain English,
              classify clinical entities, and flag any ambiguous handwriting for manual verification.
            </p>
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-4 pt-2 border-t border-slate-100 text-xs text-slate-600">
              <div>
                <div className="font-semibold text-slate-900 mb-1">1. OCR & Translation</div>
                Converts cursive or printed Rx notes into plain English.
              </div>
              <div>
                <div className="font-semibold text-slate-900 mb-1">2. Structured NER</div>
                Tags drugs, dosages, frequencies, diagnoses, and labs.
              </div>
              <div>
                <div className="font-semibold text-slate-900 mb-1">3. Safety Verification</div>
                Flags unclear lines and checks allergies & pregnancy factors.
              </div>
            </div>
          </div>
        )}

        {isAnalyzing && (
          <div className="bg-white border border-slate-200 rounded-lg p-6 space-y-5 animate-pulse">
            <div className="h-6 bg-slate-200 rounded w-1/2" />
            <div className="h-24 bg-slate-100 rounded w-full" />
            <div className="grid grid-cols-3 gap-4">
              <div className="h-20 bg-slate-100 rounded" />
              <div className="h-20 bg-slate-100 rounded" />
              <div className="h-20 bg-slate-100 rounded" />
            </div>
            <div className="h-36 bg-slate-100 rounded w-full" />
          </div>
        )}

        {analysis && !isAnalyzing && (
          <div className="space-y-5">
            {/* Summary Header & Confidence */}
            <div className="bg-white border border-slate-200 rounded-lg p-6 space-y-4">
              <div className="flex flex-wrap items-start justify-between gap-4">
                <div>
                  <div className="flex flex-wrap items-center gap-2 text-xs text-slate-500 mb-1">
                    <span className="capitalize">{analysis.sourceType} prescription</span>
                    <span aria-hidden="true">·</span>
                    <span>
                      {analysis.medications.length} medication
                      {analysis.medications.length === 1 ? '' : 's'}
                    </span>
                    <span aria-hidden="true">·</span>
                    <span>{analysis.labTests.length} lab/procedure items</span>
                  </div>
                  <h3 className="text-xl font-semibold text-slate-900 text-balance">
                    {analysis.title}
                  </h3>
                </div>

                <div
                  className={`inline-flex items-center gap-1.5 text-xs font-medium px-2.5 py-1 rounded border ${
                    analysis.verificationFlagged ||
                    analysis.overallConfidence === 'requires_verification'
                      ? 'bg-amber-50 border-amber-300 text-amber-800'
                      : 'bg-emerald-50 border-emerald-300 text-emerald-800'
                  }`}
                >
                  {analysis.verificationFlagged ||
                  analysis.overallConfidence === 'requires_verification' ? (
                    <>
                      <AlertTriangle className="w-3.5 h-3.5" />
                      Manual Verification Recommended
                    </>
                  ) : (
                    <>
                      <CheckCircle2 className="w-3.5 h-3.5" />
                      Legibility: {analysis.overallConfidence === 'high' ? 'High' : 'Moderate'}
                    </>
                  )}
                </div>
              </div>

              {/* Uncertain Handwriting Flag */}
              {(analysis.verificationFlagged || analysis.uncertainLines.length > 0) && (
                <div className="p-4 rounded-md bg-amber-50 border border-amber-200 text-sm text-amber-950 space-y-1.5">
                  <div className="font-semibold flex items-center gap-2 text-amber-900">
                    <AlertTriangle className="w-4 h-4 shrink-0" />
                    Uncertain Handwriting Detected — Pharmacist Verification Required
                  </div>
                  <p className="text-xs text-amber-900 leading-relaxed">
                    Please confirm the exact drug names and numerical dosages below with a licensed
                    pharmacist or the prescribing clinician before taking any medication.
                  </p>
                  {analysis.uncertainLines.length > 0 && (
                    <ul className="list-disc pl-5 text-xs text-amber-900 space-y-0.5 pt-1">
                      {analysis.uncertainLines.map((line, i) => (
                        <li key={i}>{line}</li>
                      ))}
                    </ul>
                  )}
                </div>
              )}

              {/* Patient Safety Cross-Check Notes */}
              {analysis.safetyNotes.length > 0 && (
                <div className="p-4 rounded-md bg-slate-50 border border-slate-200 space-y-1.5">
                  <div className="text-xs font-semibold text-slate-900">
                    Patient Safety Cross-Check
                  </div>
                  <ul className="list-disc pl-5 text-xs text-slate-700 space-y-1">
                    {analysis.safetyNotes.map((note, idx) => (
                      <li key={idx}>{note}</li>
                    ))}
                  </ul>
                </div>
              )}

              {/* Plain-English Translation + Interactive NER Filter */}
              <div className="space-y-3 pt-2 border-t border-slate-200">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <h4 className="text-sm font-semibold text-slate-900">
                    Plain-English Translation & Named Entity Highlights
                  </h4>
                  <div className="flex flex-wrap items-center gap-1 p-1 bg-slate-100 rounded-md">
                    {(
                      [
                        { id: 'ALL', label: 'All' },
                        { id: 'MEDICATION', label: `Meds (${entityCounts.med})` },
                        { id: 'DOSAGE_FREQ', label: `Dosage (${entityCounts.dos})` },
                        { id: 'DISEASE', label: `Dx (${entityCounts.dis})` },
                        { id: 'SYMPTOM', label: `Symptoms (${entityCounts.sym})` },
                        { id: 'LAB_TEST', label: `Labs (${entityCounts.lab})` },
                      ] as const
                    ).map((tab) => (
                      <button
                        key={tab.id}
                        type="button"
                        onClick={() => setEntityFilter(tab.id)}
                        className={`px-2.5 py-1 text-xs font-medium rounded transition-colors whitespace-nowrap shrink-0 ${
                          entityFilter === tab.id
                            ? 'bg-white text-slate-900 shadow-xs'
                            : 'text-slate-600 hover:text-slate-900'
                        }`}
                      >
                        {tab.label}
                      </button>
                    ))}
                  </div>
                </div>

                <p className="text-sm text-slate-800 leading-relaxed bg-slate-50/70 p-4 rounded-md border border-slate-200">
                  {renderAnnotatedText(analysis.englishTranslation, analysis.entities, entityFilter)}
                </p>

                <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-[11px] text-slate-600">
                  <span>
                    <span className="inline-block w-2.5 h-2.5 bg-teal-600 rounded-xs mr-1 align-middle" />
                    Medication
                  </span>
                  <span>
                    <span className="inline-block w-2.5 h-2.5 bg-sky-600 rounded-xs mr-1 align-middle" />
                    Dosage / Frequency
                  </span>
                  <span>
                    <span className="inline-block w-2.5 h-2.5 bg-amber-600 rounded-xs mr-1 align-middle" />
                    Disease / Diagnosis
                  </span>
                  <span>
                    <span className="inline-block w-2.5 h-2.5 bg-rose-600 rounded-xs mr-1 align-middle" />
                    Symptom
                  </span>
                  <span>
                    <span className="inline-block w-2.5 h-2.5 bg-indigo-600 rounded-xs mr-1 align-middle" />
                    Lab / Procedure
                  </span>
                </div>
              </div>
            </div>

            {/* Structured Medications Table */}
            <div className="bg-white border border-slate-200 rounded-lg overflow-hidden">
              <div className="px-6 py-4 border-b border-slate-200 flex items-center gap-2">
                <Pill className="w-4 h-4 text-teal-700" />
                <h4 className="text-sm font-semibold text-slate-900">
                  Extracted Medications & Regimen
                </h4>
              </div>
              {analysis.medications.length === 0 ? (
                <div className="p-6 text-sm text-slate-500">
                  No structured medications were detected in this image.
                </div>
              ) : (
                <div className="overflow-x-auto">
                  <table className="w-full text-left border-collapse">
                    <thead>
                      <tr className="border-b border-slate-200 bg-slate-50 text-[11px] font-semibold text-slate-600 uppercase tracking-wider">
                        <th className="py-2.5 px-4">Medication</th>
                        <th className="py-2.5 px-4">Dosage</th>
                        <th className="py-2.5 px-4">Frequency</th>
                        <th className="py-2.5 px-4">Duration</th>
                        <th className="py-2.5 px-4">Purpose & Precautions</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-200 text-xs">
                      {analysis.medications.map((med, idx) => (
                        <tr key={idx} className="hover:bg-slate-50/60">
                          <td className="py-3 px-4 font-semibold text-slate-900 align-top">
                            {med.name}
                          </td>
                          <td className="py-3 px-4 font-mono tabular-nums text-slate-800 align-top whitespace-nowrap">
                            {med.dosage || '—'}
                          </td>
                          <td className="py-3 px-4 text-slate-800 align-top">
                            {med.frequency || '—'}
                          </td>
                          <td className="py-3 px-4 font-mono tabular-nums text-slate-700 align-top whitespace-nowrap">
                            {med.duration || '—'}
                          </td>
                          <td className="py-3 px-4 text-slate-600 align-top space-y-1">
                            {med.purpose && <div className="text-slate-800">{med.purpose}</div>}
                            {med.precautions && (
                              <div className="text-amber-800">Precaution: {med.precautions}</div>
                            )}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </div>

            {/* Clinical Entities Grid (Diagnoses, Symptoms, Labs, Abbreviations) */}
            <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
              <div className="bg-white border border-slate-200 rounded-lg p-5 space-y-3">
                <div className="flex items-center gap-2 text-sm font-semibold text-slate-900">
                  <Stethoscope className="w-4 h-4 text-teal-700" />
                  Diseases & Symptoms
                </div>
                <div className="space-y-2 text-xs">
                  <div>
                    <span className="font-medium text-slate-500">Diagnoses / Conditions: </span>
                    <span className="text-slate-900">
                      {analysis.diseases.length > 0 ? analysis.diseases.join(' · ') : 'None stated'}
                    </span>
                  </div>
                  <div>
                    <span className="font-medium text-slate-500">Symptoms Mentioned: </span>
                    <span className="text-slate-900">
                      {analysis.symptoms.length > 0 ? analysis.symptoms.join(' · ') : 'None stated'}
                    </span>
                  </div>
                </div>
              </div>

              <div className="bg-white border border-slate-200 rounded-lg p-5 space-y-3">
                <div className="flex items-center gap-2 text-sm font-semibold text-slate-900">
                  <FlaskConical className="w-4 h-4 text-teal-700" />
                  Lab Tests & Abbreviations
                </div>
                <div className="space-y-2 text-xs">
                  <div>
                    <span className="font-medium text-slate-500">Ordered Tests / Procedures: </span>
                    <span className="text-slate-900">
                      {analysis.labTests.length > 0 ? analysis.labTests.join(' · ') : 'None ordered'}
                    </span>
                  </div>
                  {analysis.abbreviationsExpanded.length > 0 && (
                    <div className="pt-1 border-t border-slate-100 space-y-1">
                      {analysis.abbreviationsExpanded.map((abbr, idx) => (
                        <div key={idx} className="flex items-baseline gap-2">
                          <span className="font-mono font-semibold text-teal-800">{abbr.abbr}</span>
                          <span className="text-slate-400">→</span>
                          <span className="text-slate-700">
                            {abbr.expanded} ({abbr.meaning})
                          </span>
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              </div>
            </div>

            {/* Line-by-Line OCR Confidence Audit */}
            {analysis.lines.length > 0 && (
              <div className="bg-white border border-slate-200 rounded-lg overflow-hidden">
                <div className="px-6 py-3.5 border-b border-slate-200 flex items-center justify-between">
                  <h4 className="text-sm font-semibold text-slate-900">
                    Line-by-Line OCR Transcription Audit
                  </h4>
                  <span className="text-xs text-slate-500 font-mono tabular-nums">
                    {analysis.lines.length} lines
                  </span>
                </div>
                <div className="divide-y divide-slate-200">
                  {analysis.lines.map((line) => (
                    <div
                      key={line.lineNumber}
                      className={`px-6 py-3 grid grid-cols-1 md:grid-cols-12 gap-3 text-xs ${
                        line.needsVerification ? 'bg-amber-50/50' : ''
                      }`}
                    >
                      <div className="md:col-span-5 font-mono text-slate-800">
                        <span className="text-slate-400 mr-2 tabular-nums">
                          {String(line.lineNumber).padStart(2, '0')}
                        </span>
                        {line.rawText}
                      </div>
                      <div className="md:col-span-5 text-slate-700">{line.plainEnglish}</div>
                      <div className="md:col-span-2 md:text-right">
                        <span
                          className={`font-medium ${
                            line.confidence === 'high'
                              ? 'text-emerald-700'
                              : line.confidence === 'medium'
                                ? 'text-sky-700'
                                : 'text-amber-700'
                          }`}
                        >
                          {line.confidence === 'high'
                            ? 'High'
                            : line.confidence === 'medium'
                              ? 'Moderate'
                              : 'Verify'}
                        </span>
                        {line.needsVerification && line.verificationReason && (
                          <div className="text-[11px] text-amber-800 mt-0.5">
                            {line.verificationReason}
                          </div>
                        )}
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            )}

            {/* Save to Dashboard */}
            <div className="bg-white border border-slate-200 rounded-lg p-5 space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div>
                  <div className="text-sm font-semibold text-slate-900">
                    Save Prescription Analysis
                  </div>
                  <div className="text-xs text-slate-500">
                    {analysis.consultationNote ||
                      'Store extracted entities and translation in your Medical Dashboard.'}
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
                placeholder="Optional personal note (e.g., prescribed by Dr. Reid at follow-up visit)..."
                className="w-full px-3 py-2 text-xs bg-slate-50 border border-slate-200 rounded-md focus:outline-none focus:ring-2 focus:ring-teal-600"
              />
            </div>
          </div>
        )}
      </div>
    </div>
  );
};
