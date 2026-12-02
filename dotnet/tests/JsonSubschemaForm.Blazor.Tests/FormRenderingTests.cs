using System.Text.Json.Nodes;
using Bunit;
using Microsoft.AspNetCore.Components;
using JsonSubschemaForm.Blazor;
using JsonSubschemaForm.Core;
using Xunit;

namespace JsonSubschemaForm.Blazor.Tests;

/// <summary>
/// bUnit render and interaction tests for the Blazor adapter: every shared
/// fixture renders through the real components, and the interaction tests pin
/// live error updates, the empty-number absence rule, hidden fields, widget
/// overrides, and array Add.
/// </summary>
public class FormRenderingTests : TestContext
{
    /// <summary>Renders the engine probe inside JsfForm's child content.</summary>
    private static readonly RenderFragment ProbeFragment = builder =>
    {
        builder.OpenComponent<EngineProbe>(0);
        builder.CloseComponent();
    };

    public static IEnumerable<object[]> FixtureNames()
    {
        return FixtureLoader.Load().Select(f => new object[] { f.Name });
    }

    private static IRenderedComponent<JsfForm> RenderFixture(
        TestContext ctx,
        JsonObject fixture,
        IDictionary<string, Type>? widgets = null,
        RenderFragment? childContent = null)
    {
        var schema = fixture["schema"]!.AsObject();
        var initialData = fixture["initialData"]?.DeepClone();
        var uiSchema = fixture["uiSchema"] as JsonObject;
        return ctx.RenderComponent<JsfForm>(parameters =>
        {
            parameters
                .Add(p => p.Schema, schema)
                .Add(p => p.InitialData, initialData)
                .Add(p => p.UiSchema, uiSchema);
            if (widgets is not null)
            {
                parameters.Add(p => p.Widgets, widgets);
            }
            if (childContent is not null)
            {
                parameters.Add(p => p.ChildContent, childContent);
            }
        });
    }

    [Fact]
    public void TheSharedSuiteLoads()
    {
        Assert.True(FixtureLoader.Load().Count >= 17);
    }

    [Theory]
    [MemberData(nameof(FixtureNames))]
    public void RendersFixtureScenario(string fixtureName)
    {
        using var ctx = new TestContext();
        var fixture = FixtureLoader.ByName(fixtureName);
        var cut = RenderFixture(ctx, fixture);

        Assert.NotEmpty(cut.Markup);
        Assert.True(
            cut.FindAll(".jsf-field, .jsf-group, .jsf-options, .jsf-array").Count > 0,
            $"fixture {fixtureName}: expected at least one rendered widget");
    }

    [Fact]
    public void RendersFieldsWithLabelsRequiredMarkerAndEnumSelect()
    {
        using var ctx = new TestContext();
        var cut = RenderFixture(ctx, FixtureLoader.ByName("001-flat-object.json"));

        Assert.Contains("Name *", cut.Markup);
        Assert.Single(cut.FindAll("input.jsf-input[type=text]"));
        Assert.Equal(1, cut.FindAll("input.jsf-input[type=number]").Count);

        var select = cut.Find("select.jsf-input");
        var optionTexts = select.QuerySelectorAll("option").Select(o => o.TextContent).ToList();
        Assert.Equal(new[] { "", "admin", "user" }, optionTexts);
    }

    [Fact]
    public void ChangeUpdatesTheLiveDataSlice()
    {
        using var ctx = new TestContext();
        var fixture = FixtureLoader.ByName("001-flat-object.json");
        var cut = RenderFixture(ctx, fixture, childContent: ProbeFragment);
        var engine = cut.FindComponent<EngineProbe>().Instance.Context.Engine;

        cut.Find("input[type=number]").Change("42");

        var data = engine.GetData()!.AsObject();
        Assert.Equal(42, data["age"]!.GetValue<double>());
        Assert.Equal("Lars", data["name"]!.GetValue<string>());
    }

    [Fact]
    public void CrossNodeErrorAppearsOnRevalidationAndClearsLiveOnFix()
    {
        using var ctx = new TestContext();
        var cut = RenderFixture(ctx, FixtureLoader.ByName("010-if-then-cross-node.json"), childContent: ProbeFragment);
        var engine = cut.FindComponent<EngineProbe>().Instance.Context.Engine;

        // Owner-only validation: changing country does not yet surface the
        // cross-node rule (the engine contract mirrors the TS core).
        var inputs = cut.FindAll("input[type=text]");
        inputs[0].Change("US");
        Assert.Empty(cut.FindAll(".jsf-error"));

        // A full validation (what Submit does) routes the parent-scoped
        // required error to the region node, like the fixture replay.
        engine.ValidateAll();
        Assert.True(cut.FindAll(".jsf-error").Count > 0, "expected the routed required error");

        // Filling region revalidates its owner node and clears the error live.
        inputs[1].Change("CA");
        Assert.Empty(cut.FindAll(".jsf-error"));
    }

