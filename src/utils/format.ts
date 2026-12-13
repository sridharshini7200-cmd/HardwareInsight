import type { ToolExecutionStatus } from '../types/hardware';

export function formatBytesBinary(bytes: number | null | undefined): string {
  if (bytes === null || bytes === undefined || !Number.isFinite(bytes)) return 'Unavailable';
  if (bytes === 0) return '0 B';
  const units = ['B', 'KiB', 'MiB', 'GiB', 'TiB'];
  const exp = Math.min(units.length - 1, Math.floor(Math.log(bytes) / Math.log(1024)));
  const val = bytes / 1024 ** exp;
  return `${val >= 100 ? val.toFixed(0) : val >= 10 ? val.toFixed(1) : val.toFixed(2)} ${units[exp]}`;
}

export function formatBytesDecimal(bytes: number | null | undefined): string {
  if (bytes === null || bytes === undefined || !Number.isFinite(bytes)) return 'Unavailable';
  if (bytes === 0) return '0 B';
  const units = ['B', 'KB', 'MB', 'GB', 'TB'];
  const exp = Math.min(units.length - 1, Math.floor(Math.log(bytes) / Math.log(1000)));
  const val = bytes / 1000 ** exp;
  return `${val >= 100 ? val.toFixed(0) : val >= 10 ? val.toFixed(1) : val.toFixed(2)} ${units[exp]}`;
}

export function statusMeta(status: ToolExecutionStatus): {
  label: string;
  toneClass: string;
} {
  switch (status) {
    case 'verified':
      return {
        label: 'Verified',
        toneClass: 'text-emerald-700 dark:text-emerald-400',
      };
    case 'fallback_used':
      return {
        label: 'Fallback source',
        toneClass: 'text-amber-700 dark:text-amber-400',
      };
    case 'permission_restricted':
      return {
        label: 'Root required for full detail',
        toneClass: 'text-amber-700 dark:text-amber-400',
      };
    case 'unavailable':
      return {
        label: 'Unavailable',
        toneClass: 'text-slate-500 dark:text-slate-400',
      };
  }
}
