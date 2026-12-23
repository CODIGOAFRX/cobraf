-- El permiso de administrador sólo se da a mano, desde wrangler: no hay ninguna ruta que lo conceda.
ALTER TABLE users ADD COLUMN admin INTEGER NOT NULL DEFAULT 0;
CREATE TABLE config (key TEXT PRIMARY KEY, value TEXT NOT NULL);
