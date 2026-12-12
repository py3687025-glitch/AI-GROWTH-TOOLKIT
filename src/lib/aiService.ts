import { auth } from './firebase';

export type AiProviderId =
  | 'auto'
  | 'gemini'
  | 'gemini-deep'
  | 'openai'
  | 'deepseek'
  | 'claude'
  | 'groq'
  | 'openrouter';

export interface ProviderInfo {
  id: Exclude<AiProviderId, 'auto'>;
  name: string;
  configured: boolean;
}

export interface AiHealthStatus {
  aiConfigured: boolean;
  defaultProvider: AiProviderId;
  providers: ProviderInfo[];
}

export interface AiGenerateRequest {
  toolId: string;
  toolName: string;
  category: string;
  prompt: string;
  tone: string;
  language: string;
  answerStyle?: string;
  provider?: AiProviderId;
}

export interface AiGenerateSuccess {
  ok: true;
  output: string;
  providerName: string;
  aborted?: boolean;
}

export interface AiGenerateError {
  ok: false;
  code:
    | 'AUTH_REQUIRED'
    | 'AI_NOT_CONFIGURED'
    | 'PROVIDER_NOT_CONFIGURED'
    | 'API_KEY_ERROR'
    | 'RATE_LIMITED'
    | 'INVALID_INPUT'
    | 'GENERATION_FAILED';
  message: string;
}

async function getBearerToken(forceRefresh = false): Promise<string | null> {
  const user = auth.currentUser;
  if (!user) return null;
  try {
    return await user.getIdToken(forceRefresh);
  } catch {
    return null;
  }
}

export type AiGenerateResponse = AiGenerateSuccess | AiGenerateError;

const DEFAULT_PROVIDERS: ProviderInfo[] = [
  { id: 'gemini', name: 'Google Gemini Instant', configured: false },
  { id: 'gemini-deep', name: 'Google Gemini Deep', configured: false },
  { id: 'openai', name: 'ChatGPT (OpenAI)', configured: false },
  { id: 'deepseek', name: 'DeepSeek', configured: false },
  { id: 'claude', name: 'Claude (Anthropic)', configured: false },
  { id: 'groq', name: 'Groq Llama (Fast)', configured: false },
  { id: 'openrouter', name: 'OpenRouter', configured: false },
];

export async function checkAiHealth(): Promise<AiHealthStatus> {
  try {
    const res = await fetch('/api/health');
    if (!res.ok) {
      return { aiConfigured: false, defaultProvider: 'gemini', providers: DEFAULT_PROVIDERS };
    }
    const data = await res.json();
    return {
      aiConfigured: Boolean(data.aiConfigured),
      defaultProvider: data.defaultProvider || 'gemini',
      providers: Array.isArray(data.providers) ? data.providers : DEFAULT_PROVIDERS,
    };
  } catch {
    return { aiConfigured: false, defaultProvider: 'gemini', providers: DEFAULT_PROVIDERS };
  }
}

export async function streamAiContent(
  req: AiGenerateRequest,
  onUpdate: (text: string, providerName: string) => void,
  signal?: AbortSignal,
): Promise<AiGenerateResponse> {
  let latestText = '';
  let activeProviderName = 'Google Gemini';

  try {
    const token = await getBearerToken(false);
    if (!token) {
      return {
        ok: false,
        code: 'AUTH_REQUIRED',
        message: 'Please sign in first to open and run AI tools.',
      };
    }

    const doFetch = (bearer: string) =>
      fetch('/api/ai/stream', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Accept: 'text/event-stream',
          Authorization: `Bearer ${bearer}`,
        },
        body: JSON.stringify(req),
        signal,
      });

    let res = await doFetch(token);
    if (res.status === 401) {
      const refreshed = await getBearerToken(true);
      if (refreshed) {
        res = await doFetch(refreshed);
      }
    }

    if (!res.ok) {
      const data = await res.json().catch(() => ({}));
      return {
        ok: false,
        code: data.error || 'GENERATION_FAILED',
        message: data.message || 'Unable to generate AI output right now. Please try again.',
      };
    }

    if (!res.body) {
      return {
        ok: false,
        code: 'GENERATION_FAILED',
        message: 'Streaming is not supported in this browser session. Please try again.',
      };
    }

    const reader = res.body.getReader();
    const decoder = new TextDecoder();
    let buffer = '';

    while (true) {
      const { done, value } = await reader.read();
      if (done) break;
      buffer += decoder.decode(value, { stream: true });

      const frames = buffer.split('\n\n');
      buffer = frames.pop() || '';

      for (const frame of frames) {
        const line = frame
          .split('\n')
          .find((l) => l.startsWith('data:'));
        if (!line) continue;
        const jsonStr = line.slice(5).trim();
        if (!jsonStr) continue;

        let event: { type?: string; text?: string; providerName?: string; code?: AiGenerateError['code']; message?: string };
        try {
          event = JSON.parse(jsonStr);
        } catch {
          continue;
        }

        if (event.type === 'meta' && event.providerName) {
          activeProviderName = event.providerName;
        } else if (event.type === 'update' && typeof event.text === 'string') {
          latestText = event.text;
          onUpdate(latestText, activeProviderName);
        } else if (event.type === 'error') {
          return {
            ok: false,
            code: event.code || 'GENERATION_FAILED',
            message: event.message || 'Unable to finish generating right now. Please try again.',
          };
        } else if (event.type === 'done') {
          if (event.providerName) {
            activeProviderName = event.providerName;
          }
          return {
            ok: true,
            output: latestText.trim(),
            providerName: activeProviderName,
          };
        }
      }
    }

    return {
      ok: true,
      output: latestText.trim(),
      providerName: activeProviderName,
    };
  } catch (err) {
    if ((err as { name?: string })?.name === 'AbortError') {
      return {
        ok: true,
        output: latestText.trim(),
        providerName: activeProviderName,
        aborted: true,
      };
    }
    return {
      ok: false,
      code: 'GENERATION_FAILED',
      message: 'Network connection error while reaching the AI server. Please check your connection and try again.',
    };
  }
}

export async function generateAiContent(req: AiGenerateRequest): Promise<AiGenerateResponse> {
  try {
    const token = await getBearerToken(false);
    if (!token) {
      return {
        ok: false,
        code: 'AUTH_REQUIRED',
        message: 'Please sign in first to open and run AI tools.',
      };
    }

    const doFetch = (bearer: string) =>
      fetch('/api/ai/generate', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${bearer}`,
        },
        body: JSON.stringify(req),
      });

    let res = await doFetch(token);
    if (res.status === 401) {
      const refreshed = await getBearerToken(true);
      if (refreshed) {
        res = await doFetch(refreshed);
      }
    }

    const data = await res.json().catch(() => ({}));

    if (!res.ok) {
      return {
        ok: false,
        code: data.error || 'GENERATION_FAILED',
        message: data.message || 'Unable to generate AI output right now. Please try again.',
      };
    }

    return {
      ok: true,
      output: data.output || '',
      providerName: data.providerName || 'Google Gemini',
    };
  } catch {
    return {
      ok: false,
      code: 'GENERATION_FAILED',
      message: 'Network connection error while reaching the AI server. Please check your connection and try again.',
    };
  }
}
