import os from 'node:os';
import type {
  CpuInfo,
  ExecutedToolResult,
  HardwareSnapshot,
  InspectionMode,
  MemoryInfo,
  NetworkInfo,
  PciDeviceInfo,
  PciGpuInfo,
  PowerThermalInfo,
  StorageDevice,
  StorageInfo,
  SystemBoardInfo,
  ToolAllowlistSpec,
  ToolId,
} from '../../src/types/hardware.ts';
import {
  buildBatteryFromSysMap,
  normalizeThermalZone,
  parseDfBytes,
  parseDmidecodeMemory,
  parseDmidecodeSystem,
  parseFreeBytes,
  parseIpAddrJson,
  parseLsblkJson,
  parseLscpuJson,
  parseLspciNnk,
  parseOsRelease,
  parseProcCpuinfo,
  parseProcMeminfo,
  redactMac,
} from './parsers.ts';
import {
  listAllowlistedDir,
  readAllowlistedFile,
  runAllowlistedCommand,
} from './safeExec.ts';
import { SAMPLE_LAPTOP_RAW } from './sampleLaptopFixture.ts';

export const TOOL_ALLOWLIST: ToolAllowlistSpec[] = [
  {
    id: 'inspect_cpu',
    title: 'CPU Topology & Capabilities',
    description:
      'Reads CPU model, architecture, physical/logical core counts, caches, clock range, and virtualization extensions.',
    readOnly: true,
    requiresRootForFullDetail: false,
    allowedCommands: ['lscpu -J', 'lscpu'],
    allowedSysProcPaths: ['/proc/cpuinfo'],
    fallbackStrategy: 'Falls back to /proc/cpuinfo if lscpu is unavailable or returns non-JSON output.',
  },
  {
    id: 'inspect_memory',
    title: 'Memory Capacity, Usage & DIMM Slots',
    description:
      'Reads installed/available RAM, swap, and physical DIMM slot count, speed, and maximum supported board capacity.',
    readOnly: true,
    requiresRootForFullDetail: true,
    allowedCommands: ['free -b', 'dmidecode -t memory'],
    allowedSysProcPaths: ['/proc/meminfo'],
    fallbackStrategy:
      'Always reads free -b / /proc/meminfo without privileges; marks physical DIMM slots & max capacity as permission_restricted when dmidecode requires root or is absent.',
  },
  {
    id: 'inspect_storage',
    title: 'Block Devices, NVMe & Mounts',
    description:
      'Inspects disk models, capacities, transport (NVMe/SATA/USB/VirtIO), rotational flags, and mounted filesystem usage.',
    readOnly: true,
    requiresRootForFullDetail: false,
    allowedCommands: [
      'lsblk -J -b -o NAME,PATH,MODEL,VENDOR,SIZE,TRAN,ROTA,TYPE,MOUNTPOINTS,FSTYPE,RM',
      'df -B1 -T',
    ],
    allowedSysProcPaths: ['/sys/block/*', '/proc/mounts'],
    fallbackStrategy: 'Falls back to /sys/block/* device attributes and /proc/mounts if lsblk is unavailable.',
  },
  {
    id: 'inspect_pci_gpu',
    title: 'PCIe Bus, GPUs & Display Connectors',
    description:
      'Enumerates PCI devices, integrated/discrete GPUs, kernel drivers in use, and DRM display connector statuses.',
    readOnly: true,
    requiresRootForFullDetail: false,
    allowedCommands: ['lspci -nnk'],
    allowedSysProcPaths: ['/sys/bus/pci/devices/*', '/sys/class/drm/*'],
    fallbackStrategy: 'Falls back to /sys/bus/pci/devices and /sys/class/drm when lspci is missing.',
  },
  {
    id: 'inspect_network',
    title: 'Network Interfaces & Link State',
    description:
      'Inspects Wi-Fi, Ethernet, and virtual interfaces, operational state, MTU, link speed, driver, and local IPv4 addresses.',
    readOnly: true,
    requiresRootForFullDetail: false,
    allowedCommands: ['ip -j addr'],
    allowedSysProcPaths: ['/sys/class/net/*'],
    fallbackStrategy: 'Combines ip -j addr with /sys/class/net/*/speed and operstate, masking MAC middle octets.',
  },
  {
    id: 'inspect_power_thermals',
    title: 'Battery Health & Thermal Sensors',
    description:
      'Reads AC adapter online state, battery wear/cycle count/charge, and kernel thermal zone temperatures.',
    readOnly: true,
    requiresRootForFullDetail: false,
    allowedCommands: [],
    allowedSysProcPaths: ['/sys/class/power_supply/*', '/sys/class/thermal/thermal_zone*'],
    fallbackStrategy:
      'Reads kernel sysfs nodes directly; reports empty arrays clearly on desktops, VMs, or containers without battery/thermal sensors.',
  },
  {
    id: 'inspect_system_board',
    title: 'Motherboard, BIOS & OS Platform',
    description:
      'Reads kernel version, Linux distribution, virtualization environment, board manufacturer/model, and BIOS release.',
    readOnly: true,
    requiresRootForFullDetail: true,
    allowedCommands: ['uname -a', 'systemd-detect-virt', 'dmidecode -t system -t baseboard -t bios'],
    allowedSysProcPaths: ['/etc/os-release', '/sys/class/dmi/id/*', '/sys/devices/virtual/dmi/id/*'],
    fallbackStrategy:
      'Reads unprivileged /sys/class/dmi/id/* and /sys/devices/virtual/dmi/id/* before attempting dmidecode.',
  },
];

