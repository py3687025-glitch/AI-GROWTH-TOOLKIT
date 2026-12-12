import { useEffect, useRef, useState } from 'react';
import { Mic, MicOff } from 'lucide-react';
import { useToast } from '../context/ToastContext';

interface SpeechRecognitionAlternativeLike {
  transcript: string;
}

interface SpeechRecognitionResultLike {
  isFinal: boolean;
  length: number;
  0: SpeechRecognitionAlternativeLike;
}

interface SpeechRecognitionEventLike {
  resultIndex: number;
  results: {
    length: number;
    [index: number]: SpeechRecognitionResultLike;
  };
}

interface SpeechRecognitionErrorEventLike {
  error: string;
}

interface SpeechRecognitionLike {
  lang: string;
  continuous: boolean;
  interimResults: boolean;
  onstart: (() => void) | null;
  onend: (() => void) | null;
  onerror: ((event: SpeechRecognitionErrorEventLike) => void) | null;
  onresult: ((event: SpeechRecognitionEventLike) => void) | null;
  start: () => void;
  stop: () => void;
  abort: () => void;
}

type SpeechRecognitionCtor = new () => SpeechRecognitionLike;

function getSpeechRecognitionCtor(): SpeechRecognitionCtor | null {
  const win = window as unknown as {
    SpeechRecognition?: SpeechRecognitionCtor;
    webkitSpeechRecognition?: SpeechRecognitionCtor;
  };
  return win.SpeechRecognition || win.webkitSpeechRecognition || null;
}

function mapLanguageToLocale(languageHint?: string): string {
  const normalized = (languageHint || '').toLowerCase();
  if (normalized === 'hindi' || normalized === 'hi') return 'hi-IN';
  if (normalized.includes('hinglish') || normalized.includes('auto') || normalized.includes('hindi')) {
    return 'hi-IN';
  }
  if (normalized.includes('spanish')) return 'es-ES';
  if (normalized.includes('french')) return 'fr-FR';
  if (normalized.includes('german')) return 'de-DE';
  return 'en-IN';
}

interface VoiceInputButtonProps {
  languageHint?: string;
  onTranscript: (spokenText: string) => void;
  disabled?: boolean;
  compact?: boolean;
  label?: string;
}

export function VoiceInputButton({
  languageHint,
  onTranscript,
  disabled = false,
  compact = false,
  label,
}: VoiceInputButtonProps) {
  const { showToast } = useToast();
  const [listening, setListening] = useState(false);
  const recognitionRef = useRef<SpeechRecognitionLike | null>(null);
  const onTranscriptRef = useRef(onTranscript);

  useEffect(() => {
    onTranscriptRef.current = onTranscript;
  }, [onTranscript]);

  useEffect(() => {
    return () => {
      try {
        recognitionRef.current?.abort();
      } catch {
        // Ignore cleanup abort errors.
      }
      recognitionRef.current = null;
    };
  }, []);

  const handleToggle = () => {
    if (disabled) return;

    if (listening) {
      try {
        recognitionRef.current?.stop();
      } catch {
        // Ignore stop errors.
      }
      setListening(false);
      return;
    }

    const Ctor = getSpeechRecognitionCtor();
    if (!Ctor) {
      showToast(
        'Voice input is not supported in this browser. Please try Chrome or Edge.',
        'error',
      );
      return;
    }

    try {
      const recognition = new Ctor();
      recognition.lang = mapLanguageToLocale(languageHint);
      recognition.continuous = false;
      recognition.interimResults = false;

      recognition.onstart = () => {
        setListening(true);
      };

      recognition.onresult = (event) => {
        const chunks: string[] = [];
        for (let i = event.resultIndex; i < event.results.length; i += 1) {
          const result = event.results[i];
          if (result && result.isFinal && result[0]?.transcript) {
            chunks.push(result[0].transcript.trim());
          }
        }
        const finalTranscript = chunks.join(' ').trim();
        if (finalTranscript) {
          onTranscriptRef.current(finalTranscript);
          showToast('Voice captured.', 'success');
        }
      };

      recognition.onerror = (event) => {
        setListening(false);
        if (event.error === 'not-allowed' || event.error === 'service-not-allowed') {
          showToast('Microphone permission denied. Please allow mic access in browser settings.', 'error');
        } else if (event.error === 'no-speech') {
          showToast('No speech detected. Please speak clearly and try again.', 'info');
        } else if (event.error !== 'aborted') {
          showToast('Voice recognition could not complete. Please try again.', 'error');
        }
      };

      recognition.onend = () => {
        setListening(false);
        recognitionRef.current = null;
      };

      recognitionRef.current = recognition;
      recognition.start();
    } catch {
      setListening(false);
      showToast('Could not start microphone listening.', 'error');
    }
  };

  return (
    <button
      type="button"
      disabled={disabled}
      onClick={handleToggle}
      aria-label={listening ? 'Stop voice input' : label || 'Speak to type'}
      title={listening ? 'Stop listening' : 'Bol kar likhein (Voice input)'}
      className={`inline-flex items-center justify-center gap-1.5 rounded-lg border text-xs font-semibold transition-colors whitespace-nowrap shrink-0 cursor-pointer disabled:opacity-40 ${
        compact ? 'px-2 py-1' : 'px-3 py-1.5'
      } ${
        listening
          ? 'border-rose-500 bg-rose-600 text-white animate-pulse'
          : 'border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-700 dark:text-slate-200 hover:border-violet-400 dark:hover:border-violet-500 hover:text-violet-700 dark:hover:text-violet-300'
      }`}
    >
      {listening ? <MicOff className="h-3.5 w-3.5" /> : <Mic className="h-3.5 w-3.5 text-violet-600 dark:text-violet-400" />}
      <span>{listening ? 'Listening...' : label || 'Speak'}</span>
    </button>
  );
}
