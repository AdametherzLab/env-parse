import * as fs from "fs";
import * as path from "path";
import type {
  EnvValue,
  ParseOptions,
  ParseResult,
  ParseError,
  LineParseResult,
  CoercionOptions,
  EnvParserConfig,
  FileNotFoundError,
  ReadError,
  InvalidSyntaxError,
  InterpolationError,
  CoercionError,
  ParseStats,
  ParseResultWithStats,
} from "./types.js";

/**
 * Tokenize a single line from a .env file.
 * Handles comments, quoted strings, and key-value extraction.
 * @param line - Raw line string to tokenize
 * @param lineNumber - Current line number for error reporting
 * @returns Parsed line result or null if line should be skipped
 */
export function tokenizeLine(line: string, lineNumber: number): LineParseResult | null {
  const trimmed = line.trim();

  // Skip empty lines
  if (!trimmed) {
    return null;
  }

  // Handle single-line comments (only if at start of line)
  if (trimmed.startsWith("#")) {
    return null;
  }

  // Find the first equals sign to split key and value
  const eqIndex = trimmed.indexOf("=");
  if (eqIndex === -1) {
    throw new Error(`Missing '=' in line ${lineNumber}`);
  }

  const key = trimmed.slice(0, eqIndex).trim();
  let rawValue = trimmed.slice(eqIndex + 1);

  // Validate key
  if (!key) {
    throw new Error(`Empty key at line ${lineNumber}`);
  }

  if (!/^[a-zA-Z_][a-zA-Z0-9_]*$/.test(key)) {
    throw new Error(`Invalid key '${key}' at line ${lineNumber}: must start with letter or underscore`);
  }

  // Handle inline comments (only for unquoted values)
  const commentIndex = rawValue.indexOf(" #");
  if (commentIndex !== -1 && !rawValue.startsWith('"') && !rawValue.startsWith("'")) {
    rawValue = rawValue.slice(0, commentIndex);
  }

  // Parse the value
  const value = parseValue(rawValue, lineNumber);

  return { key, value, raw: rawValue, lineNumber };
}

/**
 * Parse a value string, handling quotes and escape sequences.
 * @param rawValue - Raw value string to parse
 * @param lineNumber - Line number for error reporting
 * @returns Parsed value string
 */
function parseValue(rawValue: string, lineNumber: number): string {
  const trimmed = rawValue.trim();

  // Handle empty value
  if (!trimmed) {
    return "";
  }

  // Single-quoted string - no interpolation, no escape sequences
  if (trimmed.startsWith("'") && trimmed.endsWith("'") && trimmed.length >= 2) {
    return trimmed.slice(1, -1);
  }

  // Double-quoted string - supports interpolation and escape sequences
  if (trimmed.startsWith('"') && trimmed.endsWith('"') && trimmed.length >= 2) {
    return parseDoubleQuotedValue(trimmed.slice(1, -1), lineNumber);
  }

  // Unquoted value - trim trailing comments
  return trimmed;
}

/**
 * Parse a double-quoted value with escape sequences and interpolation.
 * @param content - Content between quotes
 * @param lineNumber - Line number for error reporting
 * @returns Parsed value string
 */
function parseDoubleQuotedValue(content: string, lineNumber: number): string {
  let result = "";
  let i = 0;

  while (i < content.length) {
    const char = content[i];

    // Escape sequences
    if (char === "\\" && i + 1 < content.length) {
      const next = content[i + 1];
      switch (next) {
        case "n":
          result += "\n";
          break;
        case "t":
          result += "\t";
          break;
        case "r":
          result += "\r";
          break;
        case "\\":
          result += "\\";
          break;
        case '"':
          result += '"';
          break;
        case "$":
          result += "$";
          break;
        default:
          result += next;
      }
      i += 2;
      continue;
    }

    // Interpolation - handled later in interpolateValues
    if (char === "$" && content[i + 1] === "{") {
      const endIndex = content.indexOf("}", i);
      if (endIndex === -1) {
        throw new Error(`Unclosed interpolation at line ${lineNumber}`);
      }
      result += content.slice(i, endIndex + 1);
      i = endIndex + 1;
      continue;
    }

    result += char;
    i++;
  }

  return result;
}

