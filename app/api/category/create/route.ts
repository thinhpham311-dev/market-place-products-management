import axios from "axios";
import { NextResponse } from "next/server";
import {
  buildAdminHeaders,
  buildUpstreamHeaderDetails,
  createMisconfiguredResponse,
  createProxyErrorResponse,
  getUpstreamAdminAuth,
  getUpstreamBaseUrl,
  safeParseJsonBody,
} from "@/lib/api/upstreamProxy";
import { isValidJwtFormat } from "@/lib/auth/jwt";
import {
  extractMetadataObject,
  getHttpErrorStatus,
  isRecord,
  slugify,
} from "@/lib/utils/extract";
import { REQUEST_HEADER_API_KEY } from "@/constants/api/api.constant";

function extractCreatedCategoryDoc(data: unknown): Record<string, unknown> | null {
  const meta = extractMetadataObject(data);
  if (!meta) return null;
  if (isRecord(meta.category)) return meta.category;
  return meta;
}

function cleanParentIdValue(rawParentId: unknown): string | number | null {
  if (rawParentId === null || rawParentId === undefined) return null;
  const str = String(rawParentId).trim();
  if (!str || str === "null" || str === "undefined" || str === "0" || str === "root") {
    return null;
  }
  return typeof rawParentId === "number" ? rawParentId : str;
}

function isDuplicateSlugError(err: unknown): boolean {
  const data =
    isRecord(err) && isRecord(err.response) && isRecord(err.response.data)
      ? err.response.data
      : null;
  const errMsg = String(
    data?.message || (err instanceof Error ? err.message : ""),
  ).toLowerCase();
  return (
    errMsg.includes("e11000") ||
    errMsg.includes("category_slug") ||
    errMsg.includes("duplicate key")
  );
}

export async function GET(): Promise<Response> {
  return NextResponse.json({
    endpoint: "/api/category/create",
    method: "POST",
    upstream: `${getUpstreamBaseUrl()}/v1/api/category/create`,
  });
}

