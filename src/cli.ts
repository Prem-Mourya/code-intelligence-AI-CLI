import * as fs from 'fs';
import { searchIndex } from './search';
import { getCodeContext } from './contextBuilder';
import { traceCallers, formatTraceTree } from './tracer';

const command = process.argv[2];

if (command === 'search') {
    let args = process.argv.slice(3);
    let query = args.join(' ').replace(/^--query\s+/, '').replace(/^['"]|['"]$/g, '').trim();
    if (!query && args.length > 0) query = args[args.length - 1];
    
    if (!query) {
        console.error("Usage: npm run ai-search -- \"query\"");
        process.exit(1);
    }
    const results = searchIndex(query);
    console.log(JSON.stringify(results, null, 2));
} else if (command === 'get') {
    let file = process.argv[3];
    const keyword = process.argv[4];
    if (!file || !keyword) {
        console.error("Usage: npm run ai-get -- \"path/or/filename\" \"keyword\"");
        process.exit(1);
    }
    
    // Fuzzy Path Lookup: If file doesn't exist, try to find it in the index
    if (!fs.existsSync(file)) {
        const index = JSON.parse(fs.readFileSync('../data/codeIndex.json', 'utf8'));
        const match = index.find((f: any) => f.fileName === file || f.filePath.endsWith(file));
        if (match) {
            file = match.filePath;
        }
    }

    try {
        const result = getCodeContext(file, keyword);
        console.log(JSON.stringify(result, null, 2));
    } catch (e: any) {
        console.error(`Error: ${e.message}`);
    }
} else if (command === 'trace') {
    const keyword = process.argv[3];
    if (!keyword) {
        console.error("Usage: npm run ai-trace -- \"functionName\"");
        process.exit(1);
    }
    const tree = traceCallers(keyword);
    console.log(`\nCall Trace for: ${keyword}`);
    console.log(formatTraceTree(tree));
} else {
    console.log("AI Code Intelligence CLI");
    console.log("Usage:");
    console.log("  npm run ai-search -- \"query\"");
    console.log("  npm run ai-get    -- \"path\" \"keyword\"");
    console.log("  npm run ai-trace  -- \"functionName\"");
}