async function inspectCpu(mode: InspectionMode): Promise<ExecutedToolResult<CpuInfo>> {
  const started = Date.now();
  const commandsAttempted: string[] = [];
  const pathsRead: string[] = [];
  const rawOutputs: ExecutedToolResult['rawOutputs'] = [];
  const warnings: string[] = [];

  if (mode === 'sample_laptop_fixture') {
    const parsed = parseLscpuJson(SAMPLE_LAPTOP_RAW.lscpuJson) ?? {};
    commandsAttempted.push('lscpu -J');
    rawOutputs.push({
      source: 'lscpu -J (sample laptop fixture)',
      exitCode: 0,
      content: SAMPLE_LAPTOP_RAW.lscpuJson,
    });
    return {
      toolId: 'inspect_cpu',
      mode,
      status: 'verified',
      executedAt: new Date().toISOString(),
      durationMs: Date.now() - started,
      commandsAttempted,
      pathsRead,
      requiresRootNotice: null,
      fallbackUsed: null,
      rawOutputs,
      data: {
        architecture: parsed.architecture ?? null,
        vendorId: parsed.vendorId ?? null,
        modelName: parsed.modelName ?? null,
        sockets: parsed.sockets ?? null,
        coresPerSocket: parsed.coresPerSocket ?? null,
        physicalCores: parsed.physicalCores ?? null,
        logicalThreads: parsed.logicalThreads ?? null,
        baseClockMhz: parsed.baseClockMhz ?? null,
        maxClockMhz: parsed.maxClockMhz ?? null,
        minClockMhz: parsed.minClockMhz ?? null,
        virtualization: parsed.virtualization ?? null,
        l1dCache: parsed.l1dCache ?? null,
        l1iCache: parsed.l1iCache ?? null,
        l2Cache: parsed.l2Cache ?? null,
        l3Cache: parsed.l3Cache ?? null,
        flagsHighlight: parsed.flagsHighlight ?? [],
        sourceCommands: ['lscpu -J'],
        warnings,
      },
    };
  }

  const lscpuRes = await runAllowlistedCommand('lscpu_json');
  commandsAttempted.push(lscpuRes.commandLabel);
  rawOutputs.push({
    source: lscpuRes.commandLabel,
    exitCode: lscpuRes.exitCode,
    permissionDenied: lscpuRes.permissionDenied,
    missingTool: lscpuRes.missingTool,
    content: lscpuRes.stdout || lscpuRes.stderr,
  });

  let parsed = lscpuRes.ok ? parseLscpuJson(lscpuRes.stdout) : null;
  let fallbackUsed: string | null = null;

  const procCpu = await readAllowlistedFile('/proc/cpuinfo');
  if (procCpu.ok) {
    pathsRead.push('/proc/cpuinfo');
    rawOutputs.push({
      source: '/proc/cpuinfo (first logical processor excerpt)',
      exitCode: 0,
      content: procCpu.content.split(/\n\s*\n/)[0] ?? procCpu.content.slice(0, 1200),
    });
    const procParsed = parseProcCpuinfo(procCpu.content);
    if (!parsed) {
      fallbackUsed = '/proc/cpuinfo';
      parsed = procParsed;
      warnings.push('lscpu JSON unavailable; normalized from /proc/cpuinfo.');
    } else {
      parsed = {
        ...procParsed,
        ...Object.fromEntries(Object.entries(parsed).filter(([, v]) => v !== null && v !== undefined)),
      };
    }
  }

  const data: CpuInfo = {
    architecture: parsed?.architecture ?? os.arch(),
    vendorId: parsed?.vendorId ?? null,
    modelName: parsed?.modelName ?? null,
    sockets: parsed?.sockets ?? null,
    coresPerSocket: parsed?.coresPerSocket ?? null,
    physicalCores: parsed?.physicalCores ?? null,
    logicalThreads: parsed?.logicalThreads ?? null,
    baseClockMhz: parsed?.baseClockMhz ?? null,
    maxClockMhz: parsed?.maxClockMhz ?? null,
    minClockMhz: parsed?.minClockMhz ?? null,
    virtualization: parsed?.virtualization ?? null,
    l1dCache: parsed?.l1dCache ?? null,
    l1iCache: parsed?.l1iCache ?? null,
    l2Cache: parsed?.l2Cache ?? null,
    l3Cache: parsed?.l3Cache ?? null,
    flagsHighlight: parsed?.flagsHighlight ?? [],
    sourceCommands: [...commandsAttempted, ...pathsRead],
    warnings,
  };

  return {
    toolId: 'inspect_cpu',
    mode,
    status: fallbackUsed ? 'fallback_used' : parsed?.modelName || parsed?.logicalThreads ? 'verified' : 'unavailable',
    executedAt: new Date().toISOString(),
    durationMs: Date.now() - started,
    commandsAttempted,
    pathsRead,
    requiresRootNotice: null,
    fallbackUsed,
    rawOutputs,
    data,
  };
}

