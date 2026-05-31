import { Project, SyntaxKind } from 'ts-morph';
import { readIndex } from './utils';

export interface TraceNode {
    calledName: string;
    callerName: string;
    file: string;
    path: string;
    callers: TraceNode[];
}

const project = new Project({ useInMemoryFileSystem: true });

export function traceCallers(keyword: string, maxDepth: number = 3): TraceNode {
    const index = readIndex();
    const visitedNodes = new Set<string>();

    function findActualParentWithAST(filePath: string, targetName: string): string | null {
        try {
            if (!filePath.endsWith('.ts') && !filePath.endsWith('.tsx')) return null;
            
            let sourceFile = project.getSourceFile(filePath);
            if (!sourceFile) {
                sourceFile = project.addSourceFileAtPath(filePath);
            }
            
            // Find all identifiers that match our target
            const identifiers = sourceFile.getDescendantsOfKind(SyntaxKind.Identifier);
            const matches = identifiers.filter(d => d.getText() === targetName);
            
            if (matches.length > 0) {
                // Pick the first match and find its containing function/method
                for (const match of matches) {
                    const parent = match.getFirstAncestorByKind(SyntaxKind.MethodDeclaration) || 
                                   match.getFirstAncestorByKind(SyntaxKind.FunctionDeclaration) ||
                                   match.getFirstAncestorByKind(SyntaxKind.ArrowFunction) ||
                                   match.getFirstAncestorByKind(SyntaxKind.ClassDeclaration);
                    
                    if (parent) {
                        if (parent.getKind() === SyntaxKind.ArrowFunction) {
                            const varDec = parent.getFirstAncestorByKind(SyntaxKind.VariableDeclaration);
                            if (varDec) return varDec.getName();
                        }
                        if ((parent as any).getName) {
                            const name = (parent as any).getName();
                            if (name) return name;
                        }
                    }
                }
            }
        } catch (e) {
            return null;
        }
        return null;
    }

    function buildTree(currentName: string, depth: number): TraceNode[] {
        if (depth >= maxDepth) return [];
        
        const results: TraceNode[] = [];
        
        for (const file of index) {
            const callsKeyword = file.functionCalls.includes(currentName);
            const definesKeyword = file.functions.includes(currentName);

            // Important: We only trace files that CALL but do not DEFINE the keyword
            // This ensures we move UP the call chain.
            if (callsKeyword && !definesKeyword) {
                const visitId = `${file.fileName}:${currentName}`;
                if (visitedNodes.has(visitId)) continue;
                visitedNodes.add(visitId);

                const callerFunctionName = findActualParentWithAST(file.filePath, currentName) || file.fileName;

                if (['forEach', 'map', 'filter', 'environment'].includes(callerFunctionName)) continue;

                results.push({
                    calledName: currentName,
                    callerName: callerFunctionName,
                    file: file.fileName,
                    path: file.filePath,
                    callers: buildTree(callerFunctionName, depth + 1)
                });
            }
        }
        
        return results;
    }

    return {
        calledName: keyword,
        callerName: "START",
        file: "target",
        path: "target",
        callers: buildTree(keyword, 0)
    };
}

export function formatTraceTree(node: TraceNode, indent: string = ""): string {
    let output = "";
    if (node.callerName !== "START") {
        output = `${indent}└── [${node.file}] (${node.path}) ${node.callerName} -> calls: ${node.calledName}\n`;
    } else {
        output = `${indent}Tracing: ${node.calledName}\n`;
    }
    
    // Sort to prioritize Controllers/Services
    const sortedCallers = [...node.callers].sort((a, b) => {
        const aScore = a.file.toLowerCase().includes('controller') ? 2 : (a.file.toLowerCase().includes('service') ? 1 : 0);
        const bScore = b.file.toLowerCase().includes('controller') ? 2 : (b.file.toLowerCase().includes('service') ? 1 : 0);
        return bScore - aScore;
    });

    for (const caller of sortedCallers.slice(0, 10)) {
        output += formatTraceTree(caller, indent + "    ");
    }
    return output;
}
