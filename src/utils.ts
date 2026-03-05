import type { EnvValue } from "./types.js";
import type { CoercionOptions } from "./types.js";
import type { ParseResult } from "./types.js";
import type { ParseError } from "./types.js";

/**
 * Coercion options with defaults applied.
 */
interface ResolvedCoercionOptions {
  readonly coerce: boolean;
  readonly coerceBooleans: boolean;
  readonly coerceNumbers: boolean;
  readonly coerceArrays: boolean;
  readonly arrayDelimiter: string;
  readonly trimWhitespace: boolean;
  readonly customCoercions: Readonly<Record<string, (raw: string) => EnvValue>>;
}

/**
 * Resolve coercion options with default values.
 */
function resolveOptions(options?: CoercionOptions): ResolvedCoercionOptions {
  const defaults: ResolvedCoercionOptions = {
    coerce: true,
    coerceBooleans: true,
    coerceNumbers: true,
    coerceArrays: true,
    arrayDelimiter: ",",
    trimWhitespace: true,
    customCoercions: {},
  };

  if (!options) return defaults;

  return {
    coerce: options.coerce ?? defaults.coerce,
    coerceBooleans: options.coerceBooleans ?? defaults.coerceBooleans,
    coerceNumbers: options.coerceNumbers ?? defaults.coerceNumbers,
    coerceArrays: options.coerceArrays ?? defaults.coerceArrays,
    arrayDelimiter: options.arrayDelimiter ?? defaults.arrayDelimiter,
    trimWhitespace: options.trimWhitespace ?? defaults.trimWhitespace,
    customCoercions: options.customCoercions ?? defaults.customCoercions,
  };
}

/**
 * Coerce a string value to a boolean.
 * Handles common truthy/falsy representations.
 *
 * @param raw - The raw string value to coerce
 * @returns The coerced boolean value
 * @example
 * coerceBool("true")   // true
 * coerceBool("1")      // true
 * coerceBool("yes")    // true
 * coerceBool("false")  // false
 * coerceBool("0")      // false
 * coerceBool("no")     // false
 */
export function coerceBool(raw: string): boolean {
  const normalized = raw.toLowerCase().trim();
  const truthyValues = ["true", "1", "yes", "on", "enabled"];
  const falsyValues = ["false", "0", "no", "off", "disabled", ""];

  if (truthyValues.includes(normalized)) return true;
  if (falsyValues.includes(normalized)) return false;

  // For unrecognized values, throw a descriptive error
  throw new Error(`Cannot coerce "${raw}" to boolean. Use true/false, 1/0, yes/no, on/off, or enabled/disabled.`);
}

/**
 * Coerce a string value to a number.
 * Supports integers and floating-point numbers.
 *
 * @param raw - The raw string value to coerce
 * @returns The coerced number value
 * @example
 * coerceNumber("42")      // 42
 * coerceNumber("3.14")    // 3.14
 * coerceNumber("-10")     // -10
 */
export function coerceNumber(raw: string): number {
  const trimmed = raw.trim();
  const num = Number(trimmed);

  if (Number.isNaN(num)) {
    throw new Error(`Cannot coerce "${raw}" to number: not a valid number`);
  }

  if (!Number.isFinite(num)) {
    throw new Error(`Cannot coerce "${raw}" to number: value is infinite or too large`);
  }

  return num;
}

/**
 * Coerce a string value to an array of strings.
 * Splits on the configured delimiter and trims each element.
 *
 * @param raw - The raw string value to coerce
 * @param delimiter - The delimiter to split on (default: ",")
 * @returns Array of trimmed string values
 * @example
 * coerceArray("a,b,c")           // ["a", "b", "c"]
 * coerceArray("1, 2, 3", ",")    // ["1", "2", "3"]
 * coerceArray("one|two|three", "|") // ["one", "two", "three"]
 */
export function coerceArray(raw: string, delimiter: string = ","): readonly string[] {
  if (raw.trim() === "") return [];

  const parts = raw.split(delimiter);
  return parts.map((part) => part.trim()).filter((part) => part !== "");
}

/**
 * Coerce a raw string value to the most appropriate EnvValue type.
 * Attempts to detect and convert to boolean, number, or array based on content.
 *
 * @param raw - The raw string value from the env file
 * @param key - The environment variable key (for custom coercion lookup)
 * @param options - Coercion configuration options
 * @returns The coerced value in the appropriate type
 * @throws {Error} If coercion fails for the detected type
 * @example
 * coerceValue("true", "DEBUG")     // true (boolean)
 * coerceValue("42", "PORT")        // 42 (number)
 * coerceValue("a,b,c", "TAGS")     // ["a", "b", "c"] (array)
 * coerceValue("hello", "NAME")     // "hello" (string)
 */
