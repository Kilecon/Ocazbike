import { expect, test } from "bun:test";
import { mkdtempSync, readFileSync, rmdirSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";

test("local file logging mirrors stdout, respects debug level and redacts secrets", () => {
  const directory = mkdtempSync(join(tmpdir(), "ocazbike-logger-"));
  const path = join(directory, "api.jsonl");
  try {
    const result = Bun.spawnSync(
      [
        process.execPath,
        "-e",
        `import { configureLogger, logger } from ${JSON.stringify(join(import.meta.dir, "logger.ts"))};
         configureLogger({ LOG_FILE: ${JSON.stringify(path)}, LOG_LEVEL: "debug" });
         logger.debug({ password: "private-value", message: "local-log" });`,
      ],
      { stdout: "pipe", stderr: "pipe" },
    );
    expect(result.exitCode).toBe(0);
    const stdout = result.stdout.toString();
    const file = readFileSync(path, "utf8");
    expect(file).toBe(stdout);
    expect(JSON.parse(file)).toMatchObject({
      level: 20,
      password: "[Redacted]",
      message: "local-log",
    });
    expect(file).not.toContain("private-value");
  } finally {
    rmSync(path, { force: true });
    rmdirSync(directory);
  }
});
