using System.Globalization;
using System.Net;
using System.Net.Http.Json;
using System.Security.Claims;
using System.Security.Cryptography;
using System.Text;
using System.Text.Json;
using System.Text.Json.Serialization;
using MediaBrowser.Common.Api;
using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;
using Microsoft.Extensions.Caching.Memory;

namespace Mistral.Plugin;

[ApiController]
[Authorize]
[Route("Mistral/Seerr")]
public sealed class SeerrController(SeerrClient seerr, IAuthorizationService authorization) : ControllerBase
{
    private const long PermAdmin = 2;
    private const long PermManageRequests = 16;
    private const long PermRequest = 32;
    private const long PermRequest4k = 1024;
    private const long PermRequest4kMovie = 2048;
    private const long PermRequest4kTv = 4096;
    private const long PermRequestAdvanced = 8192;
    private const long PermRequestMovie = 262144;
    private const long PermRequestTv = 524288;

    private readonly record struct SeerrAccess(bool IsJellyfinAdmin, SeerrUserInfo? SeerrUser)
    {
        private bool Has(long mask) => SeerrUser is { Permissions: var p } && (p & mask) != 0;
        public bool CanRequestStandard(string type) => IsJellyfinAdmin || Has(PermAdmin | PermRequest | (type == "tv" ? PermRequestTv : PermRequestMovie));
        public bool CanRequest4k(string type) => IsJellyfinAdmin || Has(PermAdmin | PermRequest4k | (type == "tv" ? PermRequest4kTv : PermRequest4kMovie));
        public bool CanRequest(string type) => CanRequestStandard(type) || CanRequest4k(type);
        public bool CanRequestAny => CanRequest("movie") || CanRequest("tv");
        public bool CanManage => IsJellyfinAdmin || Has(PermAdmin | PermManageRequests);
        public bool CanCustomize => CanManage || Has(PermRequestAdvanced);
        public bool CanUseServer(SeerrServerOption server, string type) => server.Is4k ? CanRequest4k(type) : CanRequestStandard(type);
    }

    private string? CurrentUserId() =>
        User.FindFirstValue("Jellyfin-UserId")
        ?? User.FindFirstValue(ClaimTypes.NameIdentifier);

    private async Task<SeerrAccess> ResolveAccessAsync(CancellationToken ct, bool refreshPermissions = false)
    {
        var isAdmin = (await authorization.AuthorizeAsync(User, Policies.RequiresElevation)).Succeeded;
        var seerrUser = await seerr.FindUserAsync(CurrentUserId(), ct, refreshPermissions);
        return new SeerrAccess(isAdmin, seerrUser);
    }

    [HttpGet("Status")]
    public async Task<IActionResult> Status()
    {
        Response.Headers.CacheControl = "no-store";
        if (!SeerrClient.IsConfigured) return Ok(new { configured = false, canManage = false });
        var access = await ResolveAccessAsync(HttpContext.RequestAborted);
        return Ok(new { configured = access.CanRequestAny || access.CanManage, canRequest = access.CanRequestAny, canManage = access.CanManage });
    }

    [HttpGet("Trending")]
    public async Task<IActionResult> Trending([FromQuery] string type = "all", [FromQuery] string language = "de")
    {
        if (!SeerrClient.IsConfigured) return StatusCode(503, new { code = "seerr_not_configured" });
        var ct = HttpContext.RequestAborted;
        var access = await ResolveAccessAsync(ct);
        if (!access.CanRequestAny) return Forbid();

        var kind = type.Trim().ToLowerInvariant() switch
        {
            "movie" or "tv" or "anime" => type.Trim().ToLowerInvariant(),
            _ => "all"
        };
        var lang = string.Equals(language, "de", StringComparison.OrdinalIgnoreCase) ? "de" : "en";
        var items = await seerr.GetTrendingAsync(kind, lang, ct);
        if (items is null) return StatusCode(502, new { code = "seerr_unavailable" });

        return Ok(items.Where(i => i.Status != 5 && access.CanRequest(i.MediaType)).Take(18).ToArray());
    }

    [HttpGet("Requests")]
    public async Task<IActionResult> ListRequests(
        [FromQuery] string scope = "mine",
        [FromQuery] string filter = "all",
        [FromQuery] string language = "de")
    {
        if (!SeerrClient.IsConfigured) return StatusCode(503, new { code = "seerr_not_configured" });
        var ct = HttpContext.RequestAborted;
        var access = await ResolveAccessAsync(ct);
        if (!access.CanRequestAny && !access.CanManage) return Forbid();

        var wantAll = string.Equals(scope, "all", StringComparison.OrdinalIgnoreCase) && access.CanManage;
        if (!wantAll && access.SeerrUser is null)
        {
            if (access.IsJellyfinAdmin) wantAll = true;
            else return Ok(Array.Empty<SeerrRequestSummary>());
        }

        var safeFilter = filter.Trim().ToLowerInvariant() switch
        {
            "pending" or "approved" or "available" or "processing" or "failed" or "declined" => filter.Trim().ToLowerInvariant(),
            _ => "all"
        };
        var lang = string.Equals(language, "de", StringComparison.OrdinalIgnoreCase) ? "de" : "en";
        var list = await seerr.ListRequestsAsync(wantAll ? null : access.SeerrUser!.Id, safeFilter, lang, ct);
        Response.Headers.CacheControl = "no-store";
        return list is null ? StatusCode(502, new { code = "seerr_unavailable" }) : Ok(list);
    }

    [HttpPost("Requests/{id:int}/{actionName}")]
    public async Task<IActionResult> ModerateRequest(int id, string actionName)
    {
        if (!SeerrClient.IsConfigured) return StatusCode(503, new { code = "seerr_not_configured" });
        if (id <= 0) return BadRequest();
        var act = actionName.Trim().ToLowerInvariant();
        if (act is not ("approve" or "decline")) return BadRequest();

        var ct = HttpContext.RequestAborted;
        var access = await ResolveAccessAsync(ct, refreshPermissions: true);
        if (!access.CanManage) return Forbid();

        var code = await seerr.ModerateRequestAsync(id, act, ct);
        return code is HttpStatusCode.OK or HttpStatusCode.Created or HttpStatusCode.NoContent
            ? Ok(new { ok = true })
            : StatusCode(502, new { code = "seerr_action_failed" });
    }

    [HttpDelete("Requests/{id:int}")]
    public async Task<IActionResult> DeleteRequest(int id)
    {
        if (!SeerrClient.IsConfigured) return StatusCode(503, new { code = "seerr_not_configured" });
        if (id <= 0) return BadRequest();

        var ct = HttpContext.RequestAborted;
        var access = await ResolveAccessAsync(ct, refreshPermissions: true);
        if (!access.CanRequestAny && !access.CanManage) return Forbid();

        if (!access.CanManage)
        {
            if (access.SeerrUser is null) return Forbid();
            var ownerId = await seerr.GetRequestOwnerIdAsync(id, ct);
            if (ownerId != access.SeerrUser.Id) return Forbid();
        }

        var code = await seerr.DeleteRequestAsync(id, ct);
        return code is HttpStatusCode.OK or HttpStatusCode.NoContent
            ? NoContent()
            : StatusCode(502, new { code = "seerr_delete_failed" });
    }

