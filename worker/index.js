// AutoCerto — Cloudflare Worker: autenticação, painel admin e proteção de assets (D1)

const SESSION_COOKIE = 'ac_session';
const SESSION_TTL_MS = 30 * 24 * 60 * 60 * 1000; // 30 dias
const SESSION_TTL_SEC = Math.floor(SESSION_TTL_MS / 1000);
const LAST_SEEN_THROTTLE_MS = 5 * 60 * 1000; // atualiza last_seen_at no máximo a cada 5 min
const PBKDF2_ITERATIONS = 100000; // limite máximo suportado pelo Web Crypto em Workers Free
const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;
const MAX_JSON_BODY = 16 * 1024;

// Hash dummy válido (100k iterações) usado para equalizar o tempo quando o e-mail não existe
const DUMMY_HASH =
  'pbkdf2$100000$000102030405060708090a0b0c0d0e0f$aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa';

const PUBLIC_EXACT_PATHS = new Set([
  '/manifest.webmanifest',
  '/sw.js',
  '/icon.png',
  '/mark.png',
  '/favicon.ico',
  '/auth.html',
]);

const SCHEMA_STATEMENTS = [
  `CREATE TABLE IF NOT EXISTS users (
    id TEXT PRIMARY KEY,
    name TEXT NOT NULL,
    email TEXT NOT NULL UNIQUE,
    password_hash TEXT NOT NULL,
    role TEXT NOT NULL DEFAULT 'user' CHECK (role IN ('admin', 'user')),
    status TEXT NOT NULL DEFAULT 'pending' CHECK (status IN ('pending', 'approved', 'blocked', 'rejected')),
    note TEXT NOT NULL DEFAULT '',
    created_at INTEGER NOT NULL,
    updated_at INTEGER NOT NULL,
    approved_at INTEGER,
    approved_by TEXT,
    last_login_at INTEGER,
    last_seen_at INTEGER
  )`,
  `CREATE INDEX IF NOT EXISTS idx_users_status ON users(status)`,
  `CREATE INDEX IF NOT EXISTS idx_users_email ON users(email)`,
  `CREATE TABLE IF NOT EXISTS sessions (
    token_hash TEXT PRIMARY KEY,
    user_id TEXT NOT NULL,
    created_at INTEGER NOT NULL,
    expires_at INTEGER NOT NULL,
    last_seen_at INTEGER NOT NULL,
    user_agent TEXT NOT NULL DEFAULT '',
    FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
  )`,
  `CREATE INDEX IF NOT EXISTS idx_sessions_user ON sessions(user_id)`,
  `CREATE INDEX IF NOT EXISTS idx_sessions_exp ON sessions(expires_at)`,
  `CREATE TABLE IF NOT EXISTS rate_limits (
    key TEXT PRIMARY KEY,
    count INTEGER NOT NULL,
    reset_at INTEGER NOT NULL
  )`,
  `CREATE TABLE IF NOT EXISTS audit_log (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    actor_id TEXT,
    target_user_id TEXT,
    action TEXT NOT NULL,
    detail TEXT NOT NULL DEFAULT '',
    created_at INTEGER NOT NULL
  )`,
  `CREATE INDEX IF NOT EXISTS idx_audit_created ON audit_log(created_at DESC)`,
];

const schemaReadyByDb = new WeakMap();
const bootstrapByDb = new WeakMap();

function ensureSchema(db) {
  let p = schemaReadyByDb.get(db);
  if (!p) {
    p = db
      .batch(SCHEMA_STATEMENTS.map((sql) => db.prepare(sql)))
      .catch((err) => {
        schemaReadyByDb.delete(db);
        throw err;
      });
    schemaReadyByDb.set(db, p);
  }
  return p;
}

async function ensureBootstrapAdmin(env) {
  const email = normalizeEmail(env.ADMIN_EMAIL);
  const password = typeof env.ADMIN_PASSWORD === 'string' ? env.ADMIN_PASSWORD : '';
  if (!email || !EMAIL_RE.test(email) || password.length < 6) return;

  let p = bootstrapByDb.get(env.DB);
  if (!p) {
    p = (async () => {
      const existing = await env.DB.prepare(
        'SELECT id, role, status FROM users WHERE email = ?'
      )
        .bind(email)
        .first();
      const now = Date.now();
      if (!existing) {
        const id = crypto.randomUUID();
        const name = normalizeName(env.ADMIN_NAME || 'Administrador') || 'Administrador';
        const passwordHash = await hashPassword(password, env.PASSWORD_PEPPER);
        await env.DB.prepare(
          `INSERT INTO users (id, name, email, password_hash, role, status, note, created_at, updated_at, approved_at)
           VALUES (?, ?, ?, ?, 'admin', 'approved', 'Administrador principal (configurado no ambiente)', ?, ?, ?)`
        )
          .bind(id, name, email, passwordHash, now, now, now)
          .run();
        await logAudit(env.DB, id, id, 'bootstrap_admin', `Admin inicial criado (${email})`);
      } else if (existing.role !== 'admin' || existing.status !== 'approved') {
        await env.DB.prepare(
          `UPDATE users SET role = 'admin', status = 'approved', updated_at = ?, approved_at = COALESCE(approved_at, ?) WHERE id = ?`
        )
          .bind(now, now, existing.id)
          .run();
      }
    })().catch((err) => {
      bootstrapByDb.delete(env.DB);
      throw err;
    });
    bootstrapByDb.set(env.DB, p);
  }
  return p;
}

// --- Utilitários criptográficos (Web Crypto nativo) ---

const enc = new TextEncoder();

function toHex(bytes) {
  let out = '';
  for (let i = 0; i < bytes.length; i++) {
    out += bytes[i].toString(16).padStart(2, '0');
  }
  return out;
}

