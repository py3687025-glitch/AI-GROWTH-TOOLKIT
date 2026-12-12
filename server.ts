import 'dotenv/config';
import crypto from 'crypto';
import express from 'express';
import fs from 'fs';
import path from 'path';
import zlib from 'zlib';
import { fileURLToPath } from 'url';
import { GoogleGenAI, ThinkingLevel } from '@google/genai';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const PORT = Number(process.env.PORT || 3000);
const isProduction = process.env.NODE_ENV === 'production';

const FIREBASE_CERTS_URL =
  'https://www.googleapis.com/robot/v1/metadata/x509/securetoken@system.gserviceaccount.com';

function loadFirebaseProjectId(): string {
  const fromEnv = process.env.FIREBASE_PROJECT_ID?.trim();
  if (fromEnv) return fromEnv;
  try {
    const raw = fs.readFileSync(path.resolve(__dirname, 'firebase-applet-config.json'), 'utf8');
    const parsed = JSON.parse(raw) as { projectId?: string };
    return typeof parsed.projectId === 'string' ? parsed.projectId.trim() : '';
  } catch {
    return '';
  }
}

const FIREBASE_PROJECT_ID = loadFirebaseProjectId();

let cachedCerts: Record<string, string> = {};
let certsExpiresAt = 0;

async function getFirebasePublicCerts(forceRefresh = false): Promise<Record<string, string>> {
  const now = Date.now();
  if (!forceRefresh && certsExpiresAt > now && Object.keys(cachedCerts).length > 0) {
    return cachedCerts;
  }
  const resp = await fetch(FIREBASE_CERTS_URL);
  if (!resp.ok) {
    throw new Error(`Failed to fetch Firebase signing certificates (${resp.status})`);
  }
  const cacheControl = resp.headers.get('cache-control') || '';
  const maxAgeMatch = cacheControl.match(/max-age=(\d+)/i);
  const maxAgeSec = maxAgeMatch ? Math.max(60, Number(maxAgeMatch[1])) : 3600;
  const certs = (await resp.json()) as Record<string, string>;
  cachedCerts = certs;
  certsExpiresAt = now + maxAgeSec * 1000;
  return certs;
}

function decodeBase64UrlJson<T>(segment: string): T | null {
  try {
    const normalized = segment.replace(/-/g, '+').replace(/_/g, '/');
    const padLen = (4 - (normalized.length % 4)) % 4;
    const json = Buffer.from(normalized + '='.repeat(padLen), 'base64').toString('utf8');
    return JSON.parse(json) as T;
  } catch {
    return null;
  }
}

function decodeBase64UrlBuffer(segment: string): Buffer | null {
  try {
    const normalized = segment.replace(/-/g, '+').replace(/_/g, '/');
    const padLen = (4 - (normalized.length % 4)) % 4;
    return Buffer.from(normalized + '='.repeat(padLen), 'base64');
  } catch {
    return null;
  }
}

interface VerifiedUser {
  uid: string;
  email: string | null;
  emailVerified: boolean;
}

