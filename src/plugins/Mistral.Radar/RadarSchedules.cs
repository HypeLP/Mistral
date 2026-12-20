using System.Collections.Concurrent;
using System.Globalization;
using System.Net;
using System.Net.Http.Json;
using System.Text.Json;
using System.Text.RegularExpressions;
using Microsoft.Extensions.Caching.Memory;
using Entry = Mistral.Plugin.RadarFeed.RadarEntry;

namespace Mistral.Plugin;

public sealed class RadarSchedules : IDisposable
{
    private const int MaxPendingRequests = 24;

    private static readonly string[] AniListImageHosts =
        ["s1.anilist.co", "s2.anilist.co", "s3.anilist.co", "s4.anilist.co", "cdn.anilist.co", "img.anili.st"];

    private static readonly string[] TvMazeImageHosts = ["static.tvmaze.com"];

    private static readonly IReadOnlyDictionary<int, string[]> Channels = new Dictionary<int, string[]>
    {
        [8] = ["Netflix"], [9] = ["Prime Video", "Amazon Prime Video"], [337] = ["Disney+"],
        [1899] = ["HBO Max", "Max"], [118] = ["HBO Max", "Max"], [350] = ["Apple TV+", "Apple TV"],
        [531] = ["Paramount+"], [283] = ["Crunchyroll"], [15] = ["Hulu"], [386] = ["Peacock"]
    };

    private readonly MemoryCache _cache = new(new MemoryCacheOptions { SizeLimit = 96 });
    private readonly ConcurrentDictionary<object, Lazy<Task<Entry[]>>> _pending = new();
    private readonly SemaphoreSlim _concurrency = new(4, 4);
    private readonly HttpClient _client = new(new HttpClientHandler { AllowAutoRedirect = false })
    {
        Timeout = TimeSpan.FromSeconds(10),
        MaxResponseContentBufferSize = 4_194_304
    };

    public Task<IReadOnlyList<Entry>> AnimeAsync(DateOnly week, CancellationToken cancellation) =>
        CachedAsync(("anilist", week), () => ReadAnimeAsync(week), cancellation);

    public async Task<IReadOnlyList<Entry>> StreamingAsync(
        string country, DateOnly week, int provider, CancellationToken cancellation)
    {
        var daily = await Task.WhenAll(Enumerable.Range(0, 7).Select(offset =>
        {
            var day = week.AddDays(offset);
            return CachedAsync(("tvmaze", day), () => ReadStreamingDayAsync(day), cancellation);
        }));
        return daily.SelectMany(day => day
            .Where(item => (item.Region is null || item.Region == country)
                && (provider == 0 || Channels[provider].Contains(item.Providers[0], StringComparer.OrdinalIgnoreCase)))
            .OrderByDescending(item => item.Popularity)
            .ThenByDescending(item => item.Episode == 1)
            .GroupBy(item => item.Id)
            .Select(group => group.First())
            .Take(6)).ToArray();
    }

    private async Task<IReadOnlyList<Entry>> CachedAsync(object key, Func<Task<Entry[]>> fetch, CancellationToken cancellation)
    {
        if (_cache.TryGetValue(key, out Entry[]? result)) return result!;
        if (!_pending.ContainsKey(key) && _pending.Count >= MaxPendingRequests)
        {
            throw new UpstreamBusyException();
        }
        var pending = _pending.GetOrAdd(key, _ => new Lazy<Task<Entry[]>>(() => FetchAndStoreAsync(key, fetch)));
        return await pending.Value.WaitAsync(cancellation);
    }

    private async Task<Entry[]> FetchAndStoreAsync(object key, Func<Task<Entry[]>> fetch)
    {
        var acquired = false;
        try
        {
            if (_cache.TryGetValue(key, out Entry[]? cached)) return cached!;
            acquired = await _concurrency.WaitAsync(TimeSpan.FromSeconds(10));
            if (!acquired)
            {
                throw new UpstreamBusyException();
            }
            if (_cache.TryGetValue(key, out cached)) return cached!;
            var entries = await fetch();
            _cache.Set(key, entries, new MemoryCacheEntryOptions { Size = 1, AbsoluteExpirationRelativeToNow = TimeSpan.FromHours(2) });
            return entries;
        }
        finally
        {
            if (acquired) _concurrency.Release();
            _pending.TryRemove(key, out _);
        }
    }

