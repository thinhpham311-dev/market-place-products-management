/**
 * Universal JWT helpers (compatible with both browser and Node.js runtimes).
 */

export function cleanBearerToken(token?: string): string {
  if (!token) return "";
  return token.replace(/^Bearer\s+/i, "").split(",")[0].trim();
}

export function isValidJwtFormat(token?: string): boolean {
  const clean = cleanBearerToken(token);
  if (!clean) return false;
  const parts = clean.split(".");
  return parts.length === 3 && parts[0].length > 0 && parts[1].length > 0;
}

export function decodeJwtPayload(token?: string): Record<string, unknown> | null {
  const clean = cleanBearerToken(token);
  if (!clean) return null;

  const parts = clean.split(".");
  if (parts.length !== 3) return null;

  try {
    const base64 = parts[1].replace(/-/g, "+").replace(/_/g, "/");
    let jsonPayload = "";

    if (typeof atob === "function") {
      jsonPayload = decodeURIComponent(
        atob(base64)
          .split("")
          .map((c) => "%" + ("00" + c.charCodeAt(0).toString(16)).slice(-2))
          .join(""),
      );
    } else if (typeof Buffer !== "undefined") {
      jsonPayload = Buffer.from(base64, "base64").toString("utf-8");
    }

    if (!jsonPayload) return null;
    const parsed: unknown = JSON.parse(jsonPayload);
    return parsed && typeof parsed === "object" && !Array.isArray(parsed)
      ? (parsed as Record<string, unknown>)
      : null;
  } catch {
    return null;
  }
}

export function extractUserIdFromJwt(token?: string): string {
  const parsed = decodeJwtPayload(token);
  if (!parsed) return "";
  const uid = parsed.userId ?? parsed._id ?? parsed.id ?? parsed.sub;
  return typeof uid === "string" ? uid : typeof uid === "number" ? String(uid) : "";
}

export function getJwtExpirationMs(token?: string): number | null {
  const parsed = decodeJwtPayload(token);
  if (!parsed) return null;
  return typeof parsed.exp === "number" ? parsed.exp * 1000 : null;
}

export function extractRolesFromJwt(token?: string): string[] {
  const parsed = decodeJwtPayload(token);
  if (!parsed) return [];
  if (Array.isArray(parsed.roles)) return parsed.roles.map(String);
  if (typeof parsed.role === "string") return [parsed.role];
  return [];
}