async function inspectMemory(mode: InspectionMode): Promise<ExecutedToolResult<MemoryInfo>> {
  const started = Date.now();
  const commandsAttempted: string[] = [];
  const pathsRead: string[] = [];
  const rawOutputs: ExecutedToolResult['rawOutputs'] = [];
  const warnings: string[] = [];

  if (mode === 'sample_laptop_fixture') {
    const freeParsed = parseFreeBytes(SAMPLE_LAPTOP_RAW.freeBytes);
    const dmiParsed = parseDmidecodeMemory(SAMPLE_LAPTOP_RAW.dmidecodeMemory);
    commandsAttempted.push('free -b', 'dmidecode -t memory');
    rawOutputs.push(
      { source: 'free -b (sample laptop fixture)', exitCode: 0, content: SAMPLE_LAPTOP_RAW.freeBytes },
      { source: 'dmidecode -t memory (sample laptop fixture)', exitCode: 0, content: SAMPLE_LAPTOP_RAW.dmidecodeMemory },
    );

    const maxPerSlot =
      dmiParsed.maxCapacityBytes && dmiParsed.slotsTotal
        ? Math.floor(dmiParsed.maxCapacityBytes / dmiParsed.slotsTotal)
        : null;

    return {
      toolId: 'inspect_memory',
      mode,
      status: 'verified',
      executedAt: new Date().toISOString(),
      durationMs: Date.now() - started,
      commandsAttempted,
      pathsRead,
      requiresRootNotice: null,
      fallbackUsed: null,
      rawOutputs,
      data: {
        totalBytes: freeParsed.totalBytes ?? null,
        availableBytes: freeParsed.availableBytes ?? null,
        usedBytes: freeParsed.usedBytes ?? null,
        freeBytes: freeParsed.freeBytes ?? null,
        cachedBytes: freeParsed.cachedBytes ?? null,
        swapTotalBytes: freeParsed.swapTotalBytes ?? null,
        swapUsedBytes: freeParsed.swapUsedBytes ?? null,
        slotsTotal: dmiParsed.slotsTotal,
        slotsUsed: dmiParsed.slotsUsed,
        slotsFree: dmiParsed.slotsFree,
        maxCapacityBytes: dmiParsed.maxCapacityBytes,
        maxPerSlotEstimateBytes: maxPerSlot,
        dimms: dmiParsed.dimms,
        dmiStatus: 'verified',
        sourceCommands: ['free -b', 'dmidecode -t memory'],
        warnings,
      },
    };
  }

  const freeRes = await runAllowlistedCommand('free_bytes');
  commandsAttempted.push(freeRes.commandLabel);
  rawOutputs.push({
    source: freeRes.commandLabel,
    exitCode: freeRes.exitCode,
    permissionDenied: freeRes.permissionDenied,
    missingTool: freeRes.missingTool,
    content: freeRes.stdout || freeRes.stderr,
  });

  const meminfoRes = await readAllowlistedFile('/proc/meminfo');
  if (meminfoRes.ok) {
    pathsRead.push('/proc/meminfo');
    rawOutputs.push({
      source: '/proc/meminfo (top 14 lines)',
      exitCode: 0,
      content: meminfoRes.content.split('\n').slice(0, 14).join('\n'),
    });
  }

  const freeParsed = freeRes.ok ? parseFreeBytes(freeRes.stdout) : {};
  const procParsed = meminfoRes.ok ? parseProcMeminfo(meminfoRes.content) : {};
  const merged = { ...freeParsed, ...procParsed };

  const dmiRes = await runAllowlistedCommand('dmidecode_memory');
  commandsAttempted.push(dmiRes.commandLabel);
  rawOutputs.push({
    source: dmiRes.commandLabel,
    exitCode: dmiRes.exitCode,
    permissionDenied: dmiRes.permissionDenied,
    missingTool: dmiRes.missingTool,
    content:
      dmiRes.stdout ||
      dmiRes.stderr ||
      (dmiRes.missingTool
        ? 'dmidecode binary is not installed on this system.'
        : 'Permission denied reading SMBIOS/DMI tables.'),
  });

  let dmiStatus: MemoryInfo['dmiStatus'] = 'unavailable';
  let requiresRootNotice: string | null = null;
  let slotsTotal: number | null = null;
  let slotsUsed: number | null = null;
  let slotsFree: number | null = null;
  let maxCapacityBytes: number | null = null;
  let dimms: MemoryInfo['dimms'] = [];

  if (dmiRes.ok && dmiRes.stdout.trim()) {
    const parsedDmi = parseDmidecodeMemory(dmiRes.stdout);
    slotsTotal = parsedDmi.slotsTotal;
    slotsUsed = parsedDmi.slotsUsed;
    slotsFree = parsedDmi.slotsFree;
    maxCapacityBytes = parsedDmi.maxCapacityBytes;
    dimms = parsedDmi.dimms;
    dmiStatus = 'verified';
  } else if (dmiRes.permissionDenied) {
    dmiStatus = 'requires_root';
    requiresRootNotice =
      'dmidecode -t memory requires root/SMBIOS read privileges. Installed RAM totals are verified from /proc/meminfo & free, but physical DIMM slot count and maximum supported capacity cannot be verified without root.';
    warnings.push(requiresRootNotice);
  } else {
    dmiStatus = 'unavailable';
    requiresRootNotice = dmiRes.missingTool
      ? 'dmidecode is not installed on this machine, so physical DIMM slots and maximum board RAM capacity cannot be inspected.'
      : 'SMBIOS memory table is unavailable in this environment.';
    warnings.push(requiresRootNotice);
  }

  const maxPerSlotEstimateBytes =
    maxCapacityBytes !== null && slotsTotal !== null && slotsTotal > 0
      ? Math.floor(maxCapacityBytes / slotsTotal)
      : null;

  const status: ExecutedToolResult['status'] =
    dmiStatus === 'verified'
      ? 'verified'
      : dmiStatus === 'requires_root'
        ? 'permission_restricted'
        : merged.totalBytes
          ? 'fallback_used'
          : 'unavailable';

  return {
    toolId: 'inspect_memory',
    mode,
    status,
    executedAt: new Date().toISOString(),
    durationMs: Date.now() - started,
    commandsAttempted,
    pathsRead,
    requiresRootNotice,
    fallbackUsed: dmiStatus !== 'verified' && meminfoRes.ok ? '/proc/meminfo + free -b (capacity only)' : null,
    rawOutputs,
    data: {
      totalBytes: merged.totalBytes ?? null,
      availableBytes: merged.availableBytes ?? null,
      usedBytes: merged.usedBytes ?? null,
      freeBytes: merged.freeBytes ?? null,
      cachedBytes: merged.cachedBytes ?? null,
      swapTotalBytes: merged.swapTotalBytes ?? null,
      swapUsedBytes: merged.swapUsedBytes ?? null,
      slotsTotal,
      slotsUsed,
      slotsFree,
      maxCapacityBytes,
      maxPerSlotEstimateBytes,
      dimms,
      dmiStatus,
      sourceCommands: [...commandsAttempted, ...pathsRead],
      warnings,
    },
  };
}

