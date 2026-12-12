import axios from "axios";
import { NextResponse } from "next/server";
import {
  buildUpstreamHeaders,
  createMisconfiguredResponse,
  createProxyErrorResponse,
  getHttpMethodOrder,
  getUpstreamBaseUrl,
  safeParseJsonBody,
} from "@/lib/api/upstreamProxy";
import { isRecord } from "@/lib/utils/extract";

type RouteParamsContext = {
  params: Promise<{ category_id: string }>;
};

export async function GET(
  _req: Request,
  context: RouteParamsContext,
): Promise<Response> {
  const { category_id } = await context.params;
  return NextResponse.json({
    endpoint: `/api/category/update/${category_id}`,
    methods: ["PATCH", "POST", "PUT"],
    upstream: `${getUpstreamBaseUrl()}/v1/api/category/update/${category_id}`,
  });
}

function didCategoryUpdateSucceed(data: unknown): boolean {
  if (!isRecord(data)) return false;
  if (data.status === "error" || data.status === "fail") return false;
  if (typeof data.code === "number" && data.code >= 400) return false;
  if (typeof data.statusCode === "number" && data.statusCode >= 400) return false;
  return true;
}

function normalizeCategoryResponse(
  data: unknown,
  expectedActive?: boolean,
): Record<string, unknown> {
  const obj: Record<string, unknown> = isRecord(data)
    ? { ...data }
    : { status: 200, message: "Update category success", metadata: data };

  if (expectedActive !== undefined && isRecord(obj.metadata)) {
    const meta: Record<string, unknown> = { ...obj.metadata };
    if (isRecord(meta.category)) {
      meta.category = {
        ...meta.category,
        category_active: expectedActive,
      };
    } else {
      meta.category_active = expectedActive;
    }
    obj.metadata = meta;
  }

  return obj;
}

