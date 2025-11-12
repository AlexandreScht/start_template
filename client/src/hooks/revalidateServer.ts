import { servicesErrors } from '@/exceptions/messagers';
import type { Services } from '@/interfaces/services';
import PrepareServices from '@/services';
import { revalidateTag } from 'next/cache';
import { invalidateByTag, invalidateByTags } from '@/lib/serverCache';
import AxiosInstance from '../libs/axiosInstance';

/**
 * Fonction pour revalider le cache d'un service côté serveur
 * Utilise Next.js revalidateTag pour invalider le cache
 * Compatible Next.js 15 et 16 avec use cache
 * 
 * @param cacheKey - La clé de cache à revalider (doit correspondre à celle utilisée dans useServerService)
 * @returns Promise<void>
 */
export async function revalidateServerCache(cacheKey: string): Promise<void> {
  'use server';
  try {
    // Invalider dans le cache mémoire unifié
    const invalidatedKeys = invalidateByTag(cacheKey);

    // Invalider dans le cache Next.js
    revalidateTag(cacheKey);

    console.log(`[REVALIDATE] Cache revalidé pour: ${cacheKey} (${invalidatedKeys.length} entrées)`);
  } catch (error) {
    console.error(`[REVALIDATE] Erreur lors de la revalidation de ${cacheKey}:`, error);
    throw error;
  }
}

/**
 * Fonction pour revalider plusieurs clés de cache en une fois
 * Compatible Next.js 15 et 16 avec use cache
 * 
 * @param cacheKeys - Tableau de clés de cache à revalider
 * @returns Promise<void>
 */
export async function revalidateMultipleCaches(cacheKeys: string[]): Promise<void> {
  'use server';
  try {
    // Invalider dans le cache mémoire unifié
    const invalidatedKeys = invalidateByTags(cacheKeys);

    // Invalider dans le cache Next.js
    await Promise.all(cacheKeys.map(key => revalidateTag(key)));

    console.log(`[REVALIDATE] ${cacheKeys.length} tags revalidés (${invalidatedKeys.length} entrées):`, cacheKeys);
  } catch (error) {
    console.error('[REVALIDATE] Erreur lors de la revalidation multiple:', error);
    throw error;
  }
}

/**
 * Fonction pour effectuer une mutation et revalider le cache automatiquement
 * Utile pour les actions serveur qui modifient des données
 * Compatible Next.js 15 et 16 avec use cache
 * 
 * @param selector - Le service à appeler
 * @param cacheKeysToRevalidate - Les clés de cache à revalider après la mutation
 * @param options - Options pour la requête
 * @returns Promise avec les données ou l'erreur
 */
export async function mutateAndRevalidate<R = unknown>(
  selector: Services.serverService.ServerServiceSelector<R>,
  cacheKeysToRevalidate: string[],
  options?: Services.Config.ServerServiceOption,
): Promise<Services.serverService.response<R>> {
  'use server';
  try {
    const axios = AxiosInstance({ ...options, ssr: true });
    const data = await selector(PrepareServices)(axios);
    
    // Revalider les caches après la mutation
    await revalidateMultipleCaches(cacheKeysToRevalidate);
    
    return { data };
  } catch (error) {
    return { error: servicesErrors(error) };
  }
}