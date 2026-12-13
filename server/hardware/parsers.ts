import type {
  BatteryInfo,
  CpuInfo,
  MemoryDimmSlot,
  MemoryInfo,
  NetworkInterfaceInfo,
  PciDeviceInfo,
  StorageDevice,
  StorageInfo,
  ThermalZoneInfo,
} from '../../src/types/hardware.ts';

function toNumber(value: unknown): number | null {
  if (typeof value === 'number' && Number.isFinite(value)) {
    return value;
  }
  if (typeof value === 'string') {
    const cleaned = value.trim().replace(/,/g, '');
    if (!cleaned) return null;
    const parsed = Number(cleaned);
    return Number.isFinite(parsed) ? parsed : null;
  }
  return null;
}

function parseSizeToBytes(raw: string): number | null {
  const match = raw.trim().match(/^(\d+(?:\.\d+)?)\s*(B|KB|KiB|MB|MiB|GB|GiB|TB|TiB)?$/i);
  if (!match) return null;
  const num = Number(match[1]);
  if (!Number.isFinite(num)) return null;
  const unit = (match[2] ?? 'B').toLowerCase();
  const multipliers: Record<string, number> = {
    b: 1,
    kb: 1000,
    kib: 1024,
    mb: 1000 ** 2,
    mib: 1024 ** 2,
    gb: 1000 ** 3,
    gib: 1024 ** 3,
    tb: 1000 ** 4,
    tib: 1024 ** 4,
  };
  return Math.round(num * (multipliers[unit] ?? 1));
}

export function parseLscpuJson(raw: string): Partial<CpuInfo> | null {
  try {
    const parsed = JSON.parse(raw) as { lscpu?: Array<{ field?: string; data?: string }> };
    if (!Array.isArray(parsed.lscpu)) return null;

    const map = new Map<string, string>();
    for (const item of parsed.lscpu) {
      if (item.field && typeof item.data === 'string') {
        map.set(item.field.replace(/:$/, '').trim().toLowerCase(), item.data.trim());
      }
    }

    const sockets = toNumber(map.get('socket(s)'));
    const coresPerSocket = toNumber(map.get('core(s) per socket'));
    const logicalThreads = toNumber(map.get('cpu(s)'));
    const physicalCores =
      sockets !== null && coresPerSocket !== null ? sockets * coresPerSocket : null;
    const flagsRaw = map.get('flags') ?? '';
    const interestingFlags = ['avx', 'avx2', 'avx512f', 'vmx', 'svm', 'aes', 'sha_ni', 'sse4_2'];
    const flagsSet = new Set(flagsRaw.split(/\s+/).filter(Boolean));

    return {
      architecture: map.get('architecture') ?? null,
      vendorId: map.get('vendor id') ?? null,
      modelName: map.get('model name') ?? null,
      sockets,
      coresPerSocket,
      physicalCores,
      logicalThreads,
      baseClockMhz: toNumber(map.get('cpu mhz')),
      maxClockMhz: toNumber(map.get('cpu max mhz')),
      minClockMhz: toNumber(map.get('cpu min mhz')),
      virtualization: map.get('virtualization') ?? map.get('hypervisor vendor') ?? null,
      l1dCache: map.get('l1d cache') ?? null,
      l1iCache: map.get('l1i cache') ?? null,
      l2Cache: map.get('l2 cache') ?? null,
      l3Cache: map.get('l3 cache') ?? null,
      flagsHighlight: interestingFlags.filter((flag) => flagsSet.has(flag)),
    };
  } catch {
    return null;
  }
}