export async function POST(req: Request): Promise<Response> {
  try {
    const upstreamBase = getUpstreamBaseUrl();
    if (!upstreamBase) return createMisconfiguredResponse();

    const body = await safeParseJsonBody(req);
    const {
      headers: baseHeaders,
      cleanAuthorization,
      apiKey,
    } = buildUpstreamHeaderDetails(req, { includeDefaultClientId: true });

    const requestedActive =
      body.category_active !== undefined ? Boolean(body.category_active) : true;
    const cleanParentId = cleanParentIdValue(body.parent_id);

    const categoryName =
      String(body.category_name ?? body.name ?? "").trim() || "Danh mục mới";
    const categorySlug =
      String(body.category_slug ?? body.slug ?? "").trim() ||
      slugify(categoryName) ||
      `cat-${Date.now().toString().slice(-6)}`;
    const categoryDesc = String(
      body.category_description ?? body.description ?? "",
    ).trim();
    const categoryThumb = String(
      body.category_thumb ?? body.category_image ?? body.image ?? "",
    ).trim();

    const basePayload = {
      category_name: categoryName,
      category_slug: categorySlug,
      category_description: categoryDesc,
      category_thumb: categoryThumb,
      category_active: requestedActive,
    };

    const payloadVariants: Array<Record<string, unknown>> = [];
    if (cleanParentId !== null) {
      payloadVariants.push({ ...basePayload, parent_id: cleanParentId });
      if (/^\d+$/.test(String(cleanParentId))) {
        payloadVariants.push({
          ...basePayload,
          parent_id: Number(cleanParentId),
        });
      }
    } else {
      payloadVariants.push(basePayload, { ...basePayload, parent_id: null });
    }

    const createUrl = `${upstreamBase}/v1/api/category/create`;
    const executePostWithSlugRetry = async (
      headersToUse: Record<string, string>,
      payloadToUse: Record<string, unknown>,
    ): Promise<unknown> => {
      try {
        const { data } = await axios.post(createUrl, payloadToUse, {
          headers: headersToUse,
          timeout: 8000,
        });
        return data;
      } catch (err: unknown) {
        if (isDuplicateSlugError(err)) {
          const base = String(payloadToUse.category_slug || "cat");
          const retrySlug = `${base}-${Date.now().toString().slice(-4)}`;
          const { data } = await axios.post(
            createUrl,
            { ...payloadToUse, category_slug: retrySlug },
            { headers: headersToUse, timeout: 8000 },
          );
          return data;
        }
        throw err;
      }
    };

    let dataResponse: unknown = null;
    let lastError: unknown = null;
    const hasIncomingValidJwt =
      Boolean(cleanAuthorization) && isValidJwtFormat(cleanAuthorization);

    if (hasIncomingValidJwt) {
      for (const payloadToTry of payloadVariants) {
        try {
          dataResponse = await executePostWithSlugRetry(
            baseHeaders,
            payloadToTry,
          );
          if (dataResponse) break;
        } catch (err: unknown) {
          lastError = err;
          const status = getHttpErrorStatus(err);
          if (status === 401 || status === 403) break;
        }
      }
    }

    const lastStatus = getHttpErrorStatus(lastError);
    if (
      !dataResponse &&
      (!hasIncomingValidJwt || lastStatus === 401 || lastStatus === 403)
    ) {
      const upstreamAuth = await getUpstreamAdminAuth(
        lastStatus === 401 || lastStatus === 403,
      );

      const retryHeaderVariants: Array<Record<string, string>> = [];
      if (upstreamAuth) {
        const adminHeaders = buildAdminHeaders(apiKey, upstreamAuth);
        retryHeaderVariants.push(adminHeaders, {
          ...adminHeaders,
          authorization: `Bearer ${upstreamAuth.accessToken}`,
        });
      }
      if (cleanAuthorization) {
        retryHeaderVariants.push(
          { ...baseHeaders, authorization: `Bearer ${cleanAuthorization}` },
          baseHeaders,
        );
      }
      retryHeaderVariants.push({
        "Content-Type": "application/json",
        [REQUEST_HEADER_API_KEY]: apiKey,
      });

      for (const headersToTry of retryHeaderVariants) {
        for (const payloadToTry of payloadVariants) {
          try {
            dataResponse = await executePostWithSlugRetry(
              headersToTry,
              payloadToTry,
            );
            if (dataResponse) break;
          } catch (err: unknown) {
            lastError = err;
          }
        }
        if (dataResponse) break;
      }
    }

    if (!dataResponse) {
      throw (
        lastError || new Error("Failed to create category on upstream server")
      );
    }

    const createdDoc = extractCreatedCategoryDoc(dataResponse);
    if (createdDoc && cleanParentId && !createdDoc.parent_id) {
      createdDoc.parent_id = cleanParentId;
    }

    if (requestedActive && createdDoc) {
      const createdActive =
        createdDoc.category_active ??
        createdDoc.is_active ??
        createdDoc.isActive ??
        createdDoc.active;

      if (
        createdActive !== true &&
        createdActive !== "true" &&
        createdActive !== 1
      ) {
        const candidateId =
          createdDoc._id || createdDoc.category_id || createdDoc.id;

        if (candidateId) {
          const updateBody: Record<string, unknown> = {
            category_name: createdDoc.category_name ?? body.category_name,
            category_slug: createdDoc.category_slug ?? body.category_slug,
            category_description:
              createdDoc.category_description ?? body.category_description,
            category_thumb: createdDoc.category_thumb ?? body.category_thumb,
            category_active: true,
            ...(cleanParentId !== null ? { parent_id: cleanParentId } : {}),
          };

          try {
            await axios.patch(
              `${upstreamBase}/v1/api/category/update/${encodeURIComponent(
                String(candidateId).trim(),
              )}`,
              updateBody,
              { headers: baseHeaders, timeout: 5000 },
            );
            createdDoc.category_active = true;
          } catch {
            // Best-effort status update
          }
        }
      }
    }

    return NextResponse.json(dataResponse);
  } catch (error: unknown) {
    return createProxyErrorResponse(error);
  }
}