    [HttpGet("Collection")]
    public async Task<IActionResult> GetCollection(
        [FromQuery] int? collectionId = null,
        [FromQuery] int? movieId = null,
        [FromQuery] string language = "de")
    {
        if (!SeerrClient.IsConfigured) return StatusCode(503, new { code = "seerr_not_configured" });
        var ct = HttpContext.RequestAborted;
        var access = await ResolveAccessAsync(ct);
        if (!access.CanRequest("movie")) return Forbid();

        var lang = string.Equals(language, "de", StringComparison.OrdinalIgnoreCase) ? "de" : "en";
        var colId = collectionId is > 0 ? collectionId.Value : 0;
        if (colId == 0 && movieId is > 0)
        {
            colId = await seerr.GetMovieCollectionIdAsync(movieId.Value, ct) ?? 0;
        }
        if (colId <= 0) return Ok(new { parts = Array.Empty<SeerrSearchItem>() });

        var parts = await seerr.GetCollectionPartsAsync(colId, lang, ct);
        return Ok(new { collectionId = colId, parts = parts ?? Array.Empty<SeerrSearchItem>() });
    }

    [HttpGet("Search")]
    public async Task<IActionResult> Search([FromQuery] string? query, [FromQuery] string language = "de")
    {
        if (!SeerrClient.IsConfigured) return StatusCode(503, new { code = "seerr_not_configured" });
        var ct = HttpContext.RequestAborted;
        var access = await ResolveAccessAsync(ct);
        if (!access.CanRequestAny) return Forbid();

        var term = query?.Trim();
        if (string.IsNullOrEmpty(term) || term.Length < 2) return Ok(Array.Empty<SeerrSearchItem>());
        if (term.Length > 150) term = term[..150];
        var lang = string.Equals(language, "de", StringComparison.OrdinalIgnoreCase) ? "de" : "en";

        var items = await seerr.SearchAsync(term, lang, ct);
        if (items is null) return StatusCode(502, new { code = "seerr_unavailable" });

        var filtered = items.Where(i => access.CanRequest(i.MediaType)).ToArray();
        return Ok(filtered);
    }

    [HttpGet("Options")]
    public async Task<IActionResult> Options([FromQuery] string? mediaType, [FromQuery] int mediaId = 0, [FromQuery] string language = "de")
    {
        if (!SeerrClient.IsConfigured) return StatusCode(503, new { code = "seerr_not_configured" });
        var type = mediaType?.Trim().ToLowerInvariant();
        if (type is not ("movie" or "tv")) return BadRequest();

        var ct = HttpContext.RequestAborted;
        var access = await ResolveAccessAsync(ct);
        if (!access.CanRequest(type)) return Forbid();

        var canCustomize = access.CanCustomize;
        var lang = string.Equals(language, "de", StringComparison.OrdinalIgnoreCase) ? "de" : "en";

        IReadOnlyList<SeerrServerOption> servers = Array.Empty<SeerrServerOption>();
        if (canCustomize)
        {
            var allServers = await seerr.GetServersAsync(type, ct);
            servers = allServers.Where(s => access.CanUseServer(s, type)).ToArray();
        }

        var seasons = type == "tv" && mediaId > 0
            ? await seerr.GetTvSeasonsAsync(mediaId, lang, ct)
            : Array.Empty<SeerrSeasonOption>();

        Response.Headers.CacheControl = "no-store";
        return Ok(new { canCustomize, servers, seasons });
    }

    [HttpPost("Request")]
    public async Task<IActionResult> CreateRequest([FromBody] CreateSeerrRequest body)
    {
        if (!SeerrClient.IsConfigured) return StatusCode(503, new { code = "seerr_not_configured" });
        var mediaType = body.MediaType?.Trim().ToLowerInvariant();
        if (mediaType is not ("movie" or "tv") || body.MediaId <= 0) return BadRequest();

        var ct = HttpContext.RequestAborted;
        var access = await ResolveAccessAsync(ct, refreshPermissions: true);
        if (!access.CanRequest(mediaType)) return Forbid();
        if (!access.IsJellyfinAdmin && access.SeerrUser is null) return Forbid();

        var wantsCustom = body.ServerId.HasValue || body.ProfileId.HasValue || !string.IsNullOrWhiteSpace(body.RootFolder);
        SeerrServerOption? chosenServer = null;
        int? chosenProfileId = null;
        string? chosenRootFolder = null;

        if (wantsCustom)
        {
            if (!access.CanCustomize) return Forbid();
            var servers = await seerr.GetServersAsync(mediaType, ct);
            if (servers.Count > 0)
            {
                var allowed = servers.Where(s => access.CanUseServer(s, mediaType)).ToArray();
                if (allowed.Length == 0) return Forbid();

                chosenServer = body.ServerId.HasValue
                    ? allowed.FirstOrDefault(s => s.Id == body.ServerId.Value)
                    : allowed.FirstOrDefault(s => s.IsDefault && !s.Is4k) ?? allowed[0];

                if (chosenServer is null)
                {
                    return servers.Any(s => s.Id == body.ServerId!.Value)
                        ? Forbid()
                        : BadRequest(new { code = "invalid_server" });
                }

                if (body.ProfileId.HasValue)
                {
                    if (!chosenServer.Profiles.Any(p => p.Id == body.ProfileId.Value))
                    {
                        return BadRequest(new { code = "invalid_profile" });
                    }
                    chosenProfileId = body.ProfileId.Value;
                }

                if (!string.IsNullOrWhiteSpace(body.RootFolder))
                {
                    var match = chosenServer.RootFolders.FirstOrDefault(f =>
                        string.Equals(f.Path, body.RootFolder.Trim(), StringComparison.Ordinal));
                    if (match is null) return BadRequest(new { code = "invalid_root_folder" });
                    chosenRootFolder = match.Path;
                }
            }
        }
        else if (!access.CanRequestStandard(mediaType) && access.CanRequest4k(mediaType))
        {
            var servers = await seerr.GetServersAsync(mediaType, ct);
            chosenServer = servers.FirstOrDefault(s => s.Is4k && s.IsDefault)
                ?? servers.FirstOrDefault(s => s.Is4k);
            if (chosenServer is null) return Forbid();
        }

        int[]? seasons = null;
        if (mediaType == "tv" && body.Seasons is { Length: > 0 })
        {
            seasons = body.Seasons.Where(n => n is >= 1 and <= 200).Distinct().OrderBy(n => n).ToArray();
            if (seasons.Length == 0) return BadRequest(new { code = "invalid_seasons" });
        }

        var statusCode = await seerr.RequestAsync(
            mediaType,
            body.MediaId,
            access.SeerrUser?.Id,
            chosenServer,
            chosenProfileId,
            chosenRootFolder,
            seasons,
            ct);

        return statusCode switch
        {
            HttpStatusCode.OK or HttpStatusCode.Created or HttpStatusCode.Accepted => Ok(new { ok = true }),
            HttpStatusCode.Conflict => Conflict(new { code = "already_requested" }),
            HttpStatusCode.Forbidden or HttpStatusCode.Unauthorized => StatusCode(502, new { code = "seerr_auth_failed" }),
            _ => StatusCode(502, new { code = "seerr_request_failed" })
        };
    }

