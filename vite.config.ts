import tailwindcss from '@tailwindcss/vite';
import react from '@vitejs/plugin-react';
import { defineConfig, type Plugin } from 'vite';

function pdfImportApiPlugin(): Plugin {
  const attachMiddleware = (middlewares: {
    use: (
      path: string,
      handler: (
        req: import('node:http').IncomingMessage,
        res: import('node:http').ServerResponse,
        next: () => void
      ) => void
    ) => void;
  }) => {
    middlewares.use('/api/import-pdf', async (req, res, next) => {
      if (req.method !== 'POST') {
        next();
        return;
      }

      try {
        const chunks: Buffer[] = [];
        for await (const chunk of req) {
          chunks.push(Buffer.isBuffer(chunk) ? chunk : Buffer.from(chunk));
        }
        const bodyStr = Buffer.concat(chunks).toString('utf8');
        const payload = JSON.parse(bodyStr) as {
          fileName?: string;
          pdfBase64?: string;
          title?: string;
          examId?: string;
          geminiKey?: string;
        };

        if (!payload.pdfBase64) {
          res.statusCode = 400;
          res.setHeader('Content-Type', 'application/json');
          res.end(JSON.stringify({ ok: false, error: 'Thiếu dữ liệu pdfBase64' }));
          return;
        }

        const pdfBytes = Buffer.from(payload.pdfBase64, 'base64');
        const scriptPath = './scripts/pdf-to-tsa.mjs';
        const mod = (await import(/* @vite-ignore */ scriptPath)) as {
          convertPdfBufferToTsaExam: (opts: {
            pdfBytes: Buffer;
            fileName: string;
            examId?: string;
            title?: string;
            geminiKey?: string;
          }) => Promise<unknown>;
        };
        const result = await mod.convertPdfBufferToTsaExam({
          pdfBytes,
          fileName: payload.fileName || 'exam.pdf',
          examId: payload.examId,
          title: payload.title,
          geminiKey: payload.geminiKey,
        });

        res.statusCode = 200;
        res.setHeader('Content-Type', 'application/json');
        res.end(JSON.stringify({ ok: true, result }));
      } catch (err) {
        res.statusCode = 500;
        res.setHeader('Content-Type', 'application/json');
        res.end(
          JSON.stringify({
            ok: false,
            error: err instanceof Error ? err.message : 'Lỗi xử lý PDF trên server',
          })
        );
      }
    });

    middlewares.use('/api/admin/ingest-drive', async (req, res, next) => {
      if (req.method !== 'POST') {
        next();
        return;
      }
      try {
        const chunks: Buffer[] = [];
        for await (const chunk of req) {
          chunks.push(Buffer.isBuffer(chunk) ? chunk : Buffer.from(chunk));
        }
        const bodyStr = Buffer.concat(chunks).toString('utf8');
        const payload = (bodyStr ? JSON.parse(bodyStr) : {}) as {
          driveUrl?: string;
          maxFiles?: number;
        };

        const fs = await import('node:fs');
        const path = await import('node:path');
        const { spawn } = await import('node:child_process');

        const venvPy = path.join(process.cwd(), '.venv', 'Scripts', 'python.exe');
        const pythonExe = fs.existsSync(venvPy) ? venvPy : 'python';
        const args = [path.join(process.cwd(), 'scripts', 'pipeline.py')];
        if (payload.driveUrl && payload.driveUrl.trim()) {
          args.push('--drive-url', payload.driveUrl.trim());
        }
        if (payload.maxFiles && Number.isFinite(payload.maxFiles) && payload.maxFiles > 0) {
          args.push('--max-files', String(payload.maxFiles));
        }

        const result = await new Promise<{ code: number; stdout: string; stderr: string }>(
          (resolve) => {
            const child = spawn(pythonExe, args, {
              cwd: process.cwd(),
              env: { ...process.env, PYTHONIOENCODING: 'utf-8' },
            });
            let stdout = '';
            let stderr = '';
            child.stdout.on('data', (d) => {
              stdout += d.toString();
            });
            child.stderr.on('data', (d) => {
              stderr += d.toString();
            });
            child.on('close', (code) => {
              resolve({ code: code ?? 1, stdout, stderr });
            });
          }
        );

        res.statusCode = result.code === 0 ? 200 : 500;
        res.setHeader('Content-Type', 'application/json');
        res.end(
          JSON.stringify({
            ok: result.code === 0,
            output: result.stdout,
            error: result.code === 0 ? undefined : result.stderr || 'Pipeline failed',
          })
        );
      } catch (err) {
        res.statusCode = 500;
        res.setHeader('Content-Type', 'application/json');
        res.end(
          JSON.stringify({
            ok: false,
            error: err instanceof Error ? err.message : 'Lỗi nạp Google Drive',
          })
        );
      }
    });

    middlewares.use('/api/delete-exam', async (req, res, next) => {
      if (req.method !== 'POST') {
        next();
        return;
      }
      try {
        const chunks: Buffer[] = [];
        for await (const chunk of req) {
          chunks.push(Buffer.isBuffer(chunk) ? chunk : Buffer.from(chunk));
        }
        const { examId } = JSON.parse(Buffer.concat(chunks).toString('utf8')) as {
          examId?: string;
        };
        if (examId) {
          const fs = await import('node:fs');
          const path = await import('node:path');
          const examsDir = path.join(process.cwd(), 'public', 'exams');
          const manifestPath = path.join(examsDir, 'manifest.json');
          if (fs.existsSync(manifestPath)) {
            const manifest = JSON.parse(fs.readFileSync(manifestPath, 'utf8')) as Array<{
              id?: string;
              exam_id?: string;
              file?: string;
            }>;
            const nextManifest = manifest.filter(
              (m) => m.id !== examId && m.exam_id !== examId
            );
            fs.writeFileSync(manifestPath, JSON.stringify(nextManifest, null, 2), 'utf8');
          }
          const jsonFile = path.join(examsDir, `${examId}.json`);
          if (fs.existsSync(jsonFile)) fs.unlinkSync(jsonFile);
        }
        res.statusCode = 200;
        res.setHeader('Content-Type', 'application/json');
        res.end(JSON.stringify({ ok: true }));
      } catch (err) {
        res.statusCode = 500;
        res.setHeader('Content-Type', 'application/json');
        res.end(
          JSON.stringify({
            ok: false,
            error: err instanceof Error ? err.message : 'Lỗi xóa đề local',
          })
        );
      }
    });
  };

  return {
    name: 'pdf-import-api',
    configureServer(server) {
      attachMiddleware(server.middlewares);
    },
    configurePreviewServer(server) {
      attachMiddleware(server.middlewares);
    },
  };
}

// https://vite.dev/config/
export default defineConfig({
  plugins: [react(), tailwindcss(), pdfImportApiPlugin()],
});