    [Fact]
    public void EmptyNumberMakesTheLocationAbsentInsteadOfNull()
    {
        using var ctx = new TestContext();
        var fixture = FixtureLoader.ByName("001-flat-object.json");
        fixture["initialData"] = new JsonObject { ["age"] = 5 };
        var cut = RenderFixture(ctx, fixture, childContent: ProbeFragment);
        var engine = cut.FindComponent<EngineProbe>().Instance.Context.Engine;
        Assert.True(engine.Peek()!.AsObject().ContainsKey("age"));

        cut.Find("input[type=number]").Change("");

        // The TS core stores undefined for a cleared number; the C# engine
        // removes the location, so it reads as absent, not JSON null.
        Assert.False(engine.Peek()!.AsObject().ContainsKey("age"));
    }

    [Fact]
    public void HiddenFieldRendersNothingButKeepsDataAndValidation()
    {
        using var ctx = new TestContext();
        var fixture = FixtureLoader.ByName("016-ui-order-hidden.json");
        fixture["initialData"] = new JsonObject { ["countryCode"] = "DK" };
        var cut = RenderFixture(ctx, fixture, childContent: ProbeFragment);
        var engine = cut.FindComponent<EngineProbe>().Instance.Context.Engine;

        Assert.DoesNotContain("Country code", cut.Markup);
        Assert.Equal("DK", engine.Peek()!.AsObject()["countryCode"]!.GetValue<string>());

        // Render-only contract: with the value present, submit succeeds and
        // returns the hidden field's data. Removing the location (the data
        // still flows through the hidden node's engine path) blocks submit
        // with the required error, exactly like the TS adapter.
        Assert.True(engine.Submit().Ok);

        engine.Unset("/countryCode");
        var blocked = engine.Submit();
        Assert.False(blocked.Ok);
        Assert.Equal("required", Assert.Single(blocked.Errors).Keyword);
    }

    [Fact]
    public void WidgetOverrideReplacesTheDefaultTextWidget()
    {
        using var ctx = new TestContext();
        var cut = RenderFixture(
            ctx,
            FixtureLoader.ByName("001-flat-object.json"),
            widgets: new Dictionary<string, Type> { ["text"] = typeof(MarkerWidget) });

        Assert.Single(cut.FindAll(".jsf-marker"));
        Assert.Empty(cut.FindAll("input[type=text]"));
        // The number and select widgets are untouched.
        Assert.Equal(1, cut.FindAll("input[type=number]").Count);
        Assert.Equal(1, cut.FindAll("select").Count);
    }

    [Fact]
    public void OptionsNodeRendersAllBranches()
    {
        using var ctx = new TestContext();
        var cut = RenderFixture(ctx, FixtureLoader.ByName("012-anyof-validation.json"));

        Assert.Equal(2, cut.FindAll(".jsf-branch").Count);
        Assert.Contains("Card", cut.Markup);
        Assert.Contains("PayPal email", cut.Markup);
        Assert.Contains("Fill in the branch that applies.", cut.Markup);
    }

    [Fact]
    public void ArrayAddAppendsTheDefaultItemValue()
    {
        using var ctx = new TestContext();
        var cut = RenderFixture(ctx, FixtureLoader.ByName("005-arrays.json"), childContent: ProbeFragment);
        var engine = cut.FindComponent<EngineProbe>().Instance.Context.Engine;

        cut.FindAll(".jsf-add")[0].Click();

        Assert.Equal(1, cut.FindAll(".jsf-item").Count);
        var hobbies = engine.Peek()!.AsObject()["hobbies"]!.AsArray();
        Assert.Equal(1, hobbies.Count);
        Assert.Equal("", hobbies[0]!.GetValue<string>());
    }

