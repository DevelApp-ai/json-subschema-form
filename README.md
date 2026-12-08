# json-subschema-form

Used to create forms from JSON Schema by splitting the schema into subschemas that are validated individually.

One form engine, many frontends: the schema splitting, validation, data ownership, and error routing live in a framework-agnostic core, with thin adapters for React, Vue, Svelte, Solid, Angular, Web Components (vanilla custom elements, zero-dependency), plain JavaScript, and Blazor (a native C# port verified against the same conformance fixtures). "The same logic" across languages is enforced by CI, not by convention.

The default widget set goes beyond plain text: string `format` derives typed inputs (`date`, `date-time`, `time`, `email`, `uri`, `password`, `textarea`), enums render as selects, and a UISchema override can swap any field to `radio`, `range`, or a custom widget; unknown widget names fall back to text.

See [ARCHITECTURE.md](./ARCHITECTURE.md) for the full design: layered architecture, engine contract, splitter rules, fixture format, and delivery milestones M1-M6. The delivery plan is tracked as a parent issue with one sub-issue per milestone.

Live demos for all six adapters (React, Vue, Svelte, Solid, Angular, Web Components), each rendering the same fixture scenarios from a shared landing page: https://develapp-ai.github.io/json-subschema-form/

The C# side lives under [dotnet/](./dotnet): a native port of the core engine, a Blazor component library ([JsfForm](./dotnet/src/JsonSubschemaForm.Blazor) mirroring the React adapter), a bUnit suite rendering the same fixtures through the real components, and a Blazor WebAssembly demo ([dotnet/apps/demo-blazor](./dotnet/apps/demo-blazor)) with the same five scenarios. The Blazor components also host in .NET MAUI via BlazorWebView: see [docs/maui.md](./docs/maui.md).

## Publishing

Releases go through [docs/publish.md](./docs/publish.md): the npm packages publish to npmjs.org via OIDC trusted publishing (no stored tokens), and the NuGet packages follow the org-standard channel order (GitHub Packages, GitHub Release with signed nupkgs, then NuGet.org), with Certum signing gating the release. Pushing the `release/publish` branch with a `release.json` triggers a release; pull requests run the same jobs as a smoke lane without signing or publishing.

Current release: **v0.1.1** (all 8 npm packages live on npmjs.org via OIDC trusted publishing; DevelApp.JsonSubschemaForm.Core/.Blazor live on NuGet.org via trusted publishing under the DevelApp org policy; signed GitHub Release v0.1.1 is out).

## License

MIT. Copyright (c) 2026 DevelApp.ai ApS. See [LICENSE](./LICENSE).