    [HttpGet("Settings")]
    [Authorize(Policy = Policies.RequiresElevation)]
    public IActionResult GetSettings()
    {
        Response.Headers.CacheControl = "no-store";
        var config = Plugin.Instance?.Configuration;
        return Ok(new
        {
            url = SeerrClient.BaseUrl ?? "",
            urlSaved = !string.IsNullOrWhiteSpace(config?.SeerrUrl),
            keySaved = !string.IsNullOrWhiteSpace(config?.SeerrKey),
            configured = SeerrClient.IsConfigured
        });
    }

    [HttpPut("Settings")]
    [Authorize(Policy = Policies.RequiresElevation)]
    public IActionResult PutSettings([FromBody] SaveSeerrSettings settings)
    {
        if (Plugin.Instance is not { } plugin) return StatusCode(503);

        var next = plugin.Configuration.Clone();

        if (settings.Url is not null)
        {
            var trimmed = settings.Url.Trim().TrimEnd('/');
            if (trimmed.Length == 0)
            {
                next.SeerrUrl = "";
            }
            else if (trimmed.Length <= 256
                && Uri.TryCreate(trimmed, UriKind.Absolute, out var uri)
                && uri.Scheme is "http" or "https"
                && string.IsNullOrEmpty(uri.UserInfo)
                && string.IsNullOrEmpty(uri.Query)
                && string.IsNullOrEmpty(uri.Fragment))
            {
                next.SeerrUrl = uri.AbsoluteUri.TrimEnd('/');
            }
            else
            {
                return BadRequest(new { code = "invalid_url" });
            }
        }

        if (settings.ApiKey is not null)
        {
            var trimmed = settings.ApiKey.Trim();
            if (trimmed.Length > 512 || trimmed.Any(ch => char.IsWhiteSpace(ch) || ch > 127))
            {
                return BadRequest(new { code = "invalid_key" });
            }
            next.SeerrKey = trimmed;
        }

        plugin.UpdateConfiguration(next);
        seerr.ClearCaches();
        return NoContent();
    }

    [HttpPost("Test")]
    [Authorize(Policy = Policies.RequiresElevation)]
    public async Task<IActionResult> TestConnection()
    {
        if (!SeerrClient.IsConfigured) return StatusCode(503, new { code = "seerr_not_configured" });
        var (ok, version) = await seerr.TestAsync(HttpContext.RequestAborted);
        return ok ? Ok(new { ok = true, version }) : StatusCode(502, new { ok = false });
    }

    public sealed record CreateSeerrRequest(
        [property: JsonPropertyName("mediaType")] string? MediaType,
        [property: JsonPropertyName("mediaId")] int MediaId,
        [property: JsonPropertyName("serverId")] int? ServerId = null,
        [property: JsonPropertyName("profileId")] int? ProfileId = null,
        [property: JsonPropertyName("rootFolder")] string? RootFolder = null,
        [property: JsonPropertyName("seasons")] int[]? Seasons = null);

    public sealed record SaveSeerrSettings(
        [property: JsonPropertyName("url")] string? Url,
        [property: JsonPropertyName("apiKey")] string? ApiKey);
}

public sealed record SeerrSearchItem(
    [property: JsonPropertyName("id")] int Id,
    [property: JsonPropertyName("mediaType")] string MediaType,
    [property: JsonPropertyName("title")] string Title,
    [property: JsonPropertyName("year")] string Year,
    [property: JsonPropertyName("poster")] string? Poster,
    [property: JsonPropertyName("status")] int Status);

public sealed record SeerrProfileOption(
    [property: JsonPropertyName("id")] int Id,
    [property: JsonPropertyName("name")] string Name);

public sealed record SeerrRootFolderOption(
    [property: JsonPropertyName("path")] string Path,
    [property: JsonPropertyName("freeSpace")] long? FreeSpace);

public sealed record SeerrServerOption(
    [property: JsonPropertyName("id")] int Id,
    [property: JsonPropertyName("name")] string Name,
    [property: JsonPropertyName("isDefault")] bool IsDefault,
    [property: JsonPropertyName("is4k")] bool Is4k,
    [property: JsonPropertyName("defaultProfileId")] int? DefaultProfileId,
    [property: JsonPropertyName("defaultRootFolder")] string? DefaultRootFolder,
    [property: JsonPropertyName("profiles")] IReadOnlyList<SeerrProfileOption> Profiles,
    [property: JsonPropertyName("rootFolders")] IReadOnlyList<SeerrRootFolderOption> RootFolders);

public sealed record SeerrSeasonOption(
    [property: JsonPropertyName("seasonNumber")] int SeasonNumber,
    [property: JsonPropertyName("name")] string Name,
    [property: JsonPropertyName("episodeCount")] int EpisodeCount,
    [property: JsonPropertyName("status")] int Status);

public sealed record SeerrUserInfo(int Id, long Permissions);

public sealed record SeerrMediaBrief(string Title, string Year, string? Poster);

public sealed record SeerrRequestSummary(
    [property: JsonPropertyName("id")] int Id,
    [property: JsonPropertyName("status")] int Status,
    [property: JsonPropertyName("mediaStatus")] int MediaStatus,
    [property: JsonPropertyName("mediaType")] string MediaType,
    [property: JsonPropertyName("mediaId")] int MediaId,
    [property: JsonPropertyName("is4k")] bool Is4k,
    [property: JsonPropertyName("title")] string Title,
    [property: JsonPropertyName("year")] string Year,
    [property: JsonPropertyName("poster")] string? Poster,
    [property: JsonPropertyName("requestedBy")] string RequestedBy,
    [property: JsonPropertyName("createdAt")] string CreatedAt,
    [property: JsonPropertyName("seasonCount")] int SeasonCount);

public sealed class SeerrClient : IDisposable
{
    private readonly MemoryCache _searchCache = new(new MemoryCacheOptions { SizeLimit = 128 });
    private readonly MemoryCache _userCache = new(new MemoryCacheOptions { SizeLimit = 4 });
    private readonly MemoryCache _serviceCache = new(new MemoryCacheOptions { SizeLimit = 16 });
    private readonly MemoryCache _metaCache = new(new MemoryCacheOptions { SizeLimit = 256 });
    private readonly HttpClient _client = new(new HttpClientHandler { AllowAutoRedirect = false })
    {
        Timeout = TimeSpan.FromSeconds(10),
        MaxResponseContentBufferSize = 2_097_152
    };

    public SeerrClient()
    {
        _client.DefaultRequestHeaders.UserAgent.ParseAdd($"Jellyfin-Mistral/{Module.Version}");
    }

    internal static string? BaseUrl => Plugin.Instance?.Configuration.SeerrUrl is { Length: > 0 } saved
        ? saved
        : Environment.GetEnvironmentVariable("MISTRAL_SEERR_URL")?.Trim().TrimEnd('/');

    internal static string? ApiKey => Plugin.Instance?.Configuration.SeerrKey is { Length: > 0 } saved
        ? saved
        : Environment.GetEnvironmentVariable("MISTRAL_SEERR_KEY")?.Trim();