async function inspectStorage(mode: InspectionMode): Promise<ExecutedToolResult<StorageInfo>> {
  const started = Date.now();
  const commandsAttempted: string[] = [];
  const pathsRead: string[] = [];
  const rawOutputs: ExecutedToolResult['rawOutputs'] = [];
  const warnings: string[] = [];

  if (mode === 'sample_laptop_fixture') {
    const devices = parseLsblkJson(SAMPLE_LAPTOP_RAW.lsblkJson);
    const filesystems = parseDfBytes(SAMPLE_LAPTOP_RAW.dfBytes);
    commandsAttempted.push('lsblk -J -b ...', 'df -B1 -T');
    rawOutputs.push(
      { source: 'lsblk -J -b (sample laptop fixture)', exitCode: 0, content: SAMPLE_LAPTOP_RAW.lsblkJson },
      { source: 'df -B1 -T (sample laptop fixture)', exitCode: 0, content: SAMPLE_LAPTOP_RAW.dfBytes },
    );
    return {
      toolId: 'inspect_storage',
      mode,
      status: 'verified',
      executedAt: new Date().toISOString(),
      durationMs: Date.now() - started,
      commandsAttempted,
      pathsRead,
      requiresRootNotice: null,
      fallbackUsed: null,
      rawOutputs,
      data: { devices, filesystems, sourceCommands: commandsAttempted, warnings },
    };
  }

  const lsblkRes = await runAllowlistedCommand('lsblk_json');
  commandsAttempted.push(lsblkRes.commandLabel);
  rawOutputs.push({
    source: lsblkRes.commandLabel,
    exitCode: lsblkRes.exitCode,
    permissionDenied: lsblkRes.permissionDenied,
    missingTool: lsblkRes.missingTool,
    content: lsblkRes.stdout || lsblkRes.stderr,
  });

  const dfRes = await runAllowlistedCommand('df_bytes');
  commandsAttempted.push(dfRes.commandLabel);
  rawOutputs.push({
    source: dfRes.commandLabel,
    exitCode: dfRes.exitCode,
    content: dfRes.stdout || dfRes.stderr,
  });

  let devices: StorageDevice[] = lsblkRes.ok ? parseLsblkJson(lsblkRes.stdout) : [];
  let fallbackUsed: string | null = null;

  if (devices.length === 0) {
    const sysEntries = await listAllowlistedDir('/sys/block');
    const blockNames = sysEntries.filter((n) => !n.startsWith('loop') && !n.startsWith('ram'));
    if (blockNames.length > 0) {
      fallbackUsed = '/sys/block/*';
      for (const name of blockNames) {
        const sizeRes = await readAllowlistedFile(`/sys/block/${name}/size`);
        const rotRes = await readAllowlistedFile(`/sys/block/${name}/queue/rotational`);
        const modelRes = await readAllowlistedFile(`/sys/block/${name}/device/model`);
        if (sizeRes.ok) pathsRead.push(sizeRes.path);
        const sectors = sizeRes.ok ? Number(sizeRes.content.trim()) : NaN;
        const sizeBytes = Number.isFinite(sectors) ? sectors * 512 : null;
        const rotational = rotRes.ok ? rotRes.content.trim() === '1' : null;
        const isNvme = name.startsWith('nvme');
        const transport: StorageDevice['transport'] = isNvme
          ? 'nvme'
          : name.startsWith('vd')
            ? 'virtio'
            : name.startsWith('sd')
              ? 'sata'
              : 'unknown';
        devices.push({
          name,
          path: `/dev/${name}`,
          model: modelRes.ok ? modelRes.content.trim() : null,
          vendor: null,
          serialRedacted: null,
          sizeBytes,
          transport,
          isNvme,
          rotational,
          mediaKind: isNvme ? 'nvme_ssd' : transport === 'virtio' ? 'virtual_disk' : rotational === false ? 'sata_ssd' : rotational === true ? 'hdd' : 'unknown',
          mountpoints: [],
          filesystem: null,
          removable: null,
        });
      }
    }
  }

  const filesystems = dfRes.ok ? parseDfBytes(dfRes.stdout) : [];
  if (devices.length === 0 && filesystems.length > 0) {
    warnings.push('No physical block devices exposed directly (typical inside containers); reporting mounted filesystems from df.');
  }

  return {
    toolId: 'inspect_storage',
    mode,
    status: fallbackUsed ? 'fallback_used' : devices.length > 0 || filesystems.length > 0 ? 'verified' : 'unavailable',
    executedAt: new Date().toISOString(),
    durationMs: Date.now() - started,
    commandsAttempted,
    pathsRead,
    requiresRootNotice: null,
    fallbackUsed,
    rawOutputs,
    data: {
      devices,
      filesystems,
      sourceCommands: [...commandsAttempted, ...pathsRead],
      warnings,
    },
  };
}