export function parseProcCpuinfo(raw: string): Partial<CpuInfo> {
  const blocks = raw.trim().split(/\n\s*\n/).filter(Boolean);
  const first = blocks[0] ?? '';
  const kv = new Map<string, string>();
  for (const line of first.split('\n')) {
    const idx = line.indexOf(':');
    if (idx === -1) continue;
    kv.set(line.slice(0, idx).trim().toLowerCase(), line.slice(idx + 1).trim());
  }

  const physicalIds = new Set<string>();
  const corePairs = new Set<string>();
  for (const block of blocks) {
    let phys = '0';
    let core = '';
    for (const line of block.split('\n')) {
      const idx = line.indexOf(':');
      if (idx === -1) continue;
      const key = line.slice(0, idx).trim().toLowerCase();
      const val = line.slice(idx + 1).trim();
      if (key === 'physical id') phys = val;
      if (key === 'core id') core = val;
    }
    physicalIds.add(phys);
    if (core) corePairs.add(`${phys}:${core}`);
  }

  const flagsRaw = kv.get('flags') ?? '';
  const flagsSet = new Set(flagsRaw.split(/\s+/).filter(Boolean));
  const interestingFlags = ['avx', 'avx2', 'avx512f', 'vmx', 'svm', 'aes', 'sha_ni', 'sse4_2'];

  return {
    vendorId: kv.get('vendor_id') ?? null,
    modelName: kv.get('model name') ?? kv.get('hardware') ?? null,
    logicalThreads: blocks.length > 0 ? blocks.length : null,
    sockets: physicalIds.size > 0 ? physicalIds.size : null,
    physicalCores: corePairs.size > 0 ? corePairs.size : toNumber(kv.get('cpu cores')),
    baseClockMhz: toNumber(kv.get('cpu mhz')),
    flagsHighlight: interestingFlags.filter((flag) => flagsSet.has(flag)),
  };
}

export function parseProcMeminfo(raw: string): Partial<MemoryInfo> {
  const map = new Map<string, number>();
  for (const line of raw.split('\n')) {
    const match = line.match(/^([A-Za-z0-9_()]+):\s+(\d+)\s*kB?/i);
    if (!match) continue;
    const kb = Number(match[2]);
    if (Number.isFinite(kb)) {
      map.set(match[1], kb * 1024);
    }
  }

  const totalBytes = map.get('MemTotal') ?? null;
  const freeBytes = map.get('MemFree') ?? null;
  const availableBytes = map.get('MemAvailable') ?? null;
  const cachedBytes = map.get('Cached') ?? null;
  const swapTotalBytes = map.get('SwapTotal') ?? null;
  const swapFreeBytes = map.get('SwapFree') ?? null;

  return {
    totalBytes,
    freeBytes,
    availableBytes,
    usedBytes:
      totalBytes !== null && availableBytes !== null ? Math.max(0, totalBytes - availableBytes) : null,
    cachedBytes,
    swapTotalBytes,
    swapUsedBytes:
      swapTotalBytes !== null && swapFreeBytes !== null
        ? Math.max(0, swapTotalBytes - swapFreeBytes)
        : null,
  };
}

export function parseFreeBytes(raw: string): Partial<MemoryInfo> {
  const result: Partial<MemoryInfo> = {};
  for (const line of raw.split('\n')) {
    const parts = line.trim().split(/\s+/);
    if (parts[0]?.toLowerCase().startsWith('mem:')) {
      result.totalBytes = toNumber(parts[1]);
      result.usedBytes = toNumber(parts[2]);
      result.freeBytes = toNumber(parts[3]);
      result.cachedBytes = toNumber(parts[5]);
      result.availableBytes = toNumber(parts[6]);
    } else if (parts[0]?.toLowerCase().startsWith('swap:')) {
      result.swapTotalBytes = toNumber(parts[1]);
      result.swapUsedBytes = toNumber(parts[2]);
    }
  }
  return result;
}