    internal static bool IsConfigured => !string.IsNullOrWhiteSpace(BaseUrl) && !string.IsNullOrWhiteSpace(ApiKey);

    public void ClearCaches()
    {
        _searchCache.Compact(1.0);
        _userCache.Compact(1.0);
        _serviceCache.Compact(1.0);
        _metaCache.Compact(1.0);
    }

    public async Task<(bool Ok, string? Version)> TestAsync(CancellationToken ct)
    {
        var baseUrl = BaseUrl;
        var key = ApiKey;
        if (string.IsNullOrWhiteSpace(baseUrl) || string.IsNullOrWhiteSpace(key)) return (false, null);

        try
        {
            using var req = new HttpRequestMessage(HttpMethod.Get, $"{baseUrl}/api/v1/settings/main");
            req.Headers.Add("X-Api-Key", key);
            using var res = await _client.SendAsync(req, ct);
            if (!res.IsSuccessStatusCode) return (false, null);

            using var statusReq = new HttpRequestMessage(HttpMethod.Get, $"{baseUrl}/api/v1/status");
            statusReq.Headers.Add("X-Api-Key", key);
            using var statusRes = await _client.SendAsync(statusReq, ct);
            if (!statusRes.IsSuccessStatusCode) return (true, null);
            using var doc = await JsonDocument.ParseAsync(await statusRes.Content.ReadAsStreamAsync(ct), cancellationToken: ct);
            var version = doc.RootElement.TryGetProperty("version", out var v) ? v.GetString() : null;
            return (true, version);
        }
        catch (Exception ex) when (ex is HttpRequestException or JsonException or TaskCanceledException)
        {
            return (false, null);
        }
    }

    public async Task<IReadOnlyList<SeerrSearchItem>?> GetTrendingAsync(string kind, string language, CancellationToken ct)
    {
        var baseUrl = BaseUrl;
        var key = ApiKey;
        if (string.IsNullOrWhiteSpace(baseUrl) || string.IsNullOrWhiteSpace(key)) return null;

        var credHash = Convert.ToHexString(SHA256.HashData(Encoding.UTF8.GetBytes($"{baseUrl}|{key}")));
        var cacheKey = ("trending", kind, language, credHash);
        if (_searchCache.TryGetValue(cacheKey, out IReadOnlyList<SeerrSearchItem>? cached) && cached is not null)
        {
            return cached;
        }

        var langEsc = Uri.EscapeDataString(language);
        if (kind == "anime")
        {
            var anime = new List<SeerrSearchItem>();
            try
            {
                for (var page = 1; page <= 3 && anime.Count < 18; page++)
                {
                    using var req = new HttpRequestMessage(HttpMethod.Get, $"{baseUrl}/api/v1/discover/tv/language/ja?page={page}&language={langEsc}");
                    req.Headers.Add("X-Api-Key", key);
                    using var res = await _client.SendAsync(req, ct);
                    if (!res.IsSuccessStatusCode) break;
                    using var doc = await JsonDocument.ParseAsync(await res.Content.ReadAsStreamAsync(ct), cancellationToken: ct);
                    foreach (var item in ParseSearchResults(doc.RootElement, "results", "tv", 24, requireAnime: true))
                    {
                        if (!anime.Any(existing => existing.Id == item.Id)) anime.Add(item);
                        if (anime.Count >= 18) break;
                    }
                }
            }
            catch (Exception ex) when (ex is HttpRequestException or JsonException or TaskCanceledException)
            {
                if (anime.Count == 0) return null;
            }
            _searchCache.Set(cacheKey, (IReadOnlyList<SeerrSearchItem>)anime, new MemoryCacheEntryOptions
            {
                Size = 1,
                AbsoluteExpirationRelativeToNow = TimeSpan.FromMinutes(10)
            });
            return anime;
        }

        var path = kind switch
        {
            "movie" => $"/api/v1/discover/movies?page=1&language={langEsc}",
            "tv" => $"/api/v1/discover/tv?page=1&language={langEsc}",
            _ => $"/api/v1/discover/trending?page=1&language={langEsc}"
        };

        try
        {
            using var req = new HttpRequestMessage(HttpMethod.Get, baseUrl + path);
            req.Headers.Add("X-Api-Key", key);
            using var res = await _client.SendAsync(req, ct);
            if (!res.IsSuccessStatusCode) return null;

            using var doc = await JsonDocument.ParseAsync(await res.Content.ReadAsStreamAsync(ct), cancellationToken: ct);
            var fallbackType = kind == "movie" ? "movie" : (kind is "tv" or "anime" ? "tv" : null);
            var items = ParseSearchResults(doc.RootElement, "results", fallbackType, 24);
            _searchCache.Set(cacheKey, items, new MemoryCacheEntryOptions
            {
                Size = 1,
                AbsoluteExpirationRelativeToNow = TimeSpan.FromMinutes(10)
            });
            return items;
        }
        catch (Exception ex) when (ex is HttpRequestException or JsonException or TaskCanceledException)
        {
            return null;
        }
    }

    public async Task<IReadOnlyList<SeerrRequestSummary>?> ListRequestsAsync(int? seerrUserId, string filter, string language, CancellationToken ct)
    {
        var baseUrl = BaseUrl;
        var key = ApiKey;
        if (string.IsNullOrWhiteSpace(baseUrl) || string.IsNullOrWhiteSpace(key)) return null;

        var url = seerrUserId is { } uid
            ? $"{baseUrl}/api/v1/user/{uid}/requests?take=30&skip=0"
            : $"{baseUrl}/api/v1/request?take=30&skip=0&sort=added&filter={Uri.EscapeDataString(filter)}";

        try
        {
            using var req = new HttpRequestMessage(HttpMethod.Get, url);
            req.Headers.Add("X-Api-Key", key);
            using var res = await _client.SendAsync(req, ct);
            if (!res.IsSuccessStatusCode) return null;

            using var doc = await JsonDocument.ParseAsync(await res.Content.ReadAsStreamAsync(ct), cancellationToken: ct);
            var raw = new List<(int Id, int Status, int MediaStatus, string MediaType, int TmdbId, bool Is4k, string By, string Created, int Seasons)>();
            if (doc.RootElement.TryGetProperty("results", out var results) && results.ValueKind == JsonValueKind.Array)
            {
                foreach (var entry in results.EnumerateArray())
                {
                    var id = GetInt(entry, "id") ?? 0;
                    if (id <= 0) continue;
                    var status = GetInt(entry, "status") ?? 1;
                    var is4k = GetBool(entry, "is4k");
                    var created = GetString(entry, "createdAt") ?? "";
                    var mediaType = GetString(entry, "type")?.ToLowerInvariant() ?? "";
                    var tmdbId = 0;
                    var mediaStatus = 1;
                    if (entry.TryGetProperty("media", out var media) && media.ValueKind == JsonValueKind.Object)
                    {
                        tmdbId = GetInt(media, "tmdbId") ?? 0;
                        mediaStatus = GetInt(media, "status") ?? 1;
                        if (string.IsNullOrEmpty(mediaType)) mediaType = GetString(media, "mediaType")?.ToLowerInvariant() ?? "";
                    }
                    if (mediaType is not ("movie" or "tv") || tmdbId <= 0) continue;

                    var by = "";
                    if (entry.TryGetProperty("requestedBy", out var rb) && rb.ValueKind == JsonValueKind.Object)
                    {
                        by = GetString(rb, "displayName") ?? GetString(rb, "jellyfinUsername") ?? GetString(rb, "username") ?? "";
                    }

                    var seasonCount = 0;
                    if (entry.TryGetProperty("seasons", out var seasonsEl) && seasonsEl.ValueKind == JsonValueKind.Array)
                    {
                        seasonCount = seasonsEl.GetArrayLength();
                    }

                    raw.Add((id, status, mediaStatus, mediaType, tmdbId, is4k, by, created, seasonCount));
                }
            }

            if (seerrUserId.HasValue && filter != "all")
            {
                raw = raw.Where(r => filter switch
                {
                    "pending" => r.Status == 1,
                    "approved" => r.Status == 2,
                    "declined" => r.Status == 3,
                    "available" => r.MediaStatus == 5,
                    "processing" => r.MediaStatus is 2 or 3,
                    _ => true
                }).ToList();
            }

            var tasks = raw.Take(25).Select(async r =>
            {
                var brief = await GetMediaBriefAsync(baseUrl, key, r.MediaType, r.TmdbId, language, ct);
                return new SeerrRequestSummary(
                    r.Id, r.Status, r.MediaStatus, r.MediaType, r.TmdbId, r.Is4k,
                    brief?.Title ?? $"#{r.TmdbId}",
                    brief?.Year ?? "",
                    brief?.Poster,
                    r.By, r.Created, r.Seasons);
            });
            return await Task.WhenAll(tasks);
        }
        catch (Exception ex) when (ex is HttpRequestException or JsonException or TaskCanceledException)
        {
            return null;
        }
    }