async function inspectPciGpu(mode: InspectionMode): Promise<ExecutedToolResult<PciGpuInfo>> {
  const started = Date.now();
  const commandsAttempted: string[] = [];
  const pathsRead: string[] = [];
  const rawOutputs: ExecutedToolResult['rawOutputs'] = [];
  const warnings: string[] = [];

  if (mode === 'sample_laptop_fixture') {
    const pciDevices = parseLspciNnk(SAMPLE_LAPTOP_RAW.lspciNnk);
    const gpus = pciDevices.filter((d) => d.isGpu);
    commandsAttempted.push('lspci -nnk');
    rawOutputs.push({
      source: 'lspci -nnk (sample laptop fixture)',
      exitCode: 0,
      content: SAMPLE_LAPTOP_RAW.lspciNnk,
    });
    return {
      toolId: 'inspect_pci_gpu',
      mode,
      status: 'verified',
      executedAt: new Date().toISOString(),
      durationMs: Date.now() - started,
      commandsAttempted,
      pathsRead,
      requiresRootNotice: null,
      fallbackUsed: null,
      rawOutputs,
      data: {
        gpus,
        pciDevices,
        drmConnectors: [
          { name: 'card1-eDP-1', status: 'connected' },
          { name: 'card1-HDMI-A-1', status: 'disconnected' },
        ],
        sourceCommands: ['lspci -nnk'],
        warnings,
      },
    };
  }

  const lspciRes = await runAllowlistedCommand('lspci_knn');
  commandsAttempted.push(lspciRes.commandLabel);
  rawOutputs.push({
    source: lspciRes.commandLabel,
    exitCode: lspciRes.exitCode,
    permissionDenied: lspciRes.permissionDenied,
    missingTool: lspciRes.missingTool,
    content: lspciRes.stdout || lspciRes.stderr || 'lspci not installed on host.',
  });

  let pciDevices: PciDeviceInfo[] = lspciRes.ok ? parseLspciNnk(lspciRes.stdout) : [];
  let fallbackUsed: string | null = null;

  if (!lspciRes.ok) {
    const pciSlots = await listAllowlistedDir('/sys/bus/pci/devices');
    if (pciSlots.length > 0) {
      fallbackUsed = '/sys/bus/pci/devices/*';
      for (const slot of pciSlots.slice(0, 32)) {
        const classRes = await readAllowlistedFile(`/sys/bus/pci/devices/${slot}/class`);
        const vendorRes = await readAllowlistedFile(`/sys/bus/pci/devices/${slot}/vendor`);
        const devRes = await readAllowlistedFile(`/sys/bus/pci/devices/${slot}/device`);
        const ueventRes = await readAllowlistedFile(`/sys/bus/pci/devices/${slot}/uevent`);
        if (classRes.ok) pathsRead.push(classRes.path);
        const classHex = classRes.ok ? classRes.content.trim() : 'unknown';
        const isGpu = classHex.startsWith('0x03');
        const driverMatch = ueventRes.ok ? ueventRes.content.match(/^DRIVER=(.+)$/m) : null;
        pciDevices.push({
          slot,
          deviceClass: isGpu ? 'Display controller' : `PCI Class ${classHex}`,
          vendor: vendorRes.ok ? vendorRes.content.trim() : 'unknown',
          device: devRes.ok ? `Device ${devRes.content.trim()}` : 'unknown',
          subsystem: null,
          kernelDriver: driverMatch ? driverMatch[1].trim() : null,
          isGpu,
        });
      }
    }
  }

  const drmEntries = await listAllowlistedDir('/sys/class/drm');
  const drmConnectors: PciGpuInfo['drmConnectors'] = [];
  for (const entry of drmEntries) {
    if (!entry.includes('-')) continue;
    const statusRes = await readAllowlistedFile(`/sys/class/drm/${entry}/status`);
    if (statusRes.ok) {
      pathsRead.push(statusRes.path);
      drmConnectors.push({ name: entry, status: statusRes.content.trim() });
    }
  }

  const gpus = pciDevices.filter((d) => d.isGpu);
  if (pciDevices.length === 0) {
    warnings.push('No PCI bus devices or GPU nodes are exposed in this environment (lspci missing and /sys/bus/pci/devices empty).');
  }

  return {
    toolId: 'inspect_pci_gpu',
    mode,
    status: pciDevices.length > 0 ? (fallbackUsed ? 'fallback_used' : 'verified') : 'unavailable',
    executedAt: new Date().toISOString(),
    durationMs: Date.now() - started,
    commandsAttempted,
    pathsRead,
    requiresRootNotice: null,
    fallbackUsed,
    rawOutputs,
    data: {
      gpus,
      pciDevices,
      drmConnectors,
      sourceCommands: [...commandsAttempted, ...pathsRead],
      warnings,
    },
  };
}