export function parseDmidecodeMemory(raw: string): {
  slotsTotal: number | null;
  slotsUsed: number | null;
  slotsFree: number | null;
  maxCapacityBytes: number | null;
  dimms: MemoryDimmSlot[];
} {
  const sections = raw.split(/\n(?=Handle\s+0x)/);
  let slotsTotal: number | null = null;
  let maxCapacityBytes: number | null = null;
  const dimms: MemoryDimmSlot[] = [];

  for (const section of sections) {
    if (section.includes('Physical Memory Array')) {
      const maxMatch = section.match(/Maximum Capacity:\s*(.+)/i);
      const numMatch = section.match(/Number Of Devices:\s*(\d+)/i);
      if (maxMatch) maxCapacityBytes = parseSizeToBytes(maxMatch[1]);
      if (numMatch) slotsTotal = Number(numMatch[1]);
    } else if (section.includes('Memory Device') && !section.includes('Memory Device Mapped Address')) {
      const getField = (label: string) => {
        const m = section.match(new RegExp(`^\\s*${label}:\\s*(.+)$`, 'mi'));
        return m ? m[1].trim() : null;
      };
      const sizeStr = getField('Size') ?? '';
      const locator = getField('Locator') ?? getField('Bank Locator') ?? 'Unknown Slot';
      const populated = Boolean(sizeStr) && !/no module installed|empty|none/i.test(sizeStr);
      const sizeBytes = populated ? parseSizeToBytes(sizeStr) : null;
      const sizeGb = sizeBytes !== null ? Math.round((sizeBytes / 1024 ** 3) * 100) / 100 : null;
      const speedRaw = getField('Configured Memory Speed') ?? getField('Speed') ?? '';
      const speedMatch = speedRaw.match(/(\d+)/);

      dimms.push({
        locator,
        populated,
        sizeGb,
        type: getField('Type'),
        speedMtPerSec: speedMatch ? Number(speedMatch[1]) : null,
        manufacturer: populated ? getField('Manufacturer') : null,
        formFactor: getField('Form Factor'),
      });
    }
  }

  const effectiveSlotsTotal = slotsTotal ?? (dimms.length > 0 ? dimms.length : null);
  const slotsUsed = dimms.length > 0 ? dimms.filter((d) => d.populated).length : null;
  const slotsFree =
    effectiveSlotsTotal !== null && slotsUsed !== null
      ? Math.max(0, effectiveSlotsTotal - slotsUsed)
      : null;

  return {
    slotsTotal: effectiveSlotsTotal,
    slotsUsed,
    slotsFree,
    maxCapacityBytes,
    dimms,
  };
}

interface RawLsblkNode {
  name?: string;
  path?: string;
  model?: string | null;
  vendor?: string | null;
  size?: number | string | null;
  tran?: string | null;
  rota?: boolean | number | null;
  type?: string | null;
  mountpoints?: Array<string | null> | null;
  fstype?: string | null;
  rm?: boolean | number | null;
  children?: RawLsblkNode[];
}

function collectMountsAndFs(node: RawLsblkNode, mounts: Set<string>, fses: Set<string>) {
  if (Array.isArray(node.mountpoints)) {
    for (const mp of node.mountpoints) {
      if (mp) mounts.add(mp);
    }
  }
  if (node.fstype) {
    fses.add(node.fstype);
  }
  if (Array.isArray(node.children)) {
    for (const child of node.children) {
      collectMountsAndFs(child, mounts, fses);
    }
  }
}

export function parseLsblkJson(raw: string): StorageDevice[] {
  try {
    const parsed = JSON.parse(raw) as { blockdevices?: RawLsblkNode[] };
    if (!Array.isArray(parsed.blockdevices)) return [];

    const devices: StorageDevice[] = [];
    for (const dev of parsed.blockdevices) {
      const name = dev.name ?? 'unknown';
      const devType = (dev.type ?? '').toLowerCase();
      if (devType === 'loop') continue;

      const tranLower = (dev.tran ?? '').toLowerCase();
      const isNvme = tranLower === 'nvme' || name.startsWith('nvme');
      const rotational =
        typeof dev.rota === 'boolean'
          ? dev.rota
          : typeof dev.rota === 'number'
            ? dev.rota !== 0
            : null;

      let transport: StorageDevice['transport'] = 'unknown';
      if (isNvme) transport = 'nvme';
      else if (tranLower === 'sata' || tranLower === 'ata') transport = 'sata';
      else if (tranLower === 'usb') transport = 'usb';
      else if (name.startsWith('vd') || devType === 'virtio') transport = 'virtio';
      else if (name.startsWith('mmc')) transport = 'mmc';

      let mediaKind: StorageDevice['mediaKind'] = 'unknown';
      if (isNvme) mediaKind = 'nvme_ssd';
      else if (transport === 'virtio') mediaKind = 'virtual_disk';
      else if (rotational === false) mediaKind = 'sata_ssd';
      else if (rotational === true) mediaKind = 'hdd';

      const mounts = new Set<string>();
      const fses = new Set<string>();
      collectMountsAndFs(dev, mounts, fses);

      devices.push({
        name,
        path: dev.path ?? `/dev/${name}`,
        model: dev.model?.trim() || null,
        vendor: dev.vendor?.trim() || null,
        serialRedacted: null,
        sizeBytes: toNumber(dev.size),
        transport,
        isNvme,
        rotational,
        mediaKind,
        mountpoints: Array.from(mounts),
        filesystem: fses.size > 0 ? Array.from(fses).join(', ') : null,
        removable:
          typeof dev.rm === 'boolean' ? dev.rm : typeof dev.rm === 'number' ? dev.rm !== 0 : null,
      });
    }
    return devices;
  } catch {
    return [];
  }
}

