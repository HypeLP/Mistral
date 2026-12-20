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
    private static readonly IReadOnlyDictionary<int, string[]> Channels = new Dictionary<int, string[]>
    {
        [8] = ["Netflix"], [9] = ["Prime Video", "Amazon Prime Video"], [337] = ["Disney+"],
        [1899] = ["HBO Max", "Max"], [118] = ["HBO Max", "Max"], [350] = ["Apple TV+", "Apple TV"],
        [531] = ["Paramount+"], [283] = ["Crunchyroll"], [15] = ["Hulu"], [386] = ["Peacock"]
    };

    private readonly MemoryCache _cache = new(new MemoryCacheOptions { SizeLimit = 96 });
    private readonly ConcurrentDictionary<object, Lazy<Task<Entry[]>>> _pending = new();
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
        var pending = _pending.GetOrAdd(key, _ => new Lazy<Task<Entry[]>>(() => FetchAndStoreAsync(key, fetch)));
        return await pending.Value.WaitAsync(cancellation);
    }

    private async Task<Entry[]> FetchAndStoreAsync(object key, Func<Task<Entry[]>> fetch)
    {
        try
        {
            if (_cache.TryGetValue(key, out Entry[]? cached)) return cached!;
            var entries = await fetch();
            _cache.Set(key, entries, new MemoryCacheEntryOptions { Size = 1, AbsoluteExpirationRelativeToNow = TimeSpan.FromHours(2) });
            return entries;
        }
        finally
        {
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
            var result = data.GetProperty("Page");
            foreach (var airing in result.GetProperty("airingSchedules").EnumerateArray())
            {
                var media = Child(airing, "media");
                if (Child(media, "isAdult").ValueKind != JsonValueKind.False) continue;
                var title = Child(media, "title");
                var name = Text(title, "english") ?? Text(title, "romaji");
                var id = Number(media, "id");
                if (name is null || id is null) continue;
                entries.Add(new Entry(id.Value, "tv", name, PlainText(Text(media, "description")),
                    Https(Text(Child(media, "coverImage"), "large")), Https(Text(media, "bannerImage")),
                    DateTimeOffset.FromUnixTimeSeconds(airing.GetProperty("airingAt").GetInt64()).ToString("yyyy-MM-dd", CultureInfo.InvariantCulture),
                    Number(media, "popularity") ?? 0, null, [], "anilist", Number(airing, "episode"),
                    $"https://anilist.co/anime/{id}", true));
            }
            if (!result.GetProperty("pageInfo").GetProperty("hasNextPage").GetBoolean()) break;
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
            var score = average.ValueKind == JsonValueKind.Number ? average.GetDouble() : 0;
            entries.Add(new Entry(id.Value, "tv", name, PlainText(Text(episode, "summary") ?? Text(show, "summary")),
                Https(Text(Child(show, "image"), "medium")), Https(Text(Child(episode, "image"), "original")),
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

    private static string? Https(string? value) =>
        Uri.TryCreate(value, UriKind.Absolute, out var uri) && uri.Scheme == "https" ? uri.AbsoluteUri : null;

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
    }
}
