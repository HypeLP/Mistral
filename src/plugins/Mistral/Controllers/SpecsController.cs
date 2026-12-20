using System.Collections.Concurrent;
using System.Globalization;
using System.Net.Http.Json;
using System.Security.Claims;
using System.Security.Cryptography;
using System.Text;
using System.Text.Json;
using System.Text.Json.Serialization;
using System.Text.RegularExpressions;
using MediaBrowser.Common.Api;
using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Http;
using Microsoft.AspNetCore.Mvc;
using Microsoft.Extensions.Caching.Memory;

namespace Mistral.Plugin;

[ApiController]
[Authorize]
[Route("Mistral/Specs")]
public sealed partial class SpecsController(SpecsRatingsFeed feed) : ControllerBase
{
    [GeneratedRegex(@"^tt\d{7,12}$", RegexOptions.CultureInvariant)]
    private static partial Regex ImdbPattern();

    [GeneratedRegex(@"^\d{1,12}$", RegexOptions.CultureInvariant)]
    private static partial Regex NumericIdPattern();

    [HttpGet("Ratings")]
    public async Task<IActionResult> GetRatings(
        [FromQuery] string? type = "movie",
        [FromQuery] string? imdb = null,
        [FromQuery] string? tmdb = null,
        [FromQuery] string? anilist = null)
    {
        var normalizedType = string.Equals(type, "series", StringComparison.OrdinalIgnoreCase) ? "series" : "movie";
        var imdbId = imdb?.Trim();
        var tmdbId = tmdb?.Trim();
        var anilistId = anilist?.Trim();

        if (!string.IsNullOrEmpty(imdbId) && !ImdbPattern().IsMatch(imdbId)) return BadRequest();
        if (!string.IsNullOrEmpty(tmdbId) && !NumericIdPattern().IsMatch(tmdbId)) return BadRequest();
        if (!string.IsNullOrEmpty(anilistId) && !NumericIdPattern().IsMatch(anilistId)) return BadRequest();

        if (string.IsNullOrEmpty(imdbId) && string.IsNullOrEmpty(tmdbId) && string.IsNullOrEmpty(anilistId))
        {
            return Ok(new SpecsRatings());
        }

        if (!feed.TryAcquireRateLimit(User, out var retryAfter))
        {
            Response.Headers.RetryAfter = retryAfter.ToString(CultureInfo.InvariantCulture);
            return StatusCode(StatusCodes.Status429TooManyRequests, new { code = "rate_limited" });
        }

        Response.Headers.CacheControl = "private, max-age=3600";
        try
        {
            var result = await feed.GetAsync(normalizedType, imdbId, tmdbId, anilistId, HttpContext.RequestAborted);
            return Ok(result);
        }
        catch (UpstreamBusyException)
        {
            Response.Headers.RetryAfter = "10";
            return StatusCode(StatusCodes.Status429TooManyRequests, new { code = "rate_limited" });
        }
    }

    [HttpGet("Settings")]
    [Authorize(Policy = Policies.RequiresElevation)]
    public IActionResult GetSettings()
    {
        Response.Headers.CacheControl = "no-store";
        var config = Plugin.Instance?.Configuration;
        return Ok(new
        {
            mdblistConfigured = !string.IsNullOrWhiteSpace(SpecsRatingsFeed.MdblistKey),
            mdblistSaved = !string.IsNullOrWhiteSpace(config?.MdblistKey),
            omdbConfigured = !string.IsNullOrWhiteSpace(SpecsRatingsFeed.OmdbKey),
            omdbSaved = !string.IsNullOrWhiteSpace(config?.OmdbKey)
        });
    }

    [HttpPut("Settings")]
    [Authorize(Policy = Policies.RequiresElevation)]
    public IActionResult PutSettings([FromBody] SaveSpecsSettings settings)
    {
        if (Plugin.Instance is not { } plugin)
        {
            return StatusCode(503);
        }

        static bool IsValidKey(string? value) =>
            value is not null && value.Length <= 512 &&
            value.All(ch => char.IsAsciiLetterOrDigit(ch) || ch is '.' or '_' or '-');

        var next = plugin.Configuration.Clone();

        if (settings.MdblistKey is not null)
        {
            var trimmed = settings.MdblistKey.Trim();
            if (!IsValidKey(trimmed)) return BadRequest();
            next.MdblistKey = trimmed;
        }

        if (settings.OmdbKey is not null)
        {
            var trimmed = settings.OmdbKey.Trim();
            if (!IsValidKey(trimmed)) return BadRequest();
            next.OmdbKey = trimmed;
        }

        plugin.UpdateConfiguration(next);
        return NoContent();
    }