async function handleUpdateCategory(
  req: Request,
  context: RouteParamsContext,
): Promise<Response> {
  try {
    const upstreamBase = getUpstreamBaseUrl();
    if (!upstreamBase) return createMisconfiguredResponse();

    const { category_id } = await context.params;
    const body = await safeParseJsonBody(req);
    const headers = buildUpstreamHeaders(req);

    const {
      fallback_id: fallbackIdFromBody,
      _id: bodyMongoId,
      id: bodyId,
      category_id: bodyCategoryId,
      ...restBody
    } = body as Record<string, unknown> & {
      fallback_id?: string;
      _id?: string;
      id?: string | number;
      category_id?: string | number;
    };

    const expectedActive =
      restBody.category_active !== undefined
        ? Boolean(restBody.category_active)
        : undefined;

    const rawParent =
      restBody.parent_id ?? restBody.category_parentId ?? restBody.parentId;

    const baseCategoryFields: Record<string, unknown> = { ...restBody };
    delete baseCategoryFields.category_parentId;
    delete baseCategoryFields.parentId;
    delete baseCategoryFields.category_parent_id;
    delete baseCategoryFields.parent;
    delete baseCategoryFields.parent_category_id;

    if (rawParent !== undefined) {
      baseCategoryFields.parent_id = rawParent;
    }
    if (expectedActive !== undefined) {
      baseCategoryFields.category_active = expectedActive;
    }

    const candidateIds = Array.from(
      new Set(
        [
          category_id,
          fallbackIdFromBody,
          bodyCategoryId !== undefined && bodyCategoryId !== null
            ? String(bodyCategoryId)
            : undefined,
          bodyId !== undefined && bodyId !== null ? String(bodyId) : undefined,
          typeof bodyMongoId === "string" ? bodyMongoId : undefined,
        ]
          .filter((val): val is string => Boolean(val && String(val).trim()))
          .map((val) => String(val).trim()),
      ),
    );

    if (candidateIds.length === 0) {
      return NextResponse.json(
        { message: "Missing category_id parameter" },
        { status: 400 },
      );
    }

    const methodOrder = getHttpMethodOrder(req.method, ["patch", "post", "put"]);
    let firstStructuredError: unknown = null;
    let lastError: unknown = null;

    for (const targetId of candidateIds) {
      const parsedTargetId: string | number = /^\d+$/.test(targetId)
        ? Number(targetId)
        : targetId;

      const activeFlags =
        expectedActive !== undefined
          ? {
              category_active: expectedActive,
              isActive: expectedActive,
              is_active: expectedActive,
              active: expectedActive,
            }
          : {};

      const payloadWithIds: Record<string, unknown> = {
        ...baseCategoryFields,
        category_id: bodyCategoryId ?? parsedTargetId,
        id: targetId,
        _id: targetId,
        ...activeFlags,
      };

      const payloadVariants: Array<Record<string, unknown>> = [
        payloadWithIds,
        baseCategoryFields,
        ...(expectedActive !== undefined
          ? [{ category_active: expectedActive }]
          : []),
      ];

      const encodedId = encodeURIComponent(targetId);
      const targetUrls = [
        `${upstreamBase}/v1/api/category/update/${encodedId}`,
        `${upstreamBase}/v1/api/category/status/${encodedId}`,
        `${upstreamBase}/v1/api/category/active/${encodedId}`,
        `${upstreamBase}/v1/api/category/${encodedId}`,
      ];

      for (const upstreamUrl of targetUrls) {
        for (const method of methodOrder) {
          let isNotFoundOrNotAllowed = false;

          for (const candidatePayload of payloadVariants) {
            try {
              const { data: dataResponse } = await axios({
                url: upstreamUrl,
                method,
                data: candidatePayload,
                headers,
              });

              if (didCategoryUpdateSucceed(dataResponse)) {
                return NextResponse.json(
                  normalizeCategoryResponse(dataResponse, expectedActive),
                );
              }
            } catch (err: unknown) {
              lastError = err;
              const resp =
                isRecord(err) && isRecord(err.response) ? err.response : null;
              const status =
                typeof resp?.status === "number" ? resp.status : undefined;

              if (resp?.data && isRecord(resp.data) && !firstStructuredError) {
                firstStructuredError = err;
              }

              if (status === 404 || status === 405) {
                isNotFoundOrNotAllowed = true;
                break;
              }
            }
          }

          if (isNotFoundOrNotAllowed) {
            continue;
          }
        }
      }
    }

    const primaryTargetId = candidateIds[0];
    const parsedPrimaryId: string | number = /^\d+$/.test(primaryTargetId)
      ? Number(primaryTargetId)
      : primaryTargetId;
    const bodyEndpointPayload: Record<string, unknown> = {
      ...baseCategoryFields,
      id: primaryTargetId,
      _id: typeof bodyMongoId === "string" ? bodyMongoId : primaryTargetId,
      category_id: bodyCategoryId ?? parsedPrimaryId,
      ...(expectedActive !== undefined
        ? {
            category_active: expectedActive,
            isActive: expectedActive,
            is_active: expectedActive,
            active: expectedActive,
          }
        : {}),
    };

    const bodyBasedUrls = [
      `${upstreamBase}/v1/api/category/update`,
      `${upstreamBase}/v1/api/category/status`,
      `${upstreamBase}/v1/api/category/active`,
    ];

    for (const upstreamUrl of bodyBasedUrls) {
      for (const method of methodOrder) {
        try {
          const { data: dataResponse } = await axios({
            url: upstreamUrl,
            method,
            data: bodyEndpointPayload,
            headers,
          });

          if (didCategoryUpdateSucceed(dataResponse)) {
            return NextResponse.json(
              normalizeCategoryResponse(dataResponse, expectedActive),
            );
          }
        } catch (err: unknown) {
          lastError = err;
        }
      }
    }

    throw (
      firstStructuredError ||
      lastError ||
      new Error("Không thể cập nhật trạng thái category_active trong database")
    );
  } catch (error: unknown) {
    return createProxyErrorResponse(error);
  }
}

export const PATCH = handleUpdateCategory;
export const POST = handleUpdateCategory;
export const PUT = handleUpdateCategory;