export function coerceValue(raw: string, key: string, options?: CoercionOptions): EnvValue {
  const opts = resolveOptions(options);

  if (!opts.coerce) {
    return raw;
  }

  // Check for custom coercion first
  if (opts.customCoercions[key]) {
    return opts.customCoercions[key](raw);
  }

  let value = raw;
  if (opts.trimWhitespace) {
    value = value.trim();
  }

  // Try boolean coercion
  if (opts.coerceBooleans) {
    const lower = value.toLowerCase();
    if (
      lower === "true" ||
      lower === "false" ||
      lower === "1" ||
      lower === "0" ||
      lower === "yes" ||
      lower === "no" ||
      lower === "on" ||
      lower === "off" ||
      lower === "enabled" ||
      lower === "disabled"
    ) {
      return coerceBool(value);
    }
  }

  // Try number coercion
  if (opts.coerceNumbers) {
    const trimmed = value.trim();
    if (trimmed !== "" && !isNaN(Number(trimmed)) && Number.isFinite(Number(trimmed))) {
      // Only coerce if it looks like a pure number (not mixed with text)
      if (/^-?\d+(\.\d+)?$/.test(trimmed)) {
        return coerceNumber(value);
      }
    }
  }

  // Try array coercion
  if (opts.coerceArrays) {
    const trimmed = value.trim();
    if (trimmed.startsWith("[") && trimmed.endsWith("]")) {
      // Handle bracket notation: [a,b,c]
      const inner = trimmed.slice(1, -1);
      return coerceArray(inner, opts.arrayDelimiter);
    }
    if (trimmed.includes(opts.arrayDelimiter)) {
      return coerceArray(value, opts.arrayDelimiter);
    }
  }

  // Default to string
  return value;
}

/**
 * Apply default values to a parsed environment map.
 * Merges defaults into the existing result, only adding missing keys.
 *
 * @param env - The parsed environment variables
 * @param defaults - Map of default values to apply
 * @returns New ParseResult with defaults merged in
 * @example
 * const env = { PORT: "3000" };
 * const defaults = { PORT: "8080", NODE_ENV: "development" };
 * applyDefaults(env, defaults); // { PORT: "3000", NODE_ENV: "development" }
 */
export function applyDefaults(
  env: ParseResult,
  defaults: Readonly<Record<string, EnvValue>>
): ParseResult {
  const result: ParseResult = { ...env };

  for (const [key, defaultValue] of Object.entries(defaults)) {
    if (!(key in result)) {
      result[key] = defaultValue;
    }
  }

  return result;
}

/**
 * Validate that all required environment variables are present.
 * Throws an error if any required keys are missing.
 *
 * @param env - The parsed environment variables
 * @param required - Array of required key names
 * @throws {Error} If any required keys are missing
 * @example
 * const env = { PORT: "3000", HOST: "localhost" };
 * validateRequired(env, ["PORT", "HOST", "DATABASE_URL"]);
 * // Throws: Missing required environment variables: DATABASE_URL
 */
export function validateRequired(env: ParseResult, required: readonly string[]): void {
  const missing: string[] = [];

  for (const key of required) {
    if (!(key in env) || env[key] === undefined || env[key] === "") {
      missing.push(key);
    }
  }

  if (missing.length > 0) {
    throw new Error(
      `Missing required environment variable${missing.length > 1 ? "s" : ""}: ${missing.join(", ")}`
    );
  }
}

/**
 * Validate that all required environment variables are present.
 * Returns an array of errors instead of throwing.
 *
 * @param env - The parsed environment variables
 * @param required - Array of required key names
 * @returns Array of ParseError objects for missing keys
 * @example
 * const env = { PORT: "3000" };
 * const errors = validateRequired(env, ["PORT", "DATABASE_URL"]);
 * // errors = [{ type: "MISSING_REQUIRED", key: "DATABASE_URL", message: "..." }]
 */
export function validateRequiredErrors(
  env: ParseResult,
  required: readonly string[]
): readonly ParseError[] {
  const errors: ParseError[] = [];

  for (const key of required) {
    if (!(key in env) || env[key] === undefined || env[key] === "") {
      errors.push({
        type: "MISSING_REQUIRED" as const,
        key,
        message: `Missing required environment variable: ${key}`,
      });
    }
  }

  return errors;
}