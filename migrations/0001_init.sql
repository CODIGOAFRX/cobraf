-- Cuentas, sesiones y límites por IP. Los clientes y trabajos no viven aquí:
-- cada cuenta tiene su Durable Object (src/cartera.js).

CREATE TABLE users (
    id TEXT PRIMARY KEY,
    username TEXT NOT NULL UNIQUE COLLATE NOCASE,
    name TEXT NOT NULL DEFAULT '',
    biz TEXT NOT NULL DEFAULT '',
    pass_hash TEXT NOT NULL,
    salt TEXT NOT NULL,
    tz TEXT NOT NULL DEFAULT 'Europe/Madrid',
    created INTEGER NOT NULL
);

-- El id es el SHA-256 del token de la cookie: si se filtra la tabla, no sirve para entrar.
CREATE TABLE sessions (
    id TEXT PRIMARY KEY,
    user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    created INTEGER NOT NULL,
    last_seen INTEGER NOT NULL,
    agent TEXT
);
CREATE INDEX sessions_user ON sessions(user_id);

CREATE TABLE throttle (
    key TEXT PRIMARY KEY,
    count INTEGER NOT NULL,
    reset INTEGER NOT NULL
);
