import { spawn, ChildProcessWithoutNullStreams } from 'child_process';
import fs from 'fs';
import path from 'path';
import type { BrowserContext } from '../src/shared/types';

interface PendingRequest {
  resolve: (line: string) => void;
  reject: (err: Error) => void;
  timer: NodeJS.Timeout;
}

const EMPTY_CTX: BrowserContext = { ok: false, app: '', title: '', url: '' };

function resolveHelperPath(): string {
  const candidates = [
    path.join(process.resourcesPath || '', 'native', 'win-context-helper.exe'),
    path.join(__dirname, '..', 'native', 'win-context-helper.exe'),
    path.join(process.cwd(), 'native', 'win-context-helper.exe'),
  ];
  for (const p of candidates) {
    if (p && fs.existsSync(p)) return p;
  }
  return '';
}

function buildEncodedHostScript(helperExePath: string): string {
  const escaped = helperExePath.replace(/'/g, "''");
  const script = [
    "$ProgressPreference = 'SilentlyContinue'",
    '[Console]::InputEncoding = New-Object System.Text.UTF8Encoding($false)',
    '[Console]::OutputEncoding = New-Object System.Text.UTF8Encoding($false)',
    'Add-Type -AssemblyName UIAutomationClient, UIAutomationTypes',
    `$bytes = [System.IO.File]::ReadAllBytes('${escaped}')`,
    '$asm = [System.Reflection.Assembly]::Load($bytes)',
    '$t = $asm.GetType("MaterialBoardHelper.Program")',
    '$m = $t.GetMethod("Main", [System.Reflection.BindingFlags]"Static,NonPublic,Public")',
    '$m.Invoke($null, @(,[string[]]@()))',
  ].join('\n');
  return Buffer.from(script, 'utf16le').toString('base64');
}

export class WinContextClient {
  private proc: ChildProcessWithoutNullStreams | null = null;
  private buffer = '';
  private queue: PendingRequest[] = [];
  private disposed = false;

  private ensureStarted(): boolean {
    if (this.disposed) return false;
    if (this.proc && !this.proc.killed && this.proc.exitCode === null) return true;

    const exe = resolveHelperPath();
    if (!exe) {
      return false;
    }

    try {
      const encoded = buildEncodedHostScript(exe);
      const child = spawn(
        'powershell.exe',
        ['-NoProfile', '-NonInteractive', '-Sta', '-WindowStyle', 'Hidden', '-EncodedCommand', encoded],
        {
          stdio: ['pipe', 'pipe', 'pipe'],
          windowsHide: true,
        }
      );

      child.stdout.setEncoding('utf8');
      child.stdout.on('data', (chunk: string) => {
        this.buffer += chunk;
        let idx = this.buffer.indexOf('\n');
        while (idx !== -1) {
          const line = this.buffer.slice(0, idx).replace(/^\uFEFF/, '').trim();
          this.buffer = this.buffer.slice(idx + 1);
          if (line.startsWith('{')) {
            const req = this.queue.shift();
            if (req) {
              clearTimeout(req.timer);
              req.resolve(line);
            }
          }
          idx = this.buffer.indexOf('\n');
        }
      });

      child.on('exit', () => {
        this.proc = null;
        this.flushQueueWithError(new Error('helper exited'));
      });

      child.on('error', (err) => {
        this.proc = null;
        this.flushQueueWithError(err);
      });

      child.stderr.on('data', () => {
        // Swallow CLIXML progress noise from PowerShell stderr
      });

      this.proc = child;
      return true;
    } catch {
      this.proc = null;
      return false;
    }
  }

  private flushQueueWithError(err: Error): void {
    while (this.queue.length > 0) {
      const req = this.queue.shift();
      if (req) {
        clearTimeout(req.timer);
        req.reject(err);
      }
    }
  }

  private sendCommand(cmd: string, timeoutMs = 1500): Promise<string> {
    if (!this.ensureStarted() || !this.proc) {
      return Promise.resolve('{"ok":false,"error":"helper_unavailable"}');
    }

    return new Promise((resolve, reject) => {
      const timer = setTimeout(() => {
        const idx = this.queue.indexOf(req);
        if (idx !== -1) this.queue.splice(idx, 1);
        resolve('{"ok":false,"error":"timeout"}');
      }, timeoutMs);

      const req: PendingRequest = { resolve, reject, timer };
      this.queue.push(req);

      try {
        this.proc!.stdin.write(cmd + '\n', 'utf8');
      } catch (err) {
        clearTimeout(timer);
        const idx = this.queue.indexOf(req);
        if (idx !== -1) this.queue.splice(idx, 1);
        reject(err instanceof Error ? err : new Error(String(err)));
      }
    });
  }

  warmup(): void {
    void this.sendCommand('PING', 5000).catch(() => {});
  }

  async getActiveBrowser(ownPid: number = process.pid): Promise<BrowserContext> {
    try {
      const raw = await this.sendCommand(`GET_ACTIVE_BROWSER|${ownPid}`, 1800);
      const parsed = JSON.parse(raw) as Partial<BrowserContext>;
      return {
        ok: Boolean(parsed.ok),
        app: parsed.app || '',
        title: parsed.title || '',
        url: parsed.url || '',
        error: parsed.error,
      };
    } catch {
      return { ...EMPTY_CTX };
    }
  }

  async sendCtrlC(): Promise<boolean> {
    try {
      const raw = await this.sendCommand('SEND_CTRL_C', 1500);
      const parsed = JSON.parse(raw) as { ok?: boolean };
      return Boolean(parsed.ok);
    } catch {
      return false;
    }
  }

  async makeBorderless(nativeHandle: Buffer): Promise<boolean> {
    try {
      const hwndStr =
        nativeHandle.length >= 8
          ? nativeHandle.readBigUInt64LE(0).toString()
          : nativeHandle.readUInt32LE(0).toString();
      const raw = await this.sendCommand(`MAKE_BORDERLESS|${hwndStr}`, 1500);
      const parsed = JSON.parse(raw) as { ok?: boolean };
      return Boolean(parsed.ok);
    } catch {
      return false;
    }
  }

  async startNativeDrag(nativeHandle: Buffer): Promise<{ ok: boolean; moved: boolean }> {
    try {
      const hwndStr =
        nativeHandle.length >= 8
          ? nativeHandle.readBigUInt64LE(0).toString()
          : nativeHandle.readUInt32LE(0).toString();
      const raw = await this.sendCommand(`START_NATIVE_DRAG|${hwndStr}`, 60000);
      const parsed = JSON.parse(raw) as { ok?: boolean; moved?: boolean };
      return { ok: Boolean(parsed.ok), moved: Boolean(parsed.moved) };
    } catch {
      return { ok: false, moved: false };
    }
  }

  dispose(): void {
    this.disposed = true;
    this.flushQueueWithError(new Error('disposed'));
    if (this.proc) {
      try {
        this.proc.stdin.write('EXIT\n', 'utf8');
      } catch {
        // ignore
      }
      try {
        this.proc.kill();
      } catch {
        // ignore
      }
      this.proc = null;
    }
  }
}
