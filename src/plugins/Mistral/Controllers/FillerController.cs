using System.Collections.Concurrent;
using System.Globalization;
using System.Net.Http.Json;
using System.Security.Claims;
using System.Text.Json;
using System.Text.Json.Serialization;
using System.Text.RegularExpressions;
using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Http;
using Microsoft.AspNetCore.Mvc;
using Microsoft.Extensions.Caching.Memory;

namespace Mistral.Plugin;

[ApiController]
[Authorize]
[Route("Mistral/Filler")]
public sealed partial class FillerController(FillerFeed feed) : ControllerBase
{
    [GeneratedRegex(@"^\d{1,12}$", RegexOptions.CultureInvariant)]
    private static partial Regex NumericIdPattern();

    [HttpGet]
    public async Task<IActionResult> Get(
        [FromQuery] string? mal = null,
        [FromQuery] string? anilist = null,
        [FromQuery] string? title = null)
    {
        var malId = mal?.Trim();
        var anilistId = anilist?.Trim();
        var cleanTitle = title?.Trim();

        if (!string.IsNullOrEmpty(malId) && !NumericIdPattern().IsMatch(malId)) return BadRequest();
        if (!string.IsNullOrEmpty(anilistId) && !NumericIdPattern().IsMatch(anilistId)) return BadRequest();
        if (cleanTitle is { Length: > 200 }) cleanTitle = cleanTitle[..200];

        if (string.IsNullOrEmpty(malId) && string.IsNullOrEmpty(anilistId) && string.IsNullOrEmpty(cleanTitle))
        {
            return Ok(FillerResult.Empty);
        }

        if (!feed.TryAcquireRateLimit(User, out var retryAfter))
        {
            Response.Headers.RetryAfter = retryAfter.ToString(CultureInfo.InvariantCulture);
            return StatusCode(StatusCodes.Status429TooManyRequests, new { code = "rate_limited" });
        }

        Response.Headers.CacheControl = "private, max-age=86400";
        try
        {
            var result = await feed.GetAsync(malId, anilistId, cleanTitle, HttpContext.RequestAborted);
            return Ok(result);
        }
        catch (UpstreamBusyException)
        {
            Response.Headers.RetryAfter = "10";
            return StatusCode(StatusCodes.Status429TooManyRequests, new { code = "rate_limited" });
        }
    }
}

public sealed record FillerResult(
    [property: JsonPropertyName("malId")] int? MalId,
    [property: JsonPropertyName("filler")] int[] Filler,
    [property: JsonPropertyName("recap")] int[] Recap)
{
    public static readonly FillerResult Empty = new(null, [], []);
}

public sealed class FillerFeed : IDisposable
{
    private const int MaxPendingRequests = 32;
    private readonly MemoryCache _cache = new(new MemoryCacheOptions { SizeLimit = 512 });
    private readonly ConcurrentDictionary<string, Lazy<Task<FillerResult>>> _pending = new();
    private readonly SemaphoreSlim _concurrency = new(4, 4);
    private readonly UserRateLimiter _rateLimiter = new(20, TimeSpan.FromMinutes(1));
    private readonly HttpClient _client = new(new HttpClientHandler { AllowAutoRedirect = false })
    {
        Timeout = TimeSpan.FromSeconds(10),
        MaxResponseContentBufferSize = 2_097_152
    };

    public FillerFeed()
    {
        _client.DefaultRequestHeaders.UserAgent.ParseAdd($"Jellyfin-Mistral/{Module.Version}");
    }

    internal bool TryAcquireRateLimit(ClaimsPrincipal user, out int retryAfterSeconds) =>
        _rateLimiter.TryAcquire(user, out retryAfterSeconds);

    public async Task<FillerResult> GetAsync(string? malId, string? anilistId, string? title, CancellationToken cancellation)
    {
        var key = !string.IsNullOrEmpty(malId)
            ? $"mal:{malId}"
            : !string.IsNullOrEmpty(anilistId)
                ? $"al:{anilistId}"
                : $"title:{title!.ToLowerInvariant()}";

        if (_cache.TryGetValue(key, out FillerResult? cached) && cached is not null)
        {
            return cached;
        }

        if (!_pending.ContainsKey(key) && _pending.Count >= MaxPendingRequests)
        {
            throw new UpstreamBusyException();
        }

        var inflight = _pending.GetOrAdd(key, _ => new Lazy<Task<FillerResult>>(
            () => FetchAndCacheAsync(key, malId, anilistId, title)));
        return await inflight.Value.WaitAsync(cancellation);
    }

