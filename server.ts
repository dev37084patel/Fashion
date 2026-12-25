import 'dotenv/config';
import express, { type Request, type Response, type NextFunction } from 'express';
import rateLimit from 'express-rate-limit';
import path from 'path';
import { fileURLToPath } from 'url';
import { createServer as createViteServer } from 'vite';
import { isDbConfigured } from './src/db/index.ts';
import { catalogRouter } from './src/server/catalog.ts';
import { commerceRouter } from './src/server/commerce.ts';
import { aiRouter } from './src/server/ai.ts';
import { adminRouter } from './src/server/admin.ts';
import { authOtpRouter } from './src/server/auth-otp.ts';
import { mockFallbackRouter } from './src/server/mock-fallback.ts';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const PORT = Number(process.env.PORT ?? 3000);
const isProduction = process.env.NODE_ENV === 'production';

async function startServer() {
  const app = express();
  app.set('trust proxy', 1);

  // Security headers
  app.use((_req, res, next) => {
    res.setHeader('X-Content-Type-Options', 'nosniff');
    res.setHeader('Referrer-Policy', 'strict-origin-when-cross-origin');
    next();
  });

  app.use(express.json({ limit: '10mb' }));

  // Rate limiting on API routes
  const apiLimiter = rateLimit({
    windowMs: 60 * 1000,
    max: 180,
    standardHeaders: true,
    legacyHeaders: false,
  });
  app.use('/api', apiLimiter);

  const aiLimiter = rateLimit({
    windowMs: 60 * 1000,
    max: 20,
    message: { error: 'Too many AI requests. Please wait a moment and try again.' },
  });
  app.use('/api/ai', aiLimiter);

  const otpLimiter = rateLimit({
    windowMs: 60 * 1000,
    max: 10,
    message: { error: 'Too many OTP requests. Please wait a minute and try again.' },
  });
  app.use('/api/auth/otp', otpLimiter);

  // Health endpoint
  app.get('/api/health', (_req, res) => {
    res.json({ ok: true, service: 'kala-fashion', dbConfigured: isDbConfigured });
  });

  // REST API routers (use in-memory catalog fallback when PostgreSQL is not configured)
  if (isDbConfigured) {
    app.use('/api/auth', authOtpRouter);
    app.use('/api', catalogRouter);
    app.use('/api', commerceRouter);
    app.use('/api/ai', aiRouter);
    app.use('/api/admin', adminRouter);
  } else {
    app.use('/api', mockFallbackRouter);
  }

  // Error handler for API routes
  app.use('/api', (err: Error, _req: Request, res: Response, _next: NextFunction) => {
    console.error('API Error:', err);
    res.status(500).json({ error: 'An unexpected server error occurred.' });
  });

  if (!isProduction) {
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

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`KALA full-stack server running on http://0.0.0.0:${PORT}`);
  });
}

startServer().catch((err) => {
  console.error('Failed to start server:', err);
  process.exit(1);
});