async function verifyFirebaseAuthHeader(
  authHeader: string | undefined,
): Promise<VerifiedUser | null> {
  if (!FIREBASE_PROJECT_ID) return null;
  if (!authHeader || !authHeader.startsWith('Bearer ')) return null;
  const token = authHeader.slice(7).trim();
  if (!token || token.length > 8192) return null;

  const parts = token.split('.');
  if (parts.length !== 3) return null;
  const [headerB64, payloadB64, sigB64] = parts;

  const header = decodeBase64UrlJson<{ alg?: unknown; kid?: unknown }>(headerB64);
  if (!header || header.alg !== 'RS256' || typeof header.kid !== 'string' || !header.kid) {
    return null;
  }

  const payload = decodeBase64UrlJson<{
    aud?: unknown;
    iss?: unknown;
    sub?: unknown;
    exp?: unknown;
    iat?: unknown;
    auth_time?: unknown;
    email?: unknown;
    email_verified?: unknown;
  }>(payloadB64);
  if (!payload) return null;

  const nowSec = Math.floor(Date.now() / 1000);
  const expectedIssuer = `https://securetoken.google.com/${FIREBASE_PROJECT_ID}`;
  if (
    payload.aud !== FIREBASE_PROJECT_ID ||
    payload.iss !== expectedIssuer ||
    typeof payload.sub !== 'string' ||
    payload.sub.length === 0 ||
    payload.sub.length > 128 ||
    typeof payload.exp !== 'number' ||
    payload.exp <= nowSec - 30 ||
    typeof payload.iat !== 'number' ||
    payload.iat > nowSec + 60 ||
    (typeof payload.auth_time === 'number' && payload.auth_time > nowSec + 60)
  ) {
    return null;
  }

  const signature = decodeBase64UrlBuffer(sigB64);
  if (!signature || signature.length === 0) return null;

  try {
    let certs = await getFirebasePublicCerts(false);
    let certPem = certs[header.kid];
    if (!certPem) {
      certs = await getFirebasePublicCerts(true);
      certPem = certs[header.kid];
    }
    if (!certPem) return null;

    const verifier = crypto.createVerify('RSA-SHA256');
    verifier.update(`${headerB64}.${payloadB64}`);
    verifier.end();
    if (!verifier.verify(certPem, signature)) {
      return null;
    }

    return {
      uid: payload.sub,
      email: typeof payload.email === 'string' ? payload.email : null,
      emailVerified: payload.email_verified === true,
    };
  } catch {
    return null;
  }
}

type ProviderId = 'auto' | 'gemini' | 'gemini-deep' | 'openai' | 'deepseek' | 'claude' | 'groq' | 'openrouter';

const ALLOWED_PROVIDERS: ReadonlySet<string> = new Set([
  'auto',
  'gemini',
  'gemini-deep',
  'openai',
  'deepseek',
  'claude',
  'groq',
  'openrouter',
]);

interface ProviderMeta {
  id: Exclude<ProviderId, 'auto'>;
  name: string;
  model: string;
  envVar: string;
  configured: boolean;
}

function readSecret(envVar: string): string | undefined {
  const raw = process.env[envVar]?.trim();
  if (!raw || raw.startsWith('MY_') || raw === 'YOUR_API_KEY') {
    return undefined;
  }
  return raw;
}

function getProviderStatuses(): ProviderMeta[] {
  const defs: Array<Omit<ProviderMeta, 'configured'>> = [
    { id: 'gemini', name: 'Google Gemini Instant', model: 'gemini-3.5-flash-lite', envVar: 'GEMINI_API_KEY' },
    { id: 'gemini-deep', name: 'Google Gemini Deep', model: 'gemini-4-hydrogen', envVar: 'GEMINI_API_KEY' },
    { id: 'openai', name: 'ChatGPT (OpenAI)', model: 'gpt-4o-mini', envVar: 'OPENAI_API_KEY' },
    { id: 'deepseek', name: 'DeepSeek', model: 'deepseek-chat', envVar: 'DEEPSEEK_API_KEY' },
    { id: 'claude', name: 'Claude (Anthropic)', model: 'claude-3-5-haiku-latest', envVar: 'ANTHROPIC_API_KEY' },
    { id: 'groq', name: 'Groq Llama (Fast)', model: 'llama-3.3-70b-versatile', envVar: 'GROQ_API_KEY' },
    { id: 'openrouter', name: 'OpenRouter', model: 'meta-llama/llama-3.3-70b-instruct:free', envVar: 'OPENROUTER_API_KEY' },
  ];
  return defs.map((d) => ({
    id: d.id,
    name: d.name,
    model: d.model,
    envVar: d.envVar,
    configured: Boolean(readSecret(d.envVar)),
  }));
}

