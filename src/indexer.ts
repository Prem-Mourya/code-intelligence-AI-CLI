import { globSync } from 'glob';
import * as path from 'path';
import { writeIndex } from './utils';
import { Project, SyntaxKind } from 'ts-morph';

interface FileIndex {
    filePath: string;
    fileName: string;
    functions: string[];
    exports: string[];
    functionCalls: string[];
}

export function indexProject(targetDir: string) {
    console.log(`Scanning directory: ${targetDir}`);
    
    const files = globSync('**/*.{js,ts,tsx}', {
        cwd: targetDir,
        ignore: ['**/node_modules/**', '**/dist/**', '**/build/**'],
        absolute: true,
        nodir: true
    });

    console.log(`Found ${files.length} files. Initializing ts-morph project...`);

    const indexData: FileIndex[] = [];
    
    // Initialize ts-morph project
    const project = new Project({
        skipAddingFilesFromTsConfig: true,
        skipFileDependencyResolution: true,
        compilerOptions: { 
            allowJs: true,
            noResolve: true,
            noLib: true,
            isolatedModules: true
        }
    });

    for (let i = 0; i < files.length; i++) {
        const file = files[i];
        try {
            // Add file individually to avoid massive memory load
            const sourceFile = project.addSourceFileAtPath(file);
            
            const functions = new Set<string>();
            const exports = new Set<string>();
            const functionCalls = new Set<string>();

            // Extract standard functions
            sourceFile.getFunctions().forEach(f => {
                const name = f.getName();
                if (name) functions.add(name);
            });

            // Extract class methods
            sourceFile.getClasses().forEach(c => {
                c.getMethods().forEach(m => {
                    const name = m.getName();
                    if (name) functions.add(name);
                });
            });

            // Extract variable functions and exported constants
            sourceFile.getVariableDeclarations().forEach(v => {
                const isExported = v.isExported() || v.getVariableStatement()?.isExported();
                const init = v.getInitializer();
                const isFunction = init && (init.getKind() === SyntaxKind.ArrowFunction || init.getKind() === SyntaxKind.FunctionExpression);
                
                if (isFunction || isExported) {
                    functions.add(v.getName());
                }
            });

            // Extract Interfaces
            sourceFile.getInterfaces().forEach(i => {
                const name = i.getName();
                if (name) functions.add(name);
            });

            // Extract Type Aliases
            sourceFile.getTypeAliases().forEach(t => {
                const name = t.getName();
                if (name) functions.add(name);
            });

            // Extract Exports
            sourceFile.getExportSymbols().forEach(s => {
                exports.add(s.getName());
            });

            // AST Extraction for Function Usages (PropertyAccess and Identifiers)
            sourceFile.getDescendantsOfKind(SyntaxKind.PropertyAccessExpression).forEach(prop => {
                functionCalls.add(prop.getName());
            });
            sourceFile.getDescendantsOfKind(SyntaxKind.Identifier).forEach(ident => {
                functionCalls.add(ident.getText());
            });

            indexData.push({
                filePath: file,
                fileName: path.basename(file),
                functions: Array.from(functions),
                exports: Array.from(exports),
                functionCalls: Array.from(functionCalls)
            });

            // Extremely important: free memory to prevent OOM on large monorepos
            project.removeSourceFile(sourceFile);

        } catch (error) {
            console.error(`Error parsing ${file}:`, error);
        }

        // Simple progress log
        if ((i + 1) % 50 === 0) {
            console.log(`Parsed ${i + 1} / ${files.length} files...`);
        }
    }

    writeIndex(indexData);
    console.log(`AST Indexing complete. Indexed ${indexData.length} files.`);
}

// Allow running directly
if (require.main === module) {
    const targetDir = process.argv[2] || path.resolve(__dirname, '../../');
    indexProject(targetDir);
}
