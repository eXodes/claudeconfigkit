import type { app } from "../../src/lib/state.svelte";
import type { fakeDesktop } from "../support/fake-desktop";
import type { MemoryHost } from "../support/memory-host";

declare global {
  interface Window {
    mockReady: boolean;
    mockHost: MemoryHost;
    mockApp: typeof app;
    mockDesktop: ReturnType<typeof fakeDesktop>["calls"];
    mockFault?: string | null;
  }
}

export {};
