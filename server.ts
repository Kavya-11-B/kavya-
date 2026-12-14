import 'dotenv/config';
import express from 'express';
import type { Request, Response } from 'express';
import path from 'path';
import { fileURLToPath } from 'url';
import { GoogleGenAI, Type } from '@google/genai';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const PORT = Number(process.env.PORT) || 3000;
const MODEL_NAME = 'gemini-4-hydrogen';

function getGenAIClient(): GoogleGenAI {
  const apiKey = process.env.GEMINI_API_KEY;
  if (!apiKey) {
    throw new Error('GEMINI_API_KEY is not configured on the server. Please add it in Settings > Secrets.');
  }
  return new GoogleGenAI({
    apiKey,
    httpOptions: {
      headers: {
        'User-Agent': 'aistudio-build',
      },
    },
  });
}

interface PatientContextInput {
  age?: number | null;
  sex?: string;
  allergies?: string;
  medicalHistory?: string;
  pregnancyStatus?: string;
}

function formatPatientContext(ctx?: PatientContextInput): string {
  if (!ctx) return 'No additional patient context provided.';
  const parts: string[] = [];
  if (typeof ctx.age === 'number') parts.push(`Age: ${ctx.age} years`);
  if (ctx.sex && ctx.sex !== 'prefer_not_to_say') parts.push(`Sex: ${ctx.sex}`);
  if (ctx.pregnancyStatus && ctx.pregnancyStatus !== 'not_applicable') {
    parts.push(`Pregnancy/Lactation status: ${ctx.pregnancyStatus.replace(/_/g, ' ')}`);
  }
  if (ctx.allergies?.trim()) parts.push(`Known allergies: ${ctx.allergies.trim()}`);
  if (ctx.medicalHistory?.trim()) parts.push(`Medical history: ${ctx.medicalHistory.trim()}`);
  return parts.length > 0 ? parts.join(' | ') : 'No allergies, chronic conditions, or pregnancy factors reported.';
}

async function callWithRetry<T>(fn: () => Promise<T>, maxAttempts = 2): Promise<T> {
  let lastError: unknown;
  for (let attempt = 1; attempt <= maxAttempts; attempt++) {
    try {
      return await fn();
    } catch (err) {
      lastError = err;
      if (attempt < maxAttempts) {
        await new Promise((r) => setTimeout(r, 600 * attempt));
      }
    }
  }
  throw lastError;
}