function resolveProvider(requested: ProviderId): { ok: true; provider: ProviderMeta } | { ok: false; message: string; code: string } {
  const statuses = getProviderStatuses();
  if (requested === 'auto') {
    const active = statuses.find((p) => p.configured);
    if (!active) {
      return {
        ok: false,
        code: 'AI_NOT_CONFIGURED',
        message: 'No AI provider key is configured on the server yet. Please configure GEMINI_API_KEY in Settings > Secrets.',
      };
    }
    return { ok: true, provider: active };
  }

  const chosen = statuses.find((p) => p.id === requested);
  if (!chosen) {
    return {
      ok: false,
      code: 'INVALID_PROVIDER',
      message: 'Selected AI provider is not supported.',
    };
  }
  if (!chosen.configured) {
    return {
      ok: false,
      code: 'PROVIDER_NOT_CONFIGURED',
      message: `${chosen.name} requires your own server-side ${chosen.envVar} secret in Settings > Secrets. Please switch to Google Gemini (or Auto) for instant live answers.`,
    };
  }
  return { ok: true, provider: chosen };
}

/**
 * Strictly removes raw markdown markers and forbidden symbols across ALL AI tools:
 * @, #, $, %, &, *, |, \, `, ~, ^, and decorative divider rules.
 * Preserves natural readability in English, Hindi (Devanagari), and Hinglish.
 */
export function cleanAiOutput(raw: string): string {
  let text = raw.replace(/\r\n/g, '\n');

  // Remove fenced code markers while preserving readable inner text
  text = text.replace(/```[a-zA-Z0-9_-]*\n?/g, '').replace(/```/g, '').replace(/`/g, '');

  // Remove markdown horizontal divider lines and pipe-table divider lines
  text = text.replace(/^\s*[-*_=~]{3,}\s*$/gm, '');
  text = text.replace(/^\s*\|?[\s:-]+\|[\s|:-]*$/gm, '');

  // Strip heading markers
  text = text.replace(/^\s*#{1,6}\s*/gm, '');

  // Convert leading asterisk bullets to simple hyphen bullets
  text = text.replace(/^\s*\*+\s+/gm, '- ');

  // Replace semantic uses of $, %, &, @ before stripping all remaining symbols
  text = text.replace(/\$\s*(\d)/g, 'USD $1');
  text = text.replace(/(\d)\s*%/g, '$1 percent');
  text = text.replace(/([^\s])\s*&\s*([^\s])/g, '$1 and $2');
  text = text.replace(/([a-zA-Z0-9._-]+)@([a-zA-Z0-9.-]+\.[a-zA-Z]{2,})/g, '$1 at $2');

  // Unwrap underscore emphasis while avoiding damage to plain words
  text = text.replace(/_{2,}([^_\n]+)_{2,}/g, '$1');

  // Unconditionally strip every forbidden decorative/markdown character across ALL tools
  text = text.replace(/[@#$%&*|\\`~^]+/g, ' ');

  // Normalize extra spaces inside lines without breaking paragraph spacing or indentation
  text = text.replace(/[ \t]+([.,!?:;])/g, '$1');
  text = text.replace(/[ \t]{2,}/g, ' ');
  text = text.replace(/^ +$/gm, '');
  text = text.replace(/\n{3,}/g, '\n\n');

  return text.trimStart();
}