    [Fact]
    public void ArrayOperationsRemoveMoveAndAddThroughWidgetButtons()
    {
        using var ctx = new TestContext();
        var fixture = FixtureLoader.ByName("005-arrays.json");
        fixture["initialData"] = JsonNode.Parse("""{"hobbies":["a","b","c"]}""");
        var cut = RenderFixture(ctx, fixture, childContent: ProbeFragment);
        var engine = cut.FindComponent<EngineProbe>().Instance.Context.Engine;

        Assert.Equal(3, cut.FindAll(".jsf-item").Count);

        // Remove the first item through the per-item button.
        cut.FindAll(".jsf-remove")[0].Click();
        Assert.Equal("""{"hobbies":["b","c"]}""", engine.GetData()!.ToJsonString());

        // Move the (now first) item down: [b, c] -> [c, b].
        cut.FindAll(".jsf-move-down")[0].Click();
        Assert.Equal("""{"hobbies":["c","b"]}""", engine.GetData()!.ToJsonString());

        // Move it back up via the second item's control: [c, b] -> [b, c].
        // (The first item's move-up is disabled at the bound; bUnit would
        // still fire the handler, so the test uses the enabled button.)
        cut.FindAll(".jsf-move-up")[1].Click();
        Assert.Equal("""{"hobbies":["b","c"]}""", engine.GetData()!.ToJsonString());

        // Add appends the template default through the engine op.
        cut.FindAll(".jsf-add")[0].Click();
        Assert.Equal("""{"hobbies":["b","c",""]}""", engine.GetData()!.ToJsonString());
        Assert.Equal(3, cut.FindAll(".jsf-item").Count);
    }

    [Fact]
    public void ArrayOperationButtonsDisableAtTheBounds()
    {
        using var ctx = new TestContext();
        var fixture = FixtureLoader.ByName("005-arrays.json");
        fixture["initialData"] = JsonNode.Parse("""{"hobbies":["a","b"]}""");
        var cut = RenderFixture(ctx, fixture);
        var items = cut.FindAll(".jsf-item");

        // First item: move up disabled, move down enabled. Second: reversed.
        Assert.True(items[0].QuerySelector(".jsf-move-up")!.HasAttribute("disabled"));
        Assert.False(items[0].QuerySelector(".jsf-move-down")!.HasAttribute("disabled"));
        Assert.False(items[1].QuerySelector(".jsf-move-up")!.HasAttribute("disabled"));
        Assert.True(items[1].QuerySelector(".jsf-move-down")!.HasAttribute("disabled"));
    }

    [Fact]
    public void FormatDerivedWidgetsRenderTypedInputs()
    {
        using var ctx = new TestContext();
        var cut = RenderFixture(ctx, FixtureLoader.ByName("019-widget-vocabulary.json"));

        // The M13 format-derived defaults, one typed input each.
        Assert.Single(cut.FindAll("textarea.jsf-input"));
        Assert.Single(cut.FindAll("input.jsf-input[type=date]"));
        Assert.Single(cut.FindAll("input.jsf-input[type=datetime-local]"));
        Assert.Single(cut.FindAll("input.jsf-input[type=time]"));
        Assert.Single(cut.FindAll("input.jsf-input[type=email]"));
        Assert.Single(cut.FindAll("input.jsf-input[type=url]"));
        Assert.Single(cut.FindAll("input.jsf-input[type=password]"));
        // Enum keeps its select default; the unknown format stays text.
        Assert.Single(cut.FindAll("select.jsf-input"));
    }

    [Fact]
    public void RadioOverrideRendersEnumAndPicksValue()
    {
        using var ctx = new TestContext();
        var cut = RenderFixture(ctx, FixtureLoader.ByName("019-widget-vocabulary.json"), childContent: ProbeFragment);
        var engine = cut.FindComponent<EngineProbe>().Instance.Context.Engine;

        var radios = cut.FindAll("input[type=radio]");
        Assert.Equal(2, radios.Count);
        radios[1].Change(true);

        Assert.Equal("pro", engine.GetData()!.AsObject()["tier"]!.GetValue<string>());
    }

    [Fact]
    public void RangeOverrideCarriesSchemaBoundsAndReportsNumbers()
    {
        using var ctx = new TestContext();
        var cut = RenderFixture(ctx, FixtureLoader.ByName("019-widget-vocabulary.json"), childContent: ProbeFragment);
        var engine = cut.FindComponent<EngineProbe>().Instance.Context.Engine;

        var range = cut.Find("input.jsf-input[type=range]");
        Assert.Equal("0", range.GetAttribute("min"));
        Assert.Equal("10", range.GetAttribute("max"));

        range.Change("7");
        Assert.Equal(7, engine.GetData()!.AsObject()["priority"]!.GetValue<double>());
    }
}