    private async Task<FillerResult> FetchAndCacheAsync(string key, string? malId, string? anilistId, string? title)
    {
        var acquired = false;
        try
        {
            if (_cache.TryGetValue(key, out FillerResult? cached) && cached is not null)
            {
                return cached;
            }

            using var timeout = new CancellationTokenSource(TimeSpan.FromSeconds(25));
            var ct = timeout.Token;

            acquired = await _concurrency.WaitAsync(TimeSpan.FromSeconds(10), ct);
            if (!acquired)
            {
                throw new UpstreamBusyException();
            }

            if (_cache.TryGetValue(key, out cached) && cached is not null)
            {
                return cached;
            }

            int? resolvedMal = int.TryParse(malId, NumberStyles.Integer, CultureInfo.InvariantCulture, out var parsed) && parsed > 0
                ? parsed
                : null;

            if (resolvedMal is null && !string.IsNullOrEmpty(anilistId))
            {
                resolvedMal = await ResolveMalFromAniListAsync(anilistId, ct);
            }

            if (resolvedMal is null && !string.IsNullOrEmpty(title))
            {
                resolvedMal = await ResolveMalFromTitleAsync(title, ct);
            }

            if (resolvedMal is null)
            {
                Store(key, FillerResult.Empty, TimeSpan.FromHours(12));
                return FillerResult.Empty;
            }

            var malKey = $"mal:{resolvedMal.Value}";
            if (key != malKey && _cache.TryGetValue(malKey, out FillerResult? byMal) && byMal is not null)
            {
                Store(key, byMal, TimeSpan.FromDays(7));
                return byMal;
            }

            var result = await FetchEpisodesFromJikanAsync(resolvedMal.Value, ct);
            var ttl = result.MalId is not null ? TimeSpan.FromDays(7) : TimeSpan.FromHours(2);
            Store(malKey, result, ttl);
            if (key != malKey) Store(key, result, ttl);
            return result;
        }
        finally
        {
            if (acquired) _concurrency.Release();
            _pending.TryRemove(key, out _);
        }
    }

    private void Store(string key, FillerResult value, TimeSpan ttl)
    {
        _cache.Set(key, value, new MemoryCacheEntryOptions { Size = 1, AbsoluteExpirationRelativeToNow = ttl });
    }

    private async Task<int?> ResolveMalFromAniListAsync(string anilistId, CancellationToken ct)
    {
        try
        {
            if (!int.TryParse(anilistId, NumberStyles.Integer, CultureInfo.InvariantCulture, out var id) || id <= 0) return null;
            using var response = await _client.PostAsJsonAsync("https://graphql.anilist.co", new
            {
                query = "query ($id: Int) { Media(id: $id, type: ANIME) { idMal } }",
                variables = new { id }
            }, ct);
            if (!response.IsSuccessStatusCode) return null;
            using var doc = await JsonDocument.ParseAsync(await response.Content.ReadAsStreamAsync(ct), cancellationToken: ct);
            if (doc.RootElement.TryGetProperty("data", out var data)
                && data.ValueKind == JsonValueKind.Object
                && data.TryGetProperty("Media", out var media)
                && media.ValueKind == JsonValueKind.Object
                && media.TryGetProperty("idMal", out var malProp)
                && malProp.ValueKind == JsonValueKind.Number
                && malProp.TryGetInt32(out var mal) && mal > 0)
            {
                return mal;
            }
        }
        catch (Exception ex) when (ex is HttpRequestException or JsonException or TaskCanceledException)
        {
        }
        return null;
    }

    private async Task<int?> ResolveMalFromTitleAsync(string title, CancellationToken ct)
    {
        try
        {
            var url = $"https://api.jikan.moe/v4/anime?q={Uri.EscapeDataString(title)}&limit=1&type=tv";
            using var response = await _client.GetAsync(url, ct);
            if (!response.IsSuccessStatusCode) return null;
            using var doc = await JsonDocument.ParseAsync(await response.Content.ReadAsStreamAsync(ct), cancellationToken: ct);
            if (doc.RootElement.TryGetProperty("data", out var list) && list.ValueKind == JsonValueKind.Array)
            {
                foreach (var entry in list.EnumerateArray())
                {
                    if (entry.TryGetProperty("mal_id", out var idProp) && idProp.TryGetInt32(out var id) && id > 0)
                    {
                        return id;
                    }
                }
            }
        }
        catch (Exception ex) when (ex is HttpRequestException or JsonException or TaskCanceledException)
        {
        }
        return null;
    }

    private async Task<FillerResult> FetchEpisodesFromJikanAsync(int malId, CancellationToken ct)
    {
        var fillers = new SortedSet<int>();
        var recaps = new SortedSet<int>();
        var succeeded = false;

        try
        {
            for (var page = 1; page <= 15; page++)
            {
                if (page > 1) await Task.Delay(360, ct);
                var url = $"https://api.jikan.moe/v4/anime/{malId}/episodes?page={page}";
                using var response = await _client.GetAsync(url, ct);
                if (!response.IsSuccessStatusCode) break;
                succeeded = true;

                using var doc = await JsonDocument.ParseAsync(await response.Content.ReadAsStreamAsync(ct), cancellationToken: ct);
                var root = doc.RootElement;
                if (root.TryGetProperty("data", out var list) && list.ValueKind == JsonValueKind.Array)
                {
                    foreach (var ep in list.EnumerateArray())
                    {
                        if (!ep.TryGetProperty("mal_id", out var numProp) || !numProp.TryGetInt32(out var num) || num <= 0) continue;
                        if (ep.TryGetProperty("filler", out var f) && f.ValueKind == JsonValueKind.True) fillers.Add(num);
                        if (ep.TryGetProperty("recap", out var r) && r.ValueKind == JsonValueKind.True) recaps.Add(num);
                    }
                }

                var hasNext = root.TryGetProperty("pagination", out var pag)
                    && pag.ValueKind == JsonValueKind.Object
                    && pag.TryGetProperty("has_next_page", out var hn)
                    && hn.ValueKind == JsonValueKind.True;
                if (!hasNext) break;
            }
        }
        catch (Exception ex) when (ex is HttpRequestException or JsonException or TaskCanceledException)
        {
        }

        return succeeded ? new FillerResult(malId, [.. fillers], [.. recaps]) : FillerResult.Empty;
    }

    public void Dispose()
    {
        _client.Dispose();
        _cache.Dispose();
        _concurrency.Dispose();
        _rateLimiter.Dispose();
    }
}