const GLOBAL_STRICT_SYSTEM_INSTRUCTION = [
  'You are an expert, warm, thoughtful human mentor and specialist writer for the AI Website and Business Growth Toolkit.',
  'These rules apply to EVERY single question and ALL 50 AI tools without exception:',
  '',
  '1. 100 PERCENT NATURAL HUMAN-LIKE, SIMPLE LANGUAGE (BILKUL NATURAL AUR SARAL BHASHA):',
  '   - Write in a completely natural, authentic, engaging human voice—like a knowledgeable, helpful real person explaining things directly to a friend or client. Never sound robotic, templated, repetitive, or overly stiff.',
  '   - Use easy, clear, everyday words that any beginner, student, creator, or business owner can understand effortlessly on the first read.',
  '   - Avoid heavy confusing jargon. Whenever you mention a technical or business term, immediately explain it naturally in one simple sentence.',
  '   - Vary sentence length and transitions smoothly so reading feels effortless and enjoyable.',
  '',
  '2. LONG, DETAILED, AND STEP-BY-STEP ANSWERS:',
  '   - Always give a thorough, detailed, complete, and practical answer—never give lazy one-line or overly short replies.',
  '   - Adapt cleanly to how the user asks the question. If the user asks for step-by-step guidance, provide clearly numbered steps (Step 1:, Step 2:, Step 3:, ... or चरण 1:, चरण 2:, ... in Hindi) where each step explains what to do, why it matters, and gives a concrete real-life example.',
  '   - Structure long answers smoothly with plain-text headings on their own line:',
  '     Title on the first line',
  '     Simple Overview (short friendly introduction)',
  '     Detailed Step-by-Step Breakdown or Main Sections (numbered points and simple hyphen bullets)',
  '     Practical Real-World Example or Ready-to-Use Template',
  '     Helpful Tips and Common Mistakes to Avoid',
  '     Clear Conclusion and Next Action Step',
  '',
  '3. LANGUAGE SUPPORT (HINDI, ENGLISH, HINGLISH):',
  '   - If Output Language is "Auto (Match Question)", reply in the exact language and script used by the user: Devanagari Hindi for Hindi questions, natural Romanized Hinglish for Hinglish questions, and simple English for English questions.',
  '   - If Output Language is "English", reply in simple, clear, natural English.',
  '   - If Output Language is "Hindi", reply in simple, natural Devanagari Hindi.',
  '   - If Output Language is "Hinglish (Hindi + English)", reply in easy conversational Hinglish (Hindi written in English letters mixed naturally with everyday English words).',
  '   - If Output Language is "Hindi + English + Hinglish", provide a well-organized response with three clearly labeled detailed sections: Part 1 in Simple English, Part 2 in Simple Hindi (Devanagari), and Part 3 in Easy Hinglish.',
  '   - For any other requested language, respond naturally and simply in that language.',
  '',
  '4. ZERO FORBIDDEN SYMBOLS (CRITICAL — STRICTLY OBEY):',
  '   - NEVER output ANY of these characters anywhere in your answer: @  #  $  %  &  *  |  \\  `  ~  ^',
  '   - NEVER use markdown headings, bold asterisks, italic stars, code fences, pipe tables, or horizontal divider lines like --- or ___.',
  '   - Write "and" (or "aur" / "और") instead of ampersand.',
  '   - Write "percent" (or "pratishat" / "प्रतिशत") instead of the percent sign.',
  '   - Write "USD", "INR", or "Rupees" instead of currency symbols.',
  '   - Write email addresses as "name at example.com" and handles as plain names without the at sign.',
  '   - For tag or hashtag tools, write clean tag names separated by commas or numbered lines without the hash sign.',
  '   - Use ONLY normal letters, Devanagari/Unicode language script, numbers, spaces, line breaks, simple hyphen bullets (- ), periods, commas, colons, question marks, exclamation marks, and parentheses.',
].join('\n');

interface GenerateBody {
  toolId?: string;
  toolName?: string;
  category?: string;
  prompt?: string;
  tone?: string;
  language?: string;
  answerStyle?: string;
  provider?: string;
}

function parseGenerateRequest(body: unknown) {
  const b = (body && typeof body === 'object' ? body : {}) as GenerateBody;
  const toolId = typeof b.toolId === 'string' ? b.toolId.trim().slice(0, 80) : 'instant-ask';
  const toolName = typeof b.toolName === 'string' ? b.toolName.trim().slice(0, 140) : 'Instant AI Assistant';
  const category = typeof b.category === 'string' ? b.category.trim().slice(0, 60) : 'General Q&A';
  const tone = typeof b.tone === 'string' ? b.tone.trim().slice(0, 60) : 'Friendly & Clear';
  const language = typeof b.language === 'string' ? b.language.trim().slice(0, 50) : 'Auto (Match Question)';
  const answerStyle =
    typeof b.answerStyle === 'string' && b.answerStyle.trim()
      ? b.answerStyle.trim().slice(0, 80)
      : 'Step-by-Step Detailed Guide';
  const rawProvider = typeof b.provider === 'string' ? b.provider.trim().toLowerCase() : 'auto';
  const provider: ProviderId = ALLOWED_PROVIDERS.has(rawProvider) ? (rawProvider as ProviderId) : 'auto';
  const prompt = typeof b.prompt === 'string' ? b.prompt.trim().slice(0, 8000) : '';

  const fullPrompt = [
    `Tool: ${toolName} (${category})`,
    `Preferred Tone: ${tone}`,
    `Output Language: ${language}`,
    `Requested Answer Style: ${answerStyle}`,
    'Reminder: Give a long, thorough, simple, step-by-step explanation matching the user request, and never use the characters @ # $ % & * | \\ ` ~ ^.',
    '',
    prompt,
  ].join('\n');

  return { toolId, toolName, category, tone, language, answerStyle, provider, prompt, fullPrompt };
}

