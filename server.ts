import 'dotenv/config';
import express, { type Request, type Response } from 'express';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { GoogleGenAI, ThinkingLevel, Type } from '@google/genai';
import {
  buildAssistantSystemPrompt,
  isValidAssistantTabId,
  sanitizeFollowUpQuestions,
  sanitizeSuggestedActions,
  type AssistantApiResponse,
  type AssistantContext,
  type AssistantRole,
  type AssistantScreen,
} from './src/utils/assistantKnowledge.ts';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const PORT = Number(process.env.PORT) || 3000;
const MODEL_NAME = 'gemini-4-hydrogen';

function normalizeContext(raw: unknown): AssistantContext {
  const input = (raw && typeof raw === 'object' ? raw : {}) as Record<string, unknown>;
  const rawScreen = String(input.screen || 'workspace');
  const screen: AssistantScreen =
    rawScreen === 'login' || rawScreen === 'verify-email' ? rawScreen : 'workspace';

  const rawRole = String(input.role || 'teacher');
  const role: AssistantRole =
    rawRole === 'admin' || rawRole === 'guest' ? rawRole : 'teacher';

  const rawTab = typeof input.activeTab === 'string' ? input.activeTab.trim() : '';
  const activeTab = isValidAssistantTabId(rawTab) ? rawTab : undefined;

  return {
    screen,
    activeTab,
    role,
    userName: typeof input.userName === 'string' ? input.userName.slice(0, 80) : undefined,
    schoolName: typeof input.schoolName === 'string' ? input.schoolName.slice(0, 100) : undefined,
    selectedRombel:
      typeof input.selectedRombel === 'string' ? input.selectedRombel.slice(0, 20) : undefined,
    selectedSubjectName:
      typeof input.selectedSubjectName === 'string'
        ? input.selectedSubjectName.slice(0, 100)
        : undefined,
    selectedSemester: input.selectedSemester === '2' ? '2' : '1',
    studentCount: typeof input.studentCount === 'number' ? input.studentCount : undefined,
    subjectCount: typeof input.subjectCount === 'number' ? input.subjectCount : undefined,
    unsavedGradesCount:
      typeof input.unsavedGradesCount === 'number' ? input.unsavedGradesCount : undefined,
  };
}

function getGeminiClient(): GoogleGenAI | null {
  const apiKey = process.env.GEMINI_API_KEY?.trim();
  if (!apiKey || apiKey === 'MY_GEMINI_API_KEY') {
    return null;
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

function isRetryableGeminiError(err: unknown): boolean {
  const status = (err as { status?: number })?.status;
  const message = err instanceof Error ? err.message : String(err);
  if (status === 429 || status === 500 || status === 502 || status === 503 || status === 504) {
    return true;
  }
  return /ECONNRESET|ETIMEDOUT|UNAVAILABLE|RESOURCE_EXHAUSTED|fetch failed|network/i.test(message);
}

async function generateWithRetry<T>(task: () => Promise<T>, maxRetries = 1): Promise<T> {
  let attempt = 0;
  while (true) {
    try {
      return await task();
    } catch (err) {
      console.warn(`Gemini attempt ${attempt + 1} failed:`, err instanceof Error ? err.message : err);
      if (attempt >= maxRetries || !isRetryableGeminiError(err)) {
        throw err;
      }
      const delayMs = 350 * Math.pow(2, attempt);
      attempt++;
      await new Promise((resolve) => setTimeout(resolve, delayMs));
    }
  }
}

function mapGeminiErrorResponse(err: unknown): { status: number; message: string } {
  const status = (err as { status?: number })?.status;
  const rawMessage = err instanceof Error ? err.message : String(err);

  if (status === 403 || /PERMISSION_DENIED|API_KEY_INVALID/i.test(rawMessage)) {
    return {
      status: 403,
      message:
        'Kunci API Gemini belum valid atau belum memiliki izin. Mohon periksa di menu Settings > Secrets.',
    };
  }
  if (status === 429 || /RESOURCE_EXHAUSTED/i.test(rawMessage)) {
    return {
      status: 429,
      message:
        'Asisten sedang menerima banyak pertanyaan sekaligus. Mohon tunggu sebentar lalu tekan Coba Lagi.',
    };
  }
  if (status === 404 || /NOT_FOUND/i.test(rawMessage)) {
    return {
      status: 502,
      message: 'Model Asisten AI tidak ditemukan. Silakan coba lagi beberapa saat.',
    };
  }
  return {
    status: 502,
    message: 'Maaf, Asisten AI sedang mengalami gangguan koneksi. Silakan tekan Coba Lagi.',
  };
}

async function createApp() {
  const app = express();
  app.use(express.json({ limit: '1mb' }));

  app.post('/api/assistant/chat', async (req: Request, res: Response) => {
    const rawMessages = (req.body as { messages?: unknown })?.messages;
    if (!Array.isArray(rawMessages) || rawMessages.length === 0) {
      res.status(400).json({ error: 'Mohon tulis pertanyaan terlebih dahulu.' });
      return;
    }

    const sanitizedTurns = rawMessages
      .slice(-14)
      .map((item) => {
        if (!item || typeof item !== 'object') return null;
        const role = (item as { role?: unknown }).role === 'assistant' ? 'model' : 'user';
        const text = String((item as { content?: unknown }).content || '')
          .trim()
          .slice(0, 2000);
        if (!text) return null;
        return { role, parts: [{ text }] };
      })
      .filter((t): t is { role: 'user' | 'model'; parts: Array<{ text: string }> } => t !== null);

    if (sanitizedTurns.length === 0 || sanitizedTurns[sanitizedTurns.length - 1].role !== 'user') {
      res.status(400).json({ error: 'Pertanyaan tidak boleh kosong.' });
      return;
    }

    const ai = getGeminiClient();
    if (!ai) {
      res.status(503).json({
        error:
          'Asisten AI belum aktif karena kunci API Gemini belum tersedia di pengaturan Secrets aplikasi.',
      });
      return;
    }

    const context = normalizeContext((req.body as { context?: unknown })?.context);
    const systemInstruction = buildAssistantSystemPrompt(context);

    try {
      const response = await generateWithRetry(() =>
        ai.models.generateContent({
          model: MODEL_NAME,
          contents: sanitizedTurns,
          config: {
            systemInstruction,
            thinkingConfig: { thinkingLevel: ThinkingLevel.LOW },
            responseMimeType: 'application/json',
            responseSchema: {
              type: Type.OBJECT,
              properties: {
                reply: {
                  type: Type.STRING,
                  description:
                    'Jawaban ramah, sabar, dan terstruktur langkah demi langkah dalam bahasa Indonesia untuk guru SD sepuh.',
                },
                suggestedActions: {
                  type: Type.ARRAY,
                  items: {
                    type: Type.OBJECT,
                    properties: {
                      label: {
                        type: Type.STRING,
                        description: 'Label singkat tombol navigasi, contoh: Buka Input Nilai',
                      },
                      targetTab: {
                        type: Type.STRING,
                        description:
                          'ID tab tujuan: gradebook, analytics, subjects, rapor, students, settings, teachers, atau admin.',
                      },
                    },
                    required: ['label', 'targetTab'],
                  },
                },
                followUpQuestions: {
                  type: Type.ARRAY,
                  items: {
                    type: Type.STRING,
                  },
                  description: '2 sampai 3 pertanyaan lanjutan singkat yang relevan.',
                },
              },
              required: ['reply', 'suggestedActions', 'followUpQuestions'],
            },
          },
        }),
      );

      const rawText = (response.text ?? '').trim();
      let parsed: Partial<{
        reply: unknown;
        suggestedActions: unknown;
        followUpQuestions: unknown;
      }> = {};
      try {
        parsed = JSON.parse(rawText);
      } catch {
        parsed = { reply: rawText };
      }

      const reply =
        typeof parsed.reply === 'string' && parsed.reply.trim()
          ? parsed.reply.trim()
          : 'Maaf Bapak/Ibu Guru, saya belum menangkap jawabannya dengan jelas. Bisa tolong tanyakan dengan kalimat yang lebih singkat?';

      const payload: AssistantApiResponse = {
        reply,
        suggestedActions: sanitizeSuggestedActions(parsed.suggestedActions, context),
        followUpQuestions: sanitizeFollowUpQuestions(parsed.followUpQuestions),
      };

      res.json(payload);
    } catch (err) {
      console.error('Gemini assistant error:', err);
      const mapped = mapGeminiErrorResponse(err);
      res.status(mapped.status).json({ error: mapped.message });
    }
  });

  if (process.env.NODE_ENV === 'production') {
    const distDir = path.resolve(__dirname, 'dist');
    app.use(express.static(distDir));
    app.get('/{*splat}', (_req: Request, res: Response) => {
      const indexFile = path.join(distDir, 'index.html');
      if (fs.existsSync(indexFile)) {
        res.sendFile(indexFile);
      } else {
        res.status(404).send('Build output not found. Run npm run build first.');
      }
    });
  } else {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: {
        middlewareMode: true,
        hmr: process.env.DISABLE_HMR !== 'true',
      },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  }

  return app;
}

createApp()
  .then((app) => {
    app.listen(PORT, '0.0.0.0', () => {
      console.log(`e-Rapor SD server listening on http://0.0.0.0:${PORT}`);
    });
  })
  .catch((err) => {
    console.error('Failed to start server:', err);
    process.exit(1);
  });
