// A tiny static server for the browser tests: the harness pages, and the REAL styles.css and AMD sources of the plugin.
// RUMBOS_SRC_ROOT points it at another checkout of the plugin (for example `main`), to compare the old behaviour.
import {createServer} from 'node:http';
import {readFile} from 'node:fs/promises';
import {dirname, extname, join, normalize, resolve} from 'node:path';
import {fileURLToPath} from 'node:url';

const here = dirname(fileURLToPath(import.meta.url));
const harness = join(here, 'harness');
const sourceRoot = resolve(process.env.RUMBOS_SRC_ROOT ?? join(here, '..', '..'));
const port = Number(process.env.RUMBOS_HARNESS_PORT ?? 4173);
const TYPES = {'.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.css': 'text/css; charset=utf-8'};

createServer(async(request, response) => {
    const path = new URL(request.url, 'http://x').pathname;
    // A page that never answers: the activity that does not load.
    if (path === '/harness/hang.html') {
        return;
    }
    let file = null;
    if (path.startsWith('/harness/')) {
        file = join(harness, normalize(path.slice('/harness/'.length)));
    } else if (path === '/styles.css' || path.startsWith('/amd/src/')) {
        file = join(sourceRoot, normalize(path));
    }
    const allowed = file !== null && (file.startsWith(harness) || file.startsWith(sourceRoot));
    try {
        if (!allowed) {
            throw new Error('not served');
        }
        const body = await readFile(file);
        response.writeHead(200, {'content-type': TYPES[extname(file)] ?? 'application/octet-stream', 'cache-control': 'no-store'});
        response.end(body);
    } catch (error) {
        response.writeHead(404);
        response.end('not found');
    }
}).listen(port, '127.0.0.1');
