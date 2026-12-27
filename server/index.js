import { createHash } from 'node:crypto';
import { createServer } from 'node:http';
import { mkdir, readFile, stat, writeFile } from 'node:fs/promises';
import { createRequire } from 'node:module';
import { dirname, extname, resolve, sep } from 'node:path';
import { fileURLToPath } from 'node:url';

const require = createRequire(import.meta.url);
const Database = require('better-sqlite3');
const projectDir = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const dataDir = resolve(process.env.DATA_DIR ?? resolve(projectDir, 'data'));
const staticDir = resolve(process.env.STATIC_DIR ?? resolve(projectDir, 'dist'));
const databasePath = resolve(dataDir, 'rack-planner.sqlite');
const uploadsDir = resolve(dataDir, 'uploads');
const port = Number(process.env.PORT ?? (process.env.NODE_ENV === 'production' ? 80 : 3001));
const maxRequestBytes = 64 * 1024 * 1024;

await mkdir(uploadsDir, { recursive: true });

const database = new Database(databasePath);
database.pragma('journal_mode = WAL');
database.pragma('synchronous = FULL');
database.exec(`
    CREATE TABLE IF NOT EXISTS custom_modules (
        id TEXT PRIMARY KEY,
        sort_order INTEGER NOT NULL,
        module_json TEXT NOT NULL
    );
    CREATE TABLE IF NOT EXISTS library_metadata (
        id INTEGER PRIMARY KEY CHECK (id = 1),
        initialized INTEGER NOT NULL DEFAULT 0
    );
    INSERT OR IGNORE INTO library_metadata (id, initialized) VALUES (1, 0);
`);

class HttpError extends Error {
    constructor(statusCode, message) {
        super(message);
        this.statusCode = statusCode;
    }
}

const sendJson = (response, statusCode, value) => {
    response.writeHead(statusCode, {
        'Content-Type': 'application/json; charset=utf-8',
        'Cache-Control': 'no-store',
    });
    response.end(JSON.stringify(value));
};

const readJsonBody = async (request) => {
    const chunks = [];
    let size = 0;

    for await (const chunk of request) {
        size += chunk.length;
        if (size > maxRequestBytes) {
            throw new HttpError(413, 'Request body is too large');
        }
        chunks.push(chunk);
    }

    try {
        return JSON.parse(Buffer.concat(chunks).toString('utf8'));
    } catch {
        throw new HttpError(400, 'Request body must be valid JSON');
    }
};

const validateLibrary = (value) => {
    if (!Array.isArray(value)) {
        throw new HttpError(400, 'Custom library must be an array');
    }

    const ids = new Set();
    for (const module of value) {
        if (
            typeof module !== 'object' ||
            module === null ||
            typeof module.id !== 'string' ||
            !module.id.startsWith('custom-') ||
            ids.has(module.id) ||
            typeof module.name !== 'string' ||
            !module.name.trim() ||
            typeof module.uSize !== 'number' ||
            typeof module.type !== 'string' ||
            (module.image !== undefined && typeof module.image !== 'string') ||
            (module.panelSockets !== undefined && !Array.isArray(module.panelSockets))
        ) {
            throw new HttpError(400, 'Custom library contains invalid part data');
        }
        ids.add(module.id);
    }
};

const imageExtensions = {
    'image/avif': 'avif',
    'image/gif': 'gif',
    'image/jpeg': 'jpg',
    'image/png': 'png',
    'image/svg+xml': 'svg',
    'image/webp': 'webp',
};

const saveImages = async (value) => {
    if (Array.isArray(value)) {
        for (const item of value) await saveImages(item);
        return;
    }
    if (typeof value !== 'object' || value === null) return;

    for (const [key, item] of Object.entries(value)) {
        if (key === 'image' && typeof item === 'string' && item.startsWith('data:image/')) {
            const match = item.match(/^data:(image\/[a-z0-9.+-]+);base64,([a-z0-9+/]*={0,2})$/i);
            if (!match) throw new HttpError(400, 'An uploaded image has invalid data');

            const [, mimeType, encoded] = match;
            const bytes = Buffer.from(encoded, 'base64');
            if (bytes.length > 16 * 1024 * 1024) {
                throw new HttpError(413, 'An uploaded image exceeds the 16 MB limit');
            }

            const digest = createHash('sha256').update(bytes).digest('hex');
            const extension = imageExtensions[mimeType.toLowerCase()] ?? 'bin';
            const imagePath = resolve(uploadsDir, `${digest}.${extension}`);
            try {
                await writeFile(imagePath, bytes, { flag: 'wx' });
            } catch (error) {
                if (error.code !== 'EEXIST') throw error;
            }
        } else {
            await saveImages(item);
        }
    }
};

