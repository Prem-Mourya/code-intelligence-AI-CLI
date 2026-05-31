import { readIndex } from './utils';

export interface SearchResult {
    filePath: string;
    fileName: string;
    score: number;
    matches: string[];
    message?: string;
}

enum QueryMode {
    EXACT_IDENTIFIER,
    MIXED,
    BROAD_SEMANTIC
}

export function searchIndex(query: string): SearchResult[] {
    const index = readIndex();
    if (!index || index.length === 0) return [];

    const originalQuery = query.trim();
    const queryParts = originalQuery.split(/\s+/).filter(p => p.length > 0);
    
    // 1. Detect Query Mode
    const isCamelCase = (s: string) => /^[a-z]+[A-Z][a-zA-Z0-9]*$/.test(s) || /^[A-Z][a-z]+[A-Z][a-zA-Z0-9]*$/.test(s);
    const identifiers = queryParts.filter((p: string) => isCamelCase(p));
    
    const hasSpaces = queryParts.length > 1;
    let mode: QueryMode = QueryMode.BROAD_SEMANTIC;
    
    if (!hasSpaces && identifiers.length === 1) {
        mode = QueryMode.EXACT_IDENTIFIER;
    } else if (hasSpaces && identifiers.length > 0) {
        mode = QueryMode.MIXED;
    }

    const results: SearchResult[] = [];
    const minThreshold = mode === QueryMode.BROAD_SEMANTIC ? 5 : 15;
    
    // Increased caps to provide the "Full Picture"
    const resultCap = mode === QueryMode.BROAD_SEMANTIC ? 10 : 8;

    // 2. Search and Score
    for (const file of index) {
        let score = 0;
        const matches: string[] = [];

        // Phase 1: Hard Filter for EXACT/MIXED modes (MUST contain ALL identifiers)
        if (mode !== QueryMode.BROAD_SEMANTIC) {
            const containsAllIdentifiers = identifiers.every((id: string) => 
                file.functions.includes(id) || 
                file.functionCalls.includes(id) || 
                file.fileName.includes(id) ||
                file.exports.includes(id)
            );
            if (!containsAllIdentifiers) continue;
        }

        // Phase 2: Scoring
        for (const part of queryParts) {
            const isPartIdentifier = identifiers.includes(part);
            
            // Exact Matches (Highest Priority)
            if (file.functions.includes(part)) {
                score += 30; // Boosted
                matches.push(`Defines: ${part}`);
            }
            if (file.functionCalls.includes(part)) {
                score += 20;
                matches.push(`Calls: ${part}`);
            }
            if (file.exports.includes(part)) {
                score += 15;
                matches.push(`Exports: ${part}`);
            }
            if (file.fileName.includes(part)) {
                score += 10;
                matches.push(`File name match: ${part}`);
            }

            // Secondary Keyword Signal
            if (!isPartIdentifier) {
                const lowerPart = part.toLowerCase();
                if (file.fileName.toLowerCase().includes(lowerPart)) score += 5;
                
                const hasPartial = (file.functions.some((f: string) => f.toLowerCase().includes(lowerPart)) || 
                                   file.functionCalls.some((c: string) => c.toLowerCase().includes(lowerPart)));
                if (hasPartial) score += 3;
            }
        }

        // Phase 3: Architectural Boost (Prioritize Orchestrators/Controllers)
        if (score >= minThreshold) {
            const name = file.fileName.toLowerCase();
            if (name.includes('service')) score += 10;
            if (name.includes('controller')) score += 12;
            if (name.includes('orchestrator')) score += 15;
            if (name.includes('strategy')) score += 8;

            results.push({
                filePath: file.filePath,
                fileName: file.fileName,
                score,
                matches: Array.from(new Set(matches)).slice(0, 5)
            });
        }
    }

    // 3. Final Ranking and Capping
    let finalResults = results
        .sort((a: SearchResult, b: SearchResult) => b.score - a.score)
        .slice(0, resultCap);

    if (finalResults.length === 0) {
        return [{
            filePath: "",
            fileName: "",
            score: 0,
            matches: [],
            message: "No confident matches found. Use grep_search for exact text matching."
        }];
    }

    return finalResults;
}
