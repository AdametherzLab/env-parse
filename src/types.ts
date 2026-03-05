/**
 * Supported value types in parsed environment variables.
 */
export type EnvValue = string | number | boolean | readonly string[];

/**
 * Result map of parsed environment variables.
 * Keys are variable names, values are the parsed/coerced values.
 */
export interface ParseResult {
  readonly [key: string]: EnvValue;
}

/**
 * Options for controlling the parser behavior.
 */
export interface ParseOptions {
  /**
   * File encoding to use when reading the .env file.
   * @default "utf-8"
   */
  readonly encoding?: BufferEncoding;

  /**
   * Whether to override existing process.env values.
   * @default false
   */
  readonly override?: boolean;

  /**
   * Whether to enable variable interpolation (${VAR} syntax).
   * @default true
   */
  readonly interpolate?: boolean;

  /**
   * Whether to expand environment variables in values.
   * @default true
   */
  readonly expand?: boolean;

  /**
   * Path to the .env file to parse.
   * If not provided, will look for .env in current directory.
   */
  readonly path?: string;

  /**
   * Whether to skip lines that fail to parse.
   * @default false
   */
  readonly skipInvalidLines?: boolean;

  /**
   * Whether to treat lines starting with # as comments.
   * @default true
   */
  readonly comments?: boolean;

  /**
   * Custom function to parse individual lines.
   * Receives raw line string, returns key-value tuple or null to skip.
   */
  readonly lineParser?: LineParser;
}

/**
 * Function signature for custom line parsing.
 * @param line - Raw line content from .env file
 * @returns Tuple of [key, value] or null if line should be skipped
 */
export type LineParser = (
  line: string
) => readonly [string, string] | null;

/**
 * Options for type coercion behavior.
 */
export interface CoercionOptions {
  /**
   * Whether to automatically coerce values to appropriate types.
   * @default true
   */
  readonly coerce?: boolean;

  /**
   * Whether to coerce boolean strings ("true", "false", "1", "0") to actual booleans.
   * @default true
   */
  readonly coerceBooleans?: boolean;

  /**
   * Whether to coerce numeric strings to numbers.
   * @default true
   */
  readonly coerceNumbers?: boolean;

  /**
   * Whether to coerce array-like strings to arrays.
   * @default true
   */
  readonly coerceArrays?: boolean;

  /**
   * Custom array delimiter for parsing array values.
   * @default ","
   */
  readonly arrayDelimiter?: string;

  /**
   * Whether to trim whitespace from values before coercion.
   * @default true
   */
  readonly trimWhitespace?: boolean;

  /**
   * Custom coercion functions for specific keys.
   * Key is the environment variable name, value is the coercion function.
   */
  readonly customCoercions?: Readonly<Record<string, (raw: string) => EnvValue>>;
}

/**
 * Unified configuration combining parse and coercion options.
 */
export interface EnvParserConfig extends ParseOptions, CoercionOptions {}

/**
 * Discriminated union of all parse error types.
 */
export type ParseError =
  | FileNotFoundError
  | InvalidSyntaxError
  | InterpolationError
  | CoercionError
  | ReadError;

/**
 * Error thrown when the .env file cannot be found.
 */
export interface FileNotFoundError {
  readonly type: "FILE_NOT_FOUND";
  readonly message: string;
  readonly path: string;
}

/**
 * Error thrown when the .env file cannot be read.
 */
export interface ReadError {
  readonly type: "READ_ERROR";
  readonly message: string;
  readonly path: string;
  readonly cause: string;
}

/**
 * Error thrown when the .env file contains invalid syntax.
 */
export interface InvalidSyntaxError {
  readonly type: "INVALID_SYNTAX";
  readonly message: string;
  readonly line: number;
  readonly content: string;
}

/**
 * Error thrown when variable interpolation fails.
 */
export interface InterpolationError {
  readonly type: "INTERPOLATION_ERROR";
  readonly message: string;
  readonly variable: string;
  readonly value: string;
}

/**
 * Error thrown when type coercion fails.
 */
export interface CoercionError {
  readonly type: "COERCION_ERROR";
  readonly message: string;
  readonly value: string;
  readonly targetType: string;
}

/**
 * Result of parsing a single line.
 */
export interface LineParseResult {
  readonly key: string;
  readonly value: string;
  readonly raw: string;
  readonly lineNumber: number;
}

/**
 * Statistics about the parsed file.
 */
export interface ParseStats {
  readonly totalLines: number;
  readonly parsedLines: number;
  readonly skippedLines: number;
  readonly commentLines: number;
  readonly errorCount: number;
}

/**
 * Extended parse result including statistics.
 */
export interface ParseResultWithStats {
  readonly result: ParseResult;
  readonly stats: ParseStats;
  readonly errors: readonly ParseError[];
}