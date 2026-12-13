/**
 * Logging out on a shared phone. The service worker keeps a copy of every page that was opened (so the clinic
 * opens without network), and those copies hold patient names, visits and bills. On log out they are removed, so
 * the next person on the phone cannot open them, even in airplane mode. The app shell (offline notice, icons,
 * build files) stays.
 *
 * Bills still waiting in the offline queue were closed by this user; sending them later under somebody else's
 * login would be wrong, so log out waits until they are sent.
 */
export const PAGE_CACHE_PREFIX = "galmee-pages-";

type CacheLike<R extends { url: string }> = {
  keys(): Promise<ReadonlyArray<R>>;
  delete(request: R): Promise<boolean>;
};
type CacheStorageLike<R extends { url: string }> = {
  keys(): Promise<string[]>;
  open(name: string): Promise<CacheLike<R>>;
};

/** Removes every saved page copy. Returns how many were removed. */
export async function clearCachedPages<R extends { url: string }>(storage: CacheStorageLike<R>): Promise<number> {
  let removed = 0;
  for (const name of await storage.keys()) {
    if (!name.startsWith(PAGE_CACHE_PREFIX)) continue;
    const cache = await storage.open(name);
    for (const request of await cache.keys()) {
      if (await cache.delete(request)) removed += 1;
    }
  }
  return removed;
}

/** Log out may go ahead only when nothing is waiting to be sent. */
export function canLogOut(pending: number): boolean {
  return pending === 0;
}
