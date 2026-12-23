import { spawn } from "node:child_process";
import path from "node:path";
import { fileURLToPath } from "node:url";
import {
  createLocalTestEnvironment,
  LOCAL_TEST_ENV_FILE,
} from "../utils/localTestSafety.js";

const backendDirectory = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const serverPath = path.join(backendDirectory, "server.js");

export function startLocalTestBackend() {
  const child = spawn(
    process.execPath,
    [`--env-file=${LOCAL_TEST_ENV_FILE}`, serverPath],
    {
      cwd: backendDirectory,
      env: createLocalTestEnvironment(),
      stdio: "inherit",
    }
  );

  child.on("error", (error) => {
    console.error("Could not start the local-test backend:", error.message);
    process.exitCode = 1;
  });
  child.on("exit", (code, signal) => {
    if (code !== null) {
      process.exitCode = code;
      return;
    }

    console.error(`Local-test backend exited on signal ${signal || "unknown"}.`);
    process.exitCode = 1;
  });

  return child;
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  startLocalTestBackend();
}
