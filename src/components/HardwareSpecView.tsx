import React, { useState } from 'react';
import { RefreshCw } from 'lucide-react';
import type { HardwareSnapshot } from '../types/hardware';
import { formatBytesBinary, formatBytesDecimal, statusMeta } from '../utils/format';

interface HardwareSpecViewProps {
  snapshot: HardwareSnapshot | null;
  loading: boolean;
  onRefresh: () => void;
}

export const HardwareSpecView: React.FC<HardwareSpecViewProps> = ({
  snapshot,
  loading,
  onRefresh,
}) => {
  const [viewFormat, setViewFormat] = useState<'table' | 'json'>('table');

  if (!snapshot) {
    return (
      <div className="border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 rounded-xl p-8 text-center">
        <p className="text-sm text-slate-600 dark:text-slate-400">
          {loading ? 'Collecting normalized hardware inventory...' : 'No hardware snapshot loaded yet.'}
        </p>
      </div>
    );
  }

  const cpu = snapshot.cpu.data;
  const mem = snapshot.memory.data;
  const storage = snapshot.storage.data;
  const pci = snapshot.pciGpu.data;
  const net = snapshot.network.data;
  const power = snapshot.powerThermals.data;
  const board = snapshot.systemBoard.data;

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="font-display text-2xl font-bold text-slate-900 dark:text-slate-100">
            Normalized Hardware Inventory
          </h1>
          <p className="text-sm text-slate-600 dark:text-slate-400 mt-1">
            Structured specifications parsed deterministically from allow-listed Linux tools and kernel sysfs interfaces.
          </p>
        </div>

        <div className="flex items-center gap-3">
          <div className="flex items-center gap-1 p-1 bg-slate-100 dark:bg-slate-800 rounded-lg">
            <button
              type="button"
              onClick={() => setViewFormat('table')}
              className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 ${
                viewFormat === 'table'
                  ? 'bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-100 shadow-xs'
                  : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-100'
              }`}
            >
              Structured Tables
            </button>
            <button
              type="button"
              onClick={() => setViewFormat('json')}
              className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 ${
                viewFormat === 'json'
                  ? 'bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-100 shadow-xs'
                  : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-100'
              }`}
            >
              Normalized JSON
            </button>
          </div>

          <button
            type="button"
            onClick={onRefresh}
            disabled={loading}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-medium text-slate-700 dark:text-slate-200 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 hover:bg-slate-50 dark:hover:bg-slate-800 rounded-lg transition-colors whitespace-nowrap shrink-0"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} />
            <span>Re-scan</span>
          </button>
        </div>
      </div>

      {viewFormat === 'json' ? (
        <pre className="font-mono text-xs leading-relaxed p-5 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 text-slate-800 dark:text-slate-200 overflow-x-auto">
          {JSON.stringify(snapshot, null, 2)}
        </pre>
      ) : (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
          <section className="border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 rounded-xl overflow-hidden">
            <div className="px-5 py-3.5 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between">
              <h2 className="font-display text-base font-semibold text-slate-900 dark:text-slate-100">
                Processor &amp; Caches
              </h2>
              <span className={`text-xs font-medium ${statusMeta(snapshot.cpu.status).toneClass}`}>
                {statusMeta(snapshot.cpu.status).label}
              </span>
            </div>
            <dl className="divide-y divide-slate-100 dark:divide-slate-800 text-sm">
              {[
                ['Model', cpu.modelName ?? 'Unavailable'],
                ['Architecture', cpu.architecture ?? 'Unavailable'],
                ['Physical Cores / Threads', `${cpu.physicalCores ?? 'Unavailable'} / ${cpu.logicalThreads ?? 'Unavailable'}`],
                ['Base / Max Clock', cpu.maxClockMhz ? `${Math.round(cpu.baseClockMhz ?? 0)} / ${Math.round(cpu.maxClockMhz)} MHz` : cpu.baseClockMhz ? `${Math.round(cpu.baseClockMhz)} MHz` : 'Unavailable'],
                ['L2 / L3 Cache', cpu.l2Cache || cpu.l3Cache ? `${cpu.l2Cache ?? '-'} / ${cpu.l3Cache ?? '-'}` : 'Unavailable'],
                ['Virtualization', cpu.virtualization ?? 'Unavailable'],
              ].map(([k, v]) => (
                <div key={k} className="px-5 py-2.5 flex items-center justify-between gap-4">
                  <dt className="text-slate-500 dark:text-slate-400">{k}</dt>
                  <dd className="font-mono text-xs text-slate-900 dark:text-slate-100 text-right tabular-nums">{v}</dd>
                </div>
              ))}
            </dl>
          </section>

          <section className="border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 rounded-xl overflow-hidden">
            <div className="px-5 py-3.5 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between">
              <h2 className="font-display text-base font-semibold text-slate-900 dark:text-slate-100">
                Memory &amp; DIMM Slots
              </h2>
              <span className={`text-xs font-medium ${statusMeta(snapshot.memory.status).toneClass}`}>
                {statusMeta(snapshot.memory.status).label}
              </span>
            </div>
            <dl className="divide-y divide-slate-100 dark:divide-slate-800 text-sm">
              {[
                ['Installed Total', formatBytesBinary(mem.totalBytes)],
                ['Available / Used', `${formatBytesBinary(mem.availableBytes)} / ${formatBytesBinary(mem.usedBytes)}`],
                ['Swap Total', formatBytesBinary(mem.swapTotalBytes)],
                ['Physical Slots (Used / Total)', mem.slotsTotal !== null ? `${mem.slotsUsed ?? '?'} / ${mem.slotsTotal}` : `Unavailable (${mem.dmiStatus})`],
                ['Max Supported Capacity', mem.maxCapacityBytes !== null ? formatBytesBinary(mem.maxCapacityBytes) : `Unavailable (${mem.dmiStatus})`],
              ].map(([k, v]) => (
                <div key={k} className="px-5 py-2.5 flex items-center justify-between gap-4">
                  <dt className="text-slate-500 dark:text-slate-400">{k}</dt>
                  <dd className="font-mono text-xs text-slate-900 dark:text-slate-100 text-right tabular-nums">{v}</dd>
                </div>
              ))}
            </dl>
            {mem.dimms.length > 0 && (
              <div className="border-t border-slate-200 dark:border-slate-800 px-5 py-3 bg-slate-50/60 dark:bg-slate-950/40">
                <div className="text-xs font-medium text-slate-700 dark:text-slate-300 mb-2">
                  DIMM Slot Breakdown
                </div>
                <div className="space-y-1.5 text-xs font-mono tabular-nums text-slate-700 dark:text-slate-300">
                  {mem.dimms.map((d) => (
                    <div key={d.locator} className="flex items-center justify-between gap-2">
                      <span>{d.locator}</span>
                      <span>
                        {d.populated
                          ? `${d.sizeGb} GB ${d.type ?? ''} ${d.speedMtPerSec ? `${d.speedMtPerSec} MT/s` : ''} (${d.manufacturer ?? 'Unknown'})`
                          : 'Empty slot'}
                      </span>
                    </div>
                  ))}
                </div>
              </div>
            )}
          </section>

          <section className="border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 rounded-xl overflow-hidden">
            <div className="px-5 py-3.5 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between">
              <h2 className="font-display text-base font-semibold text-slate-900 dark:text-slate-100">
                Storage Devices &amp; Filesystems
              </h2>
              <span className={`text-xs font-medium ${statusMeta(snapshot.storage.status).toneClass}`}>
                {statusMeta(snapshot.storage.status).label}
              </span>
            </div>
            <div className="divide-y divide-slate-100 dark:divide-slate-800 text-sm">
              {storage.devices.length > 0 ? (
                storage.devices.map((dev) => (
                  <div key={dev.name} className="px-5 py-3 flex items-center justify-between gap-4">
                    <div>
                      <div className="font-mono text-xs font-semibold text-slate-900 dark:text-slate-100">
                        {dev.path} · {dev.model ?? 'Block device'}
                      </div>
                      <div className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                        Transport: {dev.transport.toUpperCase()} · {dev.isNvme ? 'NVMe SSD' : dev.mediaKind.replace('_', ' ')}
                        {dev.mountpoints.length > 0 ? ` · Mounts: ${dev.mountpoints.join(', ')}` : ''}
                      </div>
                    </div>
                    <span className="font-mono text-xs font-medium text-slate-900 dark:text-slate-100 tabular-nums shrink-0">
                      {formatBytesDecimal(dev.sizeBytes)}
                    </span>
                  </div>
                ))
              ) : (
                <div className="px-5 py-3 text-xs text-slate-500 dark:text-slate-400">
                  No raw block devices exposed directly ({storage.filesystems.length} mounted filesystem entries found).
                </div>
              )}

              {storage.filesystems.map((fsItem) => (
                <div key={`${fsItem.source}-${fsItem.target}`} className="px-5 py-2.5 flex items-center justify-between gap-4 text-xs">
                  <div className="font-mono text-slate-700 dark:text-slate-300 truncate">
                    {fsItem.target} ({fsItem.fsType})
                  </div>
                  <div className="font-mono tabular-nums text-slate-600 dark:text-slate-400 shrink-0">
                    {formatBytesBinary(fsItem.usedBytes)} / {formatBytesBinary(fsItem.sizeBytes)}
                  </div>
                </div>
              ))}
            </div>
          </section>

          <section className="border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 rounded-xl overflow-hidden">
            <div className="px-5 py-3.5 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between">
              <h2 className="font-display text-base font-semibold text-slate-900 dark:text-slate-100">
                Graphics, PCIe &amp; System Board
              </h2>
              <span className={`text-xs font-medium ${statusMeta(snapshot.pciGpu.status).toneClass}`}>
                {statusMeta(snapshot.pciGpu.status).label}
              </span>
            </div>
            <dl className="divide-y divide-slate-100 dark:divide-slate-800 text-sm">
              <div className="px-5 py-2.5 flex items-center justify-between gap-4">
                <dt className="text-slate-500 dark:text-slate-400">GPU</dt>
                <dd className="font-mono text-xs text-slate-900 dark:text-slate-100 text-right">
                  {pci.gpus.length > 0 ? pci.gpus.map((g) => `${g.device} (${g.kernelDriver ?? 'no driver'})`).join('; ') : 'Unavailable'}
                </dd>
              </div>
              <div className="px-5 py-2.5 flex items-center justify-between gap-4">
                <dt className="text-slate-500 dark:text-slate-400">Board / Product</dt>
                <dd className="font-mono text-xs text-slate-900 dark:text-slate-100 text-right">
                  {board.boardVendor || board.productName ? `${board.boardVendor ?? ''} ${board.productName ?? ''}`.trim() : 'Unavailable'}
                </dd>
              </div>
              <div className="px-5 py-2.5 flex items-center justify-between gap-4">
                <dt className="text-slate-500 dark:text-slate-400">BIOS</dt>
                <dd className="font-mono text-xs text-slate-900 dark:text-slate-100 text-right">
                  {board.biosVersion ? `${board.biosVersion} (${board.biosDate ?? 'n/a'})` : 'Unavailable'}
                </dd>
              </div>
              <div className="px-5 py-2.5 flex items-center justify-between gap-4">
                <dt className="text-slate-500 dark:text-slate-400">OS &amp; Kernel</dt>
                <dd className="font-mono text-xs text-slate-900 dark:text-slate-100 text-right">
                  {board.distroName ?? 'Linux'} · {board.kernelRelease ?? 'unknown'}
                </dd>
              </div>
              <div className="px-5 py-2.5 flex items-center justify-between gap-4">
                <dt className="text-slate-500 dark:text-slate-400">Network Interfaces</dt>
                <dd className="font-mono text-xs text-slate-900 dark:text-slate-100 text-right">
                  {net.interfaces.filter((i) => i.kind !== 'loopback').map((i) => `${i.name} (${i.operstate ?? 'unknown'})`).join(', ') || 'Loopback only'}
                </dd>
              </div>
              <div className="px-5 py-2.5 flex items-center justify-between gap-4">
                <dt className="text-slate-500 dark:text-slate-400">Battery / Thermal</dt>
                <dd className="font-mono text-xs text-slate-900 dark:text-slate-100 text-right tabular-nums">
                  {power.batteries.length > 0
                    ? `${power.batteries[0].capacityPercent}% · Health ${power.batteries[0].healthPercent ?? '?'}% · ${power.batteries[0].cycleCount ?? '?'} cycles`
                    : 'No battery / thermal sensors exposed'}
                </dd>
              </div>
            </dl>
          </section>
        </div>
      )}
    </div>
  );
};