    private async Task<SeerrMediaBrief?> GetMediaBriefAsync(string baseUrl, string key, string mediaType, int tmdbId, string language, CancellationToken ct)
    {
        var cacheKey = ("brief", mediaType, tmdbId, language);
        if (_metaCache.TryGetValue(cacheKey, out SeerrMediaBrief? cached)) return cached;

        try
        {
            var url = $"{baseUrl}/api/v1/{mediaType}/{tmdbId}?language={Uri.EscapeDataString(language)}";
            using var req = new HttpRequestMessage(HttpMethod.Get, url);
            req.Headers.Add("X-Api-Key", key);
            using var res = await _client.SendAsync(req, ct);
            if (!res.IsSuccessStatusCode) return null;

            using var doc = await JsonDocument.ParseAsync(await res.Content.ReadAsStreamAsync(ct), cancellationToken: ct);
            var root = doc.RootElement;
            var title = (mediaType == "movie"
                ? GetString(root, "title") ?? GetString(root, "originalTitle")
                : GetString(root, "name") ?? GetString(root, "originalName")) ?? "";
            var date = (mediaType == "movie" ? GetString(root, "releaseDate") : GetString(root, "firstAirDate")) ?? "";
            var year = date.Length >= 4 ? date[..4] : "";
            var poster = SafeTmdbPoster(GetString(root, "posterPath"));
            var brief = new SeerrMediaBrief(title, year, poster);
            _metaCache.Set(cacheKey, brief, new MemoryCacheEntryOptions
            {
                Size = 1,
                AbsoluteExpirationRelativeToNow = TimeSpan.FromMinutes(30)
            });
            return brief;
        }
        catch (Exception ex) when (ex is HttpRequestException or JsonException or TaskCanceledException)
        {
            return null;
        }
    }

    public async Task<HttpStatusCode> ModerateRequestAsync(int requestId, string actionName, CancellationToken ct)
    {
        var baseUrl = BaseUrl;
        var key = ApiKey;
        if (string.IsNullOrWhiteSpace(baseUrl) || string.IsNullOrWhiteSpace(key)) return HttpStatusCode.ServiceUnavailable;
        try
        {
            using var req = new HttpRequestMessage(HttpMethod.Post, $"{baseUrl}/api/v1/request/{requestId}/{actionName}");
            req.Headers.Add("X-Api-Key", key);
            using var res = await _client.SendAsync(req, ct);
            if (res.IsSuccessStatusCode) _searchCache.Compact(1.0);
            return res.StatusCode;
        }
        catch (Exception ex) when (ex is HttpRequestException or TaskCanceledException)
        {
            return HttpStatusCode.BadGateway;
        }
    }

    public async Task<int?> GetRequestOwnerIdAsync(int requestId, CancellationToken ct)
    {
        var baseUrl = BaseUrl;
        var key = ApiKey;
        if (string.IsNullOrWhiteSpace(baseUrl) || string.IsNullOrWhiteSpace(key)) return null;
        try
        {
            using var req = new HttpRequestMessage(HttpMethod.Get, $"{baseUrl}/api/v1/request/{requestId}");
            req.Headers.Add("X-Api-Key", key);
            using var res = await _client.SendAsync(req, ct);
            if (!res.IsSuccessStatusCode) return null;
            using var doc = await JsonDocument.ParseAsync(await res.Content.ReadAsStreamAsync(ct), cancellationToken: ct);
            return doc.RootElement.TryGetProperty("requestedBy", out var rb) && rb.ValueKind == JsonValueKind.Object
                ? GetInt(rb, "id")
                : null;
        }
        catch (Exception ex) when (ex is HttpRequestException or JsonException or TaskCanceledException)
        {
            return null;
        }
    }

    public async Task<HttpStatusCode> DeleteRequestAsync(int requestId, CancellationToken ct)
    {
        var baseUrl = BaseUrl;
        var key = ApiKey;
        if (string.IsNullOrWhiteSpace(baseUrl) || string.IsNullOrWhiteSpace(key)) return HttpStatusCode.ServiceUnavailable;
        try
        {
            using var req = new HttpRequestMessage(HttpMethod.Delete, $"{baseUrl}/api/v1/request/{requestId}");
            req.Headers.Add("X-Api-Key", key);
            using var res = await _client.SendAsync(req, ct);
            if (res.IsSuccessStatusCode) _searchCache.Compact(1.0);
            return res.StatusCode;
        }
        catch (Exception ex) when (ex is HttpRequestException or TaskCanceledException)
        {
            return HttpStatusCode.BadGateway;
        }
    }

    public async Task<int?> GetMovieCollectionIdAsync(int movieId, CancellationToken ct)
    {
        var baseUrl = BaseUrl;
        var key = ApiKey;
        if (string.IsNullOrWhiteSpace(baseUrl) || string.IsNullOrWhiteSpace(key)) return null;

        var cacheKey = ("moviecol", movieId);
        if (_metaCache.TryGetValue(cacheKey, out int? cached)) return cached;

        try
        {
            using var req = new HttpRequestMessage(HttpMethod.Get, $"{baseUrl}/api/v1/movie/{movieId}");
            req.Headers.Add("X-Api-Key", key);
            using var res = await _client.SendAsync(req, ct);
            if (!res.IsSuccessStatusCode) return null;
            using var doc = await JsonDocument.ParseAsync(await res.Content.ReadAsStreamAsync(ct), cancellationToken: ct);
            int? colId = doc.RootElement.TryGetProperty("collection", out var col) && col.ValueKind == JsonValueKind.Object
                ? GetInt(col, "id")
                : null;
            _metaCache.Set(cacheKey, colId, new MemoryCacheEntryOptions
            {
                Size = 1,
                AbsoluteExpirationRelativeToNow = TimeSpan.FromMinutes(30)
            });
            return colId;
        }
        catch (Exception ex) when (ex is HttpRequestException or JsonException or TaskCanceledException)
        {
            return null;
        }
    }