    private async Task<Entry[]> ReadAnimeAsync(DateOnly week)
    {
        const string query = """
            query ($page: Int!, $from: Int!, $through: Int!) {
              Page(page: $page, perPage: 50) {
                pageInfo { hasNextPage }
                airingSchedules(airingAt_greater: $from, airingAt_lesser: $through, sort: [TIME]) {
                  episode
                  airingAt
                  media {
                    id isAdult popularity title { english romaji }
                    coverImage { large } bannerImage description(asHtml: false)
                  }
                }
              }
            }
            """;
        var entries = new List<Entry>();
        var from = new DateTimeOffset(week.ToDateTime(TimeOnly.MinValue, DateTimeKind.Utc)).ToUnixTimeSeconds();
        var through = from + (7 * 86400);
        for (var page = 1; page <= 4; page++)
        {
            using var response = await _client.PostAsJsonAsync("https://graphql.anilist.co", new
            {
                query,
                variables = new { page, from = from - 1, through }
            });
            response.EnsureSuccessStatusCode();
            using var document = await ReadJsonAsync(response);
            if (!document.RootElement.TryGetProperty("data", out var data) || data.ValueKind != JsonValueKind.Object)
                throw new JsonException("AniList returned no schedule data.");
            var result = Child(data, "Page");
            var schedules = Child(result, "airingSchedules");
            if (schedules.ValueKind != JsonValueKind.Array)
                throw new JsonException("AniList returned no schedule entries.");
            foreach (var airing in schedules.EnumerateArray())
            {
                var media = Child(airing, "media");
                if (Child(media, "isAdult").ValueKind != JsonValueKind.False) continue;
                var title = Child(media, "title");
                var name = Text(title, "english") ?? Text(title, "romaji");
                var id = Number(media, "id");
                var airingAt = Long(airing, "airingAt");
                if (name is null || id is null || airingAt is null) continue;
                entries.Add(new Entry(id.Value, "tv", name, PlainText(Text(media, "description")),
                    HttpsHost(Text(Child(media, "coverImage"), "large"), AniListImageHosts),
                    HttpsHost(Text(media, "bannerImage"), AniListImageHosts),
                    DateTimeOffset.FromUnixTimeSeconds(airingAt.Value).ToString("yyyy-MM-dd", CultureInfo.InvariantCulture),
                    Number(media, "popularity") ?? 0, null, [], "anilist", Number(airing, "episode"),
                    $"https://anilist.co/anime/{id}", true));
            }
            if (Child(Child(result, "pageInfo"), "hasNextPage").ValueKind != JsonValueKind.True) break;
        }
        return entries.GroupBy(item => item.Date)
            .SelectMany(day => day.OrderByDescending(item => item.Popularity).Take(6)).ToArray();
    }

    private async Task<Entry[]> ReadStreamingDayAsync(DateOnly day)
    {
        var date = day.ToString("yyyy-MM-dd", CultureInfo.InvariantCulture);
        using var response = await _client.GetAsync($"https://api.tvmaze.com/schedule/web?date={date}");
        response.EnsureSuccessStatusCode();
        using var document = await ReadJsonAsync(response);
        var entries = new List<Entry>();
        if (document.RootElement.ValueKind != JsonValueKind.Array)
            throw new JsonException("TVMaze returned unexpected schedule format.");
        foreach (var episode in document.RootElement.EnumerateArray())
        {
            var show = Child(Child(episode, "_embedded"), "show");
            if (show.ValueKind != JsonValueKind.Object) show = Child(episode, "show");
            var channel = Child(show, "webChannel");
            var provider = Text(channel, "name");
            var region = Text(Child(channel, "country"), "code");
            var name = Text(show, "name");
            var id = Number(show, "id");
            if (id is null || name is null || provider is null
                || !Channels.Values.Any(names => names.Contains(provider, StringComparer.OrdinalIgnoreCase))) continue;
            var average = Child(Child(show, "rating"), "average");
            var score = average.ValueKind == JsonValueKind.Number && average.TryGetDouble(out var avg) ? avg : 0;
            entries.Add(new Entry(id.Value, "tv", name, PlainText(Text(episode, "summary") ?? Text(show, "summary")),
                HttpsHost(Text(Child(show, "image"), "medium"), TvMazeImageHosts),
                HttpsHost(Text(Child(episode, "image"), "original"), TvMazeImageHosts),
                date, score, Number(episode, "season"), [provider], "tvmaze", Number(episode, "number"),
                HttpsHost(Text(episode, "url"), "www.tvmaze.com", "tvmaze.com"), region is null, region));
        }
        return entries.ToArray();
    }

    private static async Task<JsonDocument> ReadJsonAsync(HttpResponseMessage response)
    {
        await using var stream = await response.Content.ReadAsStreamAsync();
        return await JsonDocument.ParseAsync(stream);
    }

    private static JsonElement Child(JsonElement item, string field) =>
        item.ValueKind == JsonValueKind.Object && item.TryGetProperty(field, out var value) ? value : default;

    private static string? Text(JsonElement item, string field) =>
        Child(item, field) is { ValueKind: JsonValueKind.String } value ? value.GetString() : null;

    private static int? Number(JsonElement item, string field) =>
        Child(item, field) is { ValueKind: JsonValueKind.Number } value && value.TryGetInt32(out var number) ? number : null;

    private static long? Long(JsonElement item, string field) =>
        Child(item, field) is { ValueKind: JsonValueKind.Number } value && value.TryGetInt64(out var number) ? number : null;

    private static string? HttpsHost(string? value, params string[] allowedHosts) =>
        Uri.TryCreate(value, UriKind.Absolute, out var uri)
        && uri.Scheme == "https"
        && allowedHosts.Any(host => string.Equals(uri.Host, host, StringComparison.OrdinalIgnoreCase))
            ? uri.AbsoluteUri
            : null;

    private static string PlainText(string? value) =>
        WebUtility.HtmlDecode(Regex.Replace(value ?? "", "<[^>]*>", " ")).Trim();

    public void Dispose()
    {
        _cache.Dispose();
        _client.Dispose();
        _concurrency.Dispose();
    }
}