/**
 * Interpolate variables in values using already-parsed keys.
 * @param value - Value string potentially containing ${VAR} syntax
 * @param env - Already-parsed environment variables
 * @param lineNumber - Line number for error reporting
 * @returns Interpolated value string
 */
export function interpolateValue(
  value: string,
  env: Readonly<Record<string, string>>,
  lineNumber: number
): string {
  return value.replace(/\$\{([a-zA-Z_][a-zA-Z0-9_]*)\}/g, (match, varName) => {
    if (!(varName in env)) {
      throw new Error(`Undefined variable '${varName}' referenced at line ${lineNumber}`);
    }
    return env[varName];
  });
}

/**
 * Coerce a string value to its typed equivalent.
 * @param raw - Raw string value
 * @param options - Coercion options
 * @returns Coerced value
 */
export function coerceValue(raw: string, options: CoercionOptions): EnvValue {
  const trimmed = options.trimWhitespace ? raw.trim() : raw;

  // Custom coercion
  if (options.customCoercions) {
    for (const [key, fn] of Object.entries(options.customCoercions)) {
      if (key === trimmed) {
        return fn(trimmed);
      }
    }
  }

  // Boolean coercion
  if (options.coerceBooleans) {
    const lower = trimmed.toLowerCase();
    if (lower === "true" || lower === "yes" || lower === "1") {
      return true;
    }
    if (lower === "false" || lower === "no" || lower === "0") {
      return false;
    }
  }

  // Number coercion
  if (options.coerceNumbers && trimmed !== "" && !isNaN(Number(trimmed))) {
    return Number(trimmed);
  }

  // Array coercion
  if (options.coerceArrays && trimmed.startsWith("[") && trimmed.endsWith("]")) {
    const inner = trimmed.slice(1, -1);
    const items = inner.split(options.arrayDelimiter || ",").map((s) => s.trim());
    return items.filter((s) => s.length > 0);
  }

  return trimmed;
}

/**
 * Parse .env content into a typed result object.
 * @param content - Raw .env file content
 * @param options - Parse options
 * @returns Parse result with stats and errors
 */
