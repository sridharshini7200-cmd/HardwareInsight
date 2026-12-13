import React, { useCallback, useEffect, useRef, useState } from 'react';
import { Moon, Send, Sun } from 'lucide-react';
import { ChatMessageCard } from './components/ChatMessageCard';
import { HardwareSpecView } from './components/HardwareSpecView';
import { SafetyPrivacyView } from './components/SafetyPrivacyView';
import { SnapshotRail } from './components/SnapshotRail';
import { ToolAllowlistView } from './components/ToolAllowlistView';
import { type AppSection, TopBar } from './components/TopBar';
import type {
  ChatApiResponse,
  ChatTurnMessage,
  HardwareSnapshot,
  InspectionMode,
} from './types/hardware';

const STORAGE_MESSAGES_KEY = 'syslens_chat_messages_v1';
const STORAGE_MODE_KEY = 'syslens_inspection_mode_v1';
const STORAGE_THEME_KEY = 'syslens_theme_v1';

const STARTER_PROMPTS = [
  'How much RAM do I have?',
  'Can I add more RAM, and how much?',
  'Is my SSD NVMe?',
  'What CPU and caches does this machine have?',
  'And what about the GPU?',
];

export default function App() {
  const [activeSection, setActiveSection] = useState<AppSection>('assistant');
  const [mode, setMode] = useState<InspectionMode>(() => {
    try {
      const saved = localStorage.getItem(STORAGE_MODE_KEY);
      return saved === 'sample_laptop_fixture' ? 'sample_laptop_fixture' : 'live_host';
    } catch {
      return 'live_host';
    }
  });
  const [darkMode, setDarkMode] = useState<boolean>(() => {
    try {
      return localStorage.getItem(STORAGE_THEME_KEY) === 'dark';
    } catch {
      return false;
    }
  });

  const [messages, setMessages] = useState<ChatTurnMessage[]>(() => {
    try {
      const raw = localStorage.getItem(STORAGE_MESSAGES_KEY);
      if (!raw) return [];
      const parsed = JSON.parse(raw);
      return Array.isArray(parsed) ? parsed : [];
    } catch {
      return [];
    }
  });

  const [input, setInput] = useState('');
  const [sending, setSending] = useState(false);
  const [snapshot, setSnapshot] = useState<HardwareSnapshot | null>(null);
  const [snapshotLoading, setSnapshotLoading] = useState(false);
  const [snapshotError, setSnapshotError] = useState<string | null>(null);
  const [lastFieldsSent, setLastFieldsSent] = useState<string[]>([]);

  const chatEndRef = useRef<HTMLDivElement | null>(null);
  const inputRef = useRef<HTMLTextAreaElement | null>(null);

  useEffect(() => {
    document.documentElement.classList.toggle('dark', darkMode);
    try {
      localStorage.setItem(STORAGE_THEME_KEY, darkMode ? 'dark' : 'light');
    } catch {
      // ignore storage quota errors
    }
  }, [darkMode]);

  useEffect(() => {
    try {
      localStorage.setItem(STORAGE_MODE_KEY, mode);
    } catch {
      // ignore
    }
  }, [mode]);

  useEffect(() => {
    try {
      localStorage.setItem(STORAGE_MESSAGES_KEY, JSON.stringify(messages.slice(-40)));
    } catch {
      // ignore
    }
  }, [messages]);

  const loadSnapshot = useCallback(async (targetMode: InspectionMode) => {
    setSnapshotLoading(true);
    setSnapshotError(null);
    try {
      const res = await fetch(`/api/hardware/snapshot?mode=${encodeURIComponent(targetMode)}`);
      const data = (await res.json()) as HardwareSnapshot & { error?: string };
      if (!res.ok) {
        throw new Error(data.error || 'Failed to load hardware snapshot.');
      }
      setSnapshot(data);
    } catch (err: unknown) {
      setSnapshotError(err instanceof Error ? err.message : 'Unable to probe hardware.');
    } finally {
      setSnapshotLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadSnapshot(mode);
  }, [mode, loadSnapshot]);

  useEffect(() => {
    chatEndRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [messages, sending]);

  const sendQuestion = useCallback(
    async (rawQuestion: string) => {
      const trimmed = rawQuestion.trim();
      if (!trimmed || sending) return;

      setActiveSection('assistant');
      setInput('');

      const userTurn: ChatTurnMessage = {
        id: `u-${Date.now()}`,
        role: 'user',
        content: trimmed,
        timestamp: new Date().toISOString(),
        mode,
      };

      const priorHistory = messages
        .filter((m) => !m.error)
        .slice(-12)
        .map((m) => ({ role: m.role, content: m.content }));

      setMessages((prev) => [...prev, userTurn]);
      setSending(true);

      try {
        const res = await fetch('/api/chat', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            message: trimmed,
            mode,
            history: priorHistory,
          }),
        });
        const data = (await res.json()) as ChatApiResponse & { error?: string };
        if (!res.ok) {
          throw new Error(data.error || 'Assistant request failed.');
        }

        setLastFieldsSent(data.privacySummary.fieldsSentToModel);
        const assistantTurn: ChatTurnMessage = {
          id: `a-${Date.now()}`,
          role: 'assistant',
          content: data.answer,
          timestamp: new Date().toISOString(),
          mode: data.mode,
          toolTraces: data.toolTraces,
        };
        setMessages((prev) => [...prev, assistantTurn]);
      } catch (err: unknown) {
        const errMessage =
          err instanceof Error ? err.message : 'Unexpected error calling hardware assistant.';
        const errorTurn: ChatTurnMessage = {
          id: `e-${Date.now()}`,
          role: 'assistant',
          content: '',
          timestamp: new Date().toISOString(),
          mode,
          error: errMessage,
        };
        setMessages((prev) => [...prev, errorTurn]);
      } finally {
        setSending(false);
        inputRef.current?.focus();
      }
    },
    [messages, mode, sending],
  );

  const handleNewSession = () => {
    setMessages([]);
    setLastFieldsSent([]);
    setActiveSection('assistant');
    try {
      localStorage.removeItem(STORAGE_MESSAGES_KEY);
    } catch {
      // ignore
    }
    inputRef.current?.focus();
  };

  const handleComposerKeyDown = (e: React.KeyboardEvent<HTMLTextAreaElement>) => {
    if (e.key === 'Enter' && !e.shiftKey) {
      e.preventDefault();
      void sendQuestion(input);
    }
  };

  return (
    <div className="min-h-screen bg-slate-50 dark:bg-slate-950 text-slate-900 dark:text-slate-100 flex flex-col">
      <TopBar
        activeSection={activeSection}
        onSelectSection={setActiveSection}
        onNewSession={handleNewSession}
      />

      <div className="border-b border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900/60">
        <div className="max-w-[1440px] mx-auto px-4 sm:px-6 py-2.5 flex flex-wrap items-center justify-between gap-4">
          <div className="flex flex-wrap items-center gap-3">
            <span className="text-xs font-medium text-slate-500 dark:text-slate-400">
              Inspection Target
            </span>
            <div className="flex items-center gap-1 p-1 bg-slate-100 dark:bg-slate-800 rounded-lg">
              <button
                type="button"
                onClick={() => setMode('live_host')}
                className={`px-3 py-1 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 ${
                  mode === 'live_host'
                    ? 'bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-100 shadow-xs'
                    : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-200'
                }`}
              >
                Live Local Host
              </button>
              <button
                type="button"
                onClick={() => setMode('sample_laptop_fixture')}
                className={`px-3 py-1 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 ${
                  mode === 'sample_laptop_fixture'
                    ? 'bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-100 shadow-xs'
                    : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-200'
                }`}
              >
                Sample ThinkPad Laptop
              </button>
            </div>
            <span className="text-xs text-slate-500 dark:text-slate-400 hidden md:inline">
              {mode === 'live_host'
                ? 'Runs real read-only probes on this Linux machine.'
                : 'Runs the same parsers against raw ThinkPad T14 Gen 4 outputs (for testing DMI/NVMe/GPU in containers).'}
            </span>
          </div>

          <button
            type="button"
            onClick={() => setDarkMode((prev) => !prev)}
            aria-label={darkMode ? 'Switch to light mode' : 'Switch to dark mode'}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-slate-700 dark:text-slate-300 border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 hover:bg-slate-100 dark:hover:bg-slate-800 rounded-md transition-colors whitespace-nowrap shrink-0"
          >
            {darkMode ? <Sun className="w-3.5 h-3.5" /> : <Moon className="w-3.5 h-3.5" />}
            <span>{darkMode ? 'Light' : 'Dark'}</span>
          </button>
        </div>
      </div>

      <main className="flex-1 max-w-[1440px] w-full mx-auto px-4 sm:px-6 py-6">
        {activeSection === 'assistant' && (
          <div className="flex flex-col lg:flex-row items-start gap-6">
            <section
              aria-label="Hardware Q&A Conversation"
              className="flex-1 min-w-0 w-full flex flex-col gap-4"
            >
              {messages.length === 0 ? (
                <div className="border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 rounded-xl p-6 sm:p-8 space-y-6">
                  <div className="space-y-2 max-w-2xl">
                    <h1 className="font-display text-2xl sm:text-3xl font-bold tracking-tight text-slate-900 dark:text-slate-100 text-balance">
                      Ask plain-language questions about your Linux hardware
                    </h1>
                    <p className="text-[15px] leading-relaxed text-slate-600 dark:text-slate-400">
                      SysLens inspects CPU topology, memory slots, NVMe storage, GPUs, and battery sensors using allow-listed read-only commands before answering—and reports when root permissions or missing tools prevent verification.
                    </p>
                  </div>

                  <div className="space-y-2.5">
                    <div className="text-xs font-medium text-slate-500 dark:text-slate-400">
                      Try asking
                    </div>
                    <div className="flex flex-wrap gap-2">
                      {STARTER_PROMPTS.map((prompt) => (
                        <button
                          key={prompt}
                          type="button"
                          onClick={() => void sendQuestion(prompt)}
                          disabled={sending}
                          className="px-3.5 py-2 text-xs font-medium text-slate-700 dark:text-slate-200 bg-slate-100 dark:bg-slate-800 hover:bg-teal-50 dark:hover:bg-teal-950/50 hover:text-teal-800 dark:hover:text-teal-300 border border-slate-200 dark:border-slate-700 rounded-lg transition-colors text-left"
                        >
                          {prompt}
                        </button>
                      ))}
                    </div>
                  </div>
                </div>
              ) : (
                <div className="space-y-4">
                  {messages.map((msg) => (
                    <ChatMessageCard key={msg.id} message={msg} />
                  ))}
                  {sending && (
                    <div className="border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 rounded-xl p-5 text-sm text-slate-600 dark:text-slate-400">
                      Selecting and executing read-only hardware inspection tools...
                    </div>
                  )}
                  <div ref={chatEndRef} />
                </div>
              )}

              <form
                onSubmit={(e) => {
                  e.preventDefault();
                  void sendQuestion(input);
                }}
                className="border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 rounded-xl p-3 flex flex-col gap-2"
              >
                <textarea
                  ref={inputRef}
                  rows={2}
                  value={input}
                  onChange={(e) => setInput(e.target.value)}
                  onKeyDown={handleComposerKeyDown}
                  placeholder="Ask about RAM capacity, free DIMM slots, NVMe SSDs, CPU caches, GPU drivers, or follow up..."
                  className="w-full resize-none bg-transparent px-2 py-1 text-[15px] text-slate-900 dark:text-slate-100 placeholder:text-slate-400 dark:placeholder:text-slate-500 focus:outline-none"
                />
                <div className="flex items-center justify-between gap-4 px-2 pt-1 border-t border-slate-100 dark:border-slate-800">
                  <span className="text-xs text-slate-500 dark:text-slate-400">
                    Press Enter to send · Shift+Enter for newline
                  </span>
                  <button
                    type="submit"
                    disabled={!input.trim() || sending}
                    className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold text-white bg-teal-700 hover:bg-teal-800 dark:bg-teal-600 dark:hover:bg-teal-500 rounded-md transition-colors whitespace-nowrap shrink-0 disabled:opacity-40"
                  >
                    <Send className="w-3.5 h-3.5" />
                    <span>{sending ? 'Inspecting...' : 'Ask'}</span>
                  </button>
                </div>
              </form>
            </section>

            <div className="w-full lg:w-[380px] xl:w-[410px] shrink-0">
              <SnapshotRail
                snapshot={snapshot}
                loading={snapshotLoading}
                error={snapshotError}
                onRefresh={() => void loadSnapshot(mode)}
                onAskQuestion={(q) => void sendQuestion(q)}
              />
            </div>
          </div>
        )}

        {activeSection === 'specs' && (
          <HardwareSpecView
            snapshot={snapshot}
            loading={snapshotLoading}
            onRefresh={() => void loadSnapshot(mode)}
          />
        )}

        {activeSection === 'allowlist' && <ToolAllowlistView mode={mode} />}

        {activeSection === 'safety' && (
          <SafetyPrivacyView lastFieldsSentToModel={lastFieldsSent} />
        )}
      </main>
    </div>
  );
}
