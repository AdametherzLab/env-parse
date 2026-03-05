import { describe, it, expect, beforeEach, afterEach } from "bun:test";
import * as fs from "fs";
import * as path from "path";
import * as os from "os";
import {
  parseEnv,
  parseEnvFile,
  coerceValue,
  coerceBool,
  coerceNumber,
  coerceArray,
  applyDefaults,
  validateRequired,
  validateRequiredErrors,
  coerceValueWithKey,
} from "../src/index";
import type { ParseResult, ParseError, EnvValue } from "../src/index";

describe("parseEnv basic parsing", () => {
  it("parses simple KEY=VALUE pairs into typed object", () => {
    const result = parseEnv("DB_HOST=localhost\nDB_PORT=5432\nDEBUG=true");
    expect(result.DB_HOST).toBe("localhost");
    expect(result.DB_PORT).toBe(5432);
    expect(result.DEBUG).toBe(true);
  });

  it("strips full-line comments starting with #", () => {
    const result = parseEnv("# This is a comment\nKEY=value\n# Another comment");
    expect(result.KEY).toBe("value");
  });

  it("handles inline comments after values", () => {
    const result = parseEnv("KEY=value # inline comment here");
    expect(result.KEY).toBe("value");
  });
});

describe("parseEnv quoted strings and escapes", () => {
  it("handles double-quoted strings with escape sequences", () => {
    const result = parseEnv('KEY="hello\\nworld"');
    expect(result.KEY).toBe("hello\nworld");
  });

  it("handles single-quoted strings literally", () => {
    const result = parseEnv("KEY='hello\\nworld'");
    expect(result.KEY).toBe("hello\\nworld");
  });

  it("handles escaped quotes inside double quotes", () => {
    const result = parseEnv('KEY="say \\"hello\\""');
    expect(result.KEY).toBe('say "hello"');
  });
});

describe("parseEnv variable interpolation", () => {
  it("interpolates ${VAR} syntax with previously defined variables", () => {
    const result = parseEnv("BASE_URL=http://localhost\nAPI_URL=${BASE_URL}/api");
    expect(result.API_URL).toBe("http://localhost/api");
  });

  it("interpolates multiple variables in one value", () => {
    const result = parseEnv("A=hello\nB=world\nC=${A} ${B}");
    expect(result.C).toBe("hello world");
  });

  it("returns original value when interpolation is disabled", () => {
    const result = parseEnv("BASE=original\nKEY=${BASE}", { interpolate: false });
    expect(result.KEY).toBe("${BASE}");
  });
});

describe("type coercion functions", () => {
  it("coerceBool converts truthy/falsy strings to boolean", () => {
    expect(coerceBool("true")).toBe(true);
    expect(coerceBool("false")).toBe(false);
    expect(coerceBool("1")).toBe(true);
    expect(coerceBool("0")).toBe(false);
    expect(coerceBool("yes")).toBe(true);
    expect(coerceBool("no")).toBe(false);
  });

  it("coerceNumber converts numeric strings to numbers", () => {
    expect(coerceNumber("42")).toBe(42);
    expect(coerceNumber("3.14")).toBe(3.14);
    expect(coerceNumber("-10")).toBe(-10);
  });

  it("coerceArray splits strings on delimiter", () => {
    expect(coerceArray("a,b,c")).toEqual(["a", "b", "c"]);
    expect(coerceArray("one|two|three", "|")).toEqual(["one", "two", "three"]);
    expect(coerceArray("  a , b , c ")).toEqual(["a", "b", "c"]);
  });

  it("coerceValue auto-detects and coerces type based on content", () => {
    expect(coerceValue("true", "DEBUG", { coerceBooleans: true, coerceNumbers: true, coerceArrays: true, arrayDelimiter: "," })).toBe(true);
    expect(coerceValue("42", "PORT", { coerceBooleans: true, coerceNumbers: true, coerceArrays: true, arrayDelimiter: "," })).toBe(42);
    expect(coerceValue("a,b,c", "TAGS", { coerceBooleans: true, coerceNumbers: true, coerceArrays: true, arrayDelimiter: "," })).toEqual(["a", "b", "c"]);
  });
});

describe("applyDefaults and validateRequired utilities", () => {
  it("applyDefaults merges defaults without overwriting existing keys", () => {
    const env: ParseResult = { PORT: "3000", HOST: "localhost" };
    const defaults: ParseResult = { PORT: "8080", NODE_ENV: "development", DEBUG: "false" };
    const result = applyDefaults(env, defaults);
    expect(result.PORT).toBe("3000");
    expect(result.HOST).toBe("localhost");
    expect(result.NODE_ENV).toBe("development");
    expect(result.DEBUG).toBe("false");
  });

  it("validateRequired throws when required keys are missing", () => {
    const env: ParseResult = { PORT: "3000" };
    expect(() => validateRequired(env, ["PORT", "DATABASE_URL"])).toThrow();
  });

  it("validateRequiredErrors returns array of missing key errors", () => {
    const env: ParseResult = { PORT: "3000" };
    const errors = validateRequiredErrors(env, ["PORT", "DATABASE_URL", "SECRET_KEY"]);
    expect(errors).toHaveLength(2);
    expect(errors[0].type).toBe("MISSING_REQUIRED");
    expect(errors[1].type).toBe("MISSING_REQUIRED");
  });

  it("validateRequired does not throw when all required keys present", () => {
    const env: ParseResult = { PORT: "3000", HOST: "localhost" };
    expect(() => validateRequired(env, ["PORT", "HOST"])).not.toThrow();
  });
});

describe("parseEnvFile reads from filesystem", () => {
  let tempFilePath: string;

  beforeEach(() => {
    tempFilePath = path.join(os.tmpdir(), `env-parse-test-${Date.now()}.env`);
    fs.writeFileSync(tempFilePath, "DB_HOST=postgres\nDB_PORT=5432\nDEBUG=true");
  });

  afterEach(() => {
    fs.unlinkSync(tempFilePath);
  });

  it("parses .env file from filesystem and coerces types", () => {
    const result = parseEnvFile(tempFilePath);
    expect(result.DB_HOST).toBe("postgres");
    expect(result.DB_PORT).toBe(5432);
    expect(result.DEBUG).toBe(true);
  });

  it("throws descriptive error for non-existent file", () => {
    expect(() => parseEnvFile("/nonexistent/path/.env")).toThrow();
  });
});