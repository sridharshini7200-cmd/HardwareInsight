import React, { useEffect, useState } from 'react';
import { Play, ShieldCheck } from 'lucide-react';
import type {
  ExecutedToolResult,
  InspectionMode,
  ToolAllowlistSpec,
  ToolId,
} from '../types/hardware';
import { statusMeta } from '../utils/format';

interface ToolAllowlistViewProps {
  mode: InspectionMode;
}

export const ToolAllowlistView: React.FC<ToolAllowlistViewProps> = ({ mode }) => {
  const [tools, setTools] = useState<ToolAllowlistSpec[]>([]);
  const [loadingList, setLoadingList] = useState(true);
  const [runningTool, setRunningTool] = useState<ToolId | null>(null);
  const [results, setResults] = useState<Partial<Record<ToolId, ExecutedToolResult>>>({});
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let active = true;
    setLoadingList(true);
    fetch('/api/hardware/allowlist')
      .then((res) => res.json())
      .then((data: { tools?: ToolAllowlistSpec[] }) => {
        if (active && Array.isArray(data.tools)) {
          setTools(data.tools);
        }
      })
      .catch(() => {
        if (active) setError('Could not load tool allowlist from server.');
      })
      .finally(() => {
        if (active) setLoadingList(false);
      });
    return () => {
      active = false;
    };
  }, []);

  const handleTestTool = async (toolId: ToolId) => {
    setRunningTool(toolId);
    setError(null);
    try {
      const res = await fetch(`/api/hardware/tool/${toolId}`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ mode }),
      });
      const payload = (await res.json()) as ExecutedToolResult & { error?: string };
      if (!res.ok) {
        throw new Error(payload.error || 'Tool execution failed.');
      }
      setResults((prev) => ({ ...prev, [toolId]: payload }));
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : 'Failed to execute tool.');
    } finally {
      setRunningTool(null);
    }
  };

  return (
    <div className="space-y-6">
      <div>
        <h1 className="font-display text-2xl font-bold text-slate-900 dark:text-slate-100">
          Read-Only Tool Allowlist
        </h1>
        <p className="text-sm text-slate-600 dark:text-slate-400 mt-1 max-w-3xl">
          The assistant can only invoke these seven pre-approved, read-only system probes via{' '}
          <code className="font-mono text-xs px-1.5 py-0.5 rounded bg-slate-100 dark:bg-slate-800">
            execFile(binary, fixedArgs, {'{ shell: false }'})
          </code>{' '}
          and path-confined <code className="font-mono text-xs">/proc</code> /{' '}
          <code className="font-mono text-xs">/sys</code> reads. Arbitrary shell strings are never accepted.
        </p>
      </div>

      {error && (
        <div className="p-4 rounded-lg border border-red-200 dark:border-red-900 bg-red-50 dark:bg-red-950/40 text-sm text-red-700 dark:text-red-300">
          {error}
        </div>
      )}

      {loadingList ? (
        <div className="p-6 border border-slate-200 dark:border-slate-800 rounded-xl bg-white dark:bg-slate-900 text-sm text-slate-500">
          Loading tool specifications...
        </div>
      ) : (
        <div className="border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 rounded-xl divide-y divide-slate-200 dark:divide-slate-800">
          {tools.map((tool) => {
            const testResult = results[tool.id];
            const isRunning = runningTool === tool.id;
            return (
              <div key={tool.id} className="p-5 space-y-3">
                <div className="flex flex-wrap items-start justify-between gap-4">
                  <div className="space-y-1 max-w-3xl">
                    <div className="flex flex-wrap items-center gap-2">
                      <ShieldCheck className="w-4 h-4 text-teal-600 dark:text-teal-400 shrink-0" />
                      <h2 className="font-display text-base font-semibold text-slate-900 dark:text-slate-100">
                        {tool.title}
                      </h2>
                      <span aria-hidden="true" className="text-slate-400">
                        &middot;
                      </span>
                      <code className="font-mono text-xs text-slate-600 dark:text-slate-400">
                        {tool.id}
                      </code>
                      {tool.requiresRootForFullDetail && (
                        <>
                          <span aria-hidden="true" className="text-slate-400">
                            &middot;
                          </span>
                          <span className="text-xs text-amber-700 dark:text-amber-400 font-medium">
                            Partial root required (DMI/SMBIOS)
                          </span>
                        </>
                      )}
                    </div>
                    <p className="text-sm text-slate-600 dark:text-slate-400">
                      {tool.description}
                    </p>
                  </div>

                  <button
                    type="button"
                    onClick={() => handleTestTool(tool.id)}
                    disabled={isRunning}
                    className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-medium text-white bg-slate-900 hover:bg-slate-800 dark:bg-teal-600 dark:hover:bg-teal-500 rounded-md transition-colors whitespace-nowrap shrink-0 disabled:opacity-50"
                  >
                    <Play className="w-3.5 h-3.5" />
                    <span>{isRunning ? 'Running...' : 'Run Read-Only Probe'}</span>
                  </button>
                </div>

                <div className="grid grid-cols-1 md:grid-cols-3 gap-4 text-xs pt-1">
                  <div>
                    <div className="font-medium text-slate-500 dark:text-slate-400 mb-1">
                      Allow-Listed Commands
                    </div>
                    <div className="font-mono text-slate-800 dark:text-slate-200 space-y-0.5">
                      {tool.allowedCommands.length > 0
                        ? tool.allowedCommands.map((c) => <div key={c}>{c}</div>)
                        : 'Direct sysfs reads only'}
                    </div>
                  </div>
                  <div>
                    <div className="font-medium text-slate-500 dark:text-slate-400 mb-1">
                      Allowed /proc &amp; /sys Paths
                    </div>
                    <div className="font-mono text-slate-800 dark:text-slate-200 space-y-0.5">
                      {tool.allowedSysProcPaths.map((p) => (
                        <div key={p}>{p}</div>
                      ))}
                    </div>
                  </div>
                  <div>
                    <div className="font-medium text-slate-500 dark:text-slate-400 mb-1">
                      Portability &amp; Permission Fallback
                    </div>
                    <div className="text-slate-700 dark:text-slate-300 leading-relaxed">
                      {tool.fallbackStrategy}
                    </div>
                  </div>
                </div>

                {testResult && (
                  <div className="pt-3 border-t border-slate-100 dark:border-slate-800 space-y-2">
                    <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
                      <span className={`font-medium ${statusMeta(testResult.status).toneClass}`}>
                        Result: {statusMeta(testResult.status).label}
                      </span>
                      <span className="font-mono text-slate-500 dark:text-slate-400 tabular-nums">
                        {testResult.durationMs} ms · {testResult.mode === 'sample_laptop_fixture' ? 'Sample Laptop' : 'Live Host'}
                      </span>
                    </div>
                    {testResult.requiresRootNotice && (
                      <p className="text-xs text-amber-700 dark:text-amber-400">
                        {testResult.requiresRootNotice}
                      </p>
                    )}
                    <pre className="font-mono text-[11px] leading-relaxed p-3 rounded-lg bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 text-slate-800 dark:text-slate-200 overflow-x-auto max-h-60">
                      {JSON.stringify(testResult.data, null, 2)}
                    </pre>
                  </div>
                )}
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
};