export function parseDfBytes(raw: string): StorageInfo['filesystems'] {
  const lines = raw.trim().split('\n').slice(1);
  const filesystems: StorageInfo['filesystems'] = [];
  for (const line of lines) {
    const parts = line.trim().split(/\s+/);
    if (parts.length < 7) continue;
    const [source, fsType, size, used, avail, , ...mountParts] = parts;
    if (['tmpfs', 'devtmpfs', 'squashfs', 'overlay', 'proc', 'sysfs'].includes(fsType)) {
      continue;
    }
    filesystems.push({
      source,
      fsType,
      sizeBytes: toNumber(size),
      usedBytes: toNumber(used),
      availBytes: toNumber(avail),
      target: mountParts.join(' '),
    });
  }
  return filesystems;
}

export function parseLspciNnk(raw: string): PciDeviceInfo[] {
  const blocks = raw.trim().split(/\n\s*\n/).filter(Boolean);
  const devices: PciDeviceInfo[] = [];

  for (const block of blocks) {
    const lines = block.split('\n');
    const header = lines[0] ?? '';
    const match = header.match(/^([0-9a-fA-F:.]+)\s+([^:]+):\s+(.+)$/);
    if (!match) continue;

    const slot = match[1];
    const deviceClass = match[2].replace(/\s*\[[0-9a-fA-F]{4}\]\s*$/, '').trim();
    const fullDesc = match[3].trim();

    let subsystem: string | null = null;
    let kernelDriver: string | null = null;

    for (const line of lines.slice(1)) {
      const subMatch = line.match(/^\s*Subsystem:\s*(.+)$/i);
      if (subMatch) subsystem = subMatch[1].trim();
      const drvMatch = line.match(/^\s*Kernel driver in use:\s*(.+)$/i);
      if (drvMatch) kernelDriver = drvMatch[1].trim();
    }

    const isGpu = /vga|3d controller|display controller/i.test(deviceClass);
    const words = fullDesc.split(' ');
    const vendor = words.slice(0, 2).join(' ');
    devices.push({
      slot,
      deviceClass,
      vendor,
      device: fullDesc,
      subsystem,
      kernelDriver,
      isGpu,
    });
  }

  return devices;
}

export function redactMac(mac: string | null | undefined): string | null {
  if (!mac) return null;
  const parts = mac.trim().split(':');
  if (parts.length !== 6) return mac;
  return `${parts[0]}:${parts[1]}:${parts[2]}:xx:xx:${parts[5]}`;
}

export function parseIpAddrJson(raw: string): NetworkInterfaceInfo[] {
  try {
    const parsed = JSON.parse(raw) as Array<{
      ifname?: string;
      operstate?: string;
      mtu?: number;
      address?: string;
      link_type?: string;
      addr_info?: Array<{ family?: string; local?: string; prefixlen?: number }>;
    }>;
    if (!Array.isArray(parsed)) return [];

    return parsed.map((iface) => {
      const name = iface.ifname ?? 'unknown';
      const ipv4 = (iface.addr_info ?? [])
        .filter((a) => a.family === 'inet' && a.local)
        .map((a) => `${a.local}/${a.prefixlen ?? 24}`);
      let kind: NetworkInterfaceInfo['kind'] = 'unknown';
      if (name === 'lo' || iface.link_type === 'loopback') kind = 'loopback';
      else if (name.startsWith('wl')) kind = 'wifi';
      else if (name.startsWith('en') || name.startsWith('eth')) kind = 'ethernet';
      else if (name.startsWith('docker') || name.startsWith('veth') || name.startsWith('br-')) {
        kind = 'virtual';
      }

      return {
        name,
        operstate: iface.operstate ?? null,
        mtu: typeof iface.mtu === 'number' ? iface.mtu : null,
        macRedacted: kind === 'loopback' ? null : redactMac(iface.address),
        kind,
        speedMbps: null,
        driver: null,
        ipv4,
      };
    });
  } catch {
    return [];
  }
}

