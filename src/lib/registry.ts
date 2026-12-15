import { Data, Effect } from "effect";
import { z } from "zod";

/** Base URL of the official MCP registry API. */
export const REGISTRY_BASE_URL = "https://registry.modelcontextprotocol.io";

/** Maximum page size accepted by the registry API. */
export const MAX_LIMIT = 100;

/** Default page size. */
export const DEFAULT_LIMIT = 30;

/** Minimum non-empty search length required by the registry API. */
export const MIN_SEARCH_LENGTH = 3;

// ---------------------------------------------------------------------------
// Zod schemas (application boundary: upstream API responses + URL query input)
// ---------------------------------------------------------------------------

const RegistryRemoteSchema = z
  .object({
    type: z.string(),
    url: z.string(),
  })
  .passthrough();

const RegistryPackageSchema = z
  .object({
    registryType: z.string(),
    identifier: z.string(),
    // The registry omits package versions on some entries.
    version: z.string().optional(),
    transport: z.unknown().optional(),
  })
  .passthrough();

export const RegistryServerSchema = z.object({
  name: z.string().min(1).max(512),
  title: z.string().max(512).optional(),
  description: z.string().max(5000).optional(),
  version: z.string().max(128),
  websiteUrl: z.string().url().max(2048).optional(),
  icons: z.array(z.object({ src: z.string().max(2048) }).passthrough()).optional(),
  packages: z.array(RegistryPackageSchema).optional(),
  remotes: z.array(RegistryRemoteSchema).optional(),
});

export type RegistryServer = z.infer<typeof RegistryServerSchema>;

const ServerEntrySchema = z.object({
  server: RegistryServerSchema,
  _meta: z.record(z.unknown()).optional(),
});

export type ServerEntry = z.infer<typeof ServerEntrySchema>;

const MetadataSchema = z.object({
  nextCursor: z.string().optional(),
  count: z.number(),
});

export const ServerListResponseSchema = z.object({
  servers: z.array(ServerEntrySchema),
  metadata: MetadataSchema,
});

export type ServerList = z.infer<typeof ServerListResponseSchema>;

/** Validated query params for `GET /v0/servers`. Unknown fields are stripped. */
export const ServerListQuerySchema = z.object({
  search: z
    .string()
    .trim()
    .max(256)
    .refine((s) => s.length === 0 || s.length >= MIN_SEARCH_LENGTH, {
      message: `Search must be empty or at least ${MIN_SEARCH_LENGTH} characters`,
    })
    .optional(),
  limit: z.coerce.number().int().min(1).max(MAX_LIMIT).default(DEFAULT_LIMIT),
  cursor: z.string().max(2048).optional(),
  version: z.string().max(128).default("latest"),
});

export type ServerListQuery = z.infer<typeof ServerListQuerySchema>;

// ---------------------------------------------------------------------------
// Typed errors (Effect best practice: no swallowed exceptions)
// ---------------------------------------------------------------------------

export class RegistryHttpError extends Data.TaggedError("RegistryHttpError")<{
  readonly status: number;
  readonly detail: string;
}> {}

export class RegistryNetworkError extends Data.TaggedError("RegistryNetworkError")<{
  readonly cause: unknown;
}> {}

export class RegistryValidationError extends Data.TaggedError("RegistryValidationError")<{
  readonly detail: string;
}> {}

export class RegistryQueryError extends Data.TaggedError("RegistryQueryError")<{
  readonly detail: string;
}> {}

export type RegistryError =
  | RegistryHttpError
  | RegistryNetworkError
  | RegistryValidationError
  | RegistryQueryError;

// ---------------------------------------------------------------------------
// Pure helpers (fully unit-testable, no I/O)
// ---------------------------------------------------------------------------

/** Build the registry list URL from validated query params. */
export function buildListUrl(query: ServerListQuery): URL {
  const url = new URL("/v0/servers", REGISTRY_BASE_URL);
  url.searchParams.set("limit", String(query.limit));
  url.searchParams.set("version", query.version ?? "latest");
  if (query.search && query.search.length > 0) {
    url.searchParams.set("search", query.search);
  }
  if (query.cursor) {
    url.searchParams.set("cursor", query.cursor);
  }
  return url;
}

/** Build the versions URL for one server (name is URL-encoded, may contain `/`). */
export function buildVersionsUrl(serverName: string): URL {
  const url = new URL(`/v0/servers/${encodeURIComponent(serverName)}/versions`, REGISTRY_BASE_URL);
  return url;
}

/** Parse an unknown JSON payload into a validated `ServerList`. */
export function parseServerList(json: unknown): Effect.Effect<ServerList, RegistryValidationError> {
  const parsed = ServerListResponseSchema.safeParse(json);
  if (!parsed.success) {
    return Effect.fail(
      new RegistryValidationError({ detail: parsed.error.issues.map((i) => i.message).join("; ") }),
    );
  }
  return Effect.succeed(parsed.data);
}

/** Validate raw (untrusted) query input, e.g. from URL search params. */
export function parseListQuery(
  raw: Record<string, string | undefined>,
): Effect.Effect<ServerListQuery, RegistryQueryError> {
  const parsed = ServerListQuerySchema.safeParse({
    search: raw["search"] ?? undefined,
    limit: raw["limit"] ?? undefined,
    cursor: raw["cursor"] ?? undefined,
    version: raw["version"] ?? "latest",
  });
  if (!parsed.success) {
    return Effect.fail(
      new RegistryQueryError({ detail: parsed.error.issues.map((i) => i.message).join("; ") }),
    );
  }
  return Effect.succeed(parsed.data);
}

// ---------------------------------------------------------------------------
// Effect-based HTTP layer (injectable fetch for tests)
// ---------------------------------------------------------------------------

export type FetchFn = (url: URL) => Promise<Response>;

const fetchJson = (
  url: URL,
  fetchFn: FetchFn,
): Effect.Effect<unknown, RegistryHttpError | RegistryNetworkError> =>
  Effect.tryPromise({
    try: async () => {
      const res = await fetchFn(url);
      if (!res.ok) {
        const body = await res.text().catch(() => "");
        throw new RegistryHttpError({
          status: res.status,
          detail: body.slice(0, 500) || res.statusText,
        });
      }
      return (await res.json()) as unknown;
    },
    catch: (cause) =>
      cause instanceof RegistryHttpError
        ? cause
        : new RegistryNetworkError({ cause }),
  });

/** List servers (search + cursor pagination). Always sends `version=latest` by default. */
export const listServers = (
  query: ServerListQuery,
  fetchFn: FetchFn = fetch,
): Effect.Effect<ServerList, RegistryError> =>
  Effect.flatMap(
    fetchJson(buildListUrl(query), fetchFn),
    (json): Effect.Effect<ServerList, RegistryError> => parseServerList(json),
  );

/** List every published version of one server. */
export const listServerVersions = (
  serverName: string,
  fetchFn: FetchFn = fetch,
): Effect.Effect<ServerList, RegistryError> => {
  if (!serverName || serverName.length > 512) {
    return Effect.fail(new RegistryQueryError({ detail: "Invalid server name" }));
  }
  return Effect.flatMap(
    fetchJson(buildVersionsUrl(serverName), fetchFn),
    (json): Effect.Effect<ServerList, RegistryError> => parseServerList(json),
  );
};

/** Run an Effect without a runtime — convenience for Astro server components. */
export const runRegistry = <A, E>(effect: Effect.Effect<A, E>): Promise<A> =>
  Effect.runPromise(effect as Effect.Effect<A>);
