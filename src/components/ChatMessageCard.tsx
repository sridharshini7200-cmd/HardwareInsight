import React, { useState } from 'react';
import {
  AlertTriangle,
  CheckCircle2,
  ChevronDown,
  ChevronRight,
  Info,
  Lock,
  Terminal,
} from 'lucide-react';
import type { ChatTurnMessage, ExecutedToolResult } from '../types/hardware';
import { statusMeta } from '../utils/format';

interface ChatMessageCardProps {
  message: ChatTurnMessage;
}

function renderInlineFormatting(line: string): React.ReactNode[] {
  const parts = line.split(/(`[^`]+`|\*\*[^*]+\*\*)/g);
  return parts.map((part, idx) => {
    if (part.startsWith('`') && part.endsWith('`') && part.length > 2) {
      return (
        <code
          key={idx}
          className="font-mono text-[13px] px-1.5 py-0.5 rounded bg-slate-100 dark:bg-slate-800 text-slate-800 dark:text-slate-200"
        >
          {part.slice(1, -1)}
        </code>
      );
    }
    if (part.startsWith('**') && part.endsWith('**') && part.length > 4) {
      return (
        <strong key={idx} className="font-semibold text-slate-900 dark:text-slate-100">
          {part.slice(2, -2)}
        </strong>
      );
    }
    return <React.Fragment key={idx}>{part}</React.Fragment>;
  });
}

function renderRichText(content: string): React.ReactNode {
  const blocks = content.split('\n');
  return (
    <div className="space-y-2 text-[15px] leading-relaxed text-slate-800 dark:text-slate-200">
      {blocks.map((line, idx) => {
        const trimmed = line.trim();
        if (!trimmed) return <div key={idx} className="h-1" />;
        if (trimmed.startsWith('- ') || trimmed.startsWith('* ')) {
          return (
            <div key={idx} className="flex items-start gap-2.5 pl-1">
              <span aria-hidden="true" className="text-slate-400 dark:text-slate-500 mt-0.5">
                &bull;
              </span>
              <span className="flex-1">{renderInlineFormatting(trimmed.slice(2))}</span>
            </div>
          );
        }
        return <p key={idx}>{renderInlineFormatting(line)}</p>;
      })}
    </div>
  );
}

const StatusIcon: React.FC<{ status: ExecutedToolResult['status'] }> = ({ status }) => {
  switch (status) {
    case 'verified':
      return <CheckCircle2 className="w-3.5 h-3.5 text-emerald-600 dark:text-emerald-400 shrink-0" />;
    case 'fallback_used':
      return <Info className="w-3.5 h-3.5 text-amber-600 dark:text-amber-400 shrink-0" />;
    case 'permission_restricted':
      return <Lock className="w-3.5 h-3.5 text-amber-600 dark:text-amber-400 shrink-0" />;
    case 'unavailable':
      return <AlertTriangle className="w-3.5 h-3.5 text-slate-400 dark:text-slate-500 shrink-0" />;
  }
};

export const ChatMessageCard: React.FC<ChatMessageCardProps> = ({ message }) => {
  const [traceOpen, setTraceOpen] = useState(false);
  const [traceView, setTraceView] = useState<'normalized' | 'raw'>('normalized');

  const isUser = message.role === 'user';
  const timeLabel = new Date(message.timestamp).toLocaleTimeString([], {
    hour: '2-digit',
    minute: '2-digit',
  });

  if (isUser) {
    return (
      <div className="flex justify-end">
        <div className="max-w-[82%] rounded-xl bg-slate-900 dark:bg-teal-900/40 border border-slate-800 dark:border-teal-800/60 px-4 py-3 text-slate-50">
          <div className="flex items-center justify-end gap-2 text-[11px] text-slate-400 mb-1">
            <span>You</span>
            <span aria-hidden="true">&middot;</span>
            <span className="tabular-nums">{timeLabel}</span>
          </div>
          <p className="text-[15px] leading-relaxed whitespace-pre-wrap">{message.content}</p>
        </div>
      </div>
    );
  }

  const traces = message.toolTraces ?? [];

  return (
    <div className="border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 rounded-xl p-5">
      <div className="flex flex-wrap items-center justify-between gap-2 pb-3 mb-3 border-b border-slate-100 dark:border-slate-800 text-xs text-slate-500 dark:text-slate-400">
        <div className="flex items-center gap-2">
          <span className="font-medium text-slate-900 dark:text-slate-100">SysLens Assistant</span>
          <span aria-hidden="true">&middot;</span>
          <span className="tabular-nums">{timeLabel}</span>
          <span aria-hidden="true">&middot;</span>
          <span>
            {message.mode === 'sample_laptop_fixture' ? 'Sample Laptop Fixture' : 'Live Local Host'}
          </span>
        </div>
        {traces.length > 0 && (
          <button
            type="button"
            onClick={() => setTraceOpen((prev) => !prev)}
            className="inline-flex items-center gap-1.5 text-xs font-medium text-teal-700 dark:text-teal-400 hover:text-teal-800 dark:hover:text-teal-300 transition-colors whitespace-nowrap shrink-0"
          >
            <Terminal className="w-3.5 h-3.5" />
            <span>
              {traces.length} {traces.length === 1 ? 'tool inspected' : 'tools inspected'}
            </span>
            {traceOpen ? (
              <ChevronDown className="w-3.5 h-3.5" />
            ) : (
              <ChevronRight className="w-3.5 h-3.5" />
            )}
          </button>
        )}
      </div>

      {message.error ? (
        <div className="flex items-start gap-2.5 text-sm text-red-700 dark:text-red-400">
          <AlertTriangle className="w-4 h-4 mt-0.5 shrink-0" />
          <span>{message.error}</span>
        </div>
      ) : (
        renderRichText(message.content)
      )}

      {traceOpen && traces.length > 0 && (
        <div className="mt-4 pt-4 border-t border-slate-100 dark:border-slate-800 space-y-3">
          <div className="flex items-center justify-between gap-4">
            <span className="text-xs font-medium text-slate-700 dark:text-slate-300">
              Read-Only Tool Execution Trace
            </span>
            <div className="flex items-center gap-1 p-0.5 bg-slate-100 dark:bg-slate-800 rounded-md">
              <button
                type="button"
                onClick={() => setTraceView('normalized')}
                className={`px-2.5 py-1 text-xs font-medium rounded transition-colors whitespace-nowrap shrink-0 ${
                  traceView === 'normalized'
                    ? 'bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-100 shadow-xs'
                    : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-200'
                }`}
              >
                Normalized Data
              </button>
              <button
                type="button"
                onClick={() => setTraceView('raw')}
                className={`px-2.5 py-1 text-xs font-medium rounded transition-colors whitespace-nowrap shrink-0 ${
                  traceView === 'raw'
                    ? 'bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-100 shadow-xs'
                    : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-200'
                }`}
              >
                Raw Output
              </button>
            </div>
          </div>

          <div className="divide-y divide-slate-100 dark:divide-slate-800 border border-slate-200 dark:border-slate-800 rounded-lg overflow-hidden">
            {traces.map((trace, i) => {
              const meta = statusMeta(trace.status);
              return (
                <div key={`${trace.toolId}-${i}`} className="p-3 bg-slate-50/70 dark:bg-slate-950/50 space-y-2">
                  <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
                    <div className="flex items-center gap-2">
                      <StatusIcon status={trace.status} />
                      <span className="font-mono font-medium text-slate-900 dark:text-slate-100">
                        {trace.toolId}
                      </span>
                      <span aria-hidden="true" className="text-slate-400">
                        &middot;
                      </span>
                      <span className={meta.toneClass}>{meta.label}</span>
                    </div>
                    <span className="font-mono text-slate-500 dark:text-slate-400 tabular-nums">
                      {trace.durationMs} ms
                    </span>
                  </div>

                  <div className="text-xs text-slate-600 dark:text-slate-400 flex flex-wrap items-center gap-x-2 gap-y-1">
                    <span>Sources:</span>
                    <span className="font-mono text-slate-800 dark:text-slate-200">
                      {[...trace.commandsAttempted, ...trace.pathsRead].join(' · ') || 'sysfs/proc'}
                    </span>
                  </div>

                  {trace.requiresRootNotice && (
                    <p className="text-xs text-amber-700 dark:text-amber-400">
                      {trace.requiresRootNotice}
                    </p>
                  )}

                  {traceView === 'normalized' ? (
                    <pre className="font-mono text-[11px] leading-relaxed p-2.5 rounded bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 text-slate-800 dark:text-slate-200 overflow-x-auto max-h-56">
                      {JSON.stringify(trace.data, null, 2)}
                    </pre>
                  ) : (
                    <div className="space-y-2">
                      {trace.rawOutputs.map((raw, rIdx) => (
                        <div key={rIdx} className="space-y-1">
                          <div className="text-[11px] font-mono text-slate-500 dark:text-slate-400">
                            {raw.source} (exit: {raw.exitCode ?? 'n/a'})
                          </div>
                          <pre className="font-mono text-[11px] leading-relaxed p-2.5 rounded bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 text-slate-800 dark:text-slate-200 overflow-x-auto max-h-48">
                            {raw.content || '(empty output)'}
                          </pre>
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        </div>
      )}
    </div>
  );
};
