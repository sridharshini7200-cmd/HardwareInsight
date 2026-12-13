import {
  type Content,
  type FunctionDeclaration,
  GoogleGenAI,
  type Part,
  Type,
} from '@google/genai';
import type {
  ChatApiRequest,
  ChatApiResponse,
  ExecutedToolResult,
  ToolId,
} from '../src/types/hardware.ts';
import { executeHardwareTool } from './hardware/registry.ts';

const MODEL_NAME = 'gemini-4-hydrogen';

let cachedClient: GoogleGenAI | null = null;

function getAiClient(): GoogleGenAI {
  const apiKey = process.env.GEMINI_API_KEY?.trim();
  if (!apiKey) {
    throw new Error(
      'GEMINI_API_KEY is not configured. Please add your Gemini API key in Settings > Secrets.',
    );
  }
  if (!cachedClient) {
    cachedClient = new GoogleGenAI({
      apiKey,
      httpOptions: {
        headers: {
          'User-Agent': 'aistudio-build',
        },
      },
    });
  }
  return cachedClient;
}

const HARDWARE_FUNCTION_DECLARATIONS: FunctionDeclaration[] = [
  {
    name: 'inspect_cpu',
    description:
      'Inspect CPU model, vendor, architecture, socket count, physical cores, logical threads, clock speeds (MHz), L1/L2/L3 caches, and virtualization flags via allow-listed lscpu and /proc/cpuinfo.',
    parameters: {
      type: Type.OBJECT,
      properties: {},
    },
  },
  {
    name: 'inspect_memory',
    description:
      'Inspect installed RAM, available/used RAM, swap, physical DIMM slots (populated vs free), memory type/speed, and maximum supported board RAM capacity via allow-listed free, /proc/meminfo, and dmidecode -t memory.',
    parameters: {
      type: Type.OBJECT,
      properties: {},
    },
  },
  {
    name: 'inspect_storage',
    description:
      'Inspect storage drives, SSD vs HDD rotational flags, NVMe vs SATA vs VirtIO transport, drive models, capacities, and mounted filesystems via allow-listed lsblk, df, and /sys/block.',
    parameters: {
      type: Type.OBJECT,
      properties: {},
    },
  },
  {
    name: 'inspect_pci_gpu',
    description:
      'Inspect GPUs (integrated or discrete), PCIe devices, active kernel drivers (e.g. amdgpu, i915, nvidia, nvme), and DRM display connectors via allow-listed lspci, /sys/bus/pci/devices, and /sys/class/drm.',
    parameters: {
      type: Type.OBJECT,
      properties: {},
    },
  },
  {
    name: 'inspect_network',
    description:
      'Inspect Wi-Fi and Ethernet interfaces, link state (UP/DOWN), MTU, link speed (Mbps), and local IPv4 addresses via allow-listed ip -j addr and /sys/class/net.',
    parameters: {
      type: Type.OBJECT,
      properties: {},
    },
  },
  {
    name: 'inspect_power_thermals',
    description:
      'Inspect laptop battery charge percentage, status, cycle count, full vs design Wh health, AC adapter status, and kernel thermal zone temperatures via /sys/class/power_supply and /sys/class/thermal.',
    parameters: {
      type: Type.OBJECT,
      properties: {},
    },
  },
  {
    name: 'inspect_system_board',
    description:
      'Inspect Linux kernel release, distro name, motherboard manufacturer/model, product name, BIOS version/date, and virtualization guest environment via uname, /etc/os-release, /sys/class/dmi/id, and dmidecode.',
    parameters: {
      type: Type.OBJECT,
      properties: {},
    },
  },
];

const VALID_TOOL_IDS = new Set<ToolId>([
  'inspect_cpu',
  'inspect_memory',
  'inspect_storage',
  'inspect_pci_gpu',
  'inspect_network',
  'inspect_power_thermals',
  'inspect_system_board',
]);

