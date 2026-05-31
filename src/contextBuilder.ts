import * as fs from 'fs';

export interface ContextResult {
    file: string;
    keyword: string;
    type: 'definition' | 'usages';
    content: string;
}

/**
 * Smartly extracts code context from a file.
 * Prioritizes actual function/method definitions using AST-like brace counting.
 */
export function getCodeContext(filePath: string, keyword: string): ContextResult | ContextResult[] | null {
    if (!fs.existsSync(filePath)) return null;

    const content = fs.readFileSync(filePath, 'utf8');
    const lines = content.split('\n');
    
    // 1. HIGH-PRECISION DEFINITION SEARCH
    // We look for signatures like: 
    // - async function foo(...) {
    // - foo(...) {  (class method)
    // - const foo = (...) => {
    const defPatterns = [
        new RegExp(`(?:async\\s+)?function\\s+${keyword}\\b`, 'g'),
        new RegExp(`(?:async\\s+)?${keyword}\\s*\\([^)]*\\)\\s*\\{`, 'g'), // Class method
        new RegExp(`const\\s+${keyword}\\s*=\\s*(?:async\\s*)?\\(`, 'g'), // Arrow func
        new RegExp(`class\\s+${keyword}\\b`, 'g')
    ];

    for (const pattern of defPatterns) {
        let match;
        while ((match = pattern.exec(content)) !== null) {
            const startPos = match.index;
            
            // Validate that this is actually a definition by checking if a brace exists soon after
            const snippet = content.substring(startPos, startPos + 200);
            if (snippet.includes('{')) {
                const blockContent = extractBraceBlock(content, startPos);
                if (blockContent) {
                    return {
                        file: filePath,
                        keyword,
                        type: 'definition',
                        content: blockContent
                    };
                }
            }
        }
    }

    // 2. CONTEXTUAL USAGES (FALLBACK)
    // If no clear definition is found, return all occurrences with HEAVY context (10 lines before/after)
    const usages: ContextResult[] = [];
    lines.forEach((line, index) => {
        if (line.includes(keyword)) {
            // Check if we already have this area covered to avoid overlapping snippets
            const start = Math.max(0, index - 10);
            const end = Math.min(lines.length, index + 11);
            const snippet = lines.slice(start, end).join('\n');
            
            usages.push({
                file: filePath,
                keyword,
                type: 'usages',
                content: `--- Line ${index + 1} ---\n${snippet}`
            });
        }
    });

    // Return the results, limited to 5 matches to keep tokens low
    return usages.length > 0 ? usages.slice(0, 5) : null;
}

/**
 * Balanced brace counting to extract a full code block.
 */
function extractBraceBlock(content: string, startPos: number): string | null {
    const braceStart = content.indexOf('{', startPos);
    if (braceStart === -1) return null;

    // Safety check: if there's too much text between signature and brace, it might not be a block
    if (braceStart - startPos > 300) return null;

    let depth = 0;
    let foundStart = false;
    for (let i = braceStart; i < content.length; i++) {
        if (content[i] === '{') {
            depth++;
            foundStart = true;
        } else if (content[i] === '}') {
            depth--;
        }

        if (foundStart && depth === 0) {
            return content.substring(startPos, i + 1);
        }
        
        // Safety cap: don't extract more than 1000 lines (30KB) to prevent token overflow
        if (i - startPos > 30000) break;
    }
    return null;
}
