import type { AppDispatch } from "@/store";
import {
  setDraftedProducts,
  setPublishedProducts,
} from "@/store/slices/productsSlice";
import {
  apiGetDraftedSpuList,
  apiGetPublishedSpuList,
  extractSpuArray,
  mapSpuToProduct,
} from "@/services/ProductService";

export interface SyncSpuResult {
  publishedOk: boolean;
  draftedOk: boolean;
  publishedReason?: unknown;
  draftedReason?: unknown;
}

let inFlightSpuSync: Promise<SyncSpuResult> | null = null;

export async function syncAllSpuProducts(
  dispatch: AppDispatch,
  isCancelled?: () => boolean,
): Promise<SyncSpuResult> {
  if (inFlightSpuSync) {
    return inFlightSpuSync;
  }

  inFlightSpuSync = (async () => {
    try {
      const [publishedRes, draftedRes] = await Promise.allSettled([
        apiGetPublishedSpuList(),
        apiGetDraftedSpuList(),
      ]);

      if (isCancelled?.()) {
        return { publishedOk: false, draftedOk: false };
      }

      let publishedOk = false;
      let draftedOk = false;

      if (publishedRes.status === "fulfilled") {
        publishedOk = true;
        const rawPublished = extractSpuArray(publishedRes.value.data);
        if (Array.isArray(rawPublished)) {
          dispatch(
            setPublishedProducts(
              rawPublished.map((item, idx) =>
                mapSpuToProduct(item, idx, "active"),
              ),
            ),
          );
        }
      }

      if (draftedRes.status === "fulfilled") {
        draftedOk = true;
        const rawDrafted = extractSpuArray(draftedRes.value.data);
        if (Array.isArray(rawDrafted)) {
          dispatch(
            setDraftedProducts(
              rawDrafted.map((item, idx) => mapSpuToProduct(item, idx, "draft")),
            ),
          );
        }
      }

      return {
        publishedOk,
        draftedOk,
        publishedReason:
          publishedRes.status === "rejected" ? publishedRes.reason : undefined,
        draftedReason:
          draftedRes.status === "rejected" ? draftedRes.reason : undefined,
      };
    } finally {
      inFlightSpuSync = null;
    }
  })();

  return inFlightSpuSync;
}
