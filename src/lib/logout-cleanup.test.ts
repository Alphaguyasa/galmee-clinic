import { describe, expect, it } from "vitest";
import { canLogOut, clearCachedPages } from "./logout-cleanup";

function fakeStorage(caches: Record<string, string[]>) {
  const store = new Map(Object.entries(caches).map(([k, v]) => [k, new Set(v)]));
  return {
    store,
    async keys() {
      return [...store.keys()];
    },
    async open(name: string) {
      const set = store.get(name)!;
      return {
        async keys() {
          return [...set].map((url) => ({ url }));
        },
        async delete(r: { url: string }) {
          return set.delete(r.url);
        },
      };
    },
  };
}

describe("clearCachedPages", () => {
  it("removes every saved page (patients, visits, bills) but keeps the app shell", async () => {
    const s = fakeStorage({
      "galmee-pages-v1": ["https://x.test/patients", "https://x.test/patients/1f0c", "https://x.test/visits/9a?closed=1"],
      "galmee-shell-v1": ["https://x.test/offline", "https://x.test/_next/static/a.js", "https://x.test/icons/icon-192.png"],
      "other-cache": ["https://x.test/patients"],
    });
    expect(await clearCachedPages(s)).toBe(3);
    expect(s.store.get("galmee-pages-v1")!.size).toBe(0);
    expect(s.store.get("galmee-shell-v1")!.size).toBe(3);
    expect(s.store.get("other-cache")!.size).toBe(1);
  });

  it("does nothing when there is no page cache", async () => {
    expect(await clearCachedPages(fakeStorage({}))).toBe(0);
  });
});

describe("canLogOut", () => {
  it("waits while bills are queued", () => {
    expect(canLogOut(0)).toBe(true);
    expect(canLogOut(1)).toBe(false);
  });
});