    public sealed record SaveSpecsSettings(
        [property: JsonPropertyName("mdblistKey")] string? MdblistKey,
        [property: JsonPropertyName("omdbKey")] string? OmdbKey);
}

public sealed class SpecsRatings
{
    [JsonPropertyName("imdb")]
    [JsonIgnore(Condition = JsonIgnoreCondition.WhenWritingNull)]
    public double? Imdb { get; set; }

    [JsonPropertyName("tomatoes")]
    [JsonIgnore(Condition = JsonIgnoreCondition.WhenWritingNull)]
    public int? Tomatoes { get; set; }

    [JsonPropertyName("popcorn")]
    [JsonIgnore(Condition = JsonIgnoreCondition.WhenWritingNull)]
    public int? Popcorn { get; set; }

    [JsonPropertyName("metacritic")]
    [JsonIgnore(Condition = JsonIgnoreCondition.WhenWritingNull)]
    public int? Metacritic { get; set; }

    [JsonPropertyName("tmdb")]
    [JsonIgnore(Condition = JsonIgnoreCondition.WhenWritingNull)]
    public int? Tmdb { get; set; }

    [JsonPropertyName("letterboxd")]
    [JsonIgnore(Condition = JsonIgnoreCondition.WhenWritingNull)]
    public double? Letterboxd { get; set; }

    [JsonPropertyName("anilist")]
    [JsonIgnore(Condition = JsonIgnoreCondition.WhenWritingNull)]
    public int? AniList { get; set; }

    [JsonPropertyName("mal")]
    [JsonIgnore(Condition = JsonIgnoreCondition.WhenWritingNull)]
    public double? Mal { get; set; }
}

public sealed class SpecsRatingsFeed : IDisposable
{
    private const int MaxPendingRequests = 32;
    private readonly MemoryCache _cache = new(new MemoryCacheOptions { SizeLimit = 512 });
    private readonly ConcurrentDictionary<object, Lazy<Task<SpecsRatings>>> _pending = new();
    private readonly SemaphoreSlim _concurrency = new(4, 4);
    private readonly UserRateLimiter _rateLimiter = new(30, TimeSpan.FromMinutes(1));
    private readonly HttpClient _client = new(new HttpClientHandler { AllowAutoRedirect = false })
    {
        Timeout = TimeSpan.FromSeconds(8),
        MaxResponseContentBufferSize = 1_048_576
    };

    public SpecsRatingsFeed()
    {
        _client.DefaultRequestHeaders.UserAgent.ParseAdd($"Jellyfin-Mistral/{Module.Version}");
    }

    internal bool TryAcquireRateLimit(ClaimsPrincipal user, out int retryAfterSeconds) =>
        _rateLimiter.TryAcquire(user, out retryAfterSeconds);

    internal static string? MdblistKey => Plugin.Instance?.Configuration.MdblistKey is { Length: > 0 } saved
        ? saved
        : Environment.GetEnvironmentVariable("MISTRAL_MDBLIST_KEY")?.Trim();

    internal static string? OmdbKey => Plugin.Instance?.Configuration.OmdbKey is { Length: > 0 } saved
        ? saved
        : Environment.GetEnvironmentVariable("MISTRAL_OMDB_KEY")?.Trim();

    public async Task<SpecsRatings> GetAsync(
        string type, string? imdbId, string? tmdbId, string? anilistId, CancellationToken cancellation)
    {
        var mdblistKey = MdblistKey ?? "";
        var omdbKey = OmdbKey ?? "";
        var hasMdblist = mdblistKey.Length > 0 && (!string.IsNullOrEmpty(imdbId) || !string.IsNullOrEmpty(tmdbId));
        var hasOmdb = omdbKey.Length > 0 && !string.IsNullOrEmpty(imdbId);
        var hasAnilist = !string.IsNullOrEmpty(anilistId);

        if (!hasMdblist && !hasOmdb && !hasAnilist)
        {
            return new SpecsRatings();
        }

        var credHash = Convert.ToHexString(SHA256.HashData(Encoding.UTF8.GetBytes($"{mdblistKey}|{omdbKey}")));
        var cacheKey = (type, imdbId ?? "", tmdbId ?? "", anilistId ?? "", credHash);
        if (_cache.TryGetValue(cacheKey, out SpecsRatings? cached) && cached is not null)
        {
            return cached;
        }

        if (!_pending.ContainsKey(cacheKey) && _pending.Count >= MaxPendingRequests)
        {
            throw new UpstreamBusyException();
        }

        // Coalesce concurrent requests for the same title so burst traffic cannot exhaust API quotas.
        var inflight = _pending.GetOrAdd(cacheKey, _ => new Lazy<Task<SpecsRatings>>(
            () => FetchAndCacheAsync(cacheKey, type, imdbId, tmdbId, anilistId, hasMdblist ? mdblistKey : "", hasOmdb ? omdbKey : "", hasAnilist)));
        return await inflight.Value.WaitAsync(cancellation);
    }

