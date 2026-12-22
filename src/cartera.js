import { DurableObject } from 'cloudflare:workers';

// Una cartera por cuenta: clientes, trabajos, pagos e historial en el SQLite del Durable Object.
// Los importes van siempre en céntimos. Los errores que ve la persona llevan delante su código
// HTTP («409:…») porque la clase del error se pierde al cruzar la llamada al objeto.

const MAX = { clients: 1000, jobs: 2000, payments: 60 };
const JOB_FIELDS = ['client_id', 'title', 'kind', 'stage', 'next_step', 'next_date', 'lines', 'vat', 'notes', 'task_id'];
const STAGE_NAME = { idea: 'Idea', proposal: 'Propuesta enviada', active: 'En marcha', delivered: 'Entregado', closed: 'Cerrado', lost: 'Perdido' };

const fail = (status, message) => { throw new Error(`${status}:${message}`); };
const euros = cents => new Intl.NumberFormat('es-ES', { style: 'currency', currency: 'EUR', useGrouping: 'always', minimumFractionDigits: cents % 100 ? 2 : 0 }).format(cents / 100);

export class Cartera extends DurableObject {
    constructor(ctx, env) {
        super(ctx, env);
        this.sql = ctx.storage.sql;
        ctx.blockConcurrencyWhile(async () => this.#schema());
    }

    #schema() {
        this.sql.exec(`
            CREATE TABLE IF NOT EXISTS clients (
                id INTEGER PRIMARY KEY AUTOINCREMENT,
                name TEXT NOT NULL,
                contact TEXT NOT NULL DEFAULT '',
                email TEXT NOT NULL DEFAULT '',
                phone TEXT NOT NULL DEFAULT '',
                notes TEXT NOT NULL DEFAULT '',
                sample INTEGER NOT NULL DEFAULT 0,
                created INTEGER NOT NULL
            );
            CREATE TABLE IF NOT EXISTS jobs (
                id INTEGER PRIMARY KEY AUTOINCREMENT,
                client_id INTEGER NOT NULL,
                title TEXT NOT NULL,
                kind TEXT NOT NULL,
                stage TEXT NOT NULL,
                next_step TEXT NOT NULL DEFAULT '',
                next_date TEXT,
                lines TEXT NOT NULL DEFAULT '[]',
                vat INTEGER NOT NULL DEFAULT 0,
                notes TEXT NOT NULL DEFAULT '',
                task_id INTEGER,
                created INTEGER NOT NULL,
                updated INTEGER NOT NULL
            );
            CREATE INDEX IF NOT EXISTS jobs_client ON jobs(client_id);
            CREATE TABLE IF NOT EXISTS payments (
                id INTEGER PRIMARY KEY AUTOINCREMENT,
                job_id INTEGER NOT NULL,
                label TEXT NOT NULL,
                amount INTEGER NOT NULL,
                due TEXT,
                paid_on TEXT
            );
            CREATE INDEX IF NOT EXISTS payments_job ON payments(job_id);
            CREATE TABLE IF NOT EXISTS events (
                id INTEGER PRIMARY KEY AUTOINCREMENT,
                job_id INTEGER NOT NULL,
                text TEXT NOT NULL,
                created INTEGER NOT NULL
            );
            CREATE INDEX IF NOT EXISTS events_job ON events(job_id);
            CREATE TABLE IF NOT EXISTS settings (key TEXT PRIMARY KEY, value TEXT NOT NULL);
        `);
    }

    // ---- lectura ----

    state() {
        const payments = Map.groupBy(this.sql.exec('SELECT * FROM payments ORDER BY paid_on IS NULL, due IS NULL, due, id').toArray(), row => row.job_id);
        return {
            clients: this.sql.exec('SELECT * FROM clients ORDER BY name COLLATE NOCASE').toArray().map(row => ({ ...row, sample: Boolean(row.sample) })),
            jobs: this.sql.exec('SELECT * FROM jobs ORDER BY id').toArray().map(row => ({ ...row, lines: JSON.parse(row.lines), payments: payments.get(row.id) || [] })),
            libretaf: this.#setting('libretaf_hint')
        };
    }

    events(jobId) {
        this.#job(jobId);
        return this.sql.exec('SELECT id, text, created FROM events WHERE job_id = ? ORDER BY id DESC LIMIT 200', jobId).toArray();
    }

    exportAll() {
        return { ...this.state(), libretaf: undefined, events: this.sql.exec('SELECT * FROM events ORDER BY id').toArray() };
    }