function mapUpstreamError(err: unknown, providerName: string): { status: number; code: string; message: string } {
  const msg = err instanceof Error ? err.message : String(err);
  const lower = msg.toLowerCase();
  if (
    msg.includes('API_KEY_INVALID') ||
    msg.includes('PERMISSION_DENIED') ||
    msg.includes('401') ||
    msg.includes('403') ||
    lower.includes('invalid api key') ||
    lower.includes('authentication')
  ) {
    return {
      status: 401,
      code: 'API_KEY_ERROR',
      message: `${providerName} API key verification failed. Please check the server secret in Settings > Secrets.`,
    };
  }
  if (msg.includes('429') || lower.includes('resource_exhausted') || lower.includes('rate limit') || lower.includes('quota')) {
    return {
      status: 429,
      code: 'RATE_LIMITED',
      message: `${providerName} rate limit reached. Please wait a few seconds and try again.`,
    };
  }
  return {
    status: 500,
    code: 'GENERATION_FAILED',
    message: `Unable to get a response from ${providerName} right now. Please try again shortly.`,
  };
}

// Fixed official provider HTTPS endpoints (never derived from client input)
const OPENAI_COMPAT_ENDPOINTS: Record<'openai' | 'deepseek' | 'groq' | 'openrouter', string> = {
  openai: 'https://api.openai.com/v1/chat/completions',
  deepseek: 'https://api.deepseek.com/chat/completions',
  groq: 'https://api.groq.com/openai/v1/chat/completions',
  openrouter: 'https://openrouter.ai/api/v1/chat/completions',
};

async function* streamOpenAICompatible(
  providerId: 'openai' | 'deepseek' | 'groq' | 'openrouter',
  model: string,
  apiKey: string,
  fullPrompt: string,
  signal: AbortSignal,
): AsyncGenerator<string> {
  const endpoint = OPENAI_COMPAT_ENDPOINTS[providerId];
  const headers: Record<string, string> = {
    'Content-Type': 'application/json',
    Authorization: `Bearer ${apiKey}`,
  };
  if (providerId === 'openrouter') {
    headers['HTTP-Referer'] = process.env.APP_URL || 'http://localhost:3000';
    headers['X-Title'] = 'AI Website & Business Growth Toolkit';
  }

  const upstream = await fetch(endpoint, {
    method: 'POST',
    headers,
    signal,
    body: JSON.stringify({
      model,
      stream: true,
      messages: [
        { role: 'system', content: GLOBAL_STRICT_SYSTEM_INSTRUCTION },
        { role: 'user', content: fullPrompt },
      ],
    }),
  });

  if (!upstream.ok || !upstream.body) {
    const errBody = await upstream.text().catch(() => '');
    throw new Error(`HTTP ${upstream.status}: ${errBody.slice(0, 200)}`);
  }

  const reader = upstream.body.getReader();
  const decoder = new TextDecoder();
  let buffer = '';

  while (true) {
    const { done, value } = await reader.read();
    if (done) break;
    buffer += decoder.decode(value, { stream: true });
    const lines = buffer.split('\n');
    buffer = lines.pop() || '';
    for (const line of lines) {
      const trimmed = line.trim();
      if (!trimmed.startsWith('data:')) continue;
      const payload = trimmed.slice(5).trim();
      if (payload === '[DONE]') return;
      try {
        const parsed = JSON.parse(payload);
        const piece = parsed?.choices?.[0]?.delta?.content;
        if (typeof piece === 'string' && piece.length > 0) {
          yield piece;
        }
      } catch {
        // Ignore partial JSON frames
      }
    }
  }
}