function fromHex(hex) {
  if (typeof hex !== 'string' || hex.length % 2 !== 0 || !/^[0-9a-f]+$/i.test(hex)) {
    return null;
  }
  const out = new Uint8Array(hex.length / 2);
  for (let i = 0; i < out.length; i++) {
    out[i] = parseInt(hex.slice(i * 2, i * 2 + 2), 16);
  }
  return out;
}

function toBase64Url(bytes) {
  let bin = '';
  for (let i = 0; i < bytes.length; i++) bin += String.fromCharCode(bytes[i]);
  return btoa(bin).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/g, '');
}

function constantTimeEqual(a, b) {
  if (!a || !b || a.length !== b.length) return false;
  let diff = 0;
  for (let i = 0; i < a.length; i++) {
    diff |= a[i] ^ b[i];
  }
  return diff === 0;
}

function constantTimeEqualStr(a, b) {
  return constantTimeEqual(enc.encode(String(a || '')), enc.encode(String(b || '')));
}

async function sha256Hex(str) {
  const buf = await crypto.subtle.digest('SHA-256', enc.encode(str));
  return toHex(new Uint8Array(buf));
}

async function derivePbkdf2(password, salt, iterations) {
  const key = await crypto.subtle.importKey(
    'raw',
    enc.encode(password),
    { name: 'PBKDF2' },
    false,
    ['deriveBits']
  );
  const bits = await crypto.subtle.deriveBits(
    { name: 'PBKDF2', hash: 'SHA-256', salt, iterations },
    key,
    256
  );
  return new Uint8Array(bits);
}

export async function hashPassword(password, pepper = '') {
  const salt = crypto.getRandomValues(new Uint8Array(16));
  const usePepper = typeof pepper === 'string' && pepper.length > 0;
  const material = usePepper ? `${password}\0${pepper}` : password;
  const derived = await derivePbkdf2(material, salt, PBKDF2_ITERATIONS);
  const scheme = usePepper ? 'pbkdf2p' : 'pbkdf2';
  return `${scheme}$${PBKDF2_ITERATIONS}$${toHex(salt)}$${toHex(derived)}`;
}

export async function verifyPassword(password, stored, pepper = '') {
  if (typeof stored !== 'string') return false;
  const parts = stored.split('$');
  if (parts.length !== 4) return false;
  const [scheme, iterStr, saltHex, hashHex] = parts;
  if (scheme !== 'pbkdf2' && scheme !== 'pbkdf2p') return false;
  const iterations = Number(iterStr);
  if (!Number.isInteger(iterations) || iterations < 10000 || iterations > PBKDF2_ITERATIONS) {
    return false;
  }
  const salt = fromHex(saltHex);
  const expected = fromHex(hashHex);
  if (!salt || !expected || expected.length !== 32) return false;
  const material = scheme === 'pbkdf2p' ? `${password}\0${pepper || ''}` : password;
  const derived = await derivePbkdf2(material, salt, iterations);
  return constantTimeEqual(derived, expected);
}

function generateSessionToken() {
  const bytes = crypto.getRandomValues(new Uint8Array(32));
  return toBase64Url(bytes);
}

// --- Helpers HTTP, cookies e validação ---

function normalizeEmail(raw) {
  return String(raw || '').trim().toLowerCase();
}

function normalizeName(raw) {
  return String(raw || '').trim().replace(/\s+/g, ' ');
}

function parseCookies(header) {
  const out = {};
  if (!header) return out;
  for (const part of header.split(';')) {
    const idx = part.indexOf('=');
    if (idx <= 0) continue;
    const k = part.slice(0, idx).trim();
    const v = part.slice(idx + 1).trim();
    if (k) out[k] = v;
  }
  return out;
}

function buildSessionCookie(token, isHttps, maxAgeSec = SESSION_TTL_SEC) {
  let cookie = `${SESSION_COOKIE}=${token}; HttpOnly; Path=/; SameSite=Lax; Max-Age=${maxAgeSec}`;
  if (isHttps) cookie += '; Secure';
  return cookie;
}

function clearSessionCookie(isHttps) {
  return buildSessionCookie('', isHttps, 0);
}

function json(data, status = 200, extraHeaders = {}) {
  const headers = new Headers({
    'Content-Type': 'application/json; charset=utf-8',
    'Cache-Control': 'private, no-store',
    'X-Content-Type-Options': 'nosniff',
    ...extraHeaders,
  });
  return new Response(JSON.stringify(data), { status, headers });
}

async function readJsonBody(request) {
  const ct = request.headers.get('content-type') || '';
  if (!ct.toLowerCase().includes('application/json')) {
    return { error: 'Content-Type deve ser application/json.', status: 415 };
  }
  const text = await request.text();
  if (text.length > MAX_JSON_BODY) {
    return { error: 'Requisição muito grande.', status: 413 };
  }
  try {
    const data = JSON.parse(text || '{}');
    if (!data || typeof data !== 'object' || Array.isArray(data)) {
      return { error: 'Corpo JSON inválido.', status: 400 };
    }
    return { data };
  } catch {
    return { error: 'Corpo JSON malformado.', status: 400 };
  }
}

function checkSameOrigin(request, url) {
  const origin = request.headers.get('origin');
  if (origin && origin !== url.origin) {
    return false;
  }
  const secFetchSite = request.headers.get('sec-fetch-site');
  if (secFetchSite && secFetchSite !== 'same-origin' && secFetchSite !== 'none') {
    return false;
  }
  return true;
}

function getClientIp(request) {
  return (
    request.headers.get('cf-connecting-ip') ||
    (request.headers.get('x-forwarded-for') || '').split(',')[0].trim() ||
    'local'
  );
}