async function inspectNetwork(mode: InspectionMode): Promise<ExecutedToolResult<NetworkInfo>> {
  const started = Date.now();
  const commandsAttempted: string[] = [];
  const pathsRead: string[] = [];
  const rawOutputs: ExecutedToolResult['rawOutputs'] = [];
  const warnings: string[] = [];

  if (mode === 'sample_laptop_fixture') {
    const interfaces = parseIpAddrJson(SAMPLE_LAPTOP_RAW.ipAddrJson);
    commandsAttempted.push('ip -j addr');
    rawOutputs.push({
      source: 'ip -j addr (sample laptop fixture)',
      exitCode: 0,
      content: SAMPLE_LAPTOP_RAW.ipAddrJson,
    });
    return {
      toolId: 'inspect_network',
      mode,
      status: 'verified',
      executedAt: new Date().toISOString(),
      durationMs: Date.now() - started,
      commandsAttempted,
      pathsRead,
      requiresRootNotice: null,
      fallbackUsed: null,
      rawOutputs,
      data: { interfaces, sourceCommands: ['ip -j addr'], warnings },
    };
  }

  const ipRes = await runAllowlistedCommand('ip_addr_json');
  commandsAttempted.push(ipRes.commandLabel);
  rawOutputs.push({
    source: ipRes.commandLabel,
    exitCode: ipRes.exitCode,
    content: ipRes.stdout || ipRes.stderr,
  });

  const interfaces = ipRes.ok ? parseIpAddrJson(ipRes.stdout) : [];
  for (const iface of interfaces) {
    const speedRes = await readAllowlistedFile(`/sys/class/net/${iface.name}/speed`);
    if (speedRes.ok) {
      pathsRead.push(speedRes.path);
      const speed = Number(speedRes.content.trim());
      if (Number.isFinite(speed) && speed > 0) iface.speedMbps = speed;
    }
    const addrRes = await readAllowlistedFile(`/sys/class/net/${iface.name}/address`);
    if (addrRes.ok && !iface.macRedacted && iface.kind !== 'loopback') {
      pathsRead.push(addrRes.path);
      iface.macRedacted = redactMac(addrRes.content.trim());
    }
  }

  return {
    toolId: 'inspect_network',
    mode,
    status: interfaces.length > 0 ? 'verified' : 'unavailable',
    executedAt: new Date().toISOString(),
    durationMs: Date.now() - started,
    commandsAttempted,
    pathsRead,
    requiresRootNotice: null,
    fallbackUsed: null,
    rawOutputs,
    data: { interfaces, sourceCommands: [...commandsAttempted, ...pathsRead], warnings },
  };
}

