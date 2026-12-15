import { describe, expect, test } from "bun:test";
import { Effect, Either } from "effect";
import {
  buildListUrl,
  buildVersionsUrl,
  type FetchFn,
  listServers,
  listServerVersions,
  parseListQuery,
  parseServerList,
  REGISTRY_BASE_URL,
} from "../src/lib/registry";

const run = <A, E>(effect: Effect.Effect<A, E>) => Effect.runPromise(effect);
const runEither = <A, E>(effect: Effect.Effect<A, E>): Promise<Either.Either<A, E>> =>
  Effect.runPromise(Effect.either(effect));

const sampleJson = {
  servers: [
    {
      server: {
        $schema: "https://static.modelcontextprotocol.io/schemas/2025-12-11/server.schema.json",
        name: "ac.compare/air-conditioners",
        title: "compare.ac",
        description: "Live prices & open data.",
        version: "1.2.0",
        websiteUrl: "https://compare.ac/ai-assistants",
        remotes: [{ type: "streamable-http", url: "https://compare.ac/api/mcp" }],
      },
      _meta: { "io.modelcontextprotocol.registry/official": { status: "active" } },
    },
  ],
  metadata: { nextCursor: "ac.inference.sh/mcp:2.0.1", count: 2 },
};

const stubFetch =
  (res: Partial<Response> & { jsonValue?: unknown; textValue?: string }): FetchFn =>
    (async () => {
      if (res.ok === false) {
        return {
          ok: false,
          status: res.status ?? 500,
          statusText: "Error",
          text: async () => res.textValue ?? "",
        } as Response;
      }
      return {
        ok: true,
        status: 200,
        json: async () => res.jsonValue,
      } as Response;
    }) as unknown as FetchFn;

describe("parseListQuery", () => {
  test("accepts empty params with defaults", async () => {
    const q = await run(parseListQuery({}));
    expect(q.limit).toBe(30);
    expect(q.version).toBe("latest");
    expect(q.search).toBeUndefined();
    expect(q.cursor).toBeUndefined();
  });

  test("trims search and keeps valid terms", async () => {
    const q = await run(parseListQuery({ search: "  filesystem  " }));
    expect(q.search).toBe("filesystem");
  });

  test("rejects 1-2 char search (registry requires 3+)", async () => {
    const result = await runEither(parseListQuery({ search: "ab" }));
    expect(result._tag).toBe("Left");
    if (result._tag === "Left") expect(result.left._tag).toBe("RegistryQueryError");
  });

  test("coerces string limit and rejects out-of-range", async () => {
    expect((await run(parseListQuery({ limit: "50" }))).limit).toBe(50);
    expect((await runEither(parseListQuery({ limit: "0" })))._tag).toBe("Left");
    expect((await runEither(parseListQuery({ limit: "101" })))._tag).toBe("Left");
  });

  test("accepts a cursor", async () => {
    const q = await run(parseListQuery({ cursor: "some:cursor/1" }));
    expect(q.cursor).toBe("some:cursor/1");
  });
});

describe("buildListUrl", () => {
  test("sets limit + version=latest, omits empty search/cursor", async () => {
    const q = await run(parseListQuery({}));
    const url = buildListUrl(q);
    expect(url.origin + url.pathname).toBe(`${REGISTRY_BASE_URL}/v0/servers`);
    expect(url.searchParams.get("limit")).toBe("30");
    expect(url.searchParams.get("version")).toBe("latest");
    expect(url.searchParams.has("search")).toBe(false);
    expect(url.searchParams.has("cursor")).toBe(false);
  });

  test("includes search and cursor when present", async () => {
    const q = await run(parseListQuery({ search: "filesystem", cursor: "abc:1", limit: "10" }));
    const url = buildListUrl(q);
    expect(url.searchParams.get("search")).toBe("filesystem");
    expect(url.searchParams.get("cursor")).toBe("abc:1");
    expect(url.searchParams.get("limit")).toBe("10");
  });
});

describe("buildVersionsUrl", () => {
  test("URL-encodes names containing slashes", () => {
    const url = buildVersionsUrl("ac.compare/air-conditioners");
    expect(url.pathname).toBe("/v0/servers/ac.compare%2Fair-conditioners/versions");
  });
});

describe("parseServerList", () => {
  test("parses a real-shaped payload", async () => {
    const list = await run(parseServerList(sampleJson));
    expect(list.servers).toHaveLength(1);
    expect(list.servers[0]?.server.name).toBe("ac.compare/air-conditioners");
    expect(list.metadata.nextCursor).toBe("ac.inference.sh/mcp:2.0.1");
  });

  test("rejects payloads missing required fields", async () => {
    const bad = { servers: [{ server: { version: "1.0.0" } }], metadata: { count: 1 } };
    const result = await runEither(parseServerList(bad));
    expect(result._tag).toBe("Left");
    if (result._tag === "Left") expect(result.left._tag).toBe("RegistryValidationError");
  });

  test("accepts packages without a version (registry omits them)", async () => {
    const list = await run(
      parseServerList({
        servers: [
          {
            server: {
              name: "example/no-pkg-version",
              version: "1.0.0",
              packages: [{ registryType: "npm", identifier: "x" }],
            },
          },
        ],
        metadata: { count: 1 },
      }),
    );
    expect(list.servers[0]?.server.packages?.[0]?.version).toBeUndefined();
  });

  test("rejects oversized input", async () => {
    const bad = {
      servers: [{ server: { name: "x".repeat(513), version: "1.0.0" } }],
      metadata: { count: 1 },
    };
    expect((await runEither(parseServerList(bad)))._tag).toBe("Left");
  });
});

describe("listServers with stubbed fetch", () => {
  test("returns parsed list on 200", async () => {
    const q = await run(parseListQuery({ search: "air" }));
    const list = await run(listServers(q, stubFetch({ jsonValue: sampleJson })));
    expect(list.servers[0]?.server.version).toBe("1.2.0");
  });

  test("maps HTTP errors to RegistryHttpError with status", async () => {
    const q = await run(parseListQuery({}));
    const result = await runEither(
      listServers(q, stubFetch({ ok: false, status: 429, textValue: "slow down" })),
    );
    expect(result._tag).toBe("Left");
    if (result._tag === "Left") {
      expect(result.left._tag).toBe("RegistryHttpError");
      if (result.left._tag === "RegistryHttpError") expect(result.left.status).toBe(429);
    }
  });

  test("maps fetch throws to RegistryNetworkError", async () => {
    const q = await run(parseListQuery({}));
    const boom: FetchFn = () => Promise.reject(new Error("down"));
    const result = await runEither(listServers(q, boom));
    expect(result._tag).toBe("Left");
    if (result._tag === "Left") expect(result.left._tag).toBe("RegistryNetworkError");
  });

  test("maps invalid JSON body to RegistryValidationError", async () => {
    const q = await run(parseListQuery({}));
    const result = await runEither(listServers(q, stubFetch({ jsonValue: { nope: true } })));
    expect(result._tag).toBe("Left");
    if (result._tag === "Left") expect(result.left._tag).toBe("RegistryValidationError");
  });
});

describe("listServerVersions", () => {
  test("rejects empty server names without fetching", async () => {
    let called = false;
    const spy: typeof fetch = ((() => {
      called = true;
      return Promise.reject(new Error("should not fetch"));
    }) as unknown) as typeof fetch;
    const result = await runEither(listServerVersions("", spy));
    expect(result._tag).toBe("Left");
    expect(called).toBe(false);
  });

  test("requests the encoded versions URL", async () => {
    const seen: URL[] = [];
    const spy = (async (url: URL) => {
      seen.push(url);
      return { ok: true, status: 200, json: async () => sampleJson } as Response;
    }) as unknown as typeof fetch;
    await run(listServerVersions("ac.compare/air-conditioners", spy));
    expect(seen[0]?.pathname).toBe("/v0/servers/ac.compare%2Fair-conditioners/versions");
  });
});
