import { execFile } from 'node:child_process';
import fs from 'node:fs/promises';
import path from 'node:path';
import { promisify } from 'node:util';

const execFileAsync = promisify(execFile);

export interface SafeCommandSpec {
  id: string;
  binary: string;
  args: readonly string[];
}

export interface SafeCommandOutput {
  commandLabel: string;
  ok: boolean;
  exitCode: number | null;
  stdout: string;
  stderr: string;
  permissionDenied: boolean;
  missingTool: boolean;
}

const ALLOWED_COMMAND_MAP: Record<string, SafeCommandSpec> = {
  lscpu_json: { id: 'lscpu_json', binary: 'lscpu', args: ['-J'] },
  lscpu_text: { id: 'lscpu_text', binary: 'lscpu', args: [] },
  free_bytes: { id: 'free_bytes', binary: 'free', args: ['-b'] },
  lsblk_json: {
    id: 'lsblk_json',
    binary: 'lsblk',
    args: ['-J', '-b', '-o', 'NAME,PATH,MODEL,VENDOR,SIZE,TRAN,ROTA,TYPE,MOUNTPOINTS,FSTYPE,RM'],
  },
  df_bytes: { id: 'df_bytes', binary: 'df', args: ['-B1', '-T'] },
  lspci_knn: { id: 'lspci_knn', binary: 'lspci', args: ['-nnk'] },
  dmidecode_memory: { id: 'dmidecode_memory', binary: 'dmidecode', args: ['-t', 'memory'] },
  dmidecode_system: { id: 'dmidecode_system', binary: 'dmidecode', args: ['-t', 'system', '-t', 'baseboard', '-t', 'bios'] },
  ip_addr_json: { id: 'ip_addr_json', binary: 'ip', args: ['-j', 'addr'] },
  uname_all: { id: 'uname_all', binary: 'uname', args: ['-a'] },
  detect_virt: { id: 'detect_virt', binary: 'systemd-detect-virt', args: [] },
};

const SAFE_EXEC_ENV = {
  PATH: '/usr/local/sbin:/usr/local/bin:/usr/sbin:/usr/bin:/sbin:/bin',
  LC_ALL: 'C',
  LANG: 'C',
};

export async function runAllowlistedCommand(commandId: keyof typeof ALLOWED_COMMAND_MAP | string): Promise<SafeCommandOutput> {
  const spec = ALLOWED_COMMAND_MAP[commandId];
  if (!spec) {
    return {
      commandLabel: `blocked:${String(commandId)}`,
      ok: false,
      exitCode: null,
      stdout: '',
      stderr: 'Command is not in the read-only allowlist.',
      permissionDenied: false,
      missingTool: true,
    };
  }

  const commandLabel = [spec.binary, ...spec.args].join(' ');

  try {
    const { stdout, stderr } = await execFileAsync(spec.binary, [...spec.args], {
      shell: false,
      timeout: 3500,
      maxBuffer: 1024 * 1024,
      env: SAFE_EXEC_ENV,
    });
    return {
      commandLabel,
      ok: true,
      exitCode: 0,
      stdout: stdout ?? '',
      stderr: stderr ?? '',
      permissionDenied: false,
      missingTool: false,
    };
  } catch (err: unknown) {
    const errorObj = err as {
      code?: string | number;
      errno?: number;
      stdout?: string;
      stderr?: string;
      message?: string;
    };
    const stdout = typeof errorObj.stdout === 'string' ? errorObj.stdout : '';
    const stderr = typeof errorObj.stderr === 'string' ? errorObj.stderr : errorObj.message ?? '';
    const lowerErr = `${stderr} ${errorObj.message ?? ''}`.toLowerCase();

    const missingTool =
      errorObj.code === 'ENOENT' ||
      lowerErr.includes('enoent') ||
      lowerErr.includes('not found');
    const permissionDenied =
      errorObj.code === 'EACCES' ||
      errorObj.code === 'EPERM' ||
      lowerErr.includes('permission denied') ||
      lowerErr.includes('operation not permitted') ||
      lowerErr.includes('/dev/mem');

    const exitCode = typeof errorObj.code === 'number' ? errorObj.code : null;

    return {
      commandLabel,
      ok: false,
      exitCode,
      stdout,
      stderr,
      permissionDenied,
      missingTool,
    };
  }
}

const EXACT_READ_ALLOWLIST = new Set<string>([
  '/proc/cpuinfo',
  '/proc/meminfo',
  '/proc/mounts',
  '/proc/version',
  '/etc/os-release',
]);

const ALLOWED_VIRTUAL_PREFIXES = ['/proc/', '/sys/block/', '/sys/class/', '/sys/devices/virtual/dmi/', '/sys/bus/pci/'];

export function isAllowedSystemPath(targetPath: string): string | null {
  const resolved = path.resolve(targetPath);
  if (EXACT_READ_ALLOWLIST.has(resolved)) {
    return resolved;
  }
  for (const prefix of ALLOWED_VIRTUAL_PREFIXES) {
    const normalizedBase = path.resolve(prefix);
    if (resolved === normalizedBase || resolved.startsWith(normalizedBase + path.sep)) {
      return resolved;
    }
  }
  return null;
}

export async function readAllowlistedFile(targetPath: string): Promise<{
  path: string;
  ok: boolean;
  content: string;
  permissionDenied: boolean;
  notFound: boolean;
}> {
  const resolved = isAllowedSystemPath(targetPath);
  if (!resolved) {
    return {
      path: targetPath,
      ok: false,
      content: '',
      permissionDenied: true,
      notFound: false,
    };
  }

  try {
    const content = await fs.readFile(resolved, 'utf8');
    return {
      path: resolved,
      ok: true,
      content,
      permissionDenied: false,
      notFound: false,
    };
  } catch (err: unknown) {
    const code = (err as { code?: string }).code;
    return {
      path: resolved,
      ok: false,
      content: '',
      permissionDenied: code === 'EACCES' || code === 'EPERM',
      notFound: code === 'ENOENT',
    };
  }
}

export async function listAllowlistedDir(dirPath: string): Promise<string[]> {
  const resolved = isAllowedSystemPath(dirPath);
  if (!resolved) {
    return [];
  }
  try {
    const entries = await fs.readdir(resolved);
    return entries.sort();
  } catch {
    return [];
  }
}