function publicUser(row) {
  if (!row) return null;
  return {
    id: row.id,
    name: row.name,
    email: row.email,
    role: row.role,
    status: row.status,
    note: row.note || '',
    createdAt: row.created_at,
    updatedAt: row.updated_at,
    approvedAt: row.approved_at || null,
    lastLoginAt: row.last_login_at || null,
    lastSeenAt: row.last_seen_at || null,
    activeSessions: typeof row.active_sessions === 'number' ? row.active_sessions : undefined,
  };
}

function statusMessage(status) {
  if (status === 'pending') {
    return {
      code: 'PENDING',
      error: 'Seu cadastro ainda aguarda aprovação do administrador.',
    };
  }
  if (status === 'rejected') {
    return {
      code: 'REJECTED',
      error: 'Sua solicitação de acesso foi recusada pelo administrador.',
    };
  }
  if (status === 'blocked') {
    return {
      code: 'BLOCKED',
      error: 'Seu acesso está bloqueado pelo administrador.',
    };
  }
  return { code: 'UNAUTHORIZED', error: 'Acesso não autorizado.' };
}

// --- Banco: sessões, rate limit e auditoria ---

async function logAudit(db, actorId, targetUserId, action, detail = '') {
  try {
    await db
      .prepare(
        `INSERT INTO audit_log (actor_id, target_user_id, action, detail, created_at)
         VALUES (?, ?, ?, ?, ?)`
      )
      .bind(actorId || null, targetUserId || null, action, String(detail || '').slice(0, 300), Date.now())
      .run();
  } catch {
    // Log de auditoria nunca deve derrubar uma ação principal
  }
}

async function checkRateLimit(db, key, maxAttempts, windowMs) {
  const now = Date.now();
  const row = await db
    .prepare('SELECT count, reset_at FROM rate_limits WHERE key = ?')
    .bind(key)
    .first();

  if (!row || row.reset_at <= now) {
    await db
      .prepare(
        `INSERT INTO rate_limits (key, count, reset_at) VALUES (?, 1, ?)
         ON CONFLICT(key) DO UPDATE SET count = 1, reset_at = excluded.reset_at`
      )
      .bind(key, now + windowMs)
      .run();
    return { allowed: true };
  }

  if (row.count >= maxAttempts) {
    return {
      allowed: false,
      retryAfterSec: Math.max(1, Math.ceil((row.reset_at - now) / 1000)),
    };
  }

  await db
    .prepare('UPDATE rate_limits SET count = count + 1 WHERE key = ?')
    .bind(key)
    .run();
  return { allowed: true };
}

async function clearRateLimit(db, key) {
  await db.prepare('DELETE FROM rate_limits WHERE key = ?').bind(key).run();
}

async function createSession(db, userId, request) {
  const token = generateSessionToken();
  const tokenHash = await sha256Hex(token);
  const now = Date.now();
  const expiresAt = now + SESSION_TTL_MS;
  const ua = (request.headers.get('user-agent') || '').slice(0, 180);

  await db.batch([
    db.prepare('DELETE FROM sessions WHERE expires_at <= ?').bind(now),
    db
      .prepare(
        `INSERT INTO sessions (token_hash, user_id, created_at, expires_at, last_seen_at, user_agent)
         VALUES (?, ?, ?, ?, ?, ?)`
      )
      .bind(tokenHash, userId, now, expiresAt, now, ua),
    db
      .prepare('UPDATE users SET last_login_at = ?, last_seen_at = ? WHERE id = ?')
      .bind(now, now, userId),
  ]);

  return { token, tokenHash, expiresAt };
}

async function resolveSession(request, env, touchLastSeen = false) {
  const cookies = parseCookies(request.headers.get('cookie'));
  const rawToken = cookies[SESSION_COOKIE];
  if (!rawToken) return { status: 'none', hadCookie: false };

  const tokenHash = await sha256Hex(rawToken);
  const now = Date.now();
  const row = await env.DB.prepare(
    `SELECT s.token_hash, s.expires_at, s.last_seen_at AS session_last_seen,
            u.id, u.name, u.email, u.role, u.status, u.note,
            u.created_at, u.updated_at, u.approved_at, u.last_login_at, u.last_seen_at
     FROM sessions s
     JOIN users u ON u.id = s.user_id
     WHERE s.token_hash = ?`
  )
    .bind(tokenHash)
    .first();

  if (!row || row.expires_at <= now) {
    if (row) {
      await env.DB.prepare('DELETE FROM sessions WHERE token_hash = ?').bind(tokenHash).run();
    }
    return { status: 'invalid', hadCookie: true };
  }

  if (row.status !== 'approved') {
    await env.DB.prepare('DELETE FROM sessions WHERE user_id = ?').bind(row.id).run();
    return { status: 'revoked', userStatus: row.status, hadCookie: true };
  }

  if (touchLastSeen && now - (row.session_last_seen || 0) > LAST_SEEN_THROTTLE_MS) {
    await env.DB.batch([
      env.DB.prepare('UPDATE sessions SET last_seen_at = ? WHERE token_hash = ?').bind(now, tokenHash),
      env.DB.prepare('UPDATE users SET last_seen_at = ? WHERE id = ?').bind(now, row.id),
    ]);
    row.last_seen_at = now;
  }

  return { status: 'ok', hadCookie: true, tokenHash, user: row };
}

async function getAdminCount(db) {
  const r = await db.prepare("SELECT COUNT(*) AS c FROM users WHERE role = 'admin'").first();
  return Number(r?.c || 0);
}

async function getPendingCount(db) {
  const r = await db.prepare("SELECT COUNT(*) AS c FROM users WHERE status = 'pending'").first();
  return Number(r?.c || 0);
}

// --- Rotas da API ---

