export const SAMPLE_LAPTOP_RAW = {
  lscpuJson: JSON.stringify(
    {
      lscpu: [
        { field: 'Architecture:', data: 'x86_64' },
        { field: 'CPU op-mode(s):', data: '32-bit, 64-bit' },
        { field: 'Address sizes:', data: '48 bits physical, 48 bits virtual' },
        { field: 'Byte Order:', data: 'Little Endian' },
        { field: 'CPU(s):', data: '16' },
        { field: 'On-line CPU(s) list:', data: '0-15' },
        { field: 'Vendor ID:', data: 'AuthenticAMD' },
        { field: 'Model name:', data: 'AMD Ryzen 7 PRO 7840U w/ Radeon 780M Graphics' },
        { field: 'Thread(s) per core:', data: '2' },
        { field: 'Core(s) per socket:', data: '8' },
        { field: 'Socket(s):', data: '1' },
        { field: 'CPU max MHz:', data: '5132.0000' },
        { field: 'CPU min MHz:', data: '400.0000' },
        { field: 'CPU MHz:', data: '2700.000' },
        { field: 'Virtualization:', data: 'AMD-V' },
        { field: 'L1d cache:', data: '256 KiB (8 instances)' },
        { field: 'L1i cache:', data: '256 KiB (8 instances)' },
        { field: 'L2 cache:', data: '8 MiB (8 instances)' },
        { field: 'L3 cache:', data: '16 MiB (1 instance)' },
        { field: 'Flags:', data: 'fpu vme de pse tsc msr pae mce cx8 apic sep mtrr pge mca cmov pat pse36 clflush mmx fxsr sse sse2 ht syscall nx mmxext fxsr_opt pdpe1gb rdtscp lm constant_tsc rep_good nopl nonstop_tsc cpuid extd_apicid aperfmperf rapl pni pclmulqdq monitor ssse3 fma cx16 sse4_1 sse4_2 x2apic movbe popcnt aes xsave avx f16c rdrand lahf_lm cmp_legacy svm extapic cr8_legacy abm sse4a misalignsse 3dnowprefetch osvw ibs skinit wdt tce topoext perfctr_core perfctr_nb bpext perfctr_llc mwaitx cpb cat_l3 cdp_l3 hw_pstate ssbd mba ibrs ibpb stibp vmmcall fsgsbase bmi1 avx2 smep bmi2 erms invpcid cqm rdt_a avx512f avx512dq rdseed adx smap avx512ifma clflushopt clwb avx512cd sha_ni avx512bw avx512vl xsaveopt xsavec xgetbv1 xsaves' },
      ],
    },
    null,
    2,
  ),
  freeBytes: `               total        used        free      shared  buff/cache   available
Mem:     17179869184  6120325120  5242880000   419430400  5816664064 10401873920
Swap:     8589934592           0  8589934592`,
  dmidecodeMemory: `# dmidecode 3.5
Getting SMBIOS data from sysfs.
SMBIOS 3.5.0 present.

Handle 0x0018, DMI type 16, 23 bytes
Physical Memory Array
\tLocation: System Board Or Motherboard
\tUse: System Memory
\tError Correction Type: None
\tMaximum Capacity: 64 GB
\tError Information Handle: No Error
\tNumber Of Devices: 2

Handle 0x0019, DMI type 17, 92 bytes
Memory Device
\tArray Handle: 0x0018
\tError Information Handle: No Error
\tTotal Width: 64 bits
\tData Width: 64 bits
\tSize: 16 GB
\tForm Factor: SODIMM
\tSet: None
\tLocator: DIMM 0
\tBank Locator: P0 CHANNEL A
\tType: DDR5
\tType Detail: Synchronous Unbuffered (Unregistered)
\tSpeed: 5600 MT/s
\tManufacturer: SK Hynix
\tConfigured Memory Speed: 5600 MT/s

Handle 0x001A, DMI type 17, 92 bytes
Memory Device
\tArray Handle: 0x0018
\tError Information Handle: No Error
\tTotal Width: Unknown
\tData Width: Unknown
\tSize: No Module Installed
\tForm Factor: SODIMM
\tSet: None
\tLocator: DIMM 1
\tBank Locator: P0 CHANNEL B
\tType: Unknown
\tType Detail: None
\tSpeed: Unknown
\tManufacturer: Not Specified
\tConfigured Memory Speed: Unknown`,
  lsblkJson: JSON.stringify(
    {
      blockdevices: [
        {
          name: 'nvme0n1',
          path: '/dev/nvme0n1',
          model: 'SAMSUNG MZVL21T0HCLR-00BL7',
          vendor: null,
          size: 1024209543168,
          tran: 'nvme',
          rota: false,
          type: 'disk',
          mountpoints: [null],
          fstype: null,
          rm: false,
          children: [
            {
              name: 'nvme0n1p1',
              path: '/dev/nvme0n1p1',
              size: 536870912,
              type: 'part',
              mountpoints: ['/boot/efi'],
              fstype: 'vfat',
            },
            {
              name: 'nvme0n1p2',
              path: '/dev/nvme0n1p2',
              size: 1023670575104,
              type: 'part',
              mountpoints: ['/'],
              fstype: 'ext4',
            },
          ],
        },
      ],
    },
    null,
    2,
  ),
  dfBytes: `Filesystem     Type 1B-blocks         Used    Available Use% Mounted on
/dev/nvme0n1p2 ext4 1006423224320 318294835200 636895240192  34% /
/dev/nvme0n1p1 vfat     535805952     18341888    517464064   4% /boot/efi`,
  lspciNnk: `00:00.0 Host bridge [0600]: Advanced Micro Devices, Inc. [AMD] Phoenix Root Complex [1022:14e8]
\tSubsystem: Lenovo Phoenix Root Complex [17aa:50d9]

04:00.0 Non-Volatile memory controller [0108]: Samsung Electronics Co Ltd NVMe SSD Controller PM9A1/PM9A3/980PRO [144d:a80a]
\tSubsystem: Samsung Electronics Co Ltd NVMe SSD Controller PM9A1/PM9A3/980PRO [144d:a801]
\tKernel driver in use: nvme

c1:00.0 VGA compatible controller [0300]: Advanced Micro Devices, Inc. [AMD/ATI] Phoenix1 [1002:15bf] (rev c2)
\tSubsystem: Lenovo Phoenix1 [17aa:50d9]
\tKernel driver in use: amdgpu

c2:00.0 Network controller [0280]: Qualcomm Technologies, Inc QCNFA765 Wireless Network Adapter [17cb:1103] (rev 01)
\tSubsystem: Lenovo QCNFA765 Wireless Network Adapter [17aa:9309]
\tKernel driver in use: ath11k_pci

c3:00.0 Ethernet controller [0200]: Realtek Semiconductor Co., Ltd. RTL8111/8168/8411 PCI Express Gigabit Ethernet Controller [10ec:8168] (rev 0e)
\tSubsystem: Lenovo RTL8111/8168/8411 PCI Express Gigabit Ethernet Controller [17aa:50d9]
\tKernel driver in use: r8169`,
  ipAddrJson: JSON.stringify([
    {
      ifname: 'lo',
      operstate: 'UNKNOWN',
      mtu: 65536,
      link_type: 'loopback',
      addr_info: [{ family: 'inet', local: '127.0.0.1', prefixlen: 8 }],
    },
    {
      ifname: 'wlp194s0',
      operstate: 'UP',
      mtu: 1500,
      link_type: 'ether',
      address: '6c:6a:77:4a:92:1b',
      addr_info: [{ family: 'inet', local: '192.168.1.42', prefixlen: 24 }],
    },
    {
      ifname: 'enp195s0',
      operstate: 'DOWN',
      mtu: 1500,
      link_type: 'ether',
      address: 'c8:5a:cf:11:8e:04',
      addr_info: [],
    },
  ]),
  batteries: [
    {
      name: 'BAT0',
      kv: {
        status: 'Discharging',
        capacity: '78',
        manufacturer: 'Celxpert',
        model_name: '5B11H56363',
        technology: 'Li-poly',
        cycle_count: '44',
        energy_full: '51840000',
        energy_full_design: '52500000',
      },
    },
  ],
  thermalZones: [
    { zone: 'thermal_zone0', type: 'acpitz', tempMilliC: '43000' },
    { zone: 'thermal_zone1', type: 'k10temp', tempMilliC: '47500' },
    { zone: 'thermal_zone2', type: 'nvme', tempMilliC: '38200' },
  ],
  dmidecodeSystem: `# dmidecode 3.5
Handle 0x0001, DMI type 0, 26 bytes
BIOS Information
\tVendor: LENOVO
\tVersion: R23ET75W (1.51 )
\tRelease Date: 03/14/2025

Handle 0x0002, DMI type 1, 27 bytes
System Information
\tManufacturer: LENOVO
\tProduct Name: 21K5CTO1WW
\tFamily: ThinkPad T14 Gen 4

Handle 0x0003, DMI type 2, 15 bytes
Base Board Information
\tManufacturer: LENOVO
\tProduct Name: 21K5CTO1WW`,
  unameAll: 'Linux thinkpad-t14 6.11.0-19-generic #19-Ubuntu SMP PREEMPT_DYNAMIC x86_64 GNU/Linux',
  osRelease: 'PRETTY_NAME="Ubuntu 24.04.2 LTS"',
};
