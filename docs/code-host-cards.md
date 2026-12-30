# Code host cards

Firefly renders Markdown directives for code hosting platforms (`::github`, `::cnb`, ...). Each directive accepts a `type` (`repo` by default, plus `issue`, `pr`, `release`, `commit`, `user`); `repo`/`number`/`tag`/`ref`/`user` attributes select the target resource. The live examples are in `src/content/posts/markdown-extended.md`.

![GitHub and CNB card examples](./images/code-host-cards.png)

The CNB card uses the official CNB symbol (from <https://docs.cnb.cool/zh/logo.html>) as a CSS mask in the brand color.

## Structure

- `src/utils/code-host-card/types.ts` — shared target, cache value and platform definition types.
- `src/utils/code-host-card/<platform>.ts` — platform definition: label, logo class/text, repository and user patterns, `getResourceUrl`, `getAvatarUrl`.
- `src/utils/code-host-card/index.ts` — platform registry (`CODE_HOST_PLATFORM_IDS`, `CODE_HOST_CARD_PLATFORMS`), attribute resolution, cache keys and formatting helpers.
- `src/plugins/rehype-component-code-host-card.mjs` — generic card renderer. `createCodeHostCardComponent(platform)` is mapped to directives in `astro.config.mjs` using the registry, so directives are registered automatically.
- `scripts/code-host-card-fetchers/<platform>.ts` — build-time fetchers for the six resource types, registered in `scripts/code-host-card-fetchers/index.ts`. The registry is typed as `Record<CodeHostPlatform, CodeHostCardFetcherMap>`, so type-check fails if a platform or resource type is missing.
- `scripts/generate-code-host-card-data.ts` — scans `src/content` for registered directives outside code blocks, resolves targets through the shared registry, fetches each unique key and writes `src/constants/code-host-card-data.json`. Runs are serialized with a lock file and the cache is published with an atomic temp-file rename; on failure the previous cache entry is kept, after repeated transient failures the platform is skipped for the rest of the run, and without cache the card renders placeholders.
- `src/components/features/GithubCardManager.astro` — GitHub-only browser refresh for repository stars/forks. All other data is static at build time. Platform-specific client enhancers must scope themselves with `data-platform` and `data-type`.
- `src/styles/markdown-extend.styl` — shared card layout plus per-platform logo classes (`.github-logo`, `.cnb-logo`).

## Adding a platform

1. Add `src/utils/code-host-card/<id>.ts` exporting a `CodeHostCardPlatformDefinition`. Extend the `CodeHostPlatform` union and `CODE_HOST_PLATFORM_IDS`, then add it to `CODE_HOST_CARD_PLATFORMS` in `src/utils/code-host-card/index.ts`.
2. Add `scripts/code-host-card-fetchers/<id>.ts` exporting a `CodeHostCardFetcherMap`, and register it in `scripts/code-host-card-fetchers/index.ts`. Normalize the platform payload into `CodeHostCardData` and use the shared helpers where possible.
3. Add the logo style (or set `logoText` to render text) in `src/styles/markdown-extend.styl`.
4. Add usage and examples to `src/content/posts/markdown-extended.md`, run `pnpm cards`, then verify with `pnpm check`, `pnpm type-check` and `pnpm build`.
5. If the platform should refresh any resource in the browser, add a scoped enhancer rather than changing the generic renderer.

## Cache and render contract

- Cache keys are `{platform}:{type}:{repo}` for repositories, `{platform}:{type}:{repo}#{number}` for issues/PRs, `{platform}:release:{repo}@{latest|tag:<tag>}` for releases, `{platform}:commit:{repo}@{HEAD|ref:<ref>}` for commits and `{platform}:user:{user}` for users. Repository/user keys lower-case the path; tag and ref keep their original case. Omitted `tag`/`ref` and explicitly provided values such as `latest`/`HEAD` intentionally resolve to distinct keys.
- Only public repositories are cached: GitHub fetchers check repository visibility before caching data for any resource, and CNB rejects non-public repository payloads.
- The renderer reads only the normalized cache fields and the resolved target. It never calls platform APIs; fetchers are the only place that knows platform payload shapes.
- Keep platform-specific code in its own definition/fetcher modules. Shared modules should stay free of `if (platform === ...)` branches.
