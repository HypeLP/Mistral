using System.Text.Json.Serialization;
using MediaBrowser.Common.Api;
using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;

namespace Mistral.Plugin;

[ApiController]
[Authorize(Policy = Policies.RequiresElevation)]
[Route("Mistral/Settings")]
public sealed class SettingsController : ControllerBase
{
    [HttpGet]
    public IActionResult Get()
    {
        Response.Headers.CacheControl = "no-store";
        var config = Plugin.Instance?.Configuration ?? new PluginConfiguration();
        return Ok(new
        {
            modules = new
            {
                theme = config.EnableTheme,
                splash = config.EnableSplash,
                navigation = config.EnableNavigation,
                spotlight = config.EnableSpotlight,
                seasons = config.EnableSeasons,
                extras = config.EnableExtras,
                search = config.EnableSearch,
                intermission = config.EnableIntermission,
                preview = config.EnablePreview,
                specs = config.EnableSpecs,
                collections = config.EnableCollections,
                upnext = config.EnableUpNext,
                transitions = config.EnableTransitions
            },
            integrations = new
            {
                mdblistConfigured = !string.IsNullOrWhiteSpace(SpecsRatingsFeed.MdblistKey),
                mdblistSaved = !string.IsNullOrWhiteSpace(config.MdblistKey),
                omdbConfigured = !string.IsNullOrWhiteSpace(SpecsRatingsFeed.OmdbKey),
                omdbSaved = !string.IsNullOrWhiteSpace(config.OmdbKey)
            }
        });
    }

    [HttpPut]
    public IActionResult Put([FromBody] SaveMistralSettings body)
    {
        if (Plugin.Instance is not { } plugin) return StatusCode(503);

        var next = plugin.Configuration.Clone();

        if (body.Modules is { } m)
        {
            if (m.Theme.HasValue) next.EnableTheme = m.Theme.Value;
            if (m.Splash.HasValue) next.EnableSplash = m.Splash.Value;
            if (m.Navigation.HasValue) next.EnableNavigation = m.Navigation.Value;
            if (m.Spotlight.HasValue) next.EnableSpotlight = m.Spotlight.Value;
            if (m.Seasons.HasValue) next.EnableSeasons = m.Seasons.Value;
            if (m.Extras.HasValue) next.EnableExtras = m.Extras.Value;
            if (m.Search.HasValue) next.EnableSearch = m.Search.Value;
            if (m.Intermission.HasValue) next.EnableIntermission = m.Intermission.Value;
            if (m.Preview.HasValue) next.EnablePreview = m.Preview.Value;
            if (m.Specs.HasValue) next.EnableSpecs = m.Specs.Value;
            if (m.Collections.HasValue) next.EnableCollections = m.Collections.Value;
            if (m.UpNext.HasValue) next.EnableUpNext = m.UpNext.Value;
            if (m.Transitions.HasValue) next.EnableTransitions = m.Transitions.Value;
        }

        static bool IsValidToken(string value, int maxLen) =>
            value.Length <= maxLen && value.All(ch => char.IsAsciiLetterOrDigit(ch) || ch is '.' or '_' or '-');

        if (body.MdblistKey is not null)
        {
            var trimmed = body.MdblistKey.Trim();
            if (!IsValidToken(trimmed, 512)) return BadRequest(new { code = "invalid_mdblist_key" });
            next.MdblistKey = trimmed;
        }

        if (body.OmdbKey is not null)
        {
            var trimmed = body.OmdbKey.Trim();
            if (!IsValidToken(trimmed, 512)) return BadRequest(new { code = "invalid_omdb_key" });
            next.OmdbKey = trimmed;
        }

        plugin.UpdateConfiguration(next);
        return NoContent();
    }

    public sealed record ModuleToggles(
        [property: JsonPropertyName("theme")] bool? Theme,
        [property: JsonPropertyName("splash")] bool? Splash,
        [property: JsonPropertyName("navigation")] bool? Navigation,
        [property: JsonPropertyName("spotlight")] bool? Spotlight,
        [property: JsonPropertyName("seasons")] bool? Seasons,
        [property: JsonPropertyName("extras")] bool? Extras,
        [property: JsonPropertyName("search")] bool? Search,
        [property: JsonPropertyName("intermission")] bool? Intermission,
        [property: JsonPropertyName("preview")] bool? Preview,
        [property: JsonPropertyName("specs")] bool? Specs,
        [property: JsonPropertyName("collections")] bool? Collections,
        [property: JsonPropertyName("upnext")] bool? UpNext,
        [property: JsonPropertyName("transitions")] bool? Transitions);

    public sealed record SaveMistralSettings(
        [property: JsonPropertyName("modules")] ModuleToggles? Modules,
        [property: JsonPropertyName("mdblistKey")] string? MdblistKey,
        [property: JsonPropertyName("omdbKey")] string? OmdbKey);
}
