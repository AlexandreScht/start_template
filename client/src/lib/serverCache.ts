/**
 * Cache en mémoire côté serveur unifié pour Next.js 16
 * Supporte les métadonnées (TTL, tags, timestamps)
 * Dans un vrai projet, cela serait remplacé par Redis
 */

interface CacheEntry<T = any> {
  value: T;
  tags: string[];
  createdAt: number;
  expiresAt?: number;
  revalidate?: number | false | 'infinite';
}

// Map pour stocker les valeurs en cache avec métadonnées
const serverMemoryCache = new Map<string, CacheEntry>();

/**
 * Récupérer une valeur du cache serveur
 * Retourne undefined si la clé n'existe pas ou si le cache a expiré
 */
export function getServerCacheValue<T = any>(key: string): T | undefined {
  const entry = serverMemoryCache.get(key);
  
  if (!entry) return undefined;
  
  // Vérifier l'expiration
  if (entry.expiresAt && Date.now() > entry.expiresAt) {
    serverMemoryCache.delete(key);
    console.log(`[SERVER CACHE] Expired ${key}`);
    return undefined;
  }
  
  return entry.value as T;
}

/**
 * Définir une valeur dans le cache serveur avec métadonnées
 */
export function setServerCacheValue<T = any>(
  key: string,
  value: T,
  options?: {
    tags?: string[];
    revalidate?: number | false | 'infinite';
  },
): void {
  const now = Date.now();
  const revalidate = options?.revalidate ?? 180;
  
  const entry: CacheEntry<T> = {
    value,
    tags: options?.tags || [key],
    createdAt: now,
    expiresAt: typeof revalidate === 'number' ? now + revalidate * 1000 : undefined,
    revalidate,
  };
  
  serverMemoryCache.set(key, entry);
  console.log(`[SERVER CACHE] Set ${key} (expires in ${revalidate}s)`);
}

/**
 * Supprimer une valeur du cache serveur
 */
export function deleteServerCacheValue(key: string): void {
  serverMemoryCache.delete(key);
  console.log(`[SERVER CACHE] Deleted ${key}`);
}

/**
 * Vérifier si une clé existe dans le cache
 */
export function hasServerCacheValue(key: string): boolean {
  return serverMemoryCache.has(key);
}

/**
 * Obtenir toutes les clés du cache
 */
export function getAllServerCacheKeys(): string[] {
  return Array.from(serverMemoryCache.keys());
}

/**
 * Vider tout le cache
 */
export function clearServerCache(): void {
  serverMemoryCache.clear();
  console.log('[SERVER CACHE] Cache cleared');
}

/**
 * Récupérer une entrée complète avec métadonnées
 */
export function getCacheEntry(key: string): CacheEntry | undefined {
  const entry = serverMemoryCache.get(key);
  
  if (!entry) return undefined;
  
  // Vérifier l'expiration
  if (entry.expiresAt && Date.now() > entry.expiresAt) {
    serverMemoryCache.delete(key);
    return undefined;
  }
  
  return entry;
}

/**
 * Invalider tous les caches ayant un tag spécifique
 */
export function invalidateByTag(tag: string): string[] {
  const invalidatedKeys: string[] = [];
  
  for (const [key, entry] of serverMemoryCache.entries()) {
    if (entry.tags.includes(tag)) {
      serverMemoryCache.delete(key);
      invalidatedKeys.push(key);
    }
  }
  
  if (invalidatedKeys.length > 0) {
    console.log(`[SERVER CACHE] Invalidated ${invalidatedKeys.length} entries with tag "${tag}":`, invalidatedKeys);
  }
  
  return invalidatedKeys;
}

/**
 * Invalider plusieurs tags en une fois
 */
export function invalidateByTags(tags: string[]): string[] {
  const allInvalidatedKeys = new Set<string>();
  
  tags.forEach(tag => {
    const keys = invalidateByTag(tag);
    keys.forEach(key => allInvalidatedKeys.add(key));
  });
  
  return Array.from(allInvalidatedKeys);
}

/**
 * Nettoyer les entrées expirées
 */
export function cleanExpiredEntries(): number {
  const now = Date.now();
  let cleanedCount = 0;
  
  for (const [key, entry] of serverMemoryCache.entries()) {
    if (entry.expiresAt && now > entry.expiresAt) {
      serverMemoryCache.delete(key);
      cleanedCount++;
    }
  }
  
  if (cleanedCount > 0) {
    console.log(`[SERVER CACHE] Cleaned ${cleanedCount} expired entries`);
  }
  
  return cleanedCount;
}

/**
 * Obtenir des statistiques sur le cache
 */
export function getCacheStats() {
  const now = Date.now();
  let expiredCount = 0;
  let activeCount = 0;
  
  for (const entry of serverMemoryCache.values()) {
    if (entry.expiresAt && now > entry.expiresAt) {
      expiredCount++;
    } else {
      activeCount++;
    }
  }
  
  return {
    total: serverMemoryCache.size,
    active: activeCount,
    expired: expiredCount,
    keys: getAllServerCacheKeys(),
  };
}