async function handleApi(request, env, url, pathname) {
  const method = request.method.toUpperCase();
  const isHttps = url.protocol === 'https:';

  if (!env.DB) {
    return json(
      {
        configured: false,
        code: 'DB_NOT_CONFIGURED',
        error: 'Banco de dados D1 (DB) não vinculado ao Worker. Configure o binding DB na Cloudflare.',
      },
      503
    );
  }

  await ensureSchema(env.DB);
  await ensureBootstrapAdmin(env);

  if (['POST', 'PATCH', 'PUT', 'DELETE'].includes(method)) {
    if (!checkSameOrigin(request, url)) {
      return json({ error: 'Origem da requisição não permitida.' }, 403);
    }
  }

  // 1) Status público do app fechado (setup inicial / sessão atual)
  if (pathname === '/api/auth/status' && method === 'GET') {
    const adminCount = await getAdminCount(env.DB);
    const ses = await resolveSession(request, env, false);
    const setupKeyRequired = typeof env.SETUP_KEY === 'string' && env.SETUP_KEY.length > 0;
    const headers = ses.hadCookie && ses.status !== 'ok' ? { 'Set-Cookie': clearSessionCookie(isHttps) } : {};

    return json(
      {
        configured: true,
        needsSetup: adminCount === 0,
        setupKeyRequired,
        authenticated: ses.status === 'ok',
        user: ses.status === 'ok' ? publicUser(ses.user) : null,
      },
      200,
      headers
    );
  }

  // 2) Configuração inicial do primeiro administrador (executa uma única vez)
  if (pathname === '/api/auth/setup' && method === 'POST') {
    const parsed = await readJsonBody(request);
    if (parsed.error) return json({ error: parsed.error }, parsed.status);

    const adminCount = await getAdminCount(env.DB);
    if (adminCount > 0) {
      return json({ code: 'ALREADY_CONFIGURED', error: 'O administrador já foi configurado.' }, 403);
    }

    const ip = getClientIp(request);
    const rl = await checkRateLimit(env.DB, `setup:${ip}`, 10, 15 * 60 * 1000);
    if (!rl.allowed) {
      return json(
        { error: 'Muitas tentativas. Aguarde alguns minutos e tente novamente.' },
        429,
        { 'Retry-After': String(rl.retryAfterSec) }
      );
    }

    if (typeof env.SETUP_KEY === 'string' && env.SETUP_KEY.length > 0) {
      const providedKey = String(parsed.data.setupKey || '');
      if (!constantTimeEqualStr(providedKey, env.SETUP_KEY)) {
        return json({ error: 'Chave de configuração inválida.' }, 403);
      }
    }

    const name = normalizeName(parsed.data.name);
    const email = normalizeEmail(parsed.data.email);
    const password = String(parsed.data.password || '');

    if (name.length < 2 || name.length > 100) {
      return json({ error: 'Informe um nome válido (mínimo de 2 caracteres).' }, 400);
    }
    if (!EMAIL_RE.test(email) || email.length > 160) {
      return json({ error: 'Informe um e-mail válido.' }, 400);
    }
    if (password.length < 6 || password.length > 128) {
      return json({ error: 'A senha deve ter pelo menos 6 caracteres.' }, 400);
    }

    const id = crypto.randomUUID();
    const now = Date.now();
    const passwordHash = await hashPassword(password, env.PASSWORD_PEPPER);

    let res;
    try {
      res = await env.DB.prepare(
        `INSERT INTO users (id, name, email, password_hash, role, status, note, created_at, updated_at, approved_at)
         SELECT ?, ?, ?, ?, 'admin', 'approved', 'Administrador inicial', ?, ?, ?
         WHERE NOT EXISTS (SELECT 1 FROM users WHERE role = 'admin')`
      )
        .bind(id, name, email, passwordHash, now, now, now)
        .run();
    } catch (err) {
      if (String(err?.message || '').includes('UNIQUE')) {
        return json({ error: 'Este e-mail já está cadastrado.' }, 409);
      }
      throw err;
    }

    if (!res?.meta?.changes) {
      return json({ code: 'ALREADY_CONFIGURED', error: 'O administrador já foi configurado.' }, 403);
    }

    await clearRateLimit(env.DB, `setup:${ip}`);
    const session = await createSession(env.DB, id, request);
    await logAudit(env.DB, id, id, 'setup_admin', `Administrador inicial configurado (${email})`);

    const userRow = await env.DB.prepare('SELECT * FROM users WHERE id = ?').bind(id).first();
    return json(
      { ok: true, user: publicUser(userRow) },
      201,
      { 'Set-Cookie': buildSessionCookie(session.token, isHttps) }
    );
  }

  // 3) Cadastro / solicitação de acesso (Nome + E-mail + Senha -> status 'pending')
  if (pathname === '/api/auth/register' && method === 'POST') {
    const parsed = await readJsonBody(request);
    if (parsed.error) return json({ error: parsed.error }, parsed.status);

    const adminCount = await getAdminCount(env.DB);
    if (adminCount === 0) {
      return json(
        { code: 'NEEDS_SETUP', error: 'O administrador principal ainda não foi configurado.' },
        409
      );
    }

    const ip = getClientIp(request);
    const rl = await checkRateLimit(env.DB, `reg:${ip}`, 12, 60 * 60 * 1000);
    if (!rl.allowed) {
      return json(
        { error: 'Muitas solicitações deste endereço. Tente novamente mais tarde.' },
        429,
        { 'Retry-After': String(rl.retryAfterSec) }
      );
    }

    const name = normalizeName(parsed.data.name);
    const email = normalizeEmail(parsed.data.email);
    const password = String(parsed.data.password || '');

    if (name.length < 2 || name.length > 100) {
      return json({ error: 'Informe seu nome completo (mínimo de 2 caracteres).' }, 400);
    }
    if (!EMAIL_RE.test(email) || email.length > 160) {
      return json({ error: 'Informe um e-mail válido.' }, 400);
    }
    if (password.length < 6 || password.length > 128) {
      return json({ error: 'Crie uma senha com pelo menos 6 caracteres.' }, 400);
    }

    const existing = await env.DB.prepare('SELECT id, status FROM users WHERE email = ?')
      .bind(email)
      .first();

    if (existing) {
      if (existing.status === 'pending') {
        return json(
          {
            code: 'ALREADY_PENDING',
            error: 'Este e-mail já enviou cadastro e aguarda liberação do administrador.',
          },
          409
        );
      }
      if (existing.status === 'approved') {
        return json(
          {
            code: 'ALREADY_APPROVED',
            error: 'Este e-mail já está liberado. Use a aba Entrar para acessar.',
          },
          409
        );
      }
      if (existing.status === 'blocked') {
        return json(
          { code: 'BLOCKED', error: 'Este e-mail está bloqueado pelo administrador.' },
          403
        );
      }
      return json(
        {
          code: 'REJECTED',
          error: 'Esta solicitação foi recusada. Fale com o administrador para liberar seu e-mail.',
        },
        403
      );
    }

    const id = crypto.randomUUID();
    const now = Date.now();
    const passwordHash = await hashPassword(password, env.PASSWORD_PEPPER);

    try {
      await env.DB.prepare(
        `INSERT INTO users (id, name, email, password_hash, role, status, note, created_at, updated_at)
         VALUES (?, ?, ?, ?, 'user', 'pending', '', ?, ?)`
      )
        .bind(id, name, email, passwordHash, now, now)
        .run();
    } catch (err) {
      if (String(err?.message || '').includes('UNIQUE')) {
        return json({ error: 'Este e-mail já está cadastrado.' }, 409);
      }
      throw err;
    }

    await logAudit(env.DB, null, id, 'register', `Solicitação de acesso (${name} · ${email})`);

    return json(
      {
        ok: true,
        status: 'pending',
        message: 'Cadastro enviado! Assim que o administrador liberar seu acesso, você poderá entrar.',
      },
      201
    );
  }

  // 4) Login (E-mail + Senha -> somente aprovados entram)
  if (pathname === '/api/auth/login' && method === 'POST') {
    const parsed = await readJsonBody(request);
    if (parsed.error) return json({ error: parsed.error }, parsed.status);

    const email = normalizeEmail(parsed.data.email);
    const password = String(parsed.data.password || '');

    if (!EMAIL_RE.test(email) || !password) {
      return json({ code: 'INVALID_CREDENTIALS', error: 'Informe e-mail e senha.' }, 400);
    }

    const ip = getClientIp(request);
    const rlKey = `login:${ip}:${email}`;
    const rl = await checkRateLimit(env.DB, rlKey, 10, 15 * 60 * 1000);
    if (!rl.allowed) {
      return json(
        { error: 'Muitas tentativas incorretas. Aguarde alguns minutos e tente novamente.' },
        429,
        { 'Retry-After': String(rl.retryAfterSec) }
      );
    }

    const user = await env.DB.prepare('SELECT * FROM users WHERE email = ?').bind(email).first();
    const valid = await verifyPassword(
      password,
      user ? user.password_hash : DUMMY_HASH,
      env.PASSWORD_PEPPER
    );

    if (!user || !valid) {
      return json({ code: 'INVALID_CREDENTIALS', error: 'E-mail ou senha incorretos.' }, 401);
    }

    if (user.status !== 'approved') {
      return json(statusMessage(user.status), 403);
    }

    await clearRateLimit(env.DB, rlKey);
    const session = await createSession(env.DB, user.id, request);
    const updatedUser = await env.DB.prepare('SELECT * FROM users WHERE id = ?').bind(user.id).first();

    return json(
      { ok: true, user: publicUser(updatedUser) },
      200,
      { 'Set-Cookie': buildSessionCookie(session.token, isHttps) }
    );
  }

  // 5) Logout
  if (pathname === '/api/auth/logout' && method === 'POST') {
    const cookies = parseCookies(request.headers.get('cookie'));
    const rawToken = cookies[SESSION_COOKIE];
    if (rawToken) {
      const tokenHash = await sha256Hex(rawToken);
      await env.DB.prepare('DELETE FROM sessions WHERE token_hash = ?').bind(tokenHash).run();
    }
    return json({ ok: true }, 200, { 'Set-Cookie': clearSessionCookie(isHttps) });
  }

  // --- A partir daqui exige sessão ativa + status 'approved' ---
  const ses = await resolveSession(request, env, true);
  if (ses.status === 'revoked') {
    return json(statusMessage(ses.userStatus), 403, {
      'Set-Cookie': clearSessionCookie(isHttps),
    });
  }
  if (ses.status !== 'ok') {
    return json(
      { code: 'UNAUTHENTICATED', error: 'Sessão encerrada. Faça login novamente.' },
      401,
      ses.hadCookie ? { 'Set-Cookie': clearSessionCookie(isHttps) } : {}
    );
  }

  const currentUser = ses.user;

  // 6) Verificar sessão atual (usado na revalidação online/offline)
  if (pathname === '/api/auth/me' && method === 'GET') {
    const pendingCount = currentUser.role === 'admin' ? await getPendingCount(env.DB) : 0;
    return json({
      authenticated: true,
      user: publicUser(currentUser),
      pendingCount,
    });
  }

  // 7) Alterar a própria senha
  if (pathname === '/api/auth/password' && method === 'POST') {
    const parsed = await readJsonBody(request);
    if (parsed.error) return json({ error: parsed.error }, parsed.status);

    const currentPassword = String(parsed.data.currentPassword || '');
    const newPassword = String(parsed.data.newPassword || '');
    if (!currentPassword || newPassword.length < 6 || newPassword.length > 128) {
      return json(
        { error: 'Informe a senha atual e uma nova senha com pelo menos 6 caracteres.' },
        400
      );
    }

    const fullUser = await env.DB.prepare('SELECT password_hash FROM users WHERE id = ?')
      .bind(currentUser.id)
      .first();
    const ok = await verifyPassword(currentPassword, fullUser?.password_hash, env.PASSWORD_PEPPER);
    if (!ok) {
      return json({ error: 'Senha atual incorreta.' }, 401);
    }

    const newHash = await hashPassword(newPassword, env.PASSWORD_PEPPER);
    const now = Date.now();
    await env.DB.batch([
      env.DB.prepare('UPDATE users SET password_hash = ?, updated_at = ? WHERE id = ?').bind(
        newHash,
        now,
        currentUser.id
      ),
      env.DB.prepare('DELETE FROM sessions WHERE user_id = ? AND token_hash != ?').bind(
        currentUser.id,
        ses.tokenHash
      ),
    ]);
    await logAudit(env.DB, currentUser.id, currentUser.id, 'change_password', 'Alterou a própria senha');
    return json({ ok: true, message: 'Senha atualizada com sucesso.' });
  }

  // --- Rotas exclusivas de Admin ---
  if (pathname.startsWith('/api/admin/')) {
    if (currentUser.role !== 'admin') {
      return json({ code: 'FORBIDDEN', error: 'Acesso exclusivo para administradores.' }, 403);
    }

    // 8) Listar usuários, contadores e histórico recente
    if (pathname === '/api/admin/users' && method === 'GET') {
      const now = Date.now();
      const usersRes = await env.DB.prepare(
        `SELECT u.id, u.name, u.email, u.role, u.status, u.note,
                u.created_at, u.updated_at, u.approved_at, u.last_login_at, u.last_seen_at,
                (SELECT COUNT(*) FROM sessions s WHERE s.user_id = u.id AND s.expires_at > ?) AS active_sessions
         FROM users u
         ORDER BY
           CASE u.status
             WHEN 'pending' THEN 0
             WHEN 'approved' THEN 1
             WHEN 'blocked' THEN 2
             ELSE 3
           END,
           CASE u.role WHEN 'admin' THEN 0 ELSE 1 END,
           u.created_at DESC`
      )
        .bind(now)
        .all();

      const rows = usersRes.results || [];
      const counts = { total: rows.length, pending: 0, approved: 0, blocked: 0, rejected: 0 };
      for (const r of rows) {
        if (counts[r.status] !== undefined) counts[r.status]++;
      }

      const logsRes = await env.DB.prepare(
        `SELECT a.id, a.action, a.detail, a.created_at,
                actor.name AS actor_name,
                target.name AS target_name,
                target.email AS target_email
         FROM audit_log a
         LEFT JOIN users actor ON actor.id = a.actor_id
         LEFT JOIN users target ON target.id = a.target_user_id
         ORDER BY a.created_at DESC
         LIMIT 30`
      ).all();

      return json({
        users: rows.map(publicUser),
        counts,
        logs: (logsRes.results || []).map((l) => ({
          id: l.id,
          action: l.action,
          detail: l.detail,
          createdAt: l.created_at,
          actorName: l.actor_name || null,
          targetName: l.target_name || null,
          targetEmail: l.target_email || null,
        })),
      });
    }

    // 9) Admin adiciona e libera usuário diretamente
    if (pathname === '/api/admin/users' && method === 'POST') {
      const parsed = await readJsonBody(request);
      if (parsed.error) return json({ error: parsed.error }, parsed.status);

      const name = normalizeName(parsed.data.name);
      const email = normalizeEmail(parsed.data.email);
      const password = String(parsed.data.password || '');
      const role = parsed.data.role === 'admin' ? 'admin' : 'user';
      const note = String(parsed.data.note || '').trim().slice(0, 300);

      if (name.length < 2 || name.length > 100) {
        return json({ error: 'Informe um nome válido (mínimo de 2 caracteres).' }, 400);
      }
      if (!EMAIL_RE.test(email) || email.length > 160) {
        return json({ error: 'Informe um e-mail válido.' }, 400);
      }
      if (password.length < 6 || password.length > 128) {
        return json({ error: 'Defina uma senha inicial com pelo menos 6 caracteres.' }, 400);
      }

      const existing = await env.DB.prepare('SELECT id FROM users WHERE email = ?').bind(email).first();
      if (existing) {
        return json({ error: 'Já existe um cadastro com este e-mail.' }, 409);
      }

      const id = crypto.randomUUID();
      const now = Date.now();
      const passwordHash = await hashPassword(password, env.PASSWORD_PEPPER);

      await env.DB.prepare(
        `INSERT INTO users (id, name, email, password_hash, role, status, note, created_at, updated_at, approved_at, approved_by)
         VALUES (?, ?, ?, ?, ?, 'approved', ?, ?, ?, ?, ?)`
      )
        .bind(id, name, email, passwordHash, role, note, now, now, now, currentUser.id)
        .run();

      await logAudit(
        env.DB,
        currentUser.id,
        id,
        'create_user',
        `Cadastrou e liberou ${name} (${email})${role === 'admin' ? ' como Admin' : ''}`
      );

      const created = await env.DB.prepare('SELECT * FROM users WHERE id = ?').bind(id).first();
      return json({ ok: true, user: publicUser({ ...created, active_sessions: 0 }) }, 201);
    }

    // 10) Ações sobre um usuário específico: PATCH /api/admin/users/:id ou DELETE /api/admin/users/:id
    const userMatch = pathname.match(/^\/api\/admin\/users\/([a-zA-Z0-9-]+)$/);
    if (userMatch) {
      const targetId = userMatch[1];
      const target = await env.DB.prepare('SELECT * FROM users WHERE id = ?').bind(targetId).first();
      if (!target) {
        return json({ error: 'Usuário não encontrado.' }, 404);
      }

      if (method === 'DELETE') {
        if (target.id === currentUser.id) {
          return json({ error: 'Você não pode excluir a sua própria conta.' }, 400);
        }
        await env.DB.batch([
          env.DB.prepare('DELETE FROM sessions WHERE user_id = ?').bind(target.id),
          env.DB.prepare('DELETE FROM users WHERE id = ?').bind(target.id),
        ]);
        await logAudit(
          env.DB,
          currentUser.id,
          target.id,
          'delete_user',
          `Excluiu o cadastro de ${target.name} (${target.email})`
        );
        return json({ ok: true });
      }

      if (method === 'PATCH') {
        const parsed = await readJsonBody(request);
        if (parsed.error) return json({ error: parsed.error }, parsed.status);

        const action = String(parsed.data.action || '');
        const now = Date.now();

        if (action === 'approve' || action === 'reactivate') {
          await env.DB.prepare(
            `UPDATE users SET status = 'approved', updated_at = ?, approved_at = ?, approved_by = ? WHERE id = ?`
          )
            .bind(now, now, currentUser.id, target.id)
            .run();
          await logAudit(
            env.DB,
            currentUser.id,
            target.id,
            action,
            `${action === 'approve' ? 'Aprovou' : 'Reativou'} acesso de ${target.name} (${target.email})`
          );
        } else if (action === 'reject') {
          if (target.id === currentUser.id) {
            return json({ error: 'Você não pode recusar a própria conta.' }, 400);
          }
          await env.DB.batch([
            env.DB.prepare(`UPDATE users SET status = 'rejected', updated_at = ? WHERE id = ?`).bind(
              now,
              target.id
            ),
            env.DB.prepare('DELETE FROM sessions WHERE user_id = ?').bind(target.id),
          ]);
          await logAudit(
            env.DB,
            currentUser.id,
            target.id,
            'reject',
            `Recusou solicitação de ${target.name} (${target.email})`
          );
        } else if (action === 'block') {
          if (target.id === currentUser.id) {
            return json({ error: 'Você não pode bloquear a própria conta.' }, 400);
          }
          await env.DB.batch([
            env.DB.prepare(`UPDATE users SET status = 'blocked', updated_at = ? WHERE id = ?`).bind(
              now,
              target.id
            ),
            env.DB.prepare('DELETE FROM sessions WHERE user_id = ?').bind(target.id),
          ]);
          await logAudit(
            env.DB,
            currentUser.id,
            target.id,
            'block',
            `Bloqueou acesso e derrubou sessões de ${target.name} (${target.email})`
          );
        } else if (action === 'revoke_sessions') {
          if (target.id === currentUser.id) {
            await env.DB.prepare('DELETE FROM sessions WHERE user_id = ? AND token_hash != ?')
              .bind(target.id, ses.tokenHash)
              .run();
          } else {
            await env.DB.prepare('DELETE FROM sessions WHERE user_id = ?').bind(target.id).run();
          }
          await logAudit(
            env.DB,
            currentUser.id,
            target.id,
            'revoke_sessions',
            `Encerrou sessões ativas de ${target.name} (${target.email})`
          );
        } else if (action === 'set_role') {
          const nextRole = parsed.data.role === 'admin' ? 'admin' : parsed.data.role === 'user' ? 'user' : '';
          if (!nextRole) return json({ error: 'Perfil inválido.' }, 400);
          if (target.id === currentUser.id && nextRole !== 'admin') {
            return json({ error: 'Você não pode remover o próprio perfil de administrador.' }, 400);
          }
          await env.DB.prepare('UPDATE users SET role = ?, updated_at = ? WHERE id = ?')
            .bind(nextRole, now, target.id)
            .run();
          await logAudit(
            env.DB,
            currentUser.id,
            target.id,
            'set_role',
            `Alterou perfil de ${target.name} para ${nextRole === 'admin' ? 'Administrador' : 'Usuário'}`
          );
        } else if (action === 'reset_password') {
          const newPassword = String(parsed.data.newPassword || '');
          if (newPassword.length < 6 || newPassword.length > 128) {
            return json({ error: 'A nova senha deve ter pelo menos 6 caracteres.' }, 400);
          }
          const newHash = await hashPassword(newPassword, env.PASSWORD_PEPPER);
          const batch = [
            env.DB.prepare('UPDATE users SET password_hash = ?, updated_at = ? WHERE id = ?').bind(
              newHash,
              now,
              target.id
            ),
          ];
          if (target.id === currentUser.id) {
            batch.push(
              env.DB.prepare('DELETE FROM sessions WHERE user_id = ? AND token_hash != ?').bind(
                target.id,
                ses.tokenHash
              )
            );
          } else {
            batch.push(env.DB.prepare('DELETE FROM sessions WHERE user_id = ?').bind(target.id));
          }
          await env.DB.batch(batch);
          await logAudit(
            env.DB,
            currentUser.id,
            target.id,
            'reset_password',
            `Redefiniu senha de ${target.name} (${target.email})`
          );
        } else if (action === 'update_note') {
          const note = String(parsed.data.note || '').trim().slice(0, 300);
          await env.DB.prepare('UPDATE users SET note = ?, updated_at = ? WHERE id = ?')
            .bind(note, now, target.id)
            .run();
          await logAudit(
            env.DB,
            currentUser.id,
            target.id,
            'update_note',
            `Atualizou observação de ${target.name}`
          );
        } else {
          return json({ error: 'Ação não reconhecida.' }, 400);
        }

        const refreshed = await env.DB.prepare(
          `SELECT u.*,
                  (SELECT COUNT(*) FROM sessions s WHERE s.user_id = u.id AND s.expires_at > ?) AS active_sessions
           FROM users u WHERE u.id = ?`
        )
          .bind(Date.now(), target.id)
          .first();
        return json({ ok: true, user: publicUser(refreshed) });
      }
    }
  }

  return json({ error: 'Rota não encontrada.' }, 404);
}

