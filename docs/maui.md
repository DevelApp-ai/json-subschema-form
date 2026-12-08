# Hosting the Blazor components in .NET MAUI

The Blazor adapter ([dotnet/src/JsonSubschemaForm.Blazor](../dotnet/src/JsonSubschemaForm.Blazor)) is a plain Razor class library: it renders components and runs the engine entirely on the client, with no server round-trips and no JavaScript interop. That makes it a natural fit for **BlazorWebView** in .NET MAUI: the same form engine that powers the WebAssembly demo also runs on Android, iOS, macOS, and Windows, inside a native app shell. This is the D0 decision #4 follow-up: document the hosting path; no adapter code is required.

## Prerequisites

- .NET 8 SDK
- MAUI workload: `dotnet workload install maui`
- A MAUI app: `dotnet new maui -n JsfMauiApp`
- A reference to the component library. Either a project reference:

```xml
<ItemGroup>
  <ProjectReference Include="path/to/json-subschema-form/dotnet/src/JsonSubschemaForm.Blazor/JsonSubschemaForm.Blazor.csproj" />
</ItemGroup>
```

or the NuGet package (`DevelApp.JsonSubschemaForm.Blazor`), once published. The library references `Microsoft.AspNetCore.Components.Web` as a package (not a `FrameworkReference`), so it composes cleanly with the MAUI Blazor WebView host.

## 1. Register the Blazor WebView services

In `MauiProgram.cs`, add the BlazorWebView services next to the standard MAUI registration:

```csharp
using Microsoft.Extensions.Logging;

namespace JsfMauiApp;

public static class MauiProgram
{
    public static MauiApp CreateMauiApp()
    {
        var builder = MauiApp.CreateBuilder();
        builder
            .UseMauiApp<App>()
            .ConfigureFonts(fonts =>
            {
                fonts.AddFont("OpenSans-Regular.ttf", "OpenSansRegular");
            });

        // BlazorWebView hosting for the json-subschema-form components.
        builder.Services.AddMauiBlazorWebView();
#if DEBUG
        builder.Services.AddBlazorWebViewDeveloperTools();
#endif

        return builder.Build();
    }
}
```

## 2. Provide the host page and static assets

MAUI's `BlazorWebView` serves static assets from the app resources. Put the host page under `Resources/Raw/wwwroot/index.html` (the .NET 8 MAUI Blazor template's location; the files' build action is `MauiAsset`):

```html
<!doctype html>
<html lang="en">
  <head>
    <meta charset="UTF-8" />
    <meta name="viewport" content="width=device-width, initial-scale=1.0" />
    <title>json-subschema-form (MAUI)</title>
    <link rel="stylesheet" href="app.css" />
  </head>
  <body>
    <div id="app"></div>
    <script src="_framework/blazor.webview.js"></script>
  </body>
</html>
```

Copy the demo stylesheet (`dotnet/apps/demo-blazor/wwwroot/app.css`) next to it, or ship your own: the adapter's markup is unstyled and semantic, styled entirely through the `jsf-*` classes.

## 3. Mount the form component

Replace the default `MainPage` content with a `BlazorWebView` whose root component is a small Razor wrapper around `JsfForm`:

`MainPage.xaml`:

```xml
<ContentPage xmlns="http://schemas.microsoft.com/dotnet/2021/maui"
             xmlns:x="http://schemas.microsoft.com/winfx/2009/xaml"
             xmlns:local="clr-namespace:JsfMauiApp"
             x:Class="JsfMauiApp.MainPage">
    <BlazorWebView HostPage="wwwroot/index.html">
        <BlazorWebView.RootComponents>
            <RootComponent Selector="#app"
                            ComponentType="{x:Type local:FormHost}" />
        </BlazorWebView.RootComponents>
    </BlazorWebView>
</ContentPage>
```

`FormHost.razor`:

```razor
@using System.Text.Json
@using System.Text.Json.Nodes
@using JsonSubschemaForm.Blazor
@using JsonSubschemaForm.Core

<MainLayout>
    <JsfForm Schema="_schema" InitialData="_initialData">
        <SubmitPanel />
    </JsfForm>
</MainLayout>

@code {
    // Any JsonObject schema works; this is fixture 001 from the shared set.
    private readonly JsonObject _schema = new JsonObject
    {
        ["type"] = "object",
        ["title"] = "Person",
        ["properties"] = new JsonObject
        {
            ["name"] = new JsonObject { ["type"] = "string", ["title"] = "Name" },
            ["age"] = new JsonObject { ["type"] = "integer", ["minimum"] = 0 },
            ["role"] = new JsonObject { ["enum"] = new JsonArray("admin", "user"), ["title"] = "Role" },
        },
        ["required"] = new JsonArray("name"),
    };

    private readonly JsonObject _initialData = new JsonObject { ["name"] = "Lars" };
}
```

`SubmitPanel.razor` (the same pattern as the WebAssembly demo):

```razor
@using JsonSubschemaForm.Blazor
@using JsonSubschemaForm.Core

<div class="submit-panel">
    <button type="button" @onclick="Submit">Submit</button>
    @if (_result is not null)
    {
        <pre class="result @(_result.Ok ? "result-ok" : "result-error")">@_result</pre>
    }
</div>

@code {
    [CascadingParameter]
    public FormLogicContext Context { get; set; } = null!;

    private SubmitResult? _result;

    private void Submit()
    {
        _result = Context.Engine.Submit();
    }
}
```

Because `FormLogicContext` is a cascading parameter, any component inside `JsfForm`'s `ChildContent` can reach the engine (`Context.Engine`) and call `Submit()`, `ValidateAll()`, `Change()`, or the M7 array operations. Widget overrides work exactly as on the web: pass `Widgets` (widget name to component `Type`) to `JsfForm`.

## How the engine behaves on device

- **Everything runs locally.** Splitting, validation, error routing, and the per-node stores execute inside the WebView's .NET runtime; no network access is needed after deployment.
- **Live validation, live errors.** Field edits validate their own node and re-render just that node; cross-node rules (if/then) surface on submit or `ValidateAll()`, the same contract as every other adapter.
- **UISchema stays render-only.** `hidden` fields keep validating and keep flowing through the data document; only rendering is skipped.
- **Identity rebuilds.** Assigning a new `JsonObject` instance to `Schema`/`InitialData`/`UiSchema`/`Widgets` rebuilds the engine, mirroring the TS adapters' context identity.

## Platform notes

- **Windows** requires the WebView2 runtime (present on current Windows 10/11 installs; the MAUI template declares the bootstrapper dependency).
- **Android/iOS/macOS** use the platform WebView (Android WebView / WKWebView); the MAUI Blazor template's `net8.0-android`, `net8.0-ios`, `net8.0-maccatalyst` targets all host `BlazorWebView`.
- **No JavaScript interop** is used by the adapter itself; `blazor.webview.js` is the standard host bootstrap and nothing else.
- The library targets `net8.0`, matching the MAUI Blazor templates; MAUI's `Microsoft.AspNetCore.Components.WebView.Maui` provides the hosting types (`AddMauiBlazorWebView`, `BlazorWebView`, `RootComponent`).

## Verify

Run the app on any target (`dotnet build -t:Run -f net8.0-android`, or F5 in Visual Studio with the desired head): the fixture-001 form renders, live errors appear while typing, and Submit prints the engine result exactly like the WebAssembly demo at [dotnet/apps/demo-blazor](../dotnet/apps/demo-blazor).