    private async Task<SpecsRatings> FetchAndCacheAsync(
        object cacheKey, string type, string? imdbId, string? tmdbId, string? anilistId,
        string mdblistKey, string omdbKey, bool hasAnilist)
    {
        var acquired = false;
        try
        {
            if (_cache.TryGetValue(cacheKey, out SpecsRatings? cached) && cached is not null)
            {
                return cached;
            }

            using var timeout = new CancellationTokenSource(TimeSpan.FromSeconds(10));
            var ct = timeout.Token;

            acquired = await _concurrency.WaitAsync(TimeSpan.FromSeconds(5), ct);
            if (!acquired)
            {
                throw new UpstreamBusyException();
            }

            if (_cache.TryGetValue(cacheKey, out cached) && cached is not null)
            {
                return cached;
            }

            var mdbTask = mdblistKey.Length > 0
                ? FetchMdblistAsync(type, imdbId, tmdbId, mdblistKey, ct)
                : Task.FromResult<SpecsRatings?>(null);
            var anilistTask = hasAnilist
                ? FetchAniListAsync(anilistId!, ct)
                : Task.FromResult<int?>(null);

            await Task.WhenAll(mdbTask, anilistTask);

            var ratings = mdbTask.Result ?? new SpecsRatings();
            if (anilistTask.Result is { } alScore) ratings.AniList = alScore;

            if (omdbKey.Length > 0 && !string.IsNullOrEmpty(imdbId)
                && (ratings.Imdb is null || ratings.Tomatoes is null || ratings.Metacritic is null))
            {
                await FetchOmdbAsync(ratings, imdbId, omdbKey, ct);
            }

            var anyValue = ratings.Imdb is not null || ratings.Tomatoes is not null || ratings.Popcorn is not null
                || ratings.Metacritic is not null || ratings.Tmdb is not null || ratings.Letterboxd is not null
                || ratings.AniList is not null || ratings.Mal is not null;

            _cache.Set(cacheKey, ratings, new MemoryCacheEntryOptions
            {
                Size = 1,
                AbsoluteExpirationRelativeToNow = anyValue ? TimeSpan.FromHours(24) : TimeSpan.FromMinutes(15)
            });
            return ratings;
        }
        finally
        {
            if (acquired) _concurrency.Release();
            _pending.TryRemove(cacheKey, out _);
        }
    }

    private async Task<SpecsRatings?> FetchMdblistAsync(
        string type, string? imdbId, string? tmdbId, string apiKey, CancellationToken cancellation)
    {
        try
        {
            var target = new SpecsRatings();
            var url = !string.IsNullOrEmpty(imdbId)
                ? $"https://api.mdblist.com/imdb/{Uri.EscapeDataString(imdbId)}?apikey={Uri.EscapeDataString(apiKey)}"
                : $"https://api.mdblist.com/tmdb/{(type == "series" ? "show" : "movie")}/{Uri.EscapeDataString(tmdbId!)}?apikey={Uri.EscapeDataString(apiKey)}";

            using var response = await _client.GetAsync(url, cancellation);
            if (!response.IsSuccessStatusCode) return null;

            using var doc = await JsonDocument.ParseAsync(await response.Content.ReadAsStreamAsync(cancellation), cancellationToken: cancellation);
            if (!doc.RootElement.TryGetProperty("ratings", out var list) || list.ValueKind != JsonValueKind.Array) return null;

            foreach (var entry in list.EnumerateArray())
            {
                var source = entry.TryGetProperty("source", out var s) ? s.GetString()?.ToLowerInvariant() : null;
                if (string.IsNullOrEmpty(source) || !entry.TryGetProperty("value", out var v) || v.ValueKind == JsonValueKind.Null) continue;

                double? num = v.ValueKind == JsonValueKind.Number
                    ? v.GetDouble()
                    : double.TryParse(v.GetString(), NumberStyles.Float, CultureInfo.InvariantCulture, out var parsed) ? parsed : null;
                if (num is null || num <= 0) continue;

                switch (source)
                {
                    case "imdb" when num <= 10:
                        target.Imdb = Math.Round(num.Value, 1);
                        break;
                    case "tomatoes" when num <= 100:
                        target.Tomatoes = (int)Math.Round(num.Value);
                        break;
                    case "tomatoesaudience" or "popcorn" when num <= 100:
                        target.Popcorn = (int)Math.Round(num.Value);
                        break;
                    case "metacritic" when num <= 100:
                        target.Metacritic = (int)Math.Round(num.Value);
                        break;
                    case "tmdb" when num <= 100:
                        target.Tmdb = (int)Math.Round(num.Value <= 10 ? num.Value * 10 : num.Value);
                        break;
                    case "letterboxd" when num <= 5:
                        target.Letterboxd = Math.Round(num.Value, 1);
                        break;
                    case "myanimelist" or "mal" when num <= 10:
                        target.Mal = Math.Round(num.Value, 1);
                        break;
                }
            }

            return target;
        }
        catch (Exception ex) when (ex is HttpRequestException or JsonException or TaskCanceledException && !cancellation.IsCancellationRequested)
        {
            return null;
        }
    }