// --- Proteção de arquivos estáticos (Worker-First Gate) ---

function isPublicAssetPath(pathname) {
  if (PUBLIC_EXACT_PATHS.has(pathname)) return true;
  if (pathname.startsWith('/icons/') && !pathname.includes('..') && !pathname.includes('\\')) {
    return true;
  }
  return false;
}

function isDataOrMediaAsset(pathname) {
  return /\.(json|png|jpg|jpeg|webp|svg|gif|ico|css|js|map|pdf|txt|woff2?)$/i.test(pathname);
}

async function serveGateHtml(request, env, url, clearCookie = false) {
  const isHttps = url.protocol === 'https:';
  const gateReq = new Request(new URL('/auth.html', url.origin), {
    method: request.method === 'HEAD' ? 'HEAD' : 'GET',
  });
  const res = await env.ASSETS.fetch(gateReq);
  const headers = new Headers(res.headers);
  headers.delete('etag');
  headers.delete('last-modified');
  headers.set('Cache-Control', 'private, no-store');
  headers.set('Vary', 'Cookie');
  headers.set('X-AutoCerto-Gate', '1');
  headers.set('X-Robots-Tag', 'noindex, nofollow');
  headers.set('X-Frame-Options', 'DENY');
  headers.set('X-Content-Type-Options', 'nosniff');
  if (clearCookie) {
    headers.append('Set-Cookie', clearSessionCookie(isHttps));
  }
  return new Response(res.body, { status: 200, headers });
}