export function parseOsRelease(raw: string): string | null {
  const pretty = raw.match(/^PRETTY_NAME="?([^"\n]+)"?/m);
  if (pretty) return pretty[1].trim();
  const name = raw.match(/^NAME="?([^"\n]+)"?/m);
  return name ? name[1].trim() : null;
}

export function parseDmidecodeSystem(raw: string): {
  boardVendor: string | null;
  boardName: string | null;
  productName: string | null;
  biosVersion: string | null;
  biosDate: string | null;
} {
  const sections = raw.split(/\n(?=Handle\s+0x)/);
  let boardVendor: string | null = null;
  let boardName: string | null = null;
  let productName: string | null = null;
  let biosVersion: string | null = null;
  let biosDate: string | null = null;

  const field = (sec: string, name: string) => {
    const m = sec.match(new RegExp(`^\\s*${name}:\\s*(.+)$`, 'mi'));
    return m ? m[1].trim() : null;
  };

  for (const sec of sections) {
    if (sec.includes('BIOS Information')) {
      biosVersion = field(sec, 'Version');
      biosDate = field(sec, 'Release Date');
    } else if (sec.includes('System Information')) {
      productName = field(sec, 'Product Name');
      if (!boardVendor) boardVendor = field(sec, 'Manufacturer');
    } else if (sec.includes('Base Board Information')) {
      boardVendor = field(sec, 'Manufacturer') ?? boardVendor;
      boardName = field(sec, 'Product Name');
    }
  }

  return { boardVendor, boardName, productName, biosVersion, biosDate };
}

export function buildBatteryFromSysMap(name: string, kv: Record<string, string>): BatteryInfo {
  const cap = toNumber(kv.capacity);
  const cycles = toNumber(kv.cycle_count);
  const energyFullRaw = toNumber(kv.energy_full) ?? toNumber(kv.charge_full);
  const energyDesignRaw = toNumber(kv.energy_full_design) ?? toNumber(kv.charge_full_design);
  const voltageMicro = toNumber(kv.voltage_now) ?? toNumber(kv.voltage_min_design) ?? 11400000;

  let energyFullWh: number | null = null;
  let energyDesignWh: number | null = null;

  if (kv.energy_full && energyFullRaw !== null) {
    energyFullWh = Math.round((energyFullRaw / 1_000_000) * 10) / 10;
  } else if (kv.charge_full && energyFullRaw !== null) {
    energyFullWh = Math.round(((energyFullRaw * voltageMicro) / 1e12) * 10) / 10;
  }

  if (kv.energy_full_design && energyDesignRaw !== null) {
    energyDesignWh = Math.round((energyDesignRaw / 1_000_000) * 10) / 10;
  } else if (kv.charge_full_design && energyDesignRaw !== null) {
    energyDesignWh = Math.round(((energyDesignRaw * voltageMicro) / 1e12) * 10) / 10;
  }

  const healthPercent =
    energyFullWh !== null && energyDesignWh !== null && energyDesignWh > 0
      ? Math.min(100, Math.round((energyFullWh / energyDesignWh) * 1000) / 10)
      : null;

  return {
    name,
    status: kv.status ?? null,
    capacityPercent: cap,
    manufacturer: kv.manufacturer ?? null,
    modelName: kv.model_name ?? null,
    technology: kv.technology ?? null,
    cycleCount: cycles,
    energyFullWh,
    energyDesignWh,
    healthPercent,
  };
}

export function normalizeThermalZone(zone: string, typeRaw: string, tempMilliC: string): ThermalZoneInfo | null {
  const val = toNumber(tempMilliC);
  if (val === null) return null;
  const tempCelsius = Math.round((val / 1000) * 10) / 10;
  return {
    zone,
    type: typeRaw.trim() || 'thermal',
    tempCelsius,
  };
}
