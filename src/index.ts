import * as fs from "fs";
import * as path from "path";

import type {
  EnvValue,
  ParseResult,
  ParseOptions,
  LineParser,
  CoercionOptions,
  EnvParserConfig,
  ParseError,
  FileNotFoundError,
  ReadError,
  InvalidSyntaxError,
  InterpolationError,
  CoercionError,
  LineParseResult,
  ParseStats,
  ParseResultWithStats,
} from "./types.js";

import {
  tokenizeLine,
  interpolateValue,
  coerceValue as coerceValueFromParser,
  parseEnvContent,
  parseEnvString,
} from "./parser.js";

import {
  coerceBool,
  coerceNumber,
  coerceArray,
  coerceValue as coerceValueFromUtils,
  applyDefaults,
  validateRequired,
  validateRequiredErrors,
} from "./utils.js";

// Re-export all types
export type {
  EnvValue,
  ParseResult,
  ParseOptions,
  LineParser,
  CoercionOptions,
  EnvParserConfig,
  ParseError,
  FileNotFoundError,
  ReadError,
  InvalidSyntaxError,
  InterpolationError,
  CoercionError,
  LineParseResult,
  ParseStats,
  ParseResultWithStats,
};

// Re-export parser functions
export {
  tokenizeLine,
  interpolateValue,
  coerceValueFromParser as coerceValue,
  parseEnvContent,
  parseEnvString,
};

// Re-export utils functions
export {
  coerceBool,
  coerceNumber,
  coerceArray,
  coerceValueFromUtils as coerceValueWithKey,
  applyDefaults,
  validateRequired,
  validateRequiredErrors,
};

/**
 * Parse a raw .env string into a typed object.
 * This is the main convenience function for parsing env content directly.
 *
 * @param content - Raw .env file content as a string
 * @param options - Optional configuration options for parsing
 * @returns Parsed environment variables as key-value pairs
 * @example
 * const env = parseEnv("DB_HOST=localhost\nDB_PORT=5432");
 * // { DB_HOST: "localhost", DB_PORT: 5432 }
 */
export function parseEnv(content: string, options?: Partial<ParseOptions & CoercionOptions>): ParseResult {
  const mergedOptions = {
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
    override: false,
    ...options,
  } satisfies EnvParserConfig;

  return parseEnvContent(content, mergedOptions).result;
}

/**
 * Parse a .env file from the filesystem.
 * Reads the file synchronously and delegates to parseEnv.
 *
 * @param filePath - Absolute or relative path to the .env file
 * @param options - Optional configuration options for parsing
 * @returns Parsed environment variables as key-value pairs
 * @throws {Error} If the file does not exist or cannot be read
 * @example
 * const env = parseEnvFile("./.env");
 * // { DATABASE_URL: "postgres://localhost:5432/mydb" }
 */
export function parseEnvFile(filePath: string, options?: Partial<ParseOptions & CoercionOptions>): ParseResult {
  const resolvedPath = path.resolve(filePath);

  if (!fs.existsSync(resolvedPath)) {
    throw new Error(`Environment file not found: ${resolvedPath}`);
  }

  const encoding = options?.encoding ?? "utf-8";
  let content: string;

  try {
    content = fs.readFileSync(resolvedPath, encoding);
  } catch (cause) {
    const err = cause as Error;
    throw new Error(`Failed to read environment file: ${resolvedPath}: ${err.message}`);
  }

  return parseEnv(content, options);
}