    #job(id) {
        return this.sql.exec('SELECT * FROM jobs WHERE id = ?', id).toArray()[0] || fail(404, 'Ese trabajo ya no existe');
    }

    #client(id) {
        return this.sql.exec('SELECT * FROM clients WHERE id = ?', id).toArray()[0] || fail(404, 'Ese cliente ya no existe');
    }

    #payment(id) {
        return this.sql.exec('SELECT * FROM payments WHERE id = ?', id).toArray()[0] || fail(404, 'Ese pago ya no existe');
    }

    #count(table) {
        return this.sql.exec(`SELECT COUNT(*) AS n FROM ${table}`).one().n;
    }

    #log(jobId, text) {
        this.sql.exec('INSERT INTO events (job_id, text, created) VALUES (?, ?, ?)', jobId, text, Date.now());
    }

    // ---- clientes ----

    addClient(input, sample = false) {
        if (this.#count('clients') >= MAX.clients) fail(409, 'Has llegado al máximo de clientes');
        const twin = this.sql.exec('SELECT id FROM clients WHERE name = ? COLLATE NOCASE', input.name).toArray()[0];
        if (twin) fail(409, `Ya tienes un cliente que se llama ${input.name}`);
        return this.sql.exec(
            'INSERT INTO clients (name, contact, email, phone, notes, sample, created) VALUES (?, ?, ?, ?, ?, ?, ?) RETURNING id',
            input.name, input.contact || '', input.email || '', input.phone || '', input.notes || '', sample ? 1 : 0, Date.now()
        ).one().id;
    }

    updateClient(id, patch) {
        const now = { ...this.#client(id), ...patch };
        const twin = this.sql.exec('SELECT id FROM clients WHERE name = ? COLLATE NOCASE AND id <> ?', now.name, id).toArray()[0];
        if (twin) fail(409, `Ya tienes un cliente que se llama ${now.name}`);
        this.sql.exec('UPDATE clients SET name = ?, contact = ?, email = ?, phone = ?, notes = ? WHERE id = ?',
            now.name, now.contact, now.email, now.phone, now.notes, id);
    }

    removeClient(id) {
        this.#client(id);
        const jobs = this.sql.exec('SELECT COUNT(*) AS n FROM jobs WHERE client_id = ?', id).one().n;
        if (jobs) fail(409, 'Este cliente tiene trabajos. Bórralos antes si de verdad quieres quitarlo.');
        this.sql.exec('DELETE FROM clients WHERE id = ?', id);
    }

    // ---- trabajos ----

    addJob(input) {
        return this.ctx.storage.transactionSync(() => this.#insertJob(input));
    }

    #insertJob(input, sample = false) {
        if (this.#count('jobs') >= MAX.jobs) fail(409, 'Has llegado al máximo de trabajos');
        const clientId = this.#clientFor(input, sample);
        const now = Date.now();
        const id = this.sql.exec(
            `INSERT INTO jobs (client_id, title, kind, stage, next_step, next_date, lines, vat, notes, created, updated)
             VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?) RETURNING id`,
            clientId, input.title, input.kind, input.stage, input.next_step || '', input.next_date || null,
            JSON.stringify(input.lines || []), input.vat || 0, input.notes || '', now, now
        ).one().id;
        for (const payment of input.payments || []) this.#insertPayment(id, payment);
        this.#log(id, 'Trabajo creado');
        return id;
    }

    // Se elige un cliente que ya existe o se escribe uno nuevo en el mismo formulario.
    #clientFor(input, sample) {
        if (input.client_id) return this.#client(input.client_id).id;
        const found = this.sql.exec('SELECT id FROM clients WHERE name = ? COLLATE NOCASE', input.client.name).toArray()[0];
        return found ? found.id : this.addClient(input.client, sample);
    }

    updateJob(id, patch) {
        return this.ctx.storage.transactionSync(() => {
            const current = this.#job(id);
            const next = { ...current };
            for (const key of JOB_FIELDS) if (patch[key] !== undefined) next[key] = key === 'lines' ? JSON.stringify(patch.lines) : patch[key];
            if (patch.client || patch.client_id) next.client_id = this.#clientFor(patch, false);
            // Un trabajo terminado no deja un próximo paso colgando.
            if (patch.stage && ['closed', 'lost'].includes(patch.stage)) { next.next_step = ''; next.next_date = null; }
            this.sql.exec(`UPDATE jobs SET ${JOB_FIELDS.map(key => `${key} = ?`).join(', ')}, updated = ? WHERE id = ?`,
                ...JOB_FIELDS.map(key => next[key]), Date.now(), id);
            if (patch.done && current.next_step) this.#log(id, `Hecho: ${current.next_step}`);
            if (patch.log) this.#log(id, patch.log);
            if (patch.stage && patch.stage !== current.stage) this.#log(id, `Pasa a ${STAGE_NAME[patch.stage]}`);
        });
    }

    removeJob(id) {
        this.ctx.storage.transactionSync(() => {
            this.#job(id);
            this.sql.exec('DELETE FROM payments WHERE job_id = ?', id);
            this.sql.exec('DELETE FROM events WHERE job_id = ?', id);
            this.sql.exec('DELETE FROM jobs WHERE id = ?', id);
        });
    }

    // ---- pagos ----

    #insertPayment(jobId, input) {
        return this.sql.exec('INSERT INTO payments (job_id, label, amount, due, paid_on) VALUES (?, ?, ?, ?, ?) RETURNING id',
            jobId, input.label, input.amount, input.due || null, input.paid_on || null).one().id;
    }

    addPayment(jobId, input) {
        this.#job(jobId);
        const n = this.sql.exec('SELECT COUNT(*) AS n FROM payments WHERE job_id = ?', jobId).one().n;
        if (n >= MAX.payments) fail(409, 'Este trabajo ya tiene demasiados pagos');
        return this.#insertPayment(jobId, input);
    }

    // Devuelve si el trabajo se ha cerrado solo: entregado y con todo cobrado.
    updatePayment(id, patch) {
        return this.ctx.storage.transactionSync(() => {
            const current = this.#payment(id), next = { ...current, ...patch };
            this.sql.exec('UPDATE payments SET label = ?, amount = ?, due = ?, paid_on = ? WHERE id = ?', next.label, next.amount, next.due, next.paid_on, id);
            if (Boolean(current.paid_on) === Boolean(next.paid_on)) return { closed: false };
            this.#log(current.job_id, next.paid_on ? `Cobrado: ${next.label}, ${euros(next.amount)}` : `Cobro deshecho: ${next.label}, ${euros(next.amount)}`);
            const job = this.#job(current.job_id);
            const owed = this.sql.exec('SELECT COUNT(*) AS n FROM payments WHERE job_id = ? AND paid_on IS NULL', job.id).one().n;
            if (next.paid_on && !owed && job.stage === 'delivered') {
                this.updateJob(job.id, { stage: 'closed' });
                return { closed: true };
            }
            // Al deshacer el cobro de un trabajo cerrado, vuelve a estar pendiente de cobro.
            if (!next.paid_on && job.stage === 'closed') this.updateJob(job.id, { stage: 'delivered' });
            return { closed: false };
        });
    }

    removePayment(id) {
        this.#payment(id);
        this.sql.exec('DELETE FROM payments WHERE id = ?', id);
    }

    // ---- datos de ejemplo ----

    loadSample(jobs) {
        if (this.#count('clients')) fail(409, 'El ejemplo sólo se carga con la cuenta vacía');
        this.ctx.storage.transactionSync(() => { for (const job of jobs) this.#insertJob(job, true); });
    }

    removeSample() {
        this.ctx.storage.transactionSync(() => {
            const jobs = 'SELECT id FROM jobs WHERE client_id IN (SELECT id FROM clients WHERE sample = 1)';
            this.sql.exec(`DELETE FROM payments WHERE job_id IN (${jobs})`);
            this.sql.exec(`DELETE FROM events WHERE job_id IN (${jobs})`);
            this.sql.exec('DELETE FROM jobs WHERE client_id IN (SELECT id FROM clients WHERE sample = 1)');
            this.sql.exec('DELETE FROM clients WHERE sample = 1');
        });
    }

    // ---- LibretAF ----

    #setting(key) {
        return this.sql.exec('SELECT value FROM settings WHERE key = ?', key).toArray()[0]?.value || '';
    }

    // La clave no vuelve a salir hacia el navegador: sólo sus cuatro últimos caracteres.
    setLibretaf(key) {
        this.sql.exec("DELETE FROM settings WHERE key IN ('libretaf_key', 'libretaf_hint')");
        if (key) this.sql.exec("INSERT INTO settings (key, value) VALUES ('libretaf_key', ?), ('libretaf_hint', ?)", key, key.slice(-4));
    }

    libretafTask(jobId) {
        const job = this.#job(jobId), client = this.#client(job.client_id);
        return { key: this.#setting('libretaf_key'), taskId: job.task_id, title: job.next_step, due: job.next_date, detail: `${client.name}, ${job.title}` };
    }

    async wipe() {
        await this.ctx.storage.deleteAll();
        this.#schema();
    }
}