    public async Task<IReadOnlyList<SeerrSearchItem>?> GetCollectionPartsAsync(int collectionId, string language, CancellationToken ct)
    {
        var baseUrl = BaseUrl;
        var key = ApiKey;
        if (string.IsNullOrWhiteSpace(baseUrl) || string.IsNullOrWhiteSpace(key)) return null;

        var credHash = Convert.ToHexString(SHA256.HashData(Encoding.UTF8.GetBytes($"{baseUrl}|{key}")));
        var cacheKey = ("collection", collectionId, language, credHash);
        if (_searchCache.TryGetValue(cacheKey, out IReadOnlyList<SeerrSearchItem>? cached) && cached is not null)
        {
            return cached;
        }

        try
        {
            using var req = new HttpRequestMessage(HttpMethod.Get, $"{baseUrl}/api/v1/collection/{collectionId}?language={Uri.EscapeDataString(language)}");
            req.Headers.Add("X-Api-Key", key);
            using var res = await _client.SendAsync(req, ct);
            if (!res.IsSuccessStatusCode) return null;
            using var doc = await JsonDocument.ParseAsync(await res.Content.ReadAsStreamAsync(ct), cancellationToken: ct);
            var parts = ParseSearchResults(doc.RootElement, "parts", "movie", 50);
            _searchCache.Set(cacheKey, parts, new MemoryCacheEntryOptions
            {
                Size = 1,
                AbsoluteExpirationRelativeToNow = TimeSpan.FromMinutes(15)
            });
            return parts;
        }
        catch (Exception ex) when (ex is HttpRequestException or JsonException or TaskCanceledException)
        {
            return null;
        }
    }

    private static IReadOnlyList<SeerrSearchItem> ParseSearchResults(JsonElement root, string arrayName, string? fallbackType, int limit, bool requireAnime = false)
    {
        var items = new List<SeerrSearchItem>();
        if (!root.TryGetProperty(arrayName, out var results) || results.ValueKind != JsonValueKind.Array) return items;
        foreach (var entry in results.EnumerateArray())
        {
            var mediaType = GetString(entry, "mediaType")?.ToLowerInvariant() ?? fallbackType;
            if (mediaType is not ("movie" or "tv")) continue;
            if (GetBool(entry, "adult")) continue;
            if (requireAnime)
            {
                var origLang = GetString(entry, "originalLanguage");
                if (!string.IsNullOrEmpty(origLang) && !string.Equals(origLang, "ja", StringComparison.OrdinalIgnoreCase)) continue;
                var hasAnimGenre = false;
                if (entry.TryGetProperty("genreIds", out var gArr) && gArr.ValueKind == JsonValueKind.Array)
                {
                    foreach (var g in gArr.EnumerateArray())
                    {
                        if (g.TryGetInt32(out var gid) && gid == 16) { hasAnimGenre = true; break; }
                    }
                }
                if (!hasAnimGenre) continue;
            }
            var id = GetInt(entry, "id") ?? 0;
            if (id <= 0) continue;

            var title = (mediaType == "movie"
                ? GetString(entry, "title") ?? GetString(entry, "originalTitle")
                : GetString(entry, "name") ?? GetString(entry, "originalName")) ?? "";
            if (title.Length == 0) continue;

            var date = (mediaType == "movie" ? GetString(entry, "releaseDate") : GetString(entry, "firstAirDate")) ?? "";
            var year = date.Length >= 4 ? date[..4] : "";
            var poster = SafeTmdbPoster(GetString(entry, "posterPath"));
            var status = 1;
            if (entry.TryGetProperty("mediaInfo", out var mi) && mi.ValueKind == JsonValueKind.Object)
            {
                status = GetInt(mi, "status") ?? 1;
            }
            items.Add(new SeerrSearchItem(id, mediaType, title, year, poster, status));
            if (items.Count >= limit) break;
        }
        return items;
    }

    public async Task<IReadOnlyList<SeerrSearchItem>?> SearchAsync(string query, string language, CancellationToken ct)
    {
        var baseUrl = BaseUrl;
        var key = ApiKey;
        if (string.IsNullOrWhiteSpace(baseUrl) || string.IsNullOrWhiteSpace(key)) return null;

        var credHash = Convert.ToHexString(SHA256.HashData(Encoding.UTF8.GetBytes($"{baseUrl}|{key}")));
        var cacheKey = (query.ToLowerInvariant(), language, credHash);
        if (_searchCache.TryGetValue(cacheKey, out IReadOnlyList<SeerrSearchItem>? cached) && cached is not null)
        {
            return cached;
        }

        try
        {
            var url = $"{baseUrl}/api/v1/search?query={Uri.EscapeDataString(query)}&page=1&language={Uri.EscapeDataString(language)}";
            using var req = new HttpRequestMessage(HttpMethod.Get, url);
            req.Headers.Add("X-Api-Key", key);
            using var res = await _client.SendAsync(req, ct);
            if (!res.IsSuccessStatusCode) return null;

            using var doc = await JsonDocument.ParseAsync(await res.Content.ReadAsStreamAsync(ct), cancellationToken: ct);
            var items = new List<SeerrSearchItem>();
            if (doc.RootElement.TryGetProperty("results", out var results) && results.ValueKind == JsonValueKind.Array)
            {
                foreach (var entry in results.EnumerateArray())
                {
                    var mediaType = entry.TryGetProperty("mediaType", out var mt) ? mt.GetString()?.ToLowerInvariant() : null;
                    if (mediaType is not ("movie" or "tv")) continue;
                    if (entry.TryGetProperty("adult", out var adult) && adult.ValueKind == JsonValueKind.True) continue;
                    if (!entry.TryGetProperty("id", out var idProp) || !idProp.TryGetInt32(out var id) || id <= 0) continue;

                    var title = (mediaType == "movie"
                        ? GetString(entry, "title") ?? GetString(entry, "originalTitle")
                        : GetString(entry, "name") ?? GetString(entry, "originalName")) ?? "";
                    if (title.Length == 0) continue;

                    var date = (mediaType == "movie" ? GetString(entry, "releaseDate") : GetString(entry, "firstAirDate")) ?? "";
                    var year = date.Length >= 4 ? date[..4] : "";
                    var poster = SafeTmdbPoster(GetString(entry, "posterPath"));
                    var status = 1;
                    if (entry.TryGetProperty("mediaInfo", out var mi) && mi.ValueKind == JsonValueKind.Object
                        && mi.TryGetProperty("status", out var st) && st.TryGetInt32(out var parsedStatus))
                    {
                        status = parsedStatus;
                    }

                    items.Add(new SeerrSearchItem(id, mediaType, title, year, poster, status));
                    if (items.Count >= 18) break;
                }
            }

            _searchCache.Set(cacheKey, items, new MemoryCacheEntryOptions
            {
                Size = 1,
                AbsoluteExpirationRelativeToNow = TimeSpan.FromMinutes(2)
            });
            return items;
        }
        catch (Exception ex) when (ex is HttpRequestException or JsonException or TaskCanceledException)
        {
            return null;
        }
    }

