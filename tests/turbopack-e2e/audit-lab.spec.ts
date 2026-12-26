import { expect, test } from "@playwright/test";
import { readFile } from "node:fs/promises";
import path from "node:path";
import { describeNextAuditLab } from "../audit-e2e/next-lab-suite";

test("instrumenting the Turbopack fixture leaves next.config unchanged", async () => {
  expect(await readFile(path.resolve("fixtures/next/next.config.mjs"), "utf8")).not.toContain("mauxi-owned");
});

describeNextAuditLab("next-turbopack");
