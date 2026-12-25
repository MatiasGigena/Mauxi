import os from "node:os";
import path from "node:path";
import { JournalStore } from "../src/infrastructure/instrumentation/journal";
import {
  applyIntegration,
  cleanupIntegration,
  prepareIntegrationPlan,
  transactionIdFor,
} from "../src/infrastructure/instrumentation/plan";

const action = process.argv[2];

if (!new Set(["apply", "clean"]).has(action)) {
  throw new Error("Usage: tsx scripts/instrument.ts <apply|clean>");
}

const stateDirectory = process.env.MAUXI_STATE_DIR ?? path.join(os.homedir(), ".config", "Mauxi", "recovery");
const store = new JournalStore(stateDirectory);

const targets = [
  { root: "fixtures/vite", framework: "vite" as const },
  { root: "fixtures/next", framework: "next" as const },
];

for (const target of targets) {
  const id = transactionIdFor({ workspaceRoot: path.resolve(target.root) });

  const result = action === "apply"
    ? await applyIntegration(await prepareIntegrationPlan(target.root, target.framework), store)
    : await cleanupIntegration(id, store);

  console.log(`${target.framework}: ${result.state} (${store.pathFor(id)})`);

  if (result.conflicts.length) {
    for (const conflict of result.conflicts) console.error(`  conflict: ${conflict}`);
    process.exitCode = 2;
  }
}
