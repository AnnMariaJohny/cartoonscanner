// Local dev server: the real API rules on an in-memory database, no AWS needed.
//   npm run local          -> http://localhost:3001
// Then in the frontend .env:  VITE_USE_MOCKS=false   VITE_API_URL=http://localhost:3001
// Data resets when you stop the server. Supervisor password: 1234. Any username/password logs in.
import { createServer } from 'node:http';
import { createApp } from './app';
import { seededMemoryStore } from './seedMemory';

const app = createApp(seededMemoryStore(), { demoData: true });
const PORT = Number(process.env.PORT ?? 3001);
const cors = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'Content-Type, Authorization',
  'Access-Control-Allow-Methods': 'GET, POST, OPTIONS',
};

createServer(async (req, res) => {
  const send = (status: number, body: unknown) => {
    res.writeHead(status, { 'Content-Type': 'application/json', ...cors });
    res.end(JSON.stringify(body));
  };
  if (req.method === 'OPTIONS') { res.writeHead(204, cors); return res.end(); }
  const chunks: Buffer[] = [];
  for await (const c of req) chunks.push(c as Buffer);
  const raw = Buffer.concat(chunks).toString('utf8') || undefined;
  const path = (req.url ?? '/').split('?')[0];

  // Local-only stand-in for Cognito sign-in. The deployed API has no /auth/login (Cognito does that).
  if (req.method === 'POST' && path === '/auth/login') {
    try {
      const { username, password } = JSON.parse(raw ?? '{}');
      if (!username || !password) return send(400, { message: 'Enter username and password' });
      return send(200, { token: 'local-dev-token', name: username });
    } catch { return send(400, { message: 'Request body must be valid JSON' }); }
  }

  const r = await app({ method: req.method ?? 'GET', path, body: raw, user: 'local' });
  console.log(`${r.status} ${req.method} ${path}`);
  send(r.status, r.body);
}).listen(PORT, () => console.log(`Carton Scanner API (local, in-memory) on http://localhost:${PORT}`));
