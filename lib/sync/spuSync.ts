import type { AppDispatch } from "@/store";
import {
  setAllProducts,
  setDraftedProducts,
  setPublishedProducts,
} from "@/store/slices/productsSlice";
import {
  apiGetAllSpuList,
  apiGetDraftedSpuList,
  apiGetPublishedSpuList,
  extractSpuArray,
  extractSpuPaginationMeta,
  mapSpuToProduct,
  SpuListQueryParams,
} from "@/services/ProductService";
import type { Product } from "@/types/product";

export interface SyncSpuResult {
  allOk: boolean;
  publishedOk: boolean;
  draftedOk: boolean;
  allItems: Product[];
  publishedItems: Product[];
  draftedItems: Product[];
  allTotal: number | null;
  publishedTotal: number | null;
  draftedTotal: number | null;
  allReason?: unknown;
  publishedReason?: unknown;
  draftedReason?: unknown;
}

let inFlightSpuSync: Promise<SyncSpuResult> | null = null;

export async function syncAllSpuProducts(
  dispatch: AppDispatch,
  isCancelled?: () => boolean,
  params?: SpuListQueryParams,
): Promise<SyncSpuResult> {
  if (!params && inFlightSpuSync) {
    return inFlightSpuSync;
  }

  const queryParams: SpuListQueryParams = params || { limit: 50, page: 1 };

  const run = async (): Promise<SyncSpuResult> => {
    try {
      const allRes = await apiGetAllSpuList(queryParams);
      if (isCancelled?.()) {
        return {
          allOk: false,
          publishedOk: false,
          draftedOk: false,
          allItems: [],
          publishedItems: [],
          draftedItems: [],
          allTotal: null,
          publishedTotal: null,
          draftedTotal: null,
        };
      }

      const rawAll = extractSpuArray(allRes.data);
      const meta = extractSpuPaginationMeta(allRes.data);
      if (Array.isArray(rawAll)) {
        const mapped = rawAll.map((item, idx) =>
          mapSpuToProduct(item, idx, "active"),
        );
        dispatch(setAllProducts(mapped));
        const publishedItems = mapped.filter((p) => p.status === "active");
        const draftedItems = mapped.filter((p) => p.status === "draft");
        return {
          allOk: true,
          publishedOk: true,
          draftedOk: true,
          allItems: mapped,
          publishedItems,
          draftedItems,
          allTotal: meta.total,
          publishedTotal: publishedItems.length,
          draftedTotal: draftedItems.length,
        };
      }
    } catch (allErr: unknown) {
      // Fall back to published/list + drafted/list if /all/list fails
      const [publishedRes, draftedRes] = await Promise.allSettled([
        apiGetPublishedSpuList(queryParams),
        apiGetDraftedSpuList(queryParams),
      ]);

      if (isCancelled?.()) {
        return {
          allOk: false,
          publishedOk: false,
          draftedOk: false,
          allItems: [],
          publishedItems: [],
          draftedItems: [],
          allTotal: null,
          publishedTotal: null,
          draftedTotal: null,
          allReason: allErr,
        };
      }

      let publishedOk = false;
      let draftedOk = false;
      let publishedItems: Product[] = [];
      let draftedItems: Product[] = [];
      let publishedTotal: number | null = null;
      let draftedTotal: number | null = null;

      if (publishedRes.status === "fulfilled") {
        publishedOk = true;
        const rawPublished = extractSpuArray(publishedRes.value.data);
        publishedTotal = extractSpuPaginationMeta(publishedRes.value.data).total;
        if (Array.isArray(rawPublished)) {
          publishedItems = rawPublished.map((item, idx) =>
            mapSpuToProduct(item, idx, "active"),
          );
          dispatch(setPublishedProducts(publishedItems));
        }
      }

      if (draftedRes.status === "fulfilled") {
        draftedOk = true;
        const rawDrafted = extractSpuArray(draftedRes.value.data);
        draftedTotal = extractSpuPaginationMeta(draftedRes.value.data).total;
        if (Array.isArray(rawDrafted)) {
          draftedItems = rawDrafted.map((item, idx) =>
            mapSpuToProduct(item, idx, "draft"),
          );
          dispatch(setDraftedProducts(draftedItems));
        }
      }

      return {
        allOk: false,
        publishedOk,
        draftedOk,
        allItems: [...publishedItems, ...draftedItems],
        publishedItems,
        draftedItems,
        allTotal:
          publishedTotal !== null || draftedTotal !== null
            ? (publishedTotal ?? 0) + (draftedTotal ?? 0)
            : null,
        publishedTotal,
        draftedTotal,
        allReason: allErr,
        publishedReason:
          publishedRes.status === "rejected" ? publishedRes.reason : undefined,
        draftedReason:
          draftedRes.status === "rejected" ? draftedRes.reason : undefined,
      };
    }

    return {
      allOk: false,
      publishedOk: false,
      draftedOk: false,
      allItems: [],
      publishedItems: [],
      draftedItems: [],
      allTotal: null,
      publishedTotal: null,
      draftedTotal: null,
    };
  };

  if (params) {
    return run();
  }

  inFlightSpuSync = run().finally(() => {
    inFlightSpuSync = null;
  });
  return inFlightSpuSync;
}
