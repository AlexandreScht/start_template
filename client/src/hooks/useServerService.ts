/* eslint-disable no-redeclare */
import { ClientException } from '@/exceptions/errors';
import type { Services } from '@/interfaces/services';
import { getCacheEntry, setServerCacheValue } from '@/lib/serverCache';
import AxiosInstance from '@/libs/axiosInstance';

type BrandedServiceSelector<R = any> = {
  __brand: 'ServiceSelector';
  fn: (axios: Services.Axios.instance) => Promise<R>;
};

type ExtractReturnType<T> = T extends BrandedServiceSelector<infer R> ? R : never;

type UseServerServiceOptions = Services.Config.ServerServiceOption & {
  /**
   * Durée de revalidation du cache Next.js en secondes
   * @default 180 (3 minutes)
   * Peut être un nombre ou 'infinite' pour un cache permanent
   */
  revalidate?: number | false | 'infinite';
  /**
   * Tags de cache Next.js pour la revalidation
   * Si non fourni, utilise serviceKey comme tag
   */
  tags?: string[];
};

type UseServerServiceParams<TData = any> = {
  /**
   * Clé unique pour identifier le service et le cache
   * Utilisée comme tag de cache Next.js si tags n'est pas fourni
   */
  serviceKey: string;
  fetcher?: BrandedServiceSelector<TData>;
  options?: UseServerServiceOptions;
};

type UseServerServiceResult<TData> = {
  data?: TData;
  error?: Error;
  success: boolean;
};

// Surcharge 1 : Avec fetcher (type inféré depuis le fetcher)
export async function useServerService<TFetcher extends BrandedServiceSelector>(params: {
  serviceKey: string;
  fetcher: TFetcher;
  options?: UseServerServiceOptions;
}): Promise<UseServerServiceResult<ExtractReturnType<TFetcher>>>;

// Surcharge 2 : Avec fetcher ET type générique explicite (override du type inféré)
export async function useServerService<TData = unknown>(params: {
  serviceKey: string;
  fetcher: BrandedServiceSelector<TData>;
  options?: UseServerServiceOptions;
}): Promise<UseServerServiceResult<TData>>;

// Implémentation
export async function useServerService<TData = unknown>(
  params: UseServerServiceParams<TData>,
): Promise<UseServerServiceResult<TData>> {
  const { serviceKey, fetcher, options = {} } = params;

  if (!fetcher) {
    throw new ClientException('useServerService: Le fetcher est obligatoire');
  }

  if (!serviceKey) {
    throw new ClientException('useServerService: serviceKey est obligatoire pour le cache Next.js');
  }

  try {
    const { revalidate = 180, tags, ...axiosOptions } = options;
    const cacheTags = tags || [serviceKey];

    // Vérifier d'abord le cache mémoire unifié
    const cachedEntry = getCacheEntry(serviceKey);
    if (cachedEntry) {
      console.log(`[CACHE HIT] ${serviceKey}`);
      return {
        data: cachedEntry.value,
        success: true,
      };
    }

    console.log(`[CACHE MISS] ${serviceKey}`);

    // Importer dynamiquement l'API unstable_cache de Next.js
    const { unstable_cache } = await import('next/cache').catch(() => ({
      unstable_cache: null,
    }));

    // Créer une fonction wrapper pour le fetcher
    const executeFetcher = async () => {
      const axiosInstance = AxiosInstance({
        ssr: true,
        headers: axiosOptions?.headers,
        cache: axiosOptions?.cache,
        cacheKey: serviceKey,
      });
      return await fetcher.fn(axiosInstance);
    };

    // Si unstable_cache est disponible, l'utiliser pour wrapper la fonction
    let data: TData;
    if (unstable_cache) {
      const cachedExecuteFetcher = unstable_cache(executeFetcher, [serviceKey], {
        tags: cacheTags,
        revalidate: revalidate === 'infinite' ? false : revalidate === false ? undefined : revalidate,
      });
      data = await cachedExecuteFetcher();
    } else {
      // Fallback si unstable_cache n'est pas disponible
      data = await executeFetcher();
    }

    // Stocker dans le cache mémoire unifié
    setServerCacheValue(serviceKey, data, {
      tags: cacheTags,
      revalidate,
    });

    return {
      data,
      success: true,
    };
  } catch (error) {
    return {
      error: error instanceof Error ? error : new Error(String(error)),
      success: false,
    };
  }
}