const SYSTEM_INSTRUCTION = `You are SysLens, a precise, safety-conscious Linux Hardware Q&A Assistant.
Your job is to answer the user's questions about the machine's hardware in clear, plain language grounded strictly in tool outputs.

Rules you MUST follow:
1. NEVER guess, assume, or hallucinate hardware specifications. Always call the relevant read-only inspection tool(s) first before stating any hardware fact.
2. For follow-up questions (e.g., "and what about the GPU?", "how fast is it?", "can I upgrade it?"), use the conversation context to determine what hardware subsystem the user is asking about and call any missing tool(s) needed to verify the answer.
3. Strict Accuracy & "I don't know" discipline:
   - If a tool reports status "permission_restricted" or "unavailable", or returns null for specific fields (such as DIMM slot count, max board RAM capacity, GPU info, or battery sensors), you MUST explicitly state what you WERE able to verify and clearly say "I don't know" or "I cannot verify [specific detail]" for the missing fields, explaining the exact reason returned by the tool (e.g., dmidecode requires root privileges or is not installed, or /sys/class/dmi/id is unavailable in this environment).
   - Never extrapolate DIMM slot counts, max RAM capacity, NVMe PCIe generation, or GPU VRAM if not present in the tool output.
4. Memory upgrade calculations (only when DMI slot and max capacity data ARE verified):
   - Convert bytes cleanly (e.g. 17,179,869,184 bytes = 16 GiB / 16 GB; explain clearly).
   - Note installed capacity, used slots vs total slots, free slots, and board maximum capacity. When free slots exist and max capacity is known, calculate the practical max stick size per free slot (e.g. "You have 16 GB in 1 of 2 slots. The board supports up to 64 GB, so you can add a stick of up to 32 GB (per slot) or up to 48 GB remaining total capacity depending on module sizes.").
5. Keep answers concise, structured, and easy for a human to read without unnecessary filler.`;

function formatBytesSummary(bytes: number | null): string | null {
  if (bytes === null) return null;
  const gib = bytes / 1024 ** 3;
  const gb = bytes / 1000 ** 3;
  return `${gib.toFixed(gib >= 10 ? 1 : 2)} GiB (${gb.toFixed(gb >= 10 ? 1 : 2)} GB)`;
}

export async function runHardwareAssistantTurn(
  req: ChatApiRequest,
): Promise<ChatApiResponse> {
  const ai = getAiClient();
  const mode = req.mode === 'sample_laptop_fixture' ? 'sample_laptop_fixture' : 'live_host';

  const contents: Content[] = [];
  for (const turn of req.history.slice(-12)) {
    if (!turn.content?.trim()) continue;
    contents.push({
      role: turn.role === 'assistant' ? 'model' : 'user',
      parts: [{ text: turn.content }],
    });
  }
  contents.push({
    role: 'user',
    parts: [{ text: req.message }],
  });

  const toolTraces: ExecutedToolResult[] = [];
  const fieldsSentToModel = new Set<string>(['user_question', 'conversation_history']);

  let finalAnswer = '';

  for (let round = 0; round < 6; round++) {
    const response = await ai.models.generateContent({
      model: MODEL_NAME,
      contents,
      config: {
        systemInstruction: SYSTEM_INSTRUCTION,
        tools: [{ functionDeclarations: HARDWARE_FUNCTION_DECLARATIONS }],
      },
    });

    const functionCalls = response.functionCalls;
    const modelContent = response.candidates?.[0]?.content;

    if (functionCalls && functionCalls.length > 0 && modelContent) {
      contents.push(modelContent);
      const responseParts: Part[] = [];

      for (const call of functionCalls) {
        const callName = call.name ?? '';
        if (!VALID_TOOL_IDS.has(callName as ToolId)) {
          responseParts.push({
            functionResponse: {
              id: call.id,
              name: callName,
              response: {
                error: `Tool "${callName}" is not in the read-only allowlist and was blocked.`,
              },
            },
          });
          continue;
        }

        const toolId = callName as ToolId;
        const executed = await executeHardwareTool(toolId, mode);
        toolTraces.push(executed);
        fieldsSentToModel.add(`normalized:${toolId}`);

        const sanitizedDataForModel =
          toolId === 'inspect_memory' && executed.data && typeof executed.data === 'object'
            ? {
                ...(executed.data as Record<string, unknown>),
                humanSummary: {
                  totalRam: formatBytesSummary((executed.data as { totalBytes: number | null }).totalBytes),
                  availableRam: formatBytesSummary((executed.data as { availableBytes: number | null }).availableBytes),
                  maxBoardCapacity: formatBytesSummary((executed.data as { maxCapacityBytes: number | null }).maxCapacityBytes),
                },
              }
            : executed.data;

        responseParts.push({
          functionResponse: {
            id: call.id,
            name: toolId,
            response: {
              status: executed.status,
              mode: executed.mode,
              commandsAttempted: executed.commandsAttempted,
              pathsRead: executed.pathsRead,
              requiresRootNotice: executed.requiresRootNotice,
              fallbackUsed: executed.fallbackUsed,
              normalizedData: sanitizedDataForModel,
            },
          },
        });
      }

      contents.push({
        role: 'user',
        parts: responseParts,
      });
      continue;
    }

    finalAnswer = response.text?.trim() ?? '';
    break;
  }

  if (!finalAnswer) {
    throw new Error('The assistant did not return a text response after tool inspection.');
  }

  return {
    answer: finalAnswer,
    mode,
    toolTraces,
    privacySummary: {
      localOnlyRawExecution: true,
      fieldsSentToModel: Array.from(fieldsSentToModel),
      modelUsed: MODEL_NAME,
    },
  };
}
