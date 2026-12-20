using System.Collections.Concurrent;
using System.Globalization;
using System.Net.Http.Headers;
using System.Security.Claims;
using System.Security.Cryptography;
using System.Text;
using System.Text.Json;
using System.Text.Json.Serialization;
using MediaBrowser.Common.Api;
using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Http;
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
        if (!RadarFeed.Countries.Contains(country)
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

        if (!feed.TryAcquireRateLimit(User, out var retryAfter))
        {
            Response.Headers.RetryAfter = retryAfter.ToString(CultureInfo.InvariantCulture);
            return StatusCode(StatusCodes.Status429TooManyRequests, new { code = "rate_limited" });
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
        catch (UpstreamBusyException)
        {
            Response.Headers.RetryAfter = "10";
            return StatusCode(StatusCodes.Status429TooManyRequests, new { code = "rate_limited" });
        }
        catch (Exception error) when (error is HttpRequestException or JsonException or TaskCanceledException or KeyNotFoundException or InvalidOperationException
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
        catch (Exception error) when ((error is HttpRequestException or JsonException or OperationCanceledException or KeyNotFoundException or InvalidOperationException or UpstreamBusyException)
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
    private const int MaxPendingRequests = 24;

    internal static readonly HashSet<string> Countries = new(
    [
        "AD", "AE", "AL", "AR", "AT", "AU", "BA", "BE", "BG", "BO", "BR", "CA", "CH", "CL", "CO", "CR",
        "CY", "CZ", "DE", "DK", "DO", "EC", "EE", "EG", "ES", "FI", "FR", "GB", "GE", "GR", "GT", "HK",
        "HR", "HU", "ID", "IE", "IL", "IN", "IS", "IT", "JP", "KR", "LT", "LU", "LV", "MA", "MC", "MD",
        "ME", "MK", "MT", "MX", "MY", "NL", "NO", "NZ", "PA", "PE", "PH", "PL", "PT", "PY", "RO", "RS",
        "SA", "SE", "SG", "SI", "SK", "TH", "TR", "TW", "UA", "US", "UY", "VE", "VN", "ZA"
    ], StringComparer.Ordinal);

    internal static readonly int[] Providers = [8, 9, 337, 1899, 118, 350, 531, 283, 15, 386];
    private readonly MemoryCache _cache = new(new MemoryCacheOptions { SizeLimit = 128 });
    private readonly ConcurrentDictionary<(string, string, string, int, string, DateOnly?), Lazy<Task<IReadOnlyList<RadarEntry>>>> _pending = new();
    private readonly SemaphoreSlim _concurrency = new(4, 4);
    private readonly UserRateLimiter _rateLimiter = new(30, TimeSpan.FromMinutes(1));
    private readonly HttpClient _client = new(new HttpClientHandler { AllowAutoRedirect = false })
    {
        BaseAddress = new Uri("https://api.themoviedb.org/3/"),
        Timeout = TimeSpan.FromSeconds(10),
        MaxResponseContentBufferSize = 4_194_304
    };

    internal static string? Token => Plugin.Instance?.Configuration.TmdbToken is { Length: > 0 } saved
        ? saved
        : Environment.GetEnvironmentVariable("MISTRAL_TMDB_TOKEN")?.Trim();

    internal bool TryAcquireRateLimit(ClaimsPrincipal user, out int retryAfterSeconds) =>
        _rateLimiter.TryAcquire(user, out retryAfterSeconds);

    public async Task<IReadOnlyList<RadarEntry>> GetAsync(
        string country, string category, string language, int provider, string token, CancellationToken cancellation, DateOnly? week = null)
    {
        var credential = Convert.ToHexString(SHA256.HashData(Encoding.UTF8.GetBytes(token)));
        var key = (country, category, language, provider, credential, week);
        if (_cache.TryGetValue(key, out IReadOnlyList<RadarEntry>? entries)) return entries!;

        if (!_pending.ContainsKey(key) && _pending.Count >= MaxPendingRequests)
        {
            throw new UpstreamBusyException();
        }

        var pending = _pending.GetOrAdd(key, _ => new Lazy<Task<IReadOnlyList<RadarEntry>>>(
            () => FetchAndCacheAsync(key, country, category, language, provider, token, week)));
        return await pending.Value.WaitAsync(cancellation);
    }

    private async Task<IReadOnlyList<RadarEntry>> FetchAndCacheAsync(
        (string, string, string, int, string, DateOnly?) key,
        string country, string category, string language, int provider, string token, DateOnly? week)
    {
        var acquired = false;
        try
        {
            if (_cache.TryGetValue(key, out IReadOnlyList<RadarEntry>? entries)) return entries!;

            using var timeout = new CancellationTokenSource(TimeSpan.FromSeconds(25));
            var ct = timeout.Token;

            acquired = await _concurrency.WaitAsync(TimeSpan.FromSeconds(10), ct);
            if (!acquired)
            {
                throw new UpstreamBusyException();
            }

            if (_cache.TryGetValue(key, out entries)) return entries!;
            entries = await BuildAsync(country, category, language, provider, token, ct, week);
            _cache.Set(key, entries, new MemoryCacheEntryOptions
            {
                Size = 1,
                AbsoluteExpirationRelativeToNow = TimeSpan.FromHours(2)
            });
            return entries;
        }
        finally
        {
            if (acquired) _concurrency.Release();
            _pending.TryRemove(key, out _);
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
        if (!document.RootElement.TryGetProperty("results", out var results) || results.ValueKind != JsonValueKind.Array)
        {
            return [];
        }

        var entries = new List<RadarEntry>();
        foreach (var item in results.EnumerateArray())
        {
            if (item.ValueKind != JsonValueKind.Object) continue;
            var id = Int(item, "id");
            if (id is null or <= 0) continue;
            var name = Text(item, type == "movie" ? "title" : "name");
            if (name.Length == 0) continue;
            entries.Add(new RadarEntry(
                id.Value, type, name,
                Text(item, "overview"), Image(item, "poster_path", "w342"), Image(item, "backdrop_path", "w780"),
                Text(item, type == "movie" ? "release_date" : "first_air_date"), Double(item, "popularity"),
                null, []));
        }

        return [.. entries];
    }

    private async Task<RadarEntry?> AddSeasonStartAsync(
        RadarEntry entry, string language, DateOnly from, DateOnly through, string token, CancellationToken cancellation)
    {
        using var document = await ReadAsync(QueryHelpers.AddQueryString($"tv/{entry.Id}", "language", language), token, cancellation);
        if (!document.RootElement.TryGetProperty("seasons", out var seasons) || seasons.ValueKind != JsonValueKind.Array) return null;

        var season = seasons.EnumerateArray()
            .Where(item => item.ValueKind == JsonValueKind.Object
                && Int(item, "season_number") is > 0
                && InRange(Text(item, "air_date"), from, through))
            .OrderByDescending(item => Text(item, "air_date")).FirstOrDefault();
        if (season.ValueKind == JsonValueKind.Undefined) return null;
        return entry with { Date = Text(season, "air_date"), Season = Int(season, "season_number") };
    }

    private async Task<RadarEntry?> AddProvidersAsync(
        RadarEntry entry, string country, int[] providerIds, string token, CancellationToken cancellation)
    {
        using var document = await ReadAsync($"{entry.Type}/{entry.Id}/watch/providers", token, cancellation);
        if (!document.RootElement.TryGetProperty("results", out var results)
            || results.ValueKind != JsonValueKind.Object
            || !results.TryGetProperty(country, out var region)
            || region.ValueKind != JsonValueKind.Object
            || !region.TryGetProperty("flatrate", out var subscription)
            || subscription.ValueKind != JsonValueKind.Array) return null;

        var names = subscription.EnumerateArray()
            .Where(item => item.ValueKind == JsonValueKind.Object
                && Int(item, "provider_id") is { } pid && providerIds.Contains(pid))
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

    private static int? Int(JsonElement item, string field) =>
        item.TryGetProperty(field, out var value) && value.ValueKind == JsonValueKind.Number && value.TryGetInt32(out var number)
            ? number : null;

    private static double Double(JsonElement item, string field) =>
        item.TryGetProperty(field, out var value) && value.ValueKind == JsonValueKind.Number && value.TryGetDouble(out var number)
            ? number : 0;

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
        _concurrency.Dispose();
        _rateLimiter.Dispose();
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