async function startServer() {
  const app = express();
  app.use(express.json({ limit: '12mb' }));

  app.get('/api/health', (_req: Request, res: Response) => {
    res.json({ status: 'ok', service: 'MedNER API' });
  });

  app.post('/api/prescription/analyze', async (req: Request, res: Response) => {
    try {
      const { imageBase64, mimeType, patientContext } = req.body ?? {};
      if (typeof imageBase64 !== 'string' || imageBase64.trim().length < 20) {
        res.status(400).json({ error: 'A valid prescription image is required.' });
        return;
      }
      const allowedMimes = ['image/png', 'image/jpeg', 'image/jpg', 'image/webp'];
      const safeMime = typeof mimeType === 'string' && allowedMimes.includes(mimeType.toLowerCase())
        ? (mimeType.toLowerCase() === 'image/jpg' ? 'image/jpeg' : mimeType.toLowerCase())
        : 'image/jpeg';

      const cleanBase64 = imageBase64.replace(/^data:image\/[a-zA-Z0-9+.-]+;base64,/, '');
      const ai = getGenAIClient();
      const contextSummary = formatPatientContext(patientContext);

      const response = await callWithRetry(() =>
        ai.models.generateContent({
          model: MODEL_NAME,
          contents: {
            parts: [
              {
                inlineData: {
                  mimeType: safeMime,
                  data: cleanBase64,
                },
              },
              {
                text: `Analyze this medical prescription image thoroughly.
Patient Safety Context: ${contextSummary}

Tasks:
1. Perform high-precision OCR transcription line by line, preserving handwritten or printed markings accurately.
2. Flag ANY ambiguous, smudged, illegible, or uncertain handwriting (` + '`needsVerification: true`' + `, ` + '`confidence: "uncertain"`' + `, and ` + '`verificationFlagged: true`' + `) rather than guessing medication names or dosages.
3. Translate all prescription text and medical abbreviations (e.g., Rx, Dx, BID, TID, QID, OD, HS, SOS, PRN, PO, Stat, Disp., Adv.) into clear, plain English.
4. Perform Medical Named Entity Recognition (NER) extracting Diseases/Diagnoses, Symptoms, Medications (with normalized dosage, frequency, duration, general purpose, and precautions), and Lab Tests / Procedures.
5. Cross-check extracted medications against the patient's stated allergies, age, medical history, and pregnancy/lactation status to surface specific safety notes. Never independently prescribe or alter clinician-written dosages.`,
              },
            ],
          },
          config: {
            systemInstruction:
              'You are a Clinical Medical Decision Support & Prescription NER specialist. Your role is to accurately transcribe prescriptions, expand clinical abbreviations into plain English, extract structured Medical NER entities, flag uncertain handwriting for manual pharmacist/physician verification, and check safety context (allergies, pregnancy, age, medical history). Never invent unreadable numbers or drug names; mark uncertain items clearly.',
            responseMimeType: 'application/json',
            responseSchema: {
              type: Type.OBJECT,
              properties: {
                title: { type: Type.STRING, description: 'Short descriptive title for this prescription, e.g., Acute Tonsillitis — Outpatient Rx.' },
                sourceType: { type: Type.STRING, enum: ['handwritten', 'printed', 'mixed'] },
                rawTranscription: { type: Type.STRING, description: 'Full verbatim OCR transcription across lines.' },
                englishTranslation: { type: Type.STRING, description: 'Clear plain-English paragraph translating the entire prescription.' },
                overallConfidence: { type: Type.STRING, enum: ['high', 'moderate', 'requires_verification'] },
                verificationFlagged: { type: Type.BOOLEAN, description: 'True if any handwriting or dosage requires manual pharmacist/clinician verification.' },
                lines: {
                  type: Type.ARRAY,
                  items: {
                    type: Type.OBJECT,
                    properties: {
                      lineNumber: { type: Type.INTEGER },
                      rawText: { type: Type.STRING },
                      plainEnglish: { type: Type.STRING },
                      confidence: { type: Type.STRING, enum: ['high', 'medium', 'uncertain'] },
                      needsVerification: { type: Type.BOOLEAN },
                      verificationReason: { type: Type.STRING },
                    },
                    required: ['lineNumber', 'rawText', 'plainEnglish', 'confidence', 'needsVerification', 'verificationReason'],
                  },
                },
                abbreviationsExpanded: {
                  type: Type.ARRAY,
                  items: {
                    type: Type.OBJECT,
                    properties: {
                      abbr: { type: Type.STRING },
                      expanded: { type: Type.STRING },
                      meaning: { type: Type.STRING },
                    },
                    required: ['abbr', 'expanded', 'meaning'],
                  },
                },
                entities: {
                  type: Type.ARRAY,
                  items: {
                    type: Type.OBJECT,
                    properties: {
                      text: { type: Type.STRING, description: 'Exact substring as it appears in englishTranslation or rawTranscription.' },
                      category: { type: Type.STRING, enum: ['DISEASE', 'SYMPTOM', 'MEDICATION', 'DOSAGE', 'FREQUENCY', 'LAB_TEST', 'PROCEDURE'] },
                      normalizedValue: { type: Type.STRING },
                    },
                    required: ['text', 'category', 'normalizedValue'],
                  },
                },
                diseases: { type: Type.ARRAY, items: { type: Type.STRING } },
                symptoms: { type: Type.ARRAY, items: { type: Type.STRING } },
                medications: {
                  type: Type.ARRAY,
                  items: {
                    type: Type.OBJECT,
                    properties: {
                      name: { type: Type.STRING },
                      dosage: { type: Type.STRING },
                      frequency: { type: Type.STRING },
                      duration: { type: Type.STRING },
                      purpose: { type: Type.STRING },
                      precautions: { type: Type.STRING },
                    },
                    required: ['name', 'dosage', 'frequency', 'duration', 'purpose', 'precautions'],
                  },
                },
                labTests: { type: Type.ARRAY, items: { type: Type.STRING } },
                uncertainLines: { type: Type.ARRAY, items: { type: Type.STRING } },
                safetyNotes: { type: Type.ARRAY, items: { type: Type.STRING } },
                consultationNote: { type: Type.STRING },
              },
              required: [
                'title',
                'sourceType',
                'rawTranscription',
                'englishTranslation',
                'overallConfidence',
                'verificationFlagged',
                'lines',
                'abbreviationsExpanded',
                'entities',
                'diseases',
                'symptoms',
                'medications',
                'labTests',
                'uncertainLines',
                'safetyNotes',
                'consultationNote',
              ],
            },
          },
        }),
      );

      const rawJson = (response.text ?? '').trim();
      if (!rawJson) {
        res.status(502).json({ error: 'The model returned an empty response for this image.' });
        return;
      }
      const parsed = JSON.parse(rawJson);
      res.json(parsed);
    } catch (error) {
      console.error('Prescription analysis error:', error);
      const message = error instanceof Error ? error.message : 'Failed to analyze prescription image.';
      res.status(500).json({ error: message });
    }
  });

  app.post('/api/symptoms/analyze', async (req: Request, res: Response) => {
    try {
      const { primaryProblem, symptomsDescription, duration, severity, patientContext } = req.body ?? {};
      if (typeof primaryProblem !== 'string' || !primaryProblem.trim()) {
        res.status(400).json({ error: 'Primary health problem is required.' });
        return;
      }
      if (typeof symptomsDescription !== 'string' || !symptomsDescription.trim()) {
        res.status(400).json({ error: 'Please describe your symptoms.' });
        return;
      }

      const safeDuration = typeof duration === 'string' && duration.trim() ? duration.trim() : 'Not specified';
      const safeSeverity = severity === 'mild' || severity === 'moderate' || severity === 'severe' ? severity : 'moderate';
      const contextSummary = formatPatientContext(patientContext);
      const ai = getGenAIClient();

      const response = await callWithRetry(() =>
        ai.models.generateContent({
          model: MODEL_NAME,
          contents: `Evaluate the following patient-reported symptoms as a Medical Decision Support System (NOT a formal diagnosis or prescription):

Primary Health Problem: ${primaryProblem.trim()}
Reported Symptoms: ${symptomsDescription.trim()}
Duration: ${safeDuration}
Self-Reported Severity: ${safeSeverity}
Patient Safety Context: ${contextSummary}

Requirements:
1. First evaluate for red-flag / emergency warning signs (e.g. chest pain, shortness of breath, neurological deficits, anaphylaxis, severe dehydration, high persistent fever with neck stiffness, pregnancy complications). If any red-flag criteria apply, set emergencyAlert to true and write a clear immediate emergency care instruction.
2. Normalize the reported text into distinct clinical symptom entities (reportedSymptoms).
3. Identify 3 to 5 possible health conditions with likelihood tiers ('higher', 'moderate', 'lower'), plain-English explanations, and matching symptoms, plus an explicit uncertaintyNote.
4. Provide 6-pillar guidance tailored strictly to the patient's age, sex, allergies, medical history, and pregnancy status:
   - medicineInformation: General educational info on commonly used symptom-relief medication classes, uses, precautions, and possible side effects. NEVER prescribe medications or recommend personalized dosages.
   - healthcareSuggestions: Rest, hydration, temperature/symptom monitoring.
   - precautions: Safety warnings, avoiding self-medication, infection precautions.
   - dietarySuggestions: Supportive food and fluid guidance.
   - doctorConsultation: Clear timelines and warning signs for seeking professional medical care.`,
          config: {
            systemInstruction:
              'You are a careful Clinical Medical Decision Support Assistant. You provide preliminary educational health guidance, never confirm diagnoses, never prescribe medications, and never recommend personalized dosages. Always incorporate patient age, allergies, medical history, and pregnancy status into safety warnings and medicine information, and prioritize emergency red-flag detection.',
            responseMimeType: 'application/json',
            responseSchema: {
              type: Type.OBJECT,
              properties: {
                emergencyAlert: { type: Type.BOOLEAN },
                emergencyMessage: { type: Type.STRING, description: 'Urgent care guidance if emergencyAlert is true, otherwise empty string.' },
                reportedSymptoms: { type: Type.ARRAY, items: { type: Type.STRING } },
                clinicalSummary: { type: Type.STRING },
                possibleConditions: {
                  type: Type.ARRAY,
                  items: {
                    type: Type.OBJECT,
                    properties: {
                      name: { type: Type.STRING },
                      likelihood: { type: Type.STRING, enum: ['higher', 'moderate', 'lower'] },
                      explanation: { type: Type.STRING },
                      matchingSymptoms: { type: Type.ARRAY, items: { type: Type.STRING } },
                    },
                    required: ['name', 'likelihood', 'explanation', 'matchingSymptoms'],
                  },
                },
                uncertaintyNote: { type: Type.STRING },
                recommendations: {
                  type: Type.OBJECT,
                  properties: {
                    medicineInformation: { type: Type.ARRAY, items: { type: Type.STRING } },
                    healthcareSuggestions: { type: Type.ARRAY, items: { type: Type.STRING } },
                    precautions: { type: Type.ARRAY, items: { type: Type.STRING } },
                    dietarySuggestions: { type: Type.ARRAY, items: { type: Type.STRING } },
                    doctorConsultation: { type: Type.ARRAY, items: { type: Type.STRING } },
                  },
                  required: [
                    'medicineInformation',
                    'healthcareSuggestions',
                    'precautions',
                    'dietarySuggestions',
                    'doctorConsultation',
                  ],
                },
              },
              required: [
                'emergencyAlert',
                'emergencyMessage',
                'reportedSymptoms',
                'clinicalSummary',
                'possibleConditions',
                'uncertaintyNote',
                'recommendations',
              ],
            },
          },
        }),
      );

      const rawJson = (response.text ?? '').trim();
      if (!rawJson) {
        res.status(502).json({ error: 'The model returned an empty response.' });
        return;
      }
      const parsed = JSON.parse(rawJson);
      res.json(parsed);
    } catch (error) {
      console.error('Symptom analysis error:', error);
      const message = error instanceof Error ? error.message : 'Failed to analyze symptoms.';
      res.status(500).json({ error: message });
    }
  });

  if (process.env.NODE_ENV !== 'production') {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distPath = path.resolve(__dirname, 'dist');
    app.use(express.static(distPath));
    app.get('*', (_req: Request, res: Response) => {
      res.sendFile(path.join(distPath, 'index.html'));
    });
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`MedNER server listening on http://0.0.0.0:${PORT}`);
  });
}

startServer().catch((err) => {
  console.error('Failed to start MedNER server:', err);
  process.exit(1);
});
