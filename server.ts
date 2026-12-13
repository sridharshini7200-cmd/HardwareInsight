import 'dotenv/config';
import express from 'express';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import type { ChatApiRequest, InspectionMode, ToolId } from './src/types/hardware.ts';
import { runHardwareAssistantTurn } from './server/agent.ts';
import {
  TOOL_ALLOWLIST,
  collectFullHardwareSnapshot,
  executeHardwareTool,
} from './server/hardware/registry.ts';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const VALID_MODES = new Set<InspectionMode>(['live_host', 'sample_laptop_fixture']);
const VALID_TOOLS = new Set<ToolId>(TOOL_ALLOWLIST.map((t) => t.id));

function parseMode(raw: unknown): InspectionMode {
  return typeof raw === 'string' && VALID_MODES.has(raw as InspectionMode)
    ? (raw as InspectionMode)
    : 'live_host';
}

async function startServer() {
  const app = express();
  app.use(express.json({ limit: '1mb' }));

  app.get('/api/health', (_req, res) => {
    res.json({ ok: true, timestamp: new Date().toISOString() });
  });

  app.get('/api/hardware/allowlist', (_req, res) => {
    res.json({ tools: TOOL_ALLOWLIST });
  });

  app.get('/api/hardware/snapshot', async (req, res) => {
    try {
      const mode = parseMode(req.query.mode);
      const snapshot = await collectFullHardwareSnapshot(mode);
      res.json(snapshot);
    } catch (err: unknown) {
      const message = err instanceof Error ? err.message : 'Failed to collect hardware snapshot.';
      res.status(500).json({ error: message });
    }
  });

  app.post('/api/hardware/tool/:toolId', async (req, res) => {
    const toolId = req.params.toolId;
    if (!VALID_TOOLS.has(toolId as ToolId)) {
      res.status(400).json({ error: `Tool "${toolId}" is not in the read-only allowlist.` });
      return;
    }
    try {
      const mode = parseMode(req.body?.mode ?? req.query.mode);
      const result = await executeHardwareTool(toolId as ToolId, mode);
      res.json(result);
    } catch (err: unknown) {
      const message = err instanceof Error ? err.message : 'Tool execution failed.';
      res.status(500).json({ error: message });
    }
  });

  app.post('/api/chat', async (req, res) => {
    try {
      const body = req.body as Partial<ChatApiRequest> | undefined;
      const message = typeof body?.message === 'string' ? body.message.trim() : '';
      if (!message) {
        res.status(400).json({ error: 'A non-empty question is required.' });
        return;
      }
      if (message.length > 4000) {
        res.status(400).json({ error: 'Question exceeds 4000 character limit.' });
        return;
      }

      const mode = parseMode(body?.mode);
      const rawHistory = Array.isArray(body?.history) ? body.history : [];
      const history = rawHistory
        .filter(
          (item): item is { role: 'user' | 'assistant'; content: string } =>
            Boolean(item) &&
            (item.role === 'user' || item.role === 'assistant') &&
            typeof item.content === 'string',
        )
        .slice(-12);

      const result = await runHardwareAssistantTurn({
        message,
        mode,
        history,
      });

      res.json(result);
    } catch (err: unknown) {
      const message = err instanceof Error ? err.message : 'Assistant request failed.';
      const status =
        message.includes('GEMINI_API_KEY')
          ? 500
          : message.includes('429') || message.includes('RESOURCE_EXHAUSTED')
            ? 429
            : 500;
      res.status(status).json({ error: message });
    }
  });

  const isProd = process.env.NODE_ENV === 'production' && fs.existsSync(path.resolve(__dirname, 'dist'));

  if (!isProd) {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distPath = path.resolve(__dirname, 'dist');
    app.use(express.static(distPath));
    app.get('*', (_req, res) => {
      res.sendFile(path.join(distPath, 'index.html'));
    });
  }

  const port = Number(process.env.PORT ?? 3000);
  app.listen(port, '0.0.0.0', () => {
    console.log(`SysLens server listening on http://0.0.0.0:${port}`);
  });
}

startServer().catch((err) => {
  console.error('Failed to start server:', err);
  process.exit(1);
});