const saveLibrary = async (modules) => {
    validateLibrary(modules);
    await saveImages(modules);

    const replaceModules = database.transaction((items) => {
        database.prepare('DELETE FROM custom_modules').run();
        const insert = database.prepare(
            'INSERT INTO custom_modules (id, sort_order, module_json) VALUES (?, ?, ?)'
        );
        items.forEach((module, index) => {
            insert.run(module.id, index, JSON.stringify(module));
        });
        database
            .prepare('UPDATE library_metadata SET initialized = 1 WHERE id = 1')
            .run();
    });
    replaceModules(modules);
};

const readLibrary = () => {
    const modules = database
        .prepare('SELECT module_json FROM custom_modules ORDER BY sort_order')
        .all()
        .map(({ module_json }) => JSON.parse(module_json));
    const metadata = database
        .prepare('SELECT initialized FROM library_metadata WHERE id = 1')
        .get();
    return { modules, initialized: metadata.initialized === 1 };
};

const initializeLibrary = async (modules) => {
    validateLibrary(modules);
    await saveImages(modules);

    const initialize = database.transaction((items) => {
        const metadata = database
            .prepare('SELECT initialized FROM library_metadata WHERE id = 1')
            .get();
        if (metadata.initialized === 1) return;

        const insert = database.prepare(
            'INSERT INTO custom_modules (id, sort_order, module_json) VALUES (?, ?, ?)'
        );
        items.forEach((module, index) => {
            insert.run(module.id, index, JSON.stringify(module));
        });
        database
            .prepare('UPDATE library_metadata SET initialized = 1 WHERE id = 1')
            .run();
    });
    initialize(modules);
    return readLibrary();
};

const staticContentTypes = {
    '.css': 'text/css; charset=utf-8',
    '.html': 'text/html; charset=utf-8',
    '.ico': 'image/x-icon',
    '.js': 'text/javascript; charset=utf-8',
    '.json': 'application/json; charset=utf-8',
    '.png': 'image/png',
    '.svg': 'image/svg+xml',
    '.woff': 'font/woff',
    '.woff2': 'font/woff2',
};

const serveStatic = async (requestPath, response) => {
    let decodedPath;
    try {
        decodedPath = decodeURIComponent(requestPath);
    } catch {
        throw new HttpError(400, 'Invalid URL path');
    }

    const candidate = resolve(staticDir, `.${decodedPath}`);
    if (candidate !== staticDir && !candidate.startsWith(`${staticDir}${sep}`)) {
        throw new HttpError(404, 'Not found');
    }

    let filePath = candidate;
    try {
        if ((await stat(filePath)).isDirectory()) filePath = resolve(filePath, 'index.html');
    } catch {
        if (extname(candidate)) throw new HttpError(404, 'Not found');
        filePath = resolve(staticDir, 'index.html');
    }

    const contents = await readFile(filePath).catch(() => {
        throw new HttpError(404, 'Not found');
    });
    response.writeHead(200, {
        'Content-Type': staticContentTypes[extname(filePath)] ?? 'application/octet-stream',
        'Cache-Control': filePath.endsWith('index.html') ? 'no-cache' : 'public, max-age=31536000, immutable',
    });
    response.end(contents);
};

const server = createServer(async (request, response) => {
    try {
        const url = new URL(request.url ?? '/', 'http://localhost');
        if (url.pathname === '/api/library' && request.method === 'GET') {
            sendJson(response, 200, readLibrary());
            return;
        }

        if (url.pathname === '/api/library' && request.method === 'POST') {
            sendJson(response, 200, await initializeLibrary(await readJsonBody(request)));
            return;
        }

        if (url.pathname === '/api/library' && request.method === 'PUT') {
            await saveLibrary(await readJsonBody(request));
            sendJson(response, 200, { ok: true });
            return;
        }

        if (url.pathname.startsWith('/api/')) {
            throw new HttpError(404, 'Not found');
        }
        if (request.method !== 'GET') {
            throw new HttpError(405, 'Method not allowed');
        }

        await serveStatic(url.pathname, response);
    } catch (error) {
        const statusCode = error instanceof HttpError ? error.statusCode : 500;
        if (statusCode === 500) console.error('Request failed', error);
        if (!response.headersSent) {
            sendJson(response, statusCode, {
                error: statusCode === 500 ? 'Internal server error' : error.message,
            });
        } else {
            response.destroy(error);
        }
    }
});

server.listen(port, '0.0.0.0', () => {
    console.log(`Rack Planner listening on port ${port}; data directory: ${dataDir}`);
});

const shutdown = () => {
    server.close(() => {
        database.close();
        process.exit(0);
    });
};
process.on('SIGINT', shutdown);
process.on('SIGTERM', shutdown);
