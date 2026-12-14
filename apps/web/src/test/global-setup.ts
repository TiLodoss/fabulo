import { execFileSync } from "node:child_process";
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";

// Runs once before the workers start: they inherit DATABASE_URL, which always points to a new
// temporary database. Any inherited value is ignored so tests can never write to a real one.
export default function setup(): () => void {
  const directory = mkdtempSync(path.join(tmpdir(), "fabulo-test-"));
  process.env["DATABASE_URL"] = `file:${path.join(directory, "test.db")}`;

  execFileSync("yarn", ["db:migrate"], {
    cwd: path.resolve(__dirname, "../../../../packages/db"),
    stdio: "pipe",
  });

  return () => rmSync(directory, { recursive: true, force: true });
}