async function inspectPowerThermals(mode: InspectionMode): Promise<ExecutedToolResult<PowerThermalInfo>> {
  const started = Date.now();
  const pathsRead: string[] = [];
  const rawOutputs: ExecutedToolResult['rawOutputs'] = [];
  const warnings: string[] = [];

  if (mode === 'sample_laptop_fixture') {
    const batteries = SAMPLE_LAPTOP_RAW.batteries.map((b) => buildBatteryFromSysMap(b.name, b.kv));
    const thermalZones = SAMPLE_LAPTOP_RAW.thermalZones
      .map((z) => normalizeThermalZone(z.zone, z.type, z.tempMilliC))
      .filter((z): z is NonNullable<typeof z> => z !== null);

    pathsRead.push('/sys/class/power_supply/BAT0/*', '/sys/class/thermal/thermal_zone*');
    rawOutputs.push({
      source: '/sys/class/power_supply & /sys/class/thermal (sample laptop fixture)',
      exitCode: 0,
      content: JSON.stringify({ batteries: SAMPLE_LAPTOP_RAW.batteries, thermalZones: SAMPLE_LAPTOP_RAW.thermalZones }, null, 2),
    });

    return {
      toolId: 'inspect_power_thermals',
      mode,
      status: 'verified',
      executedAt: new Date().toISOString(),
      durationMs: Date.now() - started,
      commandsAttempted: [],
      pathsRead,
      requiresRootNotice: null,
      fallbackUsed: null,
      rawOutputs,
      data: {
        batteries,
        acOnline: false,
        thermalZones,
        sourceCommands: pathsRead,
        warnings,
      },
    };
  }

  const powerSupplies = await listAllowlistedDir('/sys/class/power_supply');
  const batteries: PowerThermalInfo['batteries'] = [];
  let acOnline: boolean | null = null;

  for (const name of powerSupplies) {
    const typeRes = await readAllowlistedFile(`/sys/class/power_supply/${name}/type`);
    if (typeRes.ok) pathsRead.push(typeRes.path);
    const psType = typeRes.ok ? typeRes.content.trim().toLowerCase() : '';

    if (psType === 'mains') {
      const onlineRes = await readAllowlistedFile(`/sys/class/power_supply/${name}/online`);
      if (onlineRes.ok) {
        pathsRead.push(onlineRes.path);
        acOnline = onlineRes.content.trim() === '1';
      }
    } else if (psType === 'battery' || name.startsWith('BAT')) {
      const keys = ['status', 'capacity', 'manufacturer', 'model_name', 'technology', 'cycle_count', 'energy_full', 'energy_full_design', 'charge_full', 'charge_full_design', 'voltage_now'];
      const kv: Record<string, string> = {};
      for (const k of keys) {
        const res = await readAllowlistedFile(`/sys/class/power_supply/${name}/${k}`);
        if (res.ok) {
          pathsRead.push(res.path);
          kv[k] = res.content.trim();
        }
      }
      batteries.push(buildBatteryFromSysMap(name, kv));
    }
  }

  const thermalEntries = await listAllowlistedDir('/sys/class/thermal');
  const thermalZones: PowerThermalInfo['thermalZones'] = [];
  for (const entry of thermalEntries) {
    if (!entry.startsWith('thermal_zone')) continue;
    const typeRes = await readAllowlistedFile(`/sys/class/thermal/${entry}/type`);
    const tempRes = await readAllowlistedFile(`/sys/class/thermal/${entry}/temp`);
    if (typeRes.ok && tempRes.ok) {
      pathsRead.push(typeRes.path, tempRes.path);
      const zone = normalizeThermalZone(entry, typeRes.content, tempRes.content);
      if (zone) thermalZones.push(zone);
    }
  }

  if (batteries.length === 0 && thermalZones.length === 0) {
    warnings.push('No battery or kernel thermal zone sysfs sensors exposed in this environment.');
  }

  rawOutputs.push({
    source: '/sys/class/power_supply & /sys/class/thermal',
    exitCode: 0,
    content: JSON.stringify({ powerSupplies, thermalZones }, null, 2),
  });

  return {
    toolId: 'inspect_power_thermals',
    mode,
    status: batteries.length > 0 || thermalZones.length > 0 ? 'verified' : 'unavailable',
    executedAt: new Date().toISOString(),
    durationMs: Date.now() - started,
    commandsAttempted: [],
    pathsRead,
    requiresRootNotice: null,
    fallbackUsed: null,
    rawOutputs,
    data: {
      batteries,
      acOnline,
      thermalZones,
      sourceCommands: pathsRead,
      warnings,
    },
  };
}