async function* streamAnthropicClaude(
  model: string,
  apiKey: string,
  fullPrompt: string,
  signal: AbortSignal,
): AsyncGenerator<string> {
  const upstream = await fetch('https://api.anthropic.com/v1/messages', {
    method: 'POST',
    signal,
    headers: {
      'Content-Type': 'application/json',
      'x-api-key': apiKey,
      'anthropic-version': '2023-06-01',
    },
    body: JSON.stringify({
      model,
      max_tokens: 4096,
      stream: true,
      system: GLOBAL_STRICT_SYSTEM_INSTRUCTION,
      messages: [{ role: 'user', content: fullPrompt }],
    }),
  });

  if (!upstream.ok || !upstream.body) {
    const errBody = await upstream.text().catch(() => '');
    throw new Error(`HTTP ${upstream.status}: ${errBody.slice(0, 200)}`);
  }

  const reader = upstream.body.getReader();
  const decoder = new TextDecoder();
  let buffer = '';

  while (true) {
    const { done, value } = await reader.read();
    if (done) break;
    buffer += decoder.decode(value, { stream: true });
    const lines = buffer.split('\n');
    buffer = lines.pop() || '';
    for (const line of lines) {
      const trimmed = line.trim();
      if (!trimmed.startsWith('data:')) continue;
      const payload = trimmed.slice(5).trim();
      try {
        const parsed = JSON.parse(payload);
        if (parsed?.type === 'content_block_delta' && typeof parsed?.delta?.text === 'string') {
          yield parsed.delta.text;
        }
      } catch {
        // Ignore non-delta SSE events
      }
    }
  }
}

async function* streamProviderText(
  provider: ProviderMeta,
  fullPrompt: string,
  signal: AbortSignal,
): AsyncGenerator<string> {
  const apiKey = readSecret(provider.envVar);
  if (!apiKey) {
    throw new Error(`Missing ${provider.envVar}`);
  }

  if (provider.id === 'gemini' || provider.id === 'gemini-deep') {
    const ai = new GoogleGenAI({
      apiKey,
      httpOptions: {
        headers: {
          'User-Agent': 'aistudio-build',
        },
      },
    });

    const isDeep = provider.id === 'gemini-deep';
    const stream = await ai.models.generateContentStream({
      model: isDeep ? 'gemini-4-hydrogen' : 'gemini-3.5-flash-lite',
      contents: fullPrompt,
      config: {
        systemInstruction: GLOBAL_STRICT_SYSTEM_INSTRUCTION,
        thinkingConfig: {
          thinkingLevel: isDeep ? ThinkingLevel.LOW : ThinkingLevel.MINIMAL,
        },
      },
    });

    for await (const chunk of stream) {
      if (signal.aborted) return;
      const piece = chunk.text;
      if (typeof piece === 'string' && piece.length > 0) {
        yield piece;
      }
    }
    return;
  }

  if (provider.id === 'claude') {
    yield* streamAnthropicClaude(provider.model, apiKey, fullPrompt, signal);
    return;
  }

  yield* streamOpenAICompatible(provider.id, provider.model, apiKey, fullPrompt, signal);
}

