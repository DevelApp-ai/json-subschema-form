# Publishing

The publish pipeline (`.github/workflows/publish.yml`, milestone M15 / issue #34) releases the npm packages to npmjs.org and the NuGet packages to GitHub Packages, the GitHub Release, and NuGet.org, following org decisions [DevelApp-ai/DevelApp-Repo-Global#73](https://github.com/DevelApp-ai/DevelApp-Repo-Global/issues/73) (channel order, no silent failures) and [#38](https://github.com/DevelApp-ai/DevelApp-Repo-Global/issues/38) (Certum signing, #73 amendment: SHA-256 fingerprint).

## Triggering a release

Push the `release/publish` branch carrying a `release.json`:

```json
{ "version": "0.1.0" }
```

The version must equal every `packages/*/package.json` version and the `<Version>` in both csprojs; `scripts/prepare-publish.mjs --check` fails the run otherwise. Pull requests touching `packages/`, `dotnet/`, `scripts/`, or the workflow run the same build, pack, and verify jobs as a smoke lane but never sign and never publish.

## npm side

- Each package builds a real `dist/` (JS + d.ts): plain `tsc` emit for core, fixtures, react, vue, svelte (plus the copied `.svelte` sources, Svelte library convention), and webcomponents (plus the esbuild ES bundle); `babel-preset-solid` + declaration-only `tsc` for Solid (tsc cannot transform Solid's JSX); `ng-packagr` for Angular (the publishable manifest is generated in `packages/angular/dist`).
- npm's `publishConfig` does **not** override `main`/`exports`/`files` (that is pnpm-only), so `scripts/prepare-publish.mjs` rewrites the manifests to the dist shape at publish time; development keeps resolving `src/` (tests, demos, and the Pages build are untouched).
- Publishing authenticates with npmjs.org OIDC trusted publishing: `id-token: write`, npm CLI >= 11.5.1 (`npm install -g npm@latest`), no stored tokens. Provenance attestations are generated automatically (public repo).
- Publish order: core first (the adapters depend on it), then fixtures, react, vue, svelte, solid, webcomponents, angular.

## NuGet side (strict order, org #73)

1. **GitHub Packages first** (`GITHUB_TOKEN`, `--skip-duplicate`).
2. **GitHub Release second** (tag `v{version}`, both signed nupkgs attached).
3. **NuGet.org last** via `NuGet/login@v1` OIDC trusted publishing (temp API key; `user: larsbuch`, the nuget.org username of the account that created the policies). The step has no `continue-on-error`: a NuGet.org failure turns the job red instead of vanishing.

Signing (push builds only; PRs skip it, per org #38) runs on `windows-latest` through the Certum SimplySign action and gates publishing: every nupkg is signed with `dotnet nuget sign --certificate-fingerprint <SHA-256> --timestamper http://time.certum.pl` and verified with `dotnet nuget verify` before anything is pushed. The publish pipeline runs one at a time (`concurrency: publish`), and the SimplySign login session must not overlap with signing in other repos.

## Lars-side prerequisites (the pipeline fails loudly without them)

- npmjs.org trusted-publisher registrations for every `@json-subschema-form/*` package: organization DevelApp-ai, repository `json-subschema-form`, workflow file `publish.yml`, no environment. Note: new (greenfield) packages may need a one-time manual bootstrap publish or `npm trust` registration before trusted publishing attaches, and unvalidated trusted-publisher configurations expire 48 hours after creation until the first successful publish validates them.
- NuGet.org trusted-publishing policies for `JsonSubschemaForm.Core` and `JsonSubschemaForm.Blazor` (repository `json-subschema-form`, workflow `publish.yml`, no environment), created by the `larsbuch` nuget.org account under the DevelApp organization. The `NuGet/login@v1` `user` input must be the username of the policy **creator**, not the policy owner: nuget.org's token exchange matches policies under the account that created them, and the first v0.1.0 attempt (2026-12-03) failed with HTTP 401 "No matching trust policy owned by user" while the login passed the owner. The workflow therefore hardcodes `user: larsbuch`.
- Org secrets visible to this repository: `CODE_SIGNING_CERT_FINGERPRINT_SHA256`, `CODE_SIGNING_CERT_THUMBPRINT`, `CERTUM_SIMPLYSIGN_USERID`, `CERTUM_SIMPLYSIGN_OTP_URI` (the repo allowlist entry for the signing secrets).
- The `@json-subschema-form` npm organization/scope owned by DevelApp-ai.
