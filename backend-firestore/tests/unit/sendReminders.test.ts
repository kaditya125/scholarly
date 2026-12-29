import { spawn } from 'child_process';
import fs from 'fs';
import http from 'http';
import os from 'os';
import path from 'path';

/** The daily reminder job, run for real against a stand-in for the API. */
const SCRIPT = path.resolve(__dirname, '../../deploy/reminders/send-reminders.sh').replace(/\\/g, '/');
type Answer = { status?: number; body: unknown };

let dir: string;
let calls: { after: string | null; limit: string | null; secret: unknown; method?: string }[];
let answer: (after: string | null, call: number) => Answer;
let server: http.Server;

beforeAll(async () => {
  dir = fs.mkdtempSync(path.join(os.tmpdir(), 'reminders-'));
  server = http.createServer((req, res) => {
    const q = new URL(req.url!, 'http://x').searchParams;
    calls.push({ after: q.get('after'), limit: q.get('limit'), secret: req.headers['x-cron-secret'], method: req.method });
    const { status = 200, body } = answer(q.get('after'), calls.length);
    res.writeHead(status, { 'content-type': 'application/json' }).end(JSON.stringify(body));
  });
  await new Promise<void>((done) => server.listen(0, '127.0.0.1', done));
});
afterAll(async () => {
  await new Promise((done) => server.close(done));
  fs.rmSync(dir, { recursive: true, force: true });
});
beforeEach(() => { calls = []; });

function run(env: Record<string, string> = {}, file = 'OTHER=1\nCRON_SECRET="s3cret$x"\r\n') {
  const envFile = path.join(dir, '.env');
  fs.writeFileSync(envFile, file);
  const child = spawn('bash', [SCRIPT], {
    env: { ...process.env, ENV_FILE: envFile.replace(/\\/g, '/'), RETRIES: '0', API: `http://127.0.0.1:${(server.address() as any).port}/e`, ...env },
  });
  let out = '';
  child.stdout.on('data', (d) => { out += d; });
  child.stderr.on('data', (d) => { out += d; });
  return new Promise<{ code: number | null; out: string }>((done) => child.on('close', (code) => done({ code, out })));
}

it('follows every page, adds up the totals and never prints the secret', async () => {
  answer = (after) => ({ body: after === null ? { evaluated: 50, sent: 3, failed: 1, next: 'uid_A-1' } : { evaluated: 10, sent: 2, failed: 0, next: null } });
  const r = await run();
  expect(r.code).toBe(0);
  expect(r.out).toContain('sent=5 evaluated=60 failed=1 pages=2');
  expect(r.out).not.toContain('s3cret');
  expect(calls).toEqual([
    { after: null, limit: '50', secret: 's3cret$x', method: 'POST' },
    { after: 'uid_A-1', limit: '50', secret: 's3cret$x', method: 'POST' },
  ]);
});

it('stops instead of looping when the next id cannot be sent back', async () => {
  answer = () => ({ body: { evaluated: 1, sent: 0, failed: 0, next: 'odd id&x' } });
  expect((await run()).code).toBe(1);
  expect(calls).toHaveLength(1);
});

it('stops when the server repeats itself', async () => {
  answer = () => ({ body: { evaluated: 1, sent: 0, failed: 0, next: 'same' } });
  expect((await run()).code).toBe(1);
  expect(calls).toHaveLength(2);
});

it('a trial with one student makes one call', async () => {
  answer = () => ({ body: { evaluated: 1, sent: 1, failed: 0, next: 'u1' } });
  expect((await run({ LIMIT: '1', MAX_PAGES: '1' })).code).toBe(0);
  expect(calls).toHaveLength(1);
});

it('fails when the API refuses or is not the API', async () => {
  answer = () => ({ status: 401, body: { error: 'Unauthorized' } });
  expect((await run()).code).toBe(1);
  answer = () => ({ body: 'hello' });
  expect((await run()).code).toBe(1);
});

it('calls nobody without a secret', async () => {
  expect((await run({}, 'CRON_SECRET=\n')).code).toBe(1);
  expect(calls).toHaveLength(0);
});