async function handleAssets(request, env, url, pathname) {
  const method = request.method.toUpperCase();
  if (method !== 'GET' && method !== 'HEAD') {
    return new Response('Method Not Allowed', { status: 405 });
  }

  // Arquivos públicos do PWA / tela de login
  if (isPublicAssetPath(pathname)) {
    if (pathname === '/auth.html') {
      // Se já estiver autenticado e aprovado, redireciona direto para o app
      if (env.DB) {
        await ensureSchema(env.DB);
        const ses = await resolveSession(request, env, false);
        if (ses.status === 'ok') {
          return Response.redirect(new URL('/', url.origin).toString(), 302);
        }
        return serveGateHtml(request, env, url, ses.hadCookie);
      }
      return serveGateHtml(request, env, url, false);
    }

    const res = await env.ASSETS.fetch(request);
    const headers = new Headers(res.headers);
    if (pathname === '/sw.js') {
      headers.set('Cache-Control', 'no-cache, no-store, must-revalidate');
    }
    headers.set('X-Content-Type-Options', 'nosniff');
    const body = res.status === 204 || res.status === 304 ? null : res.body;
    return new Response(body, { status: res.status, headers });
  }

  // Tudo o mais é fechado (fail-closed se DB não estiver configurado)
  if (!env.DB) {
    if (isDataOrMediaAsset(pathname)) {
      return json(
        { code: 'DB_NOT_CONFIGURED', error: 'Banco D1 não configurado.' },
        503
      );
    }
    return serveGateHtml(request, env, url, false);
  }

  await ensureSchema(env.DB);
  await ensureBootstrapAdmin(env);

  const ses = await resolveSession(request, env, true);
  if (ses.status !== 'ok') {
    if (isDataOrMediaAsset(pathname)) {
      const payload =
        ses.status === 'revoked'
          ? statusMessage(ses.userStatus)
          : { code: 'UNAUTHENTICATED', error: 'Acesso restrito. Faça login para continuar.' };
      const extra = ses.hadCookie
        ? { 'Set-Cookie': clearSessionCookie(url.protocol === 'https:') }
        : {};
      return json(payload, ses.status === 'revoked' ? 403 : 401, extra);
    }
    return serveGateHtml(request, env, url, ses.hadCookie);
  }

  // Usuário autenticado e liberado pelo admin -> serve o asset protegido
  const isHtmlNav = pathname === '/' || pathname === '/index.html' || !isDataOrMediaAsset(pathname);
  const assetReq = isHtmlNav
    ? new Request(new URL('/index.html', url.origin), { method })
    : request;

  const res = await env.ASSETS.fetch(assetReq);
  const headers = new Headers(res.headers);
  headers.set('Cache-Control', 'private, no-cache, no-store, must-revalidate');
  headers.set('Vary', 'Cookie');
  headers.set('X-Robots-Tag', 'noindex, nofollow');
  headers.set('X-Content-Type-Options', 'nosniff');

  const ct = (headers.get('content-type') || '').toLowerCase();
  if (isHtmlNav || ct.includes('text/html')) {
    headers.delete('etag');
    headers.delete('last-modified');
    headers.set('X-AutoCerto-App', '1');
    headers.set('X-Frame-Options', 'DENY');
  }

  const body = res.status === 204 || res.status === 304 ? null : res.body;
  return new Response(body, { status: res.status, headers });
}

export default {
  async fetch(request, env) {
    const url = new URL(request.url);
    let pathname;
    try {
      pathname = decodeURIComponent(url.pathname);
    } catch {
      return json({ error: 'URL inválida.' }, 400);
    }

    try {
      if (pathname.startsWith('/api/')) {
        return await handleApi(request, env, url, pathname);
      }
      return await handleAssets(request, env, url, pathname);
    } catch (err) {
      console.error('AutoCerto Worker error:', err);
      return json({ error: 'Erro interno no servidor. Tente novamente.' }, 500);
    }
  },
};