async function inspectSystemBoard(mode: InspectionMode): Promise<ExecutedToolResult<SystemBoardInfo>> {
  const started = Date.now();
  const commandsAttempted: string[] = [];
  const pathsRead: string[] = [];
  const rawOutputs: ExecutedToolResult['rawOutputs'] = [];
  const warnings: string[] = [];

  if (mode === 'sample_laptop_fixture') {
    const dmi = parseDmidecodeSystem(SAMPLE_LAPTOP_RAW.dmidecodeSystem);
    commandsAttempted.push('uname -a', 'dmidecode -t system -t baseboard -t bios');
    pathsRead.push('/etc/os-release');
    rawOutputs.push(
      { source: 'uname -a (sample laptop fixture)', exitCode: 0, content: SAMPLE_LAPTOP_RAW.unameAll },
      { source: 'dmidecode -t system,baseboard,bios (sample laptop fixture)', exitCode: 0, content: SAMPLE_LAPTOP_RAW.dmidecodeSystem },
    );

    return {
      toolId: 'inspect_system_board',
      mode,
      status: 'verified',
      executedAt: new Date().toISOString(),
      durationMs: Date.now() - started,
      commandsAttempted,
      pathsRead,
      requiresRootNotice: null,
      fallbackUsed: null,
      rawOutputs,
      data: {
        hostname: 'thinkpad-t14',
        kernelRelease: '6.11.0-19-generic',
        architecture: 'x86_64',
        distroName: parseOsRelease(SAMPLE_LAPTOP_RAW.osRelease),
        boardVendor: dmi.boardVendor,
        boardName: dmi.boardName,
        productName: dmi.productName,
        biosVersion: dmi.biosVersion,
        biosDate: dmi.biosDate,
        chassisType: 'Laptop / Notebook',
        virtualizationEnvironment: 'none (bare metal)',
        dmiStatus: 'verified',
        sourceCommands: [...commandsAttempted, ...pathsRead],
        warnings,
      },
    };
  }

  const unameRes = await runAllowlistedCommand('uname_all');
  commandsAttempted.push(unameRes.commandLabel);
  rawOutputs.push({
    source: unameRes.commandLabel,
    exitCode: unameRes.exitCode,
    content: unameRes.stdout || unameRes.stderr,
  });

  const osReleaseRes = await readAllowlistedFile('/etc/os-release');
  if (osReleaseRes.ok) pathsRead.push('/etc/os-release');

  const virtRes = await runAllowlistedCommand('detect_virt');
  if (!virtRes.missingTool) {
    commandsAttempted.push(virtRes.commandLabel);
  }

  let boardVendor: string | null = null;
  let boardName: string | null = null;
  let productName: string | null = null;
  let biosVersion: string | null = null;
  let biosDate: string | null = null;
  let dmiStatus: SystemBoardInfo['dmiStatus'] = 'unavailable';
  let requiresRootNotice: string | null = null;

  const sysDmiBase = '/sys/class/dmi/id';
  const readDmiField = async (name: string) => {
    const r = await readAllowlistedFile(`${sysDmiBase}/${name}`);
    if (r.ok) {
      pathsRead.push(r.path);
      return r.content.trim() || null;
    }
    return null;
  };

  boardVendor = await readDmiField('board_vendor');
  boardName = await readDmiField('board_name');
  productName = await readDmiField('product_name');
  biosVersion = await readDmiField('bios_version');
  biosDate = await readDmiField('bios_date');

  if (boardVendor || boardName || productName || biosVersion) {
    dmiStatus = 'verified';
  } else {
    const dmiCmd = await runAllowlistedCommand('dmidecode_system');
    commandsAttempted.push(dmiCmd.commandLabel);
    rawOutputs.push({
      source: dmiCmd.commandLabel,
      exitCode: dmiCmd.exitCode,
      permissionDenied: dmiCmd.permissionDenied,
      missingTool: dmiCmd.missingTool,
      content: dmiCmd.stdout || dmiCmd.stderr || 'dmidecode unavailable.',
    });
    if (dmiCmd.ok && dmiCmd.stdout.trim()) {
      const parsed = parseDmidecodeSystem(dmiCmd.stdout);
      boardVendor = parsed.boardVendor;
      boardName = parsed.boardName;
      productName = parsed.productName;
      biosVersion = parsed.biosVersion;
      biosDate = parsed.biosDate;
      dmiStatus = 'verified';
    } else if (dmiCmd.permissionDenied) {
      dmiStatus = 'requires_root';
      requiresRootNotice = 'SMBIOS board/BIOS tables require root privileges when /sys/class/dmi/id is unavailable.';
      warnings.push(requiresRootNotice);
    } else {
      warnings.push('No DMI/SMBIOS hardware board metadata exposed in this environment.');
    }
  }

  return {
    toolId: 'inspect_system_board',
    mode,
    status: dmiStatus === 'requires_root' ? 'permission_restricted' : 'verified',
    executedAt: new Date().toISOString(),
    durationMs: Date.now() - started,
    commandsAttempted,
    pathsRead,
    requiresRootNotice,
    fallbackUsed: null,
    rawOutputs,
    data: {
      hostname: os.hostname(),
      kernelRelease: os.release(),
      architecture: os.arch(),
      distroName: osReleaseRes.ok ? parseOsRelease(osReleaseRes.content) : null,
      boardVendor,
      boardName,
      productName,
      biosVersion,
      biosDate,
      chassisType: null,
      virtualizationEnvironment: virtRes.ok ? virtRes.stdout.trim() : null,
      dmiStatus,
      sourceCommands: [...commandsAttempted, ...pathsRead],
      warnings,
    },
  };
}

export async function executeHardwareTool(
  toolId: ToolId,
  mode: InspectionMode,
): Promise<ExecutedToolResult> {
  switch (toolId) {
    case 'inspect_cpu':
      return inspectCpu(mode);
    case 'inspect_memory':
      return inspectMemory(mode);
    case 'inspect_storage':
      return inspectStorage(mode);
    case 'inspect_pci_gpu':
      return inspectPciGpu(mode);
    case 'inspect_network':
      return inspectNetwork(mode);
    case 'inspect_power_thermals':
      return inspectPowerThermals(mode);
    case 'inspect_system_board':
      return inspectSystemBoard(mode);
  }
}

export async function collectFullHardwareSnapshot(
  mode: InspectionMode,
): Promise<HardwareSnapshot> {
  const [cpu, memory, storage, pciGpu, network, powerThermals, systemBoard] =
    await Promise.all([
      inspectCpu(mode),
      inspectMemory(mode),
      inspectStorage(mode),
      inspectPciGpu(mode),
      inspectNetwork(mode),
      inspectPowerThermals(mode),
      inspectSystemBoard(mode),
    ]);

  return {
    mode,
    collectedAt: new Date().toISOString(),
    cpu,
    memory,
    storage,
    pciGpu,
    network,
    powerThermals,
    systemBoard,
  };
}
