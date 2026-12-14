import type { app } from "../../src/lib/state.svelte";
import type { MemoryHost } from "../support/memory-host";

declare global {
  interface Window {
    mockReady: boolean;
    mockHost: MemoryHost;
    mockApp: typeof app;
  }
}

export {};