    private async Task FetchOmdbAsync(SpecsRatings target, string imdbId, string apiKey, CancellationToken cancellation)
    {
        try
        {
            var url = $"https://www.omdbapi.com/?i={Uri.EscapeDataString(imdbId)}&apikey={Uri.EscapeDataString(apiKey)}";
            using var response = await _client.GetAsync(url, cancellation);
            if (!response.IsSuccessStatusCode) return;

            using var doc = await JsonDocument.ParseAsync(await response.Content.ReadAsStreamAsync(cancellation), cancellationToken: cancellation);
            var root = doc.RootElement;
            if (root.TryGetProperty("Response", out var ok) && string.Equals(ok.GetString(), "False", StringComparison.OrdinalIgnoreCase)) return;

            if (target.Imdb is null && root.TryGetProperty("imdbRating", out var imdbProp)
                && double.TryParse(imdbProp.GetString(), NumberStyles.Float, CultureInfo.InvariantCulture, out var imdbVal)
                && imdbVal > 0 && imdbVal <= 10)
            {
                target.Imdb = Math.Round(imdbVal, 1);
            }

            if (target.Metacritic is null && root.TryGetProperty("Metascore", out var metaProp)
                && int.TryParse(metaProp.GetString(), NumberStyles.Integer, CultureInfo.InvariantCulture, out var metaVal)
                && metaVal > 0 && metaVal <= 100)
            {
                target.Metacritic = metaVal;
            }

            if (target.Tomatoes is null && root.TryGetProperty("Ratings", out var list) && list.ValueKind == JsonValueKind.Array)
            {
                foreach (var entry in list.EnumerateArray())
                {
                    var source = entry.TryGetProperty("Source", out var s) ? s.GetString() : null;
                    if (!string.Equals(source, "Rotten Tomatoes", StringComparison.OrdinalIgnoreCase)) continue;
                    var raw = entry.TryGetProperty("Value", out var v) ? v.GetString()?.Trim().TrimEnd('%') : null;
                    if (int.TryParse(raw, NumberStyles.Integer, CultureInfo.InvariantCulture, out var pct) && pct >= 0 && pct <= 100)
                    {
                        target.Tomatoes = pct;
                    }
                }
            }
        }
        catch (Exception ex) when (ex is HttpRequestException or JsonException or TaskCanceledException && !cancellation.IsCancellationRequested)
        {
            // Ignore upstream failure so remaining providers still render.
        }
    }

    private async Task<int?> FetchAniListAsync(string anilistId, CancellationToken cancellation)
    {
        try
        {
            if (!int.TryParse(anilistId, NumberStyles.Integer, CultureInfo.InvariantCulture, out var id) || id <= 0) return null;
            using var response = await _client.PostAsJsonAsync("https://graphql.anilist.co", new
            {
                query = "query ($id: Int) { Media(id: $id, type: ANIME) { averageScore } }",
                variables = new { id }
            }, cancellation);
            if (!response.IsSuccessStatusCode) return null;

            using var doc = await JsonDocument.ParseAsync(await response.Content.ReadAsStreamAsync(cancellation), cancellationToken: cancellation);
            if (doc.RootElement.TryGetProperty("data", out var data)
                && data.ValueKind == JsonValueKind.Object
                && data.TryGetProperty("Media", out var media)
                && media.ValueKind == JsonValueKind.Object
                && media.TryGetProperty("averageScore", out var score)
                && score.ValueKind == JsonValueKind.Number)
            {
                var val = score.GetInt32();
                if (val > 0 && val <= 100) return val;
            }

            return null;
        }
        catch (Exception ex) when (ex is HttpRequestException or JsonException or TaskCanceledException && !cancellation.IsCancellationRequested)
        {
            return null;
        }
    }

    public void Dispose()
    {
        _client.Dispose();
        _cache.Dispose();
        _concurrency.Dispose();
        _rateLimiter.Dispose();
    }
}
