# env-parse

[![CI](https://github.com/AdametherzLab/env-parse/actions/workflows/ci.yml/badge.svg)](https://github.com/AdametherzLab/env-parse/actions) [![TypeScript](https://img.shields.io/badge/TypeScript-strict-blue)](https://www.typescriptlang.org/) [![License: MIT](https://img.shields.io/badge/License-MIT-yellow.svg)](LICENSE)

#  TypeScript .env file parser

Parse .env files into fully typed objects with support for variable interpolation, type coercion, and robust error handling — no dependencies, just pure TypeScript power.

## Features

- ✅ **Type coercion** — Automatically convert strings to booleans, numbers, and arrays
- ✅ **Variable interpolation** — Reference other env vars with `${VAR}` syntax
- ✅ **Multiline values** — Support for quoted multiline strings
- ✅ **Comments** — Full comment support with `#` prefix
- ✅ **Zero dependencies** — Built with 100% native TypeScript

## Installation

```bash
npm install @adametherzlab/env-parse
```

```bash
bun add @adametherzlab/env-parse
```

## Quick Start

```typescript
// REMOVED external import: import { parseEnv, parseEnvFile } from "@adametherzlab/env-parse";

// Parse from a string
const env = parseEnv(`
  DB_HOST=localhost
  DB_PORT=5432
  DEBUG=true
  TAGS=api,backend,production
`);

console.log(env.DB_HOST);   // "localhost"
console.log(env.DB_PORT);  // 5432 (number!)
console.log(env.DEBUG);    // true (boolean!)
console.log(env.TAGS);     // ["api", "backend", "production"] (array!)

// Or parse directly from a file
const config = parseEnvFile("./.env");
```

## API Reference

### Core Functions

#### `parseEnv(content: string, options?: Partial<ParseOptions & CoercionOptions>): ParseResult`

Parse a raw .env string into a typed object. This is the main convenience function.

```typescript
const env = parseEnv("PORT=3000\nDEBUG=true");
// { PORT: 3000, DEBUG: true }
```

#### `parseEnvFile(filePath: string, options?: Partial<ParseOptions & CoercionOptions>): ParseResult`

Parse a .env file from the filesystem. Throws if file doesn't exist.

```typescript
const env = parseEnvFile("./.env");
// { DATABASE_URL: "postgres://..." }
```

#### `coerceValue(raw: string, key: string, options?: CoercionOptions): EnvValue`

```typescript
coerceValue("true", "DEBUG");     // true
coerceValue("42", "PORT");        // 42
coerceValue("a,b,c", "TAGS");     // ["a", "b", "c"]
coerceValue("hello", "NAME");     // "hello"
```

#### `applyDefaults(env: ParseResult, defaults: Partial<ParseResult>): ParseResult`

```typescript
const env = { PORT: "3000" };
const defaults = { PORT: "8080", NODE_ENV: "development" };
applyDefaults(env, defaults);
// { PORT: "3000", NODE_ENV: "development" }
```

#### `validateRequired(env: ParseResult, required: readonly string[]): void`

```typescript
const env = { PORT: "3000" };
validateRequired(env, ["PORT", "DATABASE_URL"]);
// Throws: Missing required environment variables: DATABASE_URL
```

#### `validateRequiredErrors(env: ParseResult, required: readonly string[]): ParseError[]`

Same as `validateRequired` but returns errors instead of throwing.

```typescript
const env = { PORT: "3000" };
const errors = validateRequiredErrors(env, ["PORT", "DATABASE_URL"]);
// [{ type: "MISSING_REQUIRED", key: "DATABASE_URL", message: "..." }]
```

### Utility Functions

#### `coerceBool(raw: string): boolean`

Convert string to boolean.

```typescript
coerceBool("true");   // true
coerceBool("1");      // true
coerceBool("yes");    // true
coerceBool("false");  // false
coerceBool("0");      // false
coerceBool("no");     // false
```

#### `coerceNumber(raw: string): number`

Convert string to number.

```typescript
coerceNumber("42");      // 42
coerceNumber("3.14");    // 3.14
coerceNumber("-10");     // -10
```

#### `coerceArray(raw: string, delimiter?: string): readonly string[]`

Convert comma-separated string to array.

```typescript
coerceArray("a,b,c");                    // ["a", "b", "c"]
coerceArray("one|two|three", "|");       // ["one", "two", "three"]
```

#### `tokenizeLine(line: string, lineNumber: number): LineParseResult | null`

Tokenize a single .env line. Returns parsed result or null for empty/comments.

#### `interpolateValue(value: string, env: ParseResult, lineNumber: number): string`

Interpolate `${VAR}` references in a value using already-parsed keys.

#### `parseEnvContent(content: string, options: EnvParserConfig): ParseResultWithStats`

Lower-level parser returning stats and errors along with result.

#### `parseEnvString(content: string, options?: Partial<EnvParserConfig>): ParseResult`

### Types

#### `EnvValue`

```typescript
export type EnvValue = string | number | boolean | readonly string[];
```

#### `ParseResult`

```typescript
export interface ParseResult {
  readonly [key: string]: EnvValue;
}
```

#### `ParseOptions`

| Option | Type | Default | Description |
|--------|------|---------|-------------|
| `coerce` | `boolean` | `true` | Enable type coercion |
| `coerceBooleans` | `boolean` | `true` | Coerce to boolean |
| `coerceNumbers` | `boolean` | `true` | Coerce to number |
| `coerceArrays` | `boolean` | `true` | Coerce to array |
| `arrayDelimiter` | `string` | `","` | Delimiter for array splitting |
| `trimWhitespace` | `boolean` | `true` | Trim whitespace from values |
| `interpolate` | `boolean` | `true` | Enable `${VAR}` interpolation |
| `expand` | `boolean` | `true` | Expand nested variables |
| `comments` | `boolean` | `true` | Parse `#` comments |
| `skipInvalidLines` | `boolean` | `false` | Skip lines with errors |
| `override` | `boolean` | `false` | Allow duplicate keys |

#### `CoercionOptions`

| Option | Type | Default | Description |
|--------|------|---------|-------------|
| `coerce` | `boolean` | `true` | Enable type coercion |
| `coerceBooleans` | `boolean` | `true` | Coerce truthy/falsy to boolean |
| `coerceNumbers` | `boolean` | `true` | Coerce numeric strings to number |
| `coerceArrays` | `boolean` | `true` | Split comma-separated to array |
| `arrayDelimiter` | `string` | `","` | Character to split arrays on |

## .env Syntax Guide

### Comments

Lines starting with `#` are treated as comments:

```bash
# This is a comment
DB_HOST=localhost  # Inline comment also works
```

### Quoted Values

```bash
GREETING="Hello World"
```

### Multiline Values

Use double quotes with `\n` for multiline strings:

```bash
DESCRIPTION="This is a multiline\nstring value"
```

### Variable Interpolation

Reference other environment variables:

```bash
BASE_URL=https://api.example.com
API_URL="${BASE_URL}/v1"
DATABASE_URL="${DB_HOST}:${DB_PORT}"
```

### Type Coercion

| Input | Output |
|-------|--------|
| `true`, `1`, `yes` | `true` (boolean) |
| `false`, `0`, `no` | `false` (boolean) |
| `42`, `3.14`, `-10` | `42` (number) |
| `a,b,c` | `["a", "b", "c"]` (array) |
| `hello` | `"hello"` (string) |

## Error Handling

```typescript
// REMOVED external import: import { parseEnvFile, FileNotFoundError, InvalidSyntaxError } from "@adametherzlab/env-parse";

try {
  const env = parseEnvFile("./.env");
} catch (err) {
  if (err instanceof FileNotFoundError) {
    console.error("File missing:", err.path);
  } else if (err instanceof InvalidSyntaxError) {
    console.error("Syntax error on line", err.line, err.message);
  }
}
```

Error types:
- `FileNotFoundError` — .env file doesn't exist
- `ReadError` — Cannot read the file
- `InvalidSyntaxError` — Malformed line in the file
- `InterpolationError` — Variable reference failed
- `CoercionError` — Type conversion failed
- `MissingRequiredError` — Required key not present

## Advanced Usage

```typescript
import { 
  parseEnvFile, 
  applyDefaults, 
  validateRequired,
  coerceBool 
} from "@adametherzlab/env-parse";

// Define defaults
const defaults = {
  PORT: "8080",
  NODE_ENV: "development",
  DEBUG: "false",
  ALLOWED_HOSTS: "localhost"
};

// Parse with custom options
const env = parseEnvFile("./.env", {
  coerce: true,
  arrayDelimiter: ","
});

// Apply defaults (only adds missing keys)
const final = applyDefaults(env, defaults);

// Validate required keys
validateRequired(final, ["DATABASE_URL", "PORT"]);

// Use with type safety
const isDebug = coerceBool(String(final.DEBUG));
if (isDebug) {
  console.log("Debug mode enabled");
}
```

## Contributing

See [CONTRIBUTING.md](CONTRIBUTING.md)

## License

MIT © [AdametherzLab](https://github.com/AdametherzLab)