using System.Globalization;
using System.Net.Http.Headers;
using System.Security.Cryptography;
using System.Text;
using System.Text.Json;
using System.Text.Json.Serialization;
using MediaBrowser.Common.Api;
using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;
using Microsoft.AspNetCore.WebUtilities;
using Microsoft.Extensions.Caching.Memory;

namespace Mistral.Plugin;

[ApiController]
[Authorize]
[Route("Mistral/Radar")]
public sealed class RadarController(RadarFeed feed, RadarSchedules schedules) : ControllerBase
{
    [HttpGet]
    public async Task<IActionResult> Get(
        [FromQuery] string country = "DE", [FromQuery] string category = "cinema",
        [FromQuery] string language = "de", [FromQuery] int provider = 0, [FromQuery] DateOnly? week = null)
    {
        country = country.ToUpperInvariant();
        if (country.Length != 2 || !country.All(char.IsAsciiLetterUpper)
            || category is not ("cinema" or "streaming" or "anime")
            || language is not ("de" or "en")
            || (provider != 0 && !RadarFeed.Providers.Contains(provider)))
        {
            return BadRequest();
        }

        var today = DateOnly.FromDateTime(DateTime.UtcNow);
        if (week is { } start && (start < today.AddDays(-35) || start > today.AddDays(28)))
        {
            return BadRequest();
        }

        var token = RadarFeed.Token;
        if (week is { } startOfWeek && category != "cinema")
        {
            return await GetScheduleAsync(country, category, language, provider, startOfWeek, token);
        }

        if (string.IsNullOrWhiteSpace(token))
        {
            return StatusCode(503, new { code = "tmdb_not_configured" });
        }

        try
        {
            var entries = await feed.GetAsync(country, category, language, provider, token, HttpContext.RequestAborted, week);
            return Ok(entries);
        }
        catch (Exception error) when (error is HttpRequestException or JsonException or TaskCanceledException
            && !HttpContext.RequestAborted.IsCancellationRequested)
        {
            return StatusCode(502, new { code = "tmdb_unavailable" });
        }
    }

    private async Task<IActionResult> GetScheduleAsync(
        string country, string category, string language, int provider, DateOnly week, string? token)
    {
        var cancellation = HttpContext.RequestAborted;
        var publicSchedule = TrySourceAsync(
            () => category == "anime" ? schedules.AnimeAsync(week, cancellation) : schedules.StreamingAsync(country, week, provider, cancellation),
            cancellation);
        var tmdbSchedule = category == "streaming" && !string.IsNullOrWhiteSpace(token)
            ? TrySourceAsync(() => feed.GetAsync(country, category, language, provider, token, cancellation), cancellation)
            : Task.FromResult<IReadOnlyList<RadarFeed.RadarEntry>?>([]);
        await Task.WhenAll(publicSchedule, tmdbSchedule);
        if (publicSchedule.Result is null && tmdbSchedule.Result is not { Count: > 0 })
        {
            return StatusCode(502, new { code = "schedule_unavailable" });
        }
        var entries = (publicSchedule.Result ?? [])
            .Concat((tmdbSchedule.Result ?? []).Where(entry => entry.Type == "movie" &&
                RadarFeed.InRange(entry.Date, week, week.AddDays(6))))
            .OrderBy(entry => entry.Date);
        return Ok(new { entries, partial = publicSchedule.Result is null || tmdbSchedule.Result is null });
    }

    private static async Task<IReadOnlyList<RadarFeed.RadarEntry>?> TrySourceAsync(
        Func<Task<IReadOnlyList<RadarFeed.RadarEntry>>> fetch, CancellationToken cancellation)
    {
        try
        {
            return await fetch();
        }
        catch (Exception error) when ((error is HttpRequestException or JsonException or OperationCanceledException)
            && !cancellation.IsCancellationRequested)
        {
            return null;
        }
    }

    [HttpGet("Settings")]
    [Authorize(Policy = Policies.RequiresElevation)]
    public IActionResult GetSettings()
    {
        Response.Headers.CacheControl = "no-store";
        return Ok(new
        {
            configured = !string.IsNullOrWhiteSpace(RadarFeed.Token),
            saved = !string.IsNullOrWhiteSpace(Plugin.Instance?.Configuration.TmdbToken)
        });
    }

    [HttpPut("Settings")]
    [Authorize(Policy = Policies.RequiresElevation)]
    public IActionResult PutSettings([FromBody] SaveRadarSettings settings)
    {
        var token = settings.Token?.Trim();
        if (token is null || token.Length > 4096 || token.Any(character =>
            !char.IsAsciiLetterOrDigit(character) && character is not ('.' or '_' or '-')))
        {
            return BadRequest();
        }

        if (Plugin.Instance is not { } plugin)
        {
            return StatusCode(503);
        }

        var next = plugin.Configuration.Clone();
        next.TmdbToken = token;
        plugin.UpdateConfiguration(next);
        return NoContent();
    }

    public sealed record SaveRadarSettings([property: JsonPropertyName("token")] string? Token);
}

public sealed class RadarFeed : IDisposable
{
    internal static readonly int[] Providers = [8, 9, 337, 1899, 118, 350, 531, 283, 15, 386];
    private readonly MemoryCache _cache = new(new MemoryCacheOptions { SizeLimit = 128 });
    private readonly SemaphoreSlim _refresh = new(1);
    private readonly HttpClient _client = new(new HttpClientHandler { AllowAutoRedirect = false })
    {
        BaseAddress = new Uri("https://api.themoviedb.org/3/"),
        Timeout = TimeSpan.FromSeconds(10),
        MaxResponseContentBufferSize = 4_194_304
    };

    internal static string? Token => Plugin.Instance?.Configuration.TmdbToken is { Length: > 0 } saved
        ? saved
        : Environment.GetEnvironmentVariable("MISTRAL_TMDB_TOKEN")?.Trim();

    public async Task<IReadOnlyList<RadarEntry>> GetAsync(
        string country, string category, string language, int provider, string token, CancellationToken cancellation, DateOnly? week = null)
    {
        var credential = Convert.ToHexString(SHA256.HashData(Encoding.UTF8.GetBytes(token)));
        var key = (country, category, language, provider, credential, week);
        if (_cache.TryGetValue(key, out IReadOnlyList<RadarEntry>? entries)) return entries!;

        await _refresh.WaitAsync(cancellation);
        try
        {
            if (_cache.TryGetValue(key, out entries)) return entries!;
            using var timeout = CancellationTokenSource.CreateLinkedTokenSource(cancellation);
            timeout.CancelAfter(TimeSpan.FromSeconds(25));
            entries = await BuildAsync(country, category, language, provider, token, timeout.Token, week);
            _cache.Set(key, entries, new MemoryCacheEntryOptions
            {
                Size = 1,
                AbsoluteExpirationRelativeToNow = TimeSpan.FromHours(2)
            });
            return entries;
        }
        finally
        {
            _refresh.Release();
        }
    }

    private async Task<IReadOnlyList<RadarEntry>> BuildAsync(
        string country, string category, string language, int provider, string token, CancellationToken cancellation, DateOnly? week)
    {
        var today = DateOnly.FromDateTime(DateTime.UtcNow);
        var from = week ?? today.AddDays(category == "cinema" ? -7 : -28);
        var through = week?.AddDays(6) ?? today.AddDays(category == "cinema" ? 28 : 0);
        int[] providerIds = provider switch
        {
            0 => Providers,
            1899 => [1899, 118],
            _ => [provider]
        };
        var parameters = new Dictionary<string, string?>
        {
            ["include_adult"] = "false",
            ["language"] = language == "de" ? "de-DE" : "en-US",
            ["sort_by"] = "popularity.desc"
        };

        if (category == "cinema")
        {
            parameters["region"] = country;
            parameters["with_release_type"] = "3";
            parameters["release_date.gte"] = Format(from);
            parameters["release_date.lte"] = Format(through);
            var results = await DiscoverAsync("movie", parameters, token, cancellation);
            return results.Where(entry => InRange(entry.Date, from, through)).GroupBy(entry => entry.Date).SelectMany(day => day.Take(6)).ToArray();
        }

        parameters["watch_region"] = country;
        parameters["with_watch_providers"] = string.Join('|', providerIds);
        parameters["with_watch_monetization_types"] = "flatrate";
        if (category == "anime")
        {
            parameters["with_genres"] = "16";
            parameters["with_original_language"] = "ja";
        }

        var films = DiscoverAsync("movie", new(parameters)
        {
            ["primary_release_date.gte"] = Format(from),
            ["primary_release_date.lte"] = Format(through)
        }, token, cancellation);
        var television = DiscoverAsync("tv", new(parameters)
        {
            ["air_date.gte"] = Format(from),
            ["air_date.lte"] = Format(through)
        }, token, cancellation);
        await Task.WhenAll(films, television);

        var shows = await Task.WhenAll(television.Result.Take(12).Select(entry =>
            AddSeasonStartAsync(entry, parameters["language"]!, from, through, token, cancellation)));
        var candidates = films.Result.Take(10).Concat(shows.OfType<RadarEntry>())
            .OrderByDescending(entry => entry.Popularity).Take(20);
        var available = await Task.WhenAll(candidates.Select(entry =>
            AddProvidersAsync(entry, country, providerIds, token, cancellation)));
        return available.OfType<RadarEntry>().Take(12).ToArray();
    }

    private async Task<RadarEntry[]> DiscoverAsync(
        string type, Dictionary<string, string?> parameters, string token, CancellationToken cancellation)
    {
        using var document = await ReadAsync(QueryHelpers.AddQueryString("discover/" + type, parameters), token, cancellation);
        return document.RootElement.GetProperty("results").EnumerateArray().Select(item => new RadarEntry(
            item.GetProperty("id").GetInt32(), type, Text(item, type == "movie" ? "title" : "name"),
            Text(item, "overview"), Image(item, "poster_path", "w342"), Image(item, "backdrop_path", "w780"),
            Text(item, type == "movie" ? "release_date" : "first_air_date"), item.GetProperty("popularity").GetDouble(),
            null, [])).Where(entry => entry.Name.Length > 0).ToArray();
    }

    private async Task<RadarEntry?> AddSeasonStartAsync(
        RadarEntry entry, string language, DateOnly from, DateOnly through, string token, CancellationToken cancellation)
    {
        using var document = await ReadAsync(QueryHelpers.AddQueryString($"tv/{entry.Id}", "language", language), token, cancellation);
        if (!document.RootElement.TryGetProperty("seasons", out var seasons)) return null;

        var season = seasons.EnumerateArray()
            .Where(item => item.GetProperty("season_number").GetInt32() > 0 && InRange(Text(item, "air_date"), from, through))
            .OrderByDescending(item => Text(item, "air_date")).FirstOrDefault();
        if (season.ValueKind == JsonValueKind.Undefined) return null;
        return entry with { Date = Text(season, "air_date"), Season = season.GetProperty("season_number").GetInt32() };
    }

    private async Task<RadarEntry?> AddProvidersAsync(
        RadarEntry entry, string country, int[] providerIds, string token, CancellationToken cancellation)
    {
        using var document = await ReadAsync($"{entry.Type}/{entry.Id}/watch/providers", token, cancellation);
        if (!document.RootElement.GetProperty("results").TryGetProperty(country, out var region)
            || !region.TryGetProperty("flatrate", out var subscription)) return null;

        var names = subscription.EnumerateArray()
            .Where(item => providerIds.Contains(item.GetProperty("provider_id").GetInt32()))
            .Select(item => Text(item, "provider_name")).Where(name => name.Length > 0).Distinct().ToArray();
        return names.Length == 0 ? null : entry with { Providers = names };
    }

    private async Task<JsonDocument> ReadAsync(string path, string token, CancellationToken cancellation)
    {
        using var request = new HttpRequestMessage(HttpMethod.Get, path);
        request.Headers.Authorization = new AuthenticationHeaderValue("Bearer", token);
        using var response = await _client.SendAsync(request, HttpCompletionOption.ResponseHeadersRead, cancellation);
        response.EnsureSuccessStatusCode();
        await using var stream = await response.Content.ReadAsStreamAsync(cancellation);
        return await JsonDocument.ParseAsync(stream, cancellationToken: cancellation);
    }

    private static string Text(JsonElement item, string field) =>
        item.TryGetProperty(field, out var value) && value.ValueKind == JsonValueKind.String ? value.GetString()! : "";

    private static string? Image(JsonElement item, string field, string size)
    {
        var path = Text(item, field);
        return path.StartsWith('/') && path[1..].All(character => char.IsAsciiLetterOrDigit(character) || character == '.')
            ? $"https://image.tmdb.org/t/p/{size}{path}" : null;
    }

    private static string Format(DateOnly date) => date.ToString("yyyy-MM-dd", CultureInfo.InvariantCulture);

    internal static bool InRange(string value, DateOnly from, DateOnly through) =>
        DateOnly.TryParseExact(value, "yyyy-MM-dd", CultureInfo.InvariantCulture, DateTimeStyles.None, out var date)
        && date >= from && date <= through;

    public void Dispose()
    {
        _client.Dispose();
        _cache.Dispose();
        _refresh.Dispose();
    }

    public sealed record RadarEntry(
        [property: JsonPropertyName("id")] int Id,
        [property: JsonPropertyName("type")] string Type,
        [property: JsonPropertyName("name")] string Name,
        [property: JsonPropertyName("overview")] string Overview,
        [property: JsonPropertyName("poster")] string? Poster,
        [property: JsonPropertyName("backdrop")] string? Backdrop,
        [property: JsonPropertyName("date")] string Date,
        [property: JsonIgnore] double Popularity,
        [property: JsonPropertyName("season")] int? Season,
        [property: JsonPropertyName("providers")] string[] Providers,
        [property: JsonPropertyName("source")] string Source = "tmdb",
        [property: JsonPropertyName("episode")] int? Episode = null,
        [property: JsonPropertyName("link")] string? Link = null,
        [property: JsonPropertyName("original")] bool Original = false,
        [property: JsonIgnore] string? Region = null);
}
