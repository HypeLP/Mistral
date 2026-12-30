using System.Collections.Concurrent;
using System.Security.Claims;
using Jellyfin.Data.Enums;
using MediaBrowser.Controller.Dto;
using MediaBrowser.Controller.Entities;
using MediaBrowser.Controller.Entities.Movies;
using MediaBrowser.Controller.Library;
using MediaBrowser.Model.Entities;
using MediaBrowser.Model.Querying;
using Microsoft.Extensions.Caching.Memory;
using Microsoft.Extensions.Logging;

namespace Mistral.Plugin.Collections;

public sealed record CollectionPart(int Id, string Title, DateTime? Released, string? Poster);

public sealed record CollectionInfo(int Id, string? Name, string? Overview, IReadOnlyList<CollectionPart> Parts);

/// <summary>Reads the films of a user, and the full list of films in a collection from TMDB.</summary>
public sealed class CollectionLibrary(
    ILibraryManager library, IUserManager users, IServiceProvider services, ILogger<CollectionLibrary> logger) : IDisposable
{
    private static readonly TimeSpan LibraryLifetime = TimeSpan.FromSeconds(60);
    private static readonly TimeSpan LookupTimeout = TimeSpan.FromSeconds(10);

    private readonly MemoryCache _cache = new(new MemoryCacheOptions { SizeLimit = 4096 });
    private readonly ConcurrentDictionary<string, Lazy<Task<CollectionInfo?>>> _pending = new();
    private readonly SemaphoreSlim _concurrency = new(4, 4);
    private readonly UserRateLimiter _rateLimiter = new(60, TimeSpan.FromMinutes(1));

    internal bool TryAcquireRateLimit(ClaimsPrincipal user, out int retryAfterSeconds) =>
        _rateLimiter.TryAcquire(user, out retryAfterSeconds);

    /// <summary>Returns the films the user may see, or every film when no user is given.</summary>
    internal IReadOnlyList<LibraryFilm> GetFilms(Guid? userId) => Cached(("films", userId), () =>
        library.GetItemList(Query(userId, BaseItemKind.Movie))
            .OfType<Movie>()
            .Select(movie => new LibraryFilm(
                movie.Id,
                movie.GetProviderId(MetadataProvider.Tmdb),
                movie.GetProviderId(MetadataProvider.TmdbCollection),
                movie.CollectionName,
                movie.Name ?? "",
                movie.OriginalTitle,
                movie.ProductionYear,
                movie.PremiereDate))
            .ToList());

    internal IReadOnlyList<DetectedCollection> GetCollections(Guid userId) => Cached(("collections", userId), () =>
    {
        var user = users.GetUserById(userId);
        var boxSets = library.GetItemList(Query(userId, BaseItemKind.BoxSet))
            .OfType<BoxSet>()
            .Select(set => new LibraryBoxSet(
                set.Id,
                set.GetProviderId(MetadataProvider.Tmdb),
                set.GetLinkedChildren(user).Select(child => child.Id).ToHashSet()))
            .ToList();
        return CollectionDetector.Detect(GetFilms(userId), boxSets);
    });

    internal async Task<CollectionInfo?> GetInfoAsync(int id, string language, CancellationToken cancellationToken)
    {
        var key = FormattableString.Invariant($"{id}-{language}");
        if (_cache.TryGetValue(key, out CollectionInfo? cached))
        {
            return cached;
        }

        var lookup = _pending.GetOrAdd(key, _ => new Lazy<Task<CollectionInfo?>>(() => LookUpAsync(key, id, language)));
        return await lookup.Value.WaitAsync(cancellationToken).ConfigureAwait(false);
    }

    private InternalItemsQuery Query(Guid? userId, BaseItemKind kind) =>
        new(userId is { } id ? users.GetUserById(id) : null)
        {
            IncludeItemTypes = [kind],
            Recursive = true,
            DtoOptions = new DtoOptions(false) { EnableImages = false, Fields = [ItemFields.ProviderIds] }
        };

    private T Cached<T>(object key, Func<T> read)
    {
        if (_cache.TryGetValue(key, out T? cached) && cached is not null)
        {
            return cached;
        }

        var value = read();
        _cache.Set(key, value, new MemoryCacheEntryOptions { Size = 1, AbsoluteExpirationRelativeToNow = LibraryLifetime });
        return value;
    }

    private async Task<CollectionInfo?> LookUpAsync(string key, int id, string language)
    {
        try
        {
            CollectionInfo? info = null;
            await _concurrency.WaitAsync().ConfigureAwait(false);
            try
            {
                using var timeout = new CancellationTokenSource(LookupTimeout);
                info = await FetchAsync(id, language, timeout.Token).WaitAsync(timeout.Token).ConfigureAwait(false);
            }
            catch (Exception ex)
            {
                logger.LogWarning("Could not read TMDB collection {Id}: {Message}", id, ex.Message);
            }
            finally
            {
                _concurrency.Release();
            }

            _cache.Set(key, info, new MemoryCacheEntryOptions
            {
                Size = 1,
                AbsoluteExpirationRelativeToNow = info is null ? TimeSpan.FromMinutes(5) : TimeSpan.FromHours(24)
            });
            return info;
        }
        finally
        {
            _pending.TryRemove(key, out _);
        }
    }

    // Jellyfin's own TMDB client is used, so no extra key is needed. It is not part of the plugin API,
    // so it is bound at run time and a changed signature only means that missing parts are not shown.
    private async Task<CollectionInfo?> FetchAsync(int id, string language, CancellationToken cancellationToken)
    {
        var type = Type.GetType("MediaBrowser.Providers.Plugins.Tmdb.TmdbClientManager, MediaBrowser.Providers");
        dynamic? client = type is null ? null : services.GetService(type);
        if (client is null)
        {
            return null;
        }

        dynamic? collection = await client.GetCollectionAsync(id, language, (string?)null, (string?)null, cancellationToken);
        if (collection?.Parts is null)
        {
            return null;
        }

        var parts = new List<CollectionPart>();
        foreach (var part in collection!.Parts)
        {
            string? title = part.Title ?? part.OriginalTitle;
            if (part.Adult || string.IsNullOrWhiteSpace(title)) continue;
            string? poster = part.PosterPath;
            parts.Add(new CollectionPart(
                (int)part.Id,
                title,
                (DateTime?)part.ReleaseDate,
                poster?.StartsWith('/') == true ? "https://image.tmdb.org/t/p/w342" + poster : null));
        }

        return new CollectionInfo(id, (string?)collection.Name, (string?)collection.Overview, parts);
    }

    public void Dispose()
    {
        _cache.Dispose();
        _concurrency.Dispose();
        _rateLimiter.Dispose();
    }
}
