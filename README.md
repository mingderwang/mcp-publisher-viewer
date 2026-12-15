# MCP Registry Viewer

Browse and search every MCP server in the official [Model Context Protocol registry](https://registry.modelcontextprotocol.io/docs).

Built with **TypeScript + Bun + Astro**, styled with **Tailwind CSS + DaisyUI**, data access orchestrated with **Effect**, input/API validation with **Zod**. Deployed on **Vercel** (server-rendered, so search and pagination always hit the live registry).

## How it works

- `/` — server list with substring search (registry requires ≥ 3 chars) and cursor pagination
  (`limit`, `cursor`, plus a URL-carried cursor `trail` so Previous/First work with an API
  that only returns `nextCursor`). Always queries `version=latest`.
- `/servers/<name>` — detail page with install/connect info (packages, remotes) and all versions.
- Registry access lives in `src/lib/registry.ts` as typed Effect programs
  (`RegistryHttpError` / `RegistryNetworkError` / `RegistryValidationError` / `RegistryQueryError` —
  no swallowed exceptions). Pagination trail helpers in `src/lib/pagination.ts`.

## Develop

```sh
bun install
bun run dev      # Astro dev server
bun test         # unit tests (registry client + pagination)
bun run build    # production build (also runs on Vercel)
```

## Security notes

- Read-only viewer: no auth, sessions, or secrets. No state-changing requests.
- All untrusted input (URL query params) validated with Zod; upstream API responses
  re-validated before render (unknown fields stripped).
- Server names are URL-encoded before hitting the API; `websiteUrl` links use `rel="noopener noreferrer"`.
- No secrets in the bundle; no `eval` / `dangerouslySetInnerHTML`.
