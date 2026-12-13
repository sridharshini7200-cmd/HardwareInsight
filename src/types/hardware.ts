export type InspectionMode = 'live_host' | 'sample_laptop_fixture';

export type ToolExecutionStatus =
  | 'verified'
  | 'fallback_used'
  | 'permission_restricted'
  | 'unavailable';

export type ToolId =
  | 'inspect_cpu'
  | 'inspect_memory'
  | 'inspect_storage'
  | 'inspect_pci_gpu'
  | 'inspect_network'
  | 'inspect_power_thermals'
  | 'inspect_system_board';

export interface ToolAllowlistSpec {
  id: ToolId;
  title: string;
  description: string;
  readOnly: true;
  requiresRootForFullDetail: boolean;
  allowedCommands: string[];
  allowedSysProcPaths: string[];
  fallbackStrategy: string;
}

export interface CpuInfo {
  architecture: string | null;
  vendorId: string | null;
  modelName: string | null;
  sockets: number | null;
  coresPerSocket: number | null;
  physicalCores: number | null;
  logicalThreads: number | null;
  baseClockMhz: number | null;
  maxClockMhz: number | null;
  minClockMhz: number | null;
  virtualization: string | null;
  l1dCache: string | null;
  l1iCache: string | null;
  l2Cache: string | null;
  l3Cache: string | null;
  flagsHighlight: string[];
  sourceCommands: string[];
  warnings: string[];
}

export interface MemoryDimmSlot {
  locator: string;
  populated: boolean;
  sizeGb: number | null;
  type: string | null;
  speedMtPerSec: number | null;
  manufacturer: string | null;
  formFactor: string | null;
}

export interface MemoryInfo {
  totalBytes: number | null;
  availableBytes: number | null;
  usedBytes: number | null;
  freeBytes: number | null;
  cachedBytes: number | null;
  swapTotalBytes: number | null;
  swapUsedBytes: number | null;
  slotsTotal: number | null;
  slotsUsed: number | null;
  slotsFree: number | null;
  maxCapacityBytes: number | null;
  maxPerSlotEstimateBytes: number | null;
  dimms: MemoryDimmSlot[];
  dmiStatus: 'verified' | 'requires_root' | 'unavailable';
  sourceCommands: string[];
  warnings: string[];
}

export interface StorageDevice {
  name: string;
  path: string;
  model: string | null;
  vendor: string | null;
  serialRedacted: string | null;
  sizeBytes: number | null;
  transport: 'nvme' | 'sata' | 'usb' | 'virtio' | 'mmc' | 'loop' | 'unknown';
  isNvme: boolean;
  rotational: boolean | null;
  mediaKind: 'nvme_ssd' | 'sata_ssd' | 'hdd' | 'virtual_disk' | 'unknown';
  mountpoints: string[];
  filesystem: string | null;
  removable: boolean | null;
}

export interface StorageInfo {
  devices: StorageDevice[];
  filesystems: Array<{
    source: string;
    target: string;
    fsType: string;
    sizeBytes: number | null;
    usedBytes: number | null;
    availBytes: number | null;
  }>;
  sourceCommands: string[];
  warnings: string[];
}

export interface PciDeviceInfo {
  slot: string;
  deviceClass: string;
  vendor: string;
  device: string;
  subsystem: string | null;
  kernelDriver: string | null;
  isGpu: boolean;
}

export interface PciGpuInfo {
  gpus: PciDeviceInfo[];
  pciDevices: PciDeviceInfo[];
  drmConnectors: Array<{
    name: string;
    status: string | null;
  }>;
  sourceCommands: string[];
  warnings: string[];
}

export interface NetworkInterfaceInfo {
  name: string;
  operstate: string | null;
  mtu: number | null;
  macRedacted: string | null;
  kind: 'wifi' | 'ethernet' | 'loopback' | 'virtual' | 'unknown';
  speedMbps: number | null;
  driver: string | null;
  ipv4: string[];
}

export interface NetworkInfo {
  interfaces: NetworkInterfaceInfo[];
  sourceCommands: string[];
  warnings: string[];
}

export interface BatteryInfo {
  name: string;
  status: string | null;
  capacityPercent: number | null;
  manufacturer: string | null;
  modelName: string | null;
  technology: string | null;
  cycleCount: number | null;
  energyFullWh: number | null;
  energyDesignWh: number | null;
  healthPercent: number | null;
}

export interface ThermalZoneInfo {
  zone: string;
  type: string;
  tempCelsius: number;
}

export interface PowerThermalInfo {
  batteries: BatteryInfo[];
  acOnline: boolean | null;
  thermalZones: ThermalZoneInfo[];
  sourceCommands: string[];
  warnings: string[];
}

export interface SystemBoardInfo {
  hostname: string | null;
  kernelRelease: string | null;
  architecture: string | null;
  distroName: string | null;
  boardVendor: string | null;
  boardName: string | null;
  productName: string | null;
  biosVersion: string | null;
  biosDate: string | null;
  chassisType: string | null;
  virtualizationEnvironment: string | null;
  dmiStatus: 'verified' | 'requires_root' | 'unavailable';
  sourceCommands: string[];
  warnings: string[];
}

export interface ExecutedToolResult<T = unknown> {
  toolId: ToolId;
  mode: InspectionMode;
  status: ToolExecutionStatus;
  executedAt: string;
  durationMs: number;
  commandsAttempted: string[];
  pathsRead: string[];
  requiresRootNotice: string | null;
  fallbackUsed: string | null;
  data: T;
  rawOutputs: Array<{
    source: string;
    exitCode: number | null;
    permissionDenied?: boolean;
    missingTool?: boolean;
    content: string;
  }>;
}

export interface HardwareSnapshot {
  mode: InspectionMode;
  collectedAt: string;
  cpu: ExecutedToolResult<CpuInfo>;
  memory: ExecutedToolResult<MemoryInfo>;
  storage: ExecutedToolResult<StorageInfo>;
  pciGpu: ExecutedToolResult<PciGpuInfo>;
  network: ExecutedToolResult<NetworkInfo>;
  powerThermals: ExecutedToolResult<PowerThermalInfo>;
  systemBoard: ExecutedToolResult<SystemBoardInfo>;
}

export interface ChatTurnMessage {
  id: string;
  role: 'user' | 'assistant';
  content: string;
  timestamp: string;
  mode: InspectionMode;
  toolTraces?: ExecutedToolResult[];
  error?: string;
}

export interface ChatApiRequest {
  message: string;
  mode: InspectionMode;
  history: Array<{
    role: 'user' | 'assistant';
    content: string;
  }>;
}

export interface ChatApiResponse {
  answer: string;
  mode: InspectionMode;
  toolTraces: ExecutedToolResult[];
  privacySummary: {
    localOnlyRawExecution: true;
    fieldsSentToModel: string[];
    modelUsed: string;
  };
}
