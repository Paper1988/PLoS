import { afterEach, describe, expect, it, vi } from "vitest";
import { createDesktopStorage } from "./sqlite";
import { createUpdates } from "./updates";
import type { LoopStatus } from "../focus/engine";

function setup(status: LoopStatus = "idle") {
  vi.useFakeTimers();
  const api = {
    check: vi.fn(async (): Promise<{ version: string } | null> => ({ version: "0.3.1" })),
    download: vi.fn(async () => {}),
    install: vi.fn(async () => {}),
  };
  const storage = createDesktopStorage({ open: async () => null, apply: async () => {} },
    { revision: "a", entries: {} }, () => {});
  const updates = createUpdates(api);
  const disconnect = updates.connect(storage, () => status);
  return { api, updates, storage, disconnect, setStatus: (next: LoopStatus) => { status = next; } };
}

afterEach(() => vi.useRealTimers());

describe("desktop updates", () => {
  it.each(["running", "paused"] as const)("downloads without interrupting a %s timer", async status => {
    const { updates, api, setStatus } = setup(status);
    await vi.advanceTimersByTimeAsync(0);
    expect(updates.getSnapshot().phase).toBe("ready");
    expect(await updates.install(true)).toBe(false);
    expect(await updates.install(false)).toBe(false);
    expect(api.install).not.toHaveBeenCalled();
    setStatus("completed");
    expect(api.install).not.toHaveBeenCalled();
    await updates.install(true);
    expect(api.install).toHaveBeenCalledWith("0.3.1", true);
  });

  it("rechecks after flushing and fails closed on write errors", async () => {
    const { storage, updates, api, setStatus } = setup();
    await vi.advanceTimersByTimeAsync(0);
    vi.spyOn(storage, "flush").mockImplementationOnce(async () => setStatus("running"))
      .mockRejectedValueOnce(new Error("disk full"));
    await updates.install(true);
    setStatus("idle");
    await updates.install(false);
    expect(api.install).not.toHaveBeenCalled();
    expect(updates.getSnapshot().error).toBeTruthy();
  });

  it("respects quit preferences and serializes repeated quit requests", async () => {
    const { updates, api } = setup();
    await vi.advanceTimersByTimeAsync(0);
    updates.toggle("onQuit");
    expect(await updates.install(false)).toBe(false);
    updates.toggle("onQuit");
    await Promise.all([updates.install(false), updates.install(false)]);
    expect(api.install).toHaveBeenCalledExactlyOnceWith("0.3.1", false);
  });

  it("retries offline checks after six hours and cleans up", async () => {
    const { api, updates, disconnect } = setup();
    updates.toggle("download");
    api.check.mockRejectedValueOnce(new Error("offline"));
    await vi.advanceTimersByTimeAsync(21600000);
    expect(updates.getSnapshot().phase).toBe("error");
    await vi.advanceTimersByTimeAsync(21600000);
    expect(api.download).not.toHaveBeenCalled();
    expect(updates.getSnapshot().phase).toBe("available");
    api.download.mockRejectedValueOnce(new Error("invalid signature"));
    await updates.download();
    expect(await updates.install(true)).toBe(false);
    disconnect();
    expect(vi.getTimerCount()).toBe(0);
  });

  it("reports missing update files and clears the error on a confirmed no-update response", async () => {
    const { updates, api } = setup();
    updates.toggle("download");
    await vi.advanceTimersByTimeAsync(0);
    api.check.mockRejectedValueOnce("manifest").mockResolvedValueOnce(null);
    await updates.check();
    expect(updates.getSnapshot().error).toContain("update file");
    await updates.check();
    expect(updates.getSnapshot().phase).toBe("current");
    expect(updates.getSnapshot().error).toBeUndefined();
  });

  it("persists opt-outs while keeping manual checks available", async () => {
    const { storage, updates, disconnect, api } = setup();
    updates.toggle("check");
    updates.toggle("download");
    await vi.advanceTimersByTimeAsync(0);
    disconnect();
    const next = createUpdates(api);
    next.connect(storage, () => "idle");
    await vi.advanceTimersByTimeAsync(21600000);
    expect(api.check).toHaveBeenCalledTimes(1);
    await next.check();
    expect(next.getSnapshot().phase).toBe("available");
  });
});