async function startServer() {
  const app = express();
  app.use(express.json({ limit: '1mb' }));
  app.use(
    (
      err: { status?: number; type?: string } | null,
      _req: express.Request,
      res: express.Response,
      next: express.NextFunction,
    ) => {
      if (err && (err.type === 'entity.parse.failed' || err.status === 400)) {
        res.status(400).json({
          error: 'INVALID_INPUT',
          message: 'Invalid request payload format.',
        });
        return;
      }
      if (err && err.type === 'entity.too.large') {
        res.status(413).json({
          error: 'INVALID_INPUT',
          message: 'Your prompt is too large. Please shorten your input and try again.',
        });
        return;
      }
      next(err);
    },
  );

  app.get('/api/health', (_req, res) => {
    const providers = getProviderStatuses().map(({ id, name, configured }) => ({
      id,
      name,
      configured,
    }));
    const active = providers.find((p) => p.configured);
    res.json({
      ok: true,
      aiConfigured: Boolean(active),
      defaultProvider: active?.id ?? 'gemini',
      providers,
      timestamp: new Date().toISOString(),
    });
  });

  // Fast real-time SSE streaming endpoint for ~1 second time-to-first-token (requires Firebase sign-in)
  app.post('/api/ai/stream', async (req, res) => {
    const verifiedUser = await verifyFirebaseAuthHeader(req.headers.authorization);
    if (!verifiedUser) {
      res.status(401).json({
        error: 'AUTH_REQUIRED',
        message: 'Please sign in first to open and run AI tools.',
      });
      return;
    }

    const parsed = parseGenerateRequest(req.body);
    if (!parsed.prompt) {
      res.status(400).json({
        error: 'INVALID_INPUT',
        message: 'Please enter your question or tool details before generating.',
      });
      return;
    }

    const resolved = resolveProvider(parsed.provider);
    if (!resolved.ok) {
      res.status(resolved.code === 'INVALID_PROVIDER' ? 400 : 503).json({
        error: resolved.code,
        message: resolved.message,
      });
      return;
    }

    res.setHeader('Content-Type', 'text/event-stream; charset=utf-8');
    res.setHeader('Cache-Control', 'no-cache, no-transform');
    res.setHeader('Connection', 'keep-alive');
    res.setHeader('X-Accel-Buffering', 'no');
    res.flushHeaders?.();

    const controller = new AbortController();
    res.on('close', () => {
      if (!res.writableEnded) {
        controller.abort();
      }
    });

    const writeEvent = (payload: Record<string, unknown>) => {
      if (!res.writableEnded) {
        res.write(`data: ${JSON.stringify(payload)}\n\n`);
      }
    };

    writeEvent({
      type: 'meta',
      provider: resolved.provider.id,
      providerName: resolved.provider.name,
      toolId: parsed.toolId,
    });

    let accumulated = '';
    let lastFlushedText = '';
    let lastFlushAt = 0;

    try {
      for await (const rawPiece of streamProviderText(resolved.provider, parsed.fullPrompt, controller.signal)) {
        if (controller.signal.aborted) break;
        accumulated += rawPiece;
        const now = Date.now();
        // Immediately push the very first visible token, then flush at ~60fps (16ms) for buttery-smooth streaming
        if (lastFlushedText === '' || now - lastFlushAt >= 16) {
          const cleaned = cleanAiOutput(accumulated);
          if (cleaned && cleaned !== lastFlushedText) {
            writeEvent({ type: 'update', text: cleaned });
            lastFlushedText = cleaned;
            lastFlushAt = now;
          }
        }
      }

      if (!controller.signal.aborted) {
        const finalClean = cleanAiOutput(accumulated).trim();
        if (!finalClean) {
          writeEvent({
            type: 'error',
            code: 'EMPTY_RESPONSE',
            message: 'The AI returned an empty response. Please try phrasing your question slightly differently.',
          });
        } else {
          if (finalClean !== lastFlushedText) {
            writeEvent({ type: 'update', text: finalClean });
          }
          writeEvent({
            type: 'done',
            provider: resolved.provider.id,
            providerName: resolved.provider.name,
          });
        }
      }
    } catch (err) {
      if (!controller.signal.aborted) {
        const mapped = mapUpstreamError(err, resolved.provider.name);
        writeEvent({
          type: 'error',
          code: mapped.code,
          message: mapped.message,
        });
      }
    } finally {
      if (!res.writableEnded) {
        res.end();
      }
    }
  });

  // Standard JSON endpoint (requires Firebase sign-in; shares the low-latency engine & strict symbol sanitizer)
  app.post('/api/ai/generate', async (req, res) => {
    const verifiedUser = await verifyFirebaseAuthHeader(req.headers.authorization);
    if (!verifiedUser) {
      res.status(401).json({
        error: 'AUTH_REQUIRED',
        message: 'Please sign in first to open and run AI tools.',
      });
      return;
    }

    const parsed = parseGenerateRequest(req.body);
    if (!parsed.prompt) {
      res.status(400).json({
        error: 'INVALID_INPUT',
        message: 'Please enter your question or tool details before generating.',
      });
      return;
    }

    const resolved = resolveProvider(parsed.provider);
    if (!resolved.ok) {
      res.status(resolved.code === 'INVALID_PROVIDER' ? 400 : 503).json({
        error: resolved.code,
        message: resolved.message,
      });
      return;
    }

    const controller = new AbortController();
    res.on('close', () => {
      if (!res.writableEnded) controller.abort();
    });

    try {
      let accumulated = '';
      for await (const piece of streamProviderText(resolved.provider, parsed.fullPrompt, controller.signal)) {
        accumulated += piece;
      }
      const cleaned = cleanAiOutput(accumulated).trim();
      if (!cleaned) {
        res.status(502).json({
          error: 'EMPTY_RESPONSE',
          message: 'The AI model returned an empty response. Please try refining your input.',
        });
        return;
      }
      res.json({
        output: cleaned,
        provider: resolved.provider.id,
        providerName: resolved.provider.name,
        toolId: parsed.toolId,
      });
    } catch (err) {
      const mapped = mapUpstreamError(err, resolved.provider.name);
      res.status(mapped.status).json({
        error: mapped.code,
        message: mapped.message,
      });
    }
  });

  if (!isProduction) {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(__dirname, 'dist');
    const compressibleMime: Record<string, string> = {
      '.js': 'application/javascript; charset=utf-8',
      '.mjs': 'application/javascript; charset=utf-8',
      '.css': 'text/css; charset=utf-8',
      '.html': 'text/html; charset=utf-8',
      '.svg': 'image/svg+xml; charset=utf-8',
      '.json': 'application/json; charset=utf-8',
    };

    app.use((req, res, next) => {
      if (req.method !== 'GET' || req.path.startsWith('/api/')) {
        next();
        return;
      }
      const cleanRel = (req.path === '/' ? 'index.html' : req.path.replace(/^\/+/, ''));
      const ext = path.extname(cleanRel).toLowerCase();
      const contentType = compressibleMime[ext];
      if (!contentType) {
        next();
        return;
      }
      const resolvedFile = path.resolve(distDir, cleanRel);
      if (resolvedFile !== path.join(distDir, 'index.html') && !resolvedFile.startsWith(distDir + path.sep)) {
        next();
        return;
      }
      if (!fs.existsSync(resolvedFile) || !fs.statSync(resolvedFile).isFile()) {
        next();
        return;
      }

      const acceptEncoding = String(req.headers['accept-encoding'] || '');
      res.setHeader('Content-Type', contentType);
      res.setHeader('Vary', 'Accept-Encoding');
      res.setHeader(
        'Cache-Control',
        cleanRel.startsWith('assets/') ? 'public, max-age=31536000, immutable' : 'no-cache',
      );

      const stream = fs.createReadStream(resolvedFile);
      stream.on('error', () => {
        if (!res.headersSent) next();
      });

      if (acceptEncoding.includes('br')) {
        res.setHeader('Content-Encoding', 'br');
        stream.pipe(zlib.createBrotliCompress()).pipe(res);
      } else if (acceptEncoding.includes('gzip')) {
        res.setHeader('Content-Encoding', 'gzip');
        stream.pipe(zlib.createGzip({ level: 6 })).pipe(res);
      } else {
        stream.pipe(res);
      }
    });

    app.use(
      express.static(distDir, {
        etag: true,
        setHeaders(res, filePath) {
          if (filePath.includes(`${path.sep}assets${path.sep}images${path.sep}`)) {
            res.setHeader('Cache-Control', 'public, max-age=604800');
          } else if (filePath.startsWith(path.join(distDir, 'assets') + path.sep)) {
            res.setHeader('Cache-Control', 'public, max-age=31536000, immutable');
          } else if (filePath.endsWith('index.html')) {
            res.setHeader('Cache-Control', 'no-cache');
          }
        },
      }),
    );
    app.get('*', (_req, res) => {
      res.setHeader('Cache-Control', 'no-cache');
      res.sendFile(path.join(distDir, 'index.html'));
    });
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`Server running on http://0.0.0.0:${PORT}`);
  });
}

startServer().catch((err) => {
  console.error('Failed to start server:', err);
  process.exit(1);
});