    public async Task<IReadOnlyList<SeerrServerOption>> GetServersAsync(string mediaType, CancellationToken ct)
    {
        var baseUrl = BaseUrl;
        var key = ApiKey;
        if (string.IsNullOrWhiteSpace(baseUrl) || string.IsNullOrWhiteSpace(key)) return Array.Empty<SeerrServerOption>();

        var service = mediaType == "tv" ? "sonarr" : "radarr";
        var credHash = Convert.ToHexString(SHA256.HashData(Encoding.UTF8.GetBytes($"{baseUrl}|{key}")));
        var cacheKey = (service, credHash);
        if (_serviceCache.TryGetValue(cacheKey, out IReadOnlyList<SeerrServerOption>? cached) && cached is not null)
        {
            return cached;
        }

        var result = new List<SeerrServerOption>();
        try
        {
            using var listReq = new HttpRequestMessage(HttpMethod.Get, $"{baseUrl}/api/v1/service/{service}");
            listReq.Headers.Add("X-Api-Key", key);
            using var listRes = await _client.SendAsync(listReq, ct);
            if (!listRes.IsSuccessStatusCode) return Array.Empty<SeerrServerOption>();

            using var listDoc = await JsonDocument.ParseAsync(await listRes.Content.ReadAsStreamAsync(ct), cancellationToken: ct);
            if (listDoc.RootElement.ValueKind != JsonValueKind.Array) return Array.Empty<SeerrServerOption>();

            foreach (var srv in listDoc.RootElement.EnumerateArray())
            {
                if (!srv.TryGetProperty("id", out var idProp) || !idProp.TryGetInt32(out var id)) continue;
                var name = GetString(srv, "name") ?? (service == "sonarr" ? $"Sonarr {id}" : $"Radarr {id}");
                var isDefault = GetBool(srv, "isDefault");
                var is4k = GetBool(srv, "is4k");
                var defaultProfileId = GetInt(srv, "activeProfileId");
                var defaultRootFolder = GetString(srv, "activeDirectory");

                var profiles = new List<SeerrProfileOption>();
                var rootFolders = new List<SeerrRootFolderOption>();

                try
                {
                    using var detailReq = new HttpRequestMessage(HttpMethod.Get, $"{baseUrl}/api/v1/service/{service}/{id}");
                    detailReq.Headers.Add("X-Api-Key", key);
                    using var detailRes = await _client.SendAsync(detailReq, ct);
                    if (detailRes.IsSuccessStatusCode)
                    {
                        using var detailDoc = await JsonDocument.ParseAsync(await detailRes.Content.ReadAsStreamAsync(ct), cancellationToken: ct);
                        var root = detailDoc.RootElement;
                        if (root.TryGetProperty("server", out var serverObj) && serverObj.ValueKind == JsonValueKind.Object)
                        {
                            defaultProfileId ??= GetInt(serverObj, "activeProfileId");
                            defaultRootFolder ??= GetString(serverObj, "activeDirectory");
                        }
                        if (root.TryGetProperty("profiles", out var profArr) && profArr.ValueKind == JsonValueKind.Array)
                        {
                            foreach (var p in profArr.EnumerateArray())
                            {
                                var pid = GetInt(p, "id");
                                var pname = GetString(p, "name");
                                if (pid is { } pv && !string.IsNullOrWhiteSpace(pname))
                                {
                                    profiles.Add(new SeerrProfileOption(pv, pname.Trim()));
                                }
                            }
                        }
                        var hasFolders = (root.TryGetProperty("rootFolder", out var rfArr) || root.TryGetProperty("rootFolders", out rfArr))
                            && rfArr.ValueKind == JsonValueKind.Array;
                        if (hasFolders)
                        {
                            foreach (var f in rfArr.EnumerateArray())
                            {
                                var fpath = GetString(f, "path")?.Trim();
                                if (string.IsNullOrWhiteSpace(fpath) || fpath.Length > 260) continue;
                                long? free = f.TryGetProperty("freeSpace", out var fs) && fs.TryGetInt64(out var fv) && fv >= 0 ? fv : null;
                                if (!rootFolders.Any(existing => string.Equals(existing.Path, fpath, StringComparison.Ordinal)))
                                {
                                    rootFolders.Add(new SeerrRootFolderOption(fpath, free));
                                }
                            }
                        }
                    }
                }
                catch (Exception ex) when (ex is HttpRequestException or JsonException or TaskCanceledException)
                {
                    // Skip unreachable detail for one server while keeping others usable.
                }

                result.Add(new SeerrServerOption(id, name.Trim(), isDefault, is4k, defaultProfileId, defaultRootFolder?.Trim(), profiles, rootFolders));
                if (result.Count >= 12) break;
            }

            result.Sort((a, b) =>
            {
                var def = (b.IsDefault ? 1 : 0).CompareTo(a.IsDefault ? 1 : 0);
                if (def != 0) return def;
                var fourK = (a.Is4k ? 1 : 0).CompareTo(b.Is4k ? 1 : 0);
                return fourK != 0 ? fourK : string.Compare(a.Name, b.Name, StringComparison.OrdinalIgnoreCase);
            });

            _serviceCache.Set(cacheKey, (IReadOnlyList<SeerrServerOption>)result, new MemoryCacheEntryOptions
            {
                Size = 1,
                AbsoluteExpirationRelativeToNow = TimeSpan.FromMinutes(5)
            });
            return result;
        }
        catch (Exception ex) when (ex is HttpRequestException or JsonException or TaskCanceledException)
        {
            return Array.Empty<SeerrServerOption>();
        }
    }

    public async Task<IReadOnlyList<SeerrSeasonOption>> GetTvSeasonsAsync(int mediaId, string language, CancellationToken ct)
    {
        var baseUrl = BaseUrl;
        var key = ApiKey;
        if (string.IsNullOrWhiteSpace(baseUrl) || string.IsNullOrWhiteSpace(key)) return Array.Empty<SeerrSeasonOption>();

        try
        {
            var url = $"{baseUrl}/api/v1/tv/{mediaId}?language={Uri.EscapeDataString(language)}";
            using var req = new HttpRequestMessage(HttpMethod.Get, url);
            req.Headers.Add("X-Api-Key", key);
            using var res = await _client.SendAsync(req, ct);
            if (!res.IsSuccessStatusCode) return Array.Empty<SeerrSeasonOption>();

            using var doc = await JsonDocument.ParseAsync(await res.Content.ReadAsStreamAsync(ct), cancellationToken: ct);
            var root = doc.RootElement;
            var statusBySeason = new Dictionary<int, int>();
            if (root.TryGetProperty("mediaInfo", out var mi) && mi.ValueKind == JsonValueKind.Object
                && mi.TryGetProperty("seasons", out var miSeasons) && miSeasons.ValueKind == JsonValueKind.Array)
            {
                foreach (var ms in miSeasons.EnumerateArray())
                {
                    var sn = GetInt(ms, "seasonNumber");
                    var st = GetInt(ms, "status");
                    if (sn is { } snv && st is { } stv) statusBySeason[snv] = stv;
                }
            }

            var seasons = new List<SeerrSeasonOption>();
            if (root.TryGetProperty("seasons", out var arr) && arr.ValueKind == JsonValueKind.Array)
            {
                foreach (var s in arr.EnumerateArray())
                {
                    var sn = GetInt(s, "seasonNumber");
                    if (sn is null or <= 0) continue;
                    var count = GetInt(s, "episodeCount") ?? 0;
                    var name = GetString(s, "name")?.Trim();
                    if (string.IsNullOrWhiteSpace(name)) name = $"Season {sn.Value}";
                    var status = statusBySeason.TryGetValue(sn.Value, out var existing) ? existing : 1;
                    seasons.Add(new SeerrSeasonOption(sn.Value, name, count, status));
                }
            }
            return seasons;
        }
        catch (Exception ex) when (ex is HttpRequestException or JsonException or TaskCanceledException)
        {
            return Array.Empty<SeerrSeasonOption>();
        }
    }

