import React from 'react';
import { RefreshCw } from 'lucide-react';
import type { HardwareSnapshot } from '../types/hardware';
import { formatBytesBinary, formatBytesDecimal, statusMeta } from '../utils/format';

interface SnapshotRailProps {
  snapshot: HardwareSnapshot | null;
  loading: boolean;
  error: string | null;
  onRefresh: () => void;
  onAskQuestion: (question: string) => void;
}

export const SnapshotRail: React.FC<SnapshotRailProps> = ({
  snapshot,
  loading,
  error,
  onRefresh,
  onAskQuestion,
}) => {
  return (
    <aside
      aria-label="Verified System Snapshot"
      className="border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 rounded-xl overflow-hidden"
    >
      <div className="px-5 py-4 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between gap-4">
        <div>
          <h2 className="font-display text-base font-semibold text-slate-900 dark:text-slate-100">
            Verified System Snapshot
          </h2>
          <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
            {snapshot
              ? `${snapshot.mode === 'sample_laptop_fixture' ? 'Sample ThinkPad fixture' : 'Live local Linux host'} · Read-only`
              : 'Collecting local telemetry'}
          </p>
        </div>
        <button
          type="button"
          onClick={onRefresh}
          disabled={loading}
          aria-label="Refresh hardware snapshot"
          className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-slate-700 dark:text-slate-300 bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 rounded-md transition-colors whitespace-nowrap shrink-0 disabled:opacity-50"
        >
          <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} />
          <span>Refresh</span>
        </button>
      </div>

      {error ? (
        <div className="p-5 text-sm text-red-700 dark:text-red-400">
          {error}
        </div>
      ) : loading && !snapshot ? (
        <div className="p-5 space-y-4">
          {[0, 1, 2, 3, 4].map((idx) => (
            <div key={idx} className="space-y-2 animate-pulse">
              <div className="h-3 w-24 bg-slate-200 dark:bg-slate-800 rounded" />
              <div className="h-4 w-48 bg-slate-100 dark:bg-slate-800/60 rounded" />
            </div>
          ))}
        </div>
      ) : snapshot ? (
        <div className="divide-y divide-slate-100 dark:divide-slate-800">
          <div className="px-5 py-3.5 space-y-1">
            <div className="flex items-center justify-between gap-2">
              <span className="text-xs font-medium text-slate-500 dark:text-slate-400">
                Processor
              </span>
              <button
                type="button"
                onClick={() => onAskQuestion('What CPU, core count, and caches does this machine have?')}
                className="text-xs font-medium text-teal-700 dark:text-teal-400 hover:underline whitespace-nowrap shrink-0"
              >
                Ask
              </button>
            </div>
            <div className="text-sm font-medium text-slate-900 dark:text-slate-100 truncate">
              {snapshot.cpu.data.modelName ?? snapshot.cpu.data.architecture ?? 'Unavailable'}
            </div>
            <div className="text-xs text-slate-600 dark:text-slate-400 font-mono tabular-nums">
              {snapshot.cpu.data.physicalCores ?? '?'} cores / {snapshot.cpu.data.logicalThreads ?? '?'} threads
              {snapshot.cpu.data.architecture ? ` · ${snapshot.cpu.data.architecture}` : ''}
            </div>
          </div>

          <div className="px-5 py-3.5 space-y-1">
            <div className="flex items-center justify-between gap-2">
              <span className="text-xs font-medium text-slate-500 dark:text-slate-400">
                Memory &amp; Slots
              </span>
              <button
                type="button"
                onClick={() => onAskQuestion('Can I add more RAM, and how much?')}
                className="text-xs font-medium text-teal-700 dark:text-teal-400 hover:underline whitespace-nowrap shrink-0"
              >
                Ask
              </button>
            </div>
            <div className="text-sm font-medium text-slate-900 dark:text-slate-100 font-mono tabular-nums">
              {formatBytesBinary(snapshot.memory.data.totalBytes)} total
            </div>
            <div className="text-xs text-slate-600 dark:text-slate-400">
              {snapshot.memory.data.dmiStatus === 'verified' ? (
                <span className="font-mono tabular-nums">
                  {snapshot.memory.data.slotsUsed ?? '?'} of {snapshot.memory.data.slotsTotal ?? '?'} slots used · Max {formatBytesBinary(snapshot.memory.data.maxCapacityBytes)}
                </span>
              ) : (
                <span className={statusMeta(snapshot.memory.status).toneClass}>
                  DIMM slots: {statusMeta(snapshot.memory.status).label}
                </span>
              )}
            </div>
          </div>

          <div className="px-5 py-3.5 space-y-1">
            <div className="flex items-center justify-between gap-2">
              <span className="text-xs font-medium text-slate-500 dark:text-slate-400">
                Storage
              </span>
              <button
                type="button"
                onClick={() => onAskQuestion('Is my SSD NVMe and how much disk space do I have?')}
                className="text-xs font-medium text-teal-700 dark:text-teal-400 hover:underline whitespace-nowrap shrink-0"
              >
                Ask
              </button>
            </div>
            {snapshot.storage.data.devices.length > 0 ? (
              snapshot.storage.data.devices.slice(0, 2).map((dev) => (
                <div key={dev.name} className="text-sm font-medium text-slate-900 dark:text-slate-100">
                  <span className="font-mono">{dev.name}</span>
                  <span className="text-slate-500 dark:text-slate-400 font-normal"> · </span>
                  <span className="font-mono tabular-nums">{formatBytesDecimal(dev.sizeBytes)}</span>
                  <span className="text-slate-500 dark:text-slate-400 font-normal"> · </span>
                  <span>{dev.isNvme ? 'NVMe SSD' : dev.mediaKind.replace('_', ' ')}</span>
                </div>
              ))
            ) : (
              <div className="text-sm text-slate-700 dark:text-slate-300">
                {snapshot.storage.data.filesystems.length > 0
                  ? `${snapshot.storage.data.filesystems.length} mounted filesystem(s), no raw block device exposed`
                  : 'Unavailable'}
              </div>
            )}
          </div>

          <div className="px-5 py-3.5 space-y-1">
            <div className="flex items-center justify-between gap-2">
              <span className="text-xs font-medium text-slate-500 dark:text-slate-400">
                Graphics / PCIe
              </span>
              <button
                type="button"
                onClick={() => onAskQuestion('What GPU and graphics driver does this machine use?')}
                className="text-xs font-medium text-teal-700 dark:text-teal-400 hover:underline whitespace-nowrap shrink-0"
              >
                Ask
              </button>
            </div>
            <div className="text-sm font-medium text-slate-900 dark:text-slate-100">
              {snapshot.pciGpu.data.gpus.length > 0
                ? snapshot.pciGpu.data.gpus[0].device
                : 'No GPU / PCI device exposed'}
            </div>
            <div className="text-xs text-slate-600 dark:text-slate-400">
              {snapshot.pciGpu.data.gpus.length > 0 && snapshot.pciGpu.data.gpus[0].kernelDriver
                ? `Driver: ${snapshot.pciGpu.data.gpus[0].kernelDriver}`
                : statusMeta(snapshot.pciGpu.status).label}
            </div>
          </div>

          <div className="px-5 py-3.5 space-y-1">
            <div className="flex items-center justify-between gap-2">
              <span className="text-xs font-medium text-slate-500 dark:text-slate-400">
                Board &amp; Power
              </span>
              <button
                type="button"
                onClick={() => onAskQuestion('What motherboard, BIOS, and battery health do I have?')}
                className="text-xs font-medium text-teal-700 dark:text-teal-400 hover:underline whitespace-nowrap shrink-0"
              >
                Ask
              </button>
            </div>
            <div className="text-sm font-medium text-slate-900 dark:text-slate-100">
              {snapshot.systemBoard.data.productName ??
                snapshot.systemBoard.data.distroName ??
                snapshot.systemBoard.data.kernelRelease ??
                'Unavailable'}
            </div>
            <div className="text-xs text-slate-600 dark:text-slate-400 font-mono tabular-nums">
              {snapshot.powerThermals.data.batteries.length > 0
                ? `Battery ${snapshot.powerThermals.data.batteries[0].capacityPercent ?? '?'}% (${snapshot.powerThermals.data.batteries[0].status ?? 'unknown'})`
                : 'No battery sensor exposed'}
            </div>
          </div>
        </div>
      ) : null}
    </aside>
  );
};
