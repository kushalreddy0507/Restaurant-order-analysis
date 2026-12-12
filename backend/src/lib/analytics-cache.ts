const caches = new Set<Map<string, unknown>>();

export function registerAnalyticsCache<T>(cache: Map<string, T>) {
  caches.add(cache as Map<string, unknown>);
}

export function invalidateAnalyticsCaches() {
  for (const cache of caches) cache.clear();
}