export function parseEnvContent(
  content: string,
  options: EnvParserConfig
): ParseResultWithStats {
  const lines = content.split(/\r?\n/);
  const result: ParseResult = {};
  const errors: ParseError[] = [];
  const rawEnv: Record<string, string> = {};

  let parsedLines = 0;
  let skippedLines = 0;
  let commentLines = 0;

  // Handle multiline continuation
  let buffer: { key: string; lineNumber: number } | null = null;

  for (let i = 0; i < lines.length; i++) {
    const lineNumber = i + 1;
    const line = lines[i];

    // Check for multiline continuation
    if (buffer) {
      // Triple-quoted multiline: ends with """
      if (line.trim().endsWith('"""')) {
        const startContent = buffer.key;
        const endContent = line.trim().slice(0, -3);
        rawEnv[startContent] = (rawEnv[startContent] || "") + "\n" + endContent;
        buffer = null;
        parsedLines++;
        continue;
      }

      // Backslash continuation
      if (line.trim().endsWith("\\")) {
        rawEnv[buffer.key] = (rawEnv[buffer.key] || "") + "\n" + line.trim().slice(0, -1);
        continue;
      }

      // Regular continuation
      rawEnv[buffer.key] = (rawEnv[buffer.key] || "") + "\n" + line;
      buffer = null;
      parsedLines++;
      continue;
    }

    // Check for multiline start (triple quotes)
    if (line.includes('"""')) {
      const startIndex = line.indexOf('"""');
      const beforeQuote = line.slice(0, startIndex).trim();

      if (beforeQuote) {
        const eqIndex = beforeQuote.indexOf("=");
        if (eqIndex !== -1) {
          const key = beforeQuote.slice(0, eqIndex).trim();
          const valueStart = beforeQuote.slice(eqIndex + 1).trim();

          if (valueStart.startsWith('"""')) {
            const endQuoteIndex = line.lastIndexOf('"""');
            if (endQuoteIndex !== startIndex) {
              rawEnv[key] = valueStart.slice(3, -3);
            } else {
              buffer = { key, lineNumber };
            }
            parsedLines++;
            continue;
          }
        }
      }
    }

    // Regular line parsing
    try {
      const parsed = tokenizeLine(line, lineNumber);

      if (!parsed) {
        if (line.trim().startsWith("#")) {
          commentLines++;
        } else {
          skippedLines++;
        }
        continue;
      }

      // Handle backslash continuation for next line
      if (parsed.value.endsWith("\\")) {
        buffer = { key: parsed.key, lineNumber };
        rawEnv[parsed.key] = parsed.value.slice(0, -1);
        parsedLines++;
        continue;
      }

      rawEnv[parsed.key] = parsed.value;
      parsedLines++;
    } catch (err) {
      const error: ParseError = {
        type: "INVALID_SYNTAX",
        message: err instanceof Error ? err.message : "Unknown parse error",
        line: lineNumber,
        content: line,
      };
      errors.push(error);

      if (!options.skipInvalidLines) {
        throw err;
      }
      skippedLines++;
    }
  }

  // Interpolate values if enabled
  if (options.interpolate) {
    for (const [key, value] of Object.entries(rawEnv)) {
      try {
        rawEnv[key] = interpolateValue(value, rawEnv, 0);
      } catch (err) {
        const error: InterpolationError = {
          type: "INTERPOLATION_ERROR",
          message: err instanceof Error ? err.message : "Interpolation failed",
          variable: key,
          value: value,
        };
        errors.push(error);
      }
    }
  }

  // Coerce values if enabled
  if (options.coerce) {
    for (const [key, value] of Object.entries(rawEnv)) {
      try {
        result[key] = coerceValue(value, options);
      } catch (err) {
        const error: CoercionError = {
          type: "COERCION_ERROR",
          message: err instanceof Error ? err.message : "Coercion failed",
          value: value,
          targetType: "unknown",
        };
        errors.push(error);
      }
    }
  } else {
    // Keep as strings
    for (const [key, value] of Object.entries(rawEnv)) {
      result[key] = value;
    }
  }

  const stats: ParseStats = {
    totalLines: lines.length,
    parsedLines,
    skippedLines,
    commentLines,
    errorCount: errors.length,
  };

  return { result, stats, errors };
}

/**
 * Parse a .env file from a given path.
 * @param filePath - Path to the .env file
 * @param options - Parse options
 * @returns Parse result with stats and errors
 */
export function parseEnvFile(
  filePath: string,
  options: EnvParserConfig
): ParseResultWithStats {
  const resolvedPath = path.resolve(filePath);

  if (!fs.existsSync(resolvedPath)) {
    const error: FileNotFoundError = {
      type: "FILE_NOT_FOUND",
      message: `File not found: ${resolvedPath}`,
      path: resolvedPath,
    };
    throw error;
  }

  try {
    const encoding = options.encoding || "utf-8";
    const content = fs.readFileSync(resolvedPath, encoding);
    return parseEnvContent(content, options);
  } catch (err) {
    if ((err as { type?: string }).type === "FILE_NOT_FOUND") {
      throw err;
    }
    const error: ReadError = {
      type: "READ_ERROR",
      message: err instanceof Error ? err.message : "Failed to read file",
      path: resolvedPath,
      cause: err instanceof Error ? err.message : "Unknown error",
    };
    throw error;
  }
}

/**
 * Parse .env content from a string.
 * @param content - Raw .env content string
 * @param options - Parse options
 * @returns Parse result with typed values
 */
export function parseEnvString(content: string, options?: Partial<EnvParserConfig>): ParseResult {
  const defaultOptions: EnvParserConfig = {
    coerce: true,
    coerceBooleans: true,
    coerceNumbers: true,
    coerceArrays: true,
    arrayDelimiter: ",",
    trimWhitespace: true,
    interpolate: true,
    expand: true,
    comments: true,
    skipInvalidLines: false,
    ...options,
  };

  const result = parseEnvContent(content, defaultOptions);
  return result.result;
}