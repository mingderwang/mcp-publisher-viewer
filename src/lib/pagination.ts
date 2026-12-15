/**
 * Cursor-trail helpers for "Previous / Next" navigation over the
 * cursor-paginated registry API (which only returns `nextCursor`).
 *
 * The trail is a stack of the cursors used to walk forward. It is carried
 * in the URL (`trail` param) as base64url-encoded JSON so page links stay
 * shareable and no client-side state is needed.
 */

/** Decode an untrusted `trail` param. Never throws; returns `[]` on bad input. */
export function decodeTrail(raw: string | null | undefined): string[] {
  if (!raw) return [];
  try {
    const json = Buffer.from(raw.replace(/-/g, "+").replace(/_/g, "/"), "base64").toString(
      "utf-8",
    );
    const parsed: unknown = JSON.parse(json);
    if (!Array.isArray(parsed)) return [];
    return parsed
      .filter((c): c is string => typeof c === "string" && c.length > 0 && c.length <= 2048)
      .slice(0, 200);
  } catch {
    return [];
  }
}

/** Encode a trail for the URL. */
export function encodeTrail(trail: string[]): string {
  return Buffer.from(JSON.stringify(trail), "utf-8")
    .toString("base64")
    .replace(/\+/g, "-")
    .replace(/\//g, "_")
    .replace(/=+$/g, "");
}

/** Trail for the page reached by following `nextCursor` from the current page. */
export function pushTrail(trail: string[], nextCursor: string): string[] {
  return [...trail, nextCursor].slice(-200);
}

export interface PrevStep {
  /** Cursor to request for the previous page (`undefined` = first page). */
  readonly cursor: string | undefined;
  /** Trail to carry on the previous-page link. */
  readonly trail: string[];
}

/** Pop one step off the trail. Returns `null` when already on the first page. */
export function popTrail(trail: string[]): PrevStep | null {
  if (trail.length === 0) return null;
  const rest = trail.slice(0, -1);
  return { cursor: rest.length > 0 ? rest[rest.length - 1] : undefined, trail: rest };
}
