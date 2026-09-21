import { spawn } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import path from 'node:path';
import { readFileSync } from 'node:fs';

const appDir = path.dirname(fileURLToPath(import.meta.url));
// Absolute path: modern Node no longer resolves bare executables against cwd on Windows.
const executable = process.platform === 'win32' ? path.join(appDir, 'pocketbase.exe') : path.join(appDir, 'pocketbase');
const args = process.argv.slice(2);

// Load .env.production if it exists and no env is already set
function loadEnvFile(filename) {
    try {
        const content = readFileSync(path.join(appDir, filename), 'utf-8');
        for (const line of content.split('\n')) {
            const trimmed = line.trim();
            if (!trimmed || trimmed.startsWith('#')) continue;
            const eqIdx = trimmed.indexOf('=');
            if (eqIdx === -1) continue;
            const key = trimmed.slice(0, eqIdx).trim();
            const val = trimmed.slice(eqIdx + 1).trim();
            if (!process.env[key]) {
                process.env[key] = val;
            }
        }
    } catch { /* file not found, skip */ }
}

loadEnvFile('.env.production');

const env = {
    ...process.env,
    PB_ENCRYPTION_KEY: process.env.PB_ENCRYPTION_KEY || '0123456789abcdef0123456789abcdef',
};

// In production, add --origins flag for CORS if not already in args
const isProduction = process.env.NODE_ENV === 'production';
const hasOrigins = args.some(a => a.startsWith('--origins'));
if (isProduction && !hasOrigins && process.env.PB_CORS_ORIGINS) {
    args.push('--origins', process.env.PB_CORS_ORIGINS);
}

const child = spawn(executable, args, {
    cwd: appDir,
    stdio: 'inherit',
    shell: false,
    env,
});

child.on('error', (error) => {
    console.error('Failed to start PocketBase:', error.message);
    process.exit(1);
});

child.on('exit', (code) => {
    process.exit(code ?? 0);
});
