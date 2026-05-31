# Code Intelligence

A lightweight TypeScript code intelligence toolkit for indexing a repository, searching code by keyword, extracting symbol context, and tracing caller paths.

## Purpose

This repo is designed to support AI-driven code exploration. It builds a simple searchable index over source files and provides three CLI commands:

- `ai-search` to find relevant files for a query
- `ai-get` to extract the definition or usage context of a symbol in a file
- `ai-trace` to discover caller relationships for a function name

## Project Structure

- `src/cli.ts` — command-line entry point and dispatcher
- `src/indexer.ts` — scans source files and writes an AST-derived index
- `src/search.ts` — loads the index and ranks matches for queries
- `src/contextBuilder.ts` — extracts code context or definitions from a target file
- `src/tracer.ts` — builds a caller trace tree for a function name
- `src/utils.ts` — file system helpers for index storage
- `package.json` — scripts and dependencies

## Data Storage

The index is saved to `data/codeIndex.json`.

Index contents per file include:

- `filePath`
- `fileName`
- `functions`
- `exports`
- `functionCalls`

This index is created by parsing TypeScript/JavaScript files and extracting AST symbols.

## CLI Usage

### 1. `npm run index`

Builds the code index from a target directory.

```bash
npm run index -- /path/to/codebase
```

If no path is provided, the indexer uses the default repository root.

### 2. `npm run ai-search -- "query"`

Searches the index and returns matching files.

Examples:

```bash
npm run ai-search -- "payment service"
npm run ai-search -- "calculateTotal"
```

The search logic:

- detects query mode (exact identifier, mixed, broad semantic)
- scores files by matches on functions, calls, exports, and filename
- boosts architectural files like `service`, `controller`, and `orchestrator`
- returns the top results as JSON

### 3. `npm run ai-get -- "path/or/filename" "keyword"`

Fetches code context for a symbol in a file.

Example:

```bash
npm run ai-get -- "src/payments.ts" "processPayment"
```

Behavior:

- if the file path does not exist, it tries a fuzzy lookup from the index
- searches the file for a symbol definition first
- if a definition is found, returns the full code block
- otherwise, returns up to 5 usage snippets with surrounding lines

### 4. `npm run ai-trace -- "functionName"`

Builds a caller trace tree for the named function.

Example:

```bash
npm run ai-trace -- "handleRequest"
```

Trace behavior:

- loads the index and finds files that call the function but do not define it
- uses `ts-morph` to identify the enclosing caller function or method
- recursively builds a trace up to depth 3
- prints a readable tree showing call relationships

## How It Works

### Indexing

- `src/indexer.ts` scans `**/*.{js,ts,tsx}`
- ignores `node_modules`, `dist`, and `build`
- parses each file with `ts-morph`
- collects:
  - function definitions
  - class methods
  - exported symbols
  - identifier usage tokens
- stores results in `data/codeIndex.json`

### Searching

- `src/search.ts` reads the index
- supports exact and fuzzy search logic
- ranks by symbol definitions, calls, exports, and file metadata
- returns results containing file path, filename, score, and match hints

### Context Extraction

- `src/contextBuilder.ts` reads a specific file
- tries regex patterns for definitions and class/method signatures
- extracts brace-balanced blocks for precise definitions
- falls back to usage snippets if no definition is found

### Call Tracing

- `src/tracer.ts` reads the index
- finds files that call a function name
- uses AST analysis to find the caller function containing that call
- recursively discovers higher-level callers
- formats a tree output for inspection

## Notes for AI

This repo is structured to make code exploration easy for a downstream agent. The index is the central source of truth, and the CLI commands are thin wrappers around search, context extraction, and trace logic.

When adding new features, focus on:

- improving index accuracy (better AST symbol extraction)
- adding more query understanding in `search.ts`
- improving symbol matching in `contextBuilder.ts`
- making trace depth and output more robust in `tracer.ts`

## Next Feature Ideas

Possible enhancements:

- support deeper trace chains and cycle detection
- add `ai-find` for exact symbol search across all files
- add `ai-doc` to summarize a file or function
- improve fuzzy matching with token similarity
- store more metadata like imports, exports, and comments

---

The README is written so an AI can immediately understand the repo layout, command behavior, and where to extend the system.
