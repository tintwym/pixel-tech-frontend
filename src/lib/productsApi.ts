import { GroceryItem, FeaturesRestriction } from '@/types';
import { INITIAL_GROCERIES } from '@/data/products';
import {
  PRODUCT_CATEGORIES,
  inferBrandFromName,
  inferCategoryFromName,
} from '@/data/catalogTaxonomy';
import { sortCatalogNewestFirst } from '@/lib/catalogSort';

const API_BASE =
  (typeof process !== 'undefined' && process.env.NEXT_PUBLIC_API_BASE_URL) ||
  '/api';

type ApiProductImage = {
  id?: string;
  path?: string;
  altText?: string;
  sortOrder?: number | null;
};

type ApiProduct = {
  id: string;
  name?: string;
  description?: string;
  brand?: string;
  category?: string;
  price?: number | string;
  stock?: number;
  images?: ApiProductImage[];
};

function apiUrl(path: string): string {
  const base = String(API_BASE).replace(/\/$/, '');
  const relative = path.startsWith('/') ? path : `/${path}`;
  return `${base}${relative}`;
}

function normalizeName(name: string): string {
  return name.toLowerCase().replace(/["“”']/g, '').replace(/\s+/g, ' ').trim();
}

/** Map pre-chip catalog titles → local enriched titles (until API rename deploys). */
const LEGACY_NAME_TO_LOCAL: Record<string, string> = {
  'macbook air': 'macbook air m5',
  'macbook neo': 'macbook neo m4',
  'macbook pro proled': 'macbook pro proled m5',
  'macbook pro': 'macbook pro m6',
  'imac': 'imac m6',
  'mac mini': 'mac mini m6',
  'ipad pro': 'ipad pro m5',
  'ipad air': 'ipad air m2',
  'ipad': 'ipad a16',
};

function findLocalByName(
  apiName: string | undefined,
  localByName: Map<string, GroceryItem>
): { local?: GroceryItem; viaLegacy: boolean } {
  if (!apiName) return { viaLegacy: false };
  const key = normalizeName(apiName);
  const exact = localByName.get(key);
  if (exact) return { local: exact, viaLegacy: false };
  const legacyKey = LEGACY_NAME_TO_LOCAL[key];
  if (!legacyKey) return { viaLegacy: false };
  const legacy = localByName.get(legacyKey);
  return legacy ? { local: legacy, viaLegacy: true } : { viaLegacy: false };
}

function isPlaceholderImage(url?: string | null): boolean {
  if (!url) return true;
  const lower = url.toLowerCase();
  return (
    lower.includes('dummyimage.com') ||
    lower.includes('placehold.co') ||
    lower.includes('placehold.it') ||
    lower.includes('via.placeholder.com') ||
    lower.includes('picsum.photos') ||
    lower.endsWith('.svg')
  );
}

function resolveBrand(apiBrand: string | undefined, name: string, local?: GroceryItem): string {
  if (apiBrand?.trim()) return apiBrand.trim();
  if (local?.brand) return local.brand;
  return inferBrandFromName(name);
}

function resolveCategory(
  apiCategory: string | undefined,
  name: string,
  local?: GroceryItem
): string {
  if (apiCategory?.trim()) return apiCategory.trim();
  if (local?.category) return local.category;
  return inferCategoryFromName(name);
}

/** Drop leftover grocery rows still present in the shared Neon catalog. */
function isElectronicsProduct(item: GroceryItem, hasLocalMatch: boolean): boolean {
  if (hasLocalMatch) return true;
  if ((PRODUCT_CATEGORIES as readonly string[]).includes(item.category)) return true;
  const n = item.name.toLowerCase();
  return /iphone|ipad|macbook|galaxy|airpods|sony|asus|rog|laptop|phone|tablet|headphone|earbud|watch|desktop|pc/.test(
    n
  );
}

function mapApiProduct(
  api: ApiProduct,
  local?: GroceryItem,
  opts?: { viaLegacy?: boolean }
): GroceryItem {
  // Prefer curated local titles (chip detail) when present; legacy API rows still map here.
  const name = local?.name?.trim() || api.name?.trim() || 'Product';
  const priceNum = Number(api.price);
  const stock = typeof api.stock === 'number' ? api.stock : local?.stock ?? 0;
  // Live API gallery (sortOrder) is source of truth so admin reorder shows on the storefront.
  // Until legacy rows are renamed/re-seeded, prefer the curated local gallery (e.g. iPad Pro hero).
  const apiGallery = [...(api.images ?? [])]
    .filter((img) => Boolean(img.path) && !isPlaceholderImage(img.path))
    .sort((a, b) => (a.sortOrder ?? 0) - (b.sortOrder ?? 0))
    .map((img) => img.path)
    .filter((path): path is string => Boolean(path));
  const localGallery =
    local?.imageUrls?.length
      ? local.imageUrls.filter((path) => !isPlaceholderImage(path))
      : local?.imageUrl && !isPlaceholderImage(local.imageUrl)
        ? [local.imageUrl]
        : [];
  // Prefer curated hero when API still leads with finish-unselect for iPad Pro.
  const apiHeroNeedsCurated =
    localGallery.length > 0 &&
    /ipad-pro-size-select/i.test(localGallery[0] || '') &&
    apiGallery.length > 0 &&
    !/ipad-pro-size-select/i.test(apiGallery[0] || '');
  // Prefer richer curated local gallery when API seed is thin (1 Unsplash vs full Cloudinary pack).
  const preferLocalGallery =
    localGallery.length > 0 &&
    (Boolean(opts?.viaLegacy) ||
      apiHeroNeedsCurated ||
      localGallery.length > apiGallery.length);
  const imageUrls =
    preferLocalGallery
      ? localGallery
      : apiGallery.length > 0
        ? apiGallery
        : localGallery.length > 0
          ? localGallery
          : [
              'https://images.unsplash.com/photo-1511707171634-5f897ff02aa9?auto=format&fit=crop&w=600&q=80',
            ];
  const imageUrl = imageUrls[0];

  return {
    // Keep stable local ids when names match so demo features (Buy Again, restock sync) work.
    id: local?.id ?? String(api.id),
    apiId: String(api.id),
    name,
    description: api.description?.trim() || local?.description || '',
    brand: resolveBrand(api.brand, name, local),
    category: resolveCategory(api.category, name, local),
    price: Number.isFinite(priceNum) ? priceNum : local?.price ?? 0,
    currency: 'MMK',
    imageUrl,
    imageUrls,
    stock,
    maxStock: Math.max(local?.maxStock ?? stock, stock),
    availabilityZone: local?.availabilityZone ?? 'All Zones',
    featuresRestrictions: (local?.featuresRestrictions ?? []) as FeaturesRestriction[],
    isSubscriptionAvailable: local?.isSubscriptionAvailable ?? false,
    rating: local?.rating ?? 4.5,
    unit: local?.unit ?? '1 unit',
    catalogPriority: local?.catalogPriority,
  };
}

/**
 * Load catalog from Spring `/api/products/index`, enriching with local metadata
 * (zones, features, ratings). Falls back to the static electronics catalog offline.
 */
export async function fetchCatalogProducts(signal?: AbortSignal): Promise<GroceryItem[]> {
  let res: Response;
  try {
    res = await fetch(apiUrl('/products/index'), {
      method: 'GET',
      headers: { Accept: 'application/json' },
      signal,
    });
  } catch {
    return INITIAL_GROCERIES;
  }

  if (!res.ok) {
    return INITIAL_GROCERIES;
  }

  let data: unknown;
  try {
    data = await res.json();
  } catch {
    return INITIAL_GROCERIES;
  }

  if (!Array.isArray(data) || data.length === 0) {
    return INITIAL_GROCERIES;
  }

  const localByName = new Map(
    INITIAL_GROCERIES.map((item) => [normalizeName(item.name), item] as const)
  );

  const mapped = (data as ApiProduct[])
    .map((api) => {
      const { local, viaLegacy } = findLocalByName(api.name, localByName);
      return {
        item: mapApiProduct(api, local, { viaLegacy }),
        hasLocal: Boolean(local),
      };
    })
    .filter(({ item, hasLocal }) => isElectronicsProduct(item, hasLocal))
    .map(({ item }) => item);

  return sortCatalogNewestFirst(mapped);
}
