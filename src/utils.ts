import * as fs from 'fs';
import * as path from 'path';

export const DATA_DIR = path.join(__dirname, '../../data');
export const INDEX_FILE = path.join(DATA_DIR, 'codeIndex.json');

export function ensureDataDir() {
    if (!fs.existsSync(DATA_DIR)) {
        fs.mkdirSync(DATA_DIR, { recursive: true });
    }
}

export function readIndex(): any[] {
    if (!fs.existsSync(INDEX_FILE)) return [];
    try {
        return JSON.parse(fs.readFileSync(INDEX_FILE, 'utf-8'));
    } catch (e) {
        return [];
    }
}

export function writeIndex(data: any[]) {
    ensureDataDir();
    fs.writeFileSync(INDEX_FILE, JSON.stringify(data, null, 2), 'utf-8');
}
