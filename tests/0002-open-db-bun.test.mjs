import test from "node:test";
import assert from "node:assert/strict";
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";

import { openDb, closeDb } from "../src/core/store/db.ts";
import { CtxError } from "../src/core/contracts/errors.ts";

function fakeProject(root, key) {
  const projectDir = join(root, key);
  return {
    projectKey: key,
    projectDir,
    dbPath: join(projectDir, "context.db"),
    rootPath: root,
    worktreePath: root,
  };
}

test("openDb skips NODE_TOO_OLD gate when running under Bun compat runtime (#1521)", async () => {
  const root = mkdtempSync(join(tmpdir(), "cm-db-bun-"));
  const origVersionDesc = Object.getOwnPropertyDescriptor(process, "version");
  const origBun = process.versions.bun;
  try {
    Object.defineProperty(process, "version", { value: "v24.3.0", configurable: true });
    process.versions.bun = "1.2.15";
    const db = await openDb(fakeProject(root, "b".repeat(16)));
    assert.ok(db.raw);
    closeDb(db);
  } finally {
    if (origBun === undefined) {
      delete process.versions.bun;
    } else {
      process.versions.bun = origBun;
    }
    if (origVersionDesc) Object.defineProperty(process, "version", origVersionDesc);
    rmSync(root, { recursive: true, force: true });
  }
});

test("openDb still throws NODE_TOO_OLD on real Node below NODE_MIN", async () => {
  const root = mkdtempSync(join(tmpdir(), "cm-db-node-old-"));
  const origVersionDesc = Object.getOwnPropertyDescriptor(process, "version");
  const origBun = process.versions.bun;
  try {
    delete process.versions.bun;
    Object.defineProperty(process, "version", { value: "v24.3.0", configurable: true });
    await assert.rejects(
      () => openDb(fakeProject(root, "c".repeat(16))),
      (err) => err instanceof CtxError && err.code === "NODE_TOO_OLD",
    );
  } finally {
    if (origBun !== undefined) process.versions.bun = origBun;
    if (origVersionDesc) Object.defineProperty(process, "version", origVersionDesc);
    rmSync(root, { recursive: true, force: true });
  }
});