    public async Task<HttpStatusCode> RequestAsync(
        string mediaType,
        int mediaId,
        int? seerrUserId,
        SeerrServerOption? server,
        int? profileId,
        string? rootFolder,
        int[]? seasons,
        CancellationToken ct)
    {
        var baseUrl = BaseUrl;
        var key = ApiKey;
        if (string.IsNullOrWhiteSpace(baseUrl) || string.IsNullOrWhiteSpace(key)) return HttpStatusCode.ServiceUnavailable;

        try
        {
            var payload = new Dictionary<string, object>
            {
                ["mediaType"] = mediaType,
                ["mediaId"] = mediaId
            };
            if (mediaType == "tv")
            {
                payload["seasons"] = seasons is { Length: > 0 } ? seasons : "all";
            }
            if (seerrUserId is { } uid) payload["userId"] = uid;
            if (server is not null)
            {
                payload["serverId"] = server.Id;
                payload["is4k"] = server.Is4k;
            }
            if (profileId is { } pid) payload["profileId"] = pid;
            if (!string.IsNullOrWhiteSpace(rootFolder)) payload["rootFolder"] = rootFolder;

            using var req = new HttpRequestMessage(HttpMethod.Post, $"{baseUrl}/api/v1/request")
            {
                Content = JsonContent.Create(payload)
            };
            req.Headers.Add("X-Api-Key", key);
            using var res = await _client.SendAsync(req, ct);
            if (res.IsSuccessStatusCode) _searchCache.Compact(1.0);
            return res.StatusCode;
        }
        catch (Exception ex) when (ex is HttpRequestException or TaskCanceledException)
        {
            return HttpStatusCode.BadGateway;
        }
    }

    public async Task<SeerrUserInfo?> FindUserAsync(string? jellyfinUserId, CancellationToken ct, bool bypassCache = false)
    {
        var normalizedId = NormalizeJellyfinUserId(jellyfinUserId);
        if (normalizedId is null) return null;
        var baseUrl = BaseUrl;
        var key = ApiKey;
        if (string.IsNullOrWhiteSpace(baseUrl) || string.IsNullOrWhiteSpace(key)) return null;

        var cacheKey = Convert.ToHexString(SHA256.HashData(Encoding.UTF8.GetBytes($"{baseUrl}|{key}")));
        if (bypassCache || !_userCache.TryGetValue(cacheKey, out Dictionary<string, SeerrUserInfo?>? map) || map is null)
        {
            map = new Dictionary<string, SeerrUserInfo?>(StringComparer.Ordinal);
            try
            {
                const int pageSize = 100;
                const int maxPages = 50;
                var skip = 0;

                for (var page = 0; page < maxPages; page++)
                {
                    using var req = new HttpRequestMessage(HttpMethod.Get, $"{baseUrl}/api/v1/user?take={pageSize}&skip={skip}");
                    req.Headers.Add("X-Api-Key", key);
                    using var res = await _client.SendAsync(req, ct);
                    if (!res.IsSuccessStatusCode) return null;

                    using var doc = await JsonDocument.ParseAsync(await res.Content.ReadAsStreamAsync(ct), cancellationToken: ct);
                    var root = doc.RootElement;
                    if (!root.TryGetProperty("results", out var results) || results.ValueKind != JsonValueKind.Array)
                    {
                        return null;
                    }

                    var pageCount = 0;
                    foreach (var u in results.EnumerateArray())
                    {
                        pageCount++;
                        var id = GetInt(u, "id");
                        if (id is null or <= 0) continue;
                        var jfId = NormalizeJellyfinUserId(GetString(u, "jellyfinUserId"));
                        if (jfId is null) continue;
                        long perms = u.TryGetProperty("permissions", out var pp) && pp.TryGetInt64(out var pv) ? pv : 0;

                        if (map.TryGetValue(jfId, out var existing))
                        {
                            if (existing is not null && existing.Id != id.Value)
                            {
                                map[jfId] = null;
                            }
                        }
                        else
                        {
                            map[jfId] = new SeerrUserInfo(id.Value, perms);
                        }
                    }

                    skip += pageCount;
                    var total = root.TryGetProperty("pageInfo", out var pageInfo) && pageInfo.ValueKind == JsonValueKind.Object
                        ? GetInt(pageInfo, "results")
                        : null;

                    if (pageCount < pageSize || (total is { } t && skip >= t))
                    {
                        break;
                    }
                }
            }
            catch (Exception ex) when (ex is HttpRequestException or JsonException or TaskCanceledException)
            {
                return null;
            }

            _userCache.Set(cacheKey, map, new MemoryCacheEntryOptions
            {
                Size = 1,
                AbsoluteExpirationRelativeToNow = TimeSpan.FromMinutes(1)
            });
        }

        return map.TryGetValue(normalizedId, out var found) ? found : null;
    }

    private static string? NormalizeJellyfinUserId(string? value)
    {
        var trimmed = value?.Trim();
        if (string.IsNullOrEmpty(trimmed)) return null;
        return Guid.TryParse(trimmed, out var guid) ? guid.ToString("N") : null;
    }

    private static string? GetString(JsonElement obj, string name) =>
        obj.TryGetProperty(name, out var prop) && prop.ValueKind == JsonValueKind.String ? prop.GetString() : null;

    private static int? GetInt(JsonElement obj, string name) =>
        obj.TryGetProperty(name, out var prop) && prop.TryGetInt32(out var val) ? val : null;

    private static bool GetBool(JsonElement obj, string name) =>
        obj.TryGetProperty(name, out var prop) && prop.ValueKind == JsonValueKind.True;

    private static string? SafeTmdbPoster(string? path)
    {
        if (string.IsNullOrEmpty(path) || !path.StartsWith('/')) return null;
        if (path.Length > 120 || !path[1..].All(ch => char.IsAsciiLetterOrDigit(ch) || ch is '.' or '_' or '-')) return null;
        return $"https://image.tmdb.org/t/p/w342{path}";
    }

    public void Dispose()
    {
        _searchCache.Dispose();
        _userCache.Dispose();
        _serviceCache.Dispose();
        _metaCache.Dispose();
        _client.Dispose();
    }
}
