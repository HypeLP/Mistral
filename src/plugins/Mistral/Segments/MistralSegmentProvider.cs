using System.Security.Cryptography;
using System.Text;
using Jellyfin.Data.Enums;
using Jellyfin.Database.Implementations.Enums;
using MediaBrowser.Controller.Chapters;
using MediaBrowser.Controller.Entities;
using MediaBrowser.Controller.Entities.Movies;
using MediaBrowser.Controller.Entities.TV;
using MediaBrowser.Controller.Library;
using MediaBrowser.Controller.MediaSegments;
using MediaBrowser.Model;
using MediaBrowser.Model.Entities;
using MediaBrowser.Model.MediaSegments;
using Microsoft.Extensions.DependencyInjection;
using Microsoft.Extensions.Logging;

namespace Mistral.Plugin.Segments;

/// <summary>
/// Finds intros, recaps and credits for Jellyfin's "Media Segment Scan" task: first by chapter
/// name, then by the audio an episode shares with its neighbours in the season.
/// </summary>
public sealed class MistralSegmentProvider(
    ILibraryManager library,
    IChapterManager chapters,
    SegmentStore store,
    IServiceProvider services,
    ILogger<MistralSegmentProvider> logger) : IMediaSegmentProvider
{
    // Raise this when a change to the detection should replace earlier results.
    private const string Version = "1";
    private const double MinRuntime = 240;
    private const int NeighboursPerSide = 3;

    private static readonly MediaSegmentType[] Types = [MediaSegmentType.Intro, MediaSegmentType.Recap, MediaSegmentType.Outro];
    private readonly SemaphoreSlim _gate = new(1, 1);

    public string Name => "Mistral";

    public ValueTask<bool> Supports(BaseItem item) => ValueTask.FromResult(
        Module.IsEnabled("upnext")
        && item is Episode or Movie
        && item.IsFileProtocol
        && !item.IsVirtualItem);

    public Task CleanupExtractedData(Guid itemId, CancellationToken cancellationToken)
    {
        store.Delete(itemId);
        return Task.CompletedTask;
    }

    public async Task<IReadOnlyList<MediaSegmentDto>> GetMediaSegments(MediaSegmentGenerationRequest request, CancellationToken cancellationToken)
    {
        if (library.GetItemById(request.ItemId) is not Video item
            || string.IsNullOrEmpty(item.Path)
            || Seconds(item) < MinRuntime)
        {
            return [];
        }

        await _gate.WaitAsync(cancellationToken).ConfigureAwait(false);
        try
        {
            var previous = await store.ReadResultAsync(item.Id, cancellationToken).ConfigureAwait(false);
            var named = chapters.GetChapters(item.Id);
            var neighbours = item is Episode episode ? Neighbours(episode) : [];
            var signature = Signature(item, named, neighbours);
            var result = previous;
            if (result?.Signature != signature)
            {
                var (segments, complete) = await DetectAsync(item, named, neighbours, cancellationToken).ConfigureAwait(false);
                result = new StoredResult(signature, segments);
                if (complete)
                {
                    await store.WriteResultAsync(item.Id, result, cancellationToken).ConfigureAwait(false);
                }
            }

            var taken = await TypesFromOthersAsync(item, request, previous, result).ConfigureAwait(false);
            return result.Segments
                .Where(s => !taken.Contains((MediaSegmentType)s.Type))
                .Select(s => new MediaSegmentDto
                {
                    Id = Guid.NewGuid(),
                    ItemId = item.Id,
                    Type = (MediaSegmentType)s.Type,
                    StartTicks = s.StartTicks,
                    EndTicks = s.EndTicks
                })
                .ToList();
        }
        finally
        {
            _gate.Release();
        }
    }

    private static double Seconds(BaseItem item) => TimeSpan.FromTicks(item.RunTimeTicks ?? 0).TotalSeconds;

    private static string Signature(Video item, IReadOnlyList<ChapterInfo> named, IReadOnlyList<Episode> neighbours)
    {
        var text = new StringBuilder(Version).Append('|').Append(SegmentStore.Stamp(item.Path)).Append('|').Append(item.RunTimeTicks);
        foreach (var chapter in named)
        {
            text.Append('|').Append(chapter.StartPositionTicks).Append(chapter.Name);
        }

        foreach (var other in neighbours)
        {
            text.Append('|').Append(other.Id).Append(SegmentStore.Stamp(other.Path));
        }

        return Convert.ToHexString(SHA256.HashData(Encoding.UTF8.GetBytes(text.ToString())));
    }

    /// <summary>The closest episodes of the same season, nearest first.</summary>
    private List<Episode> Neighbours(Episode episode)
    {
        if (episode.IndexNumber is not { } index
            || episode.ParentIndexNumber is not { } season
            || string.IsNullOrEmpty(episode.SeriesPresentationUniqueKey))
        {
            return [];
        }

        var others = library.GetItemList(new InternalItemsQuery
            {
                IncludeItemTypes = [BaseItemKind.Episode],
                SeriesPresentationUniqueKey = episode.SeriesPresentationUniqueKey,
                ParentIndexNumber = season,
                IsVirtualItem = false,
                Recursive = true
            })
            .OfType<Episode>()
            .Where(e => e.IndexNumber is { } i
                && i != index
                && e.IsFileProtocol
                && !string.IsNullOrEmpty(e.Path)
                && e.Path != episode.Path
                && Seconds(e) >= MinRuntime)
            .OrderBy(e => Math.Abs(e.IndexNumber!.Value - index))
            .ThenBy(e => e.IndexNumber)
            .ThenBy(e => e.Id)
            .DistinctBy(e => e.IndexNumber)
            .ToList();

        // Near the start or end of a season, fill up from the other side.
        return others.Take(NeighboursPerSide * 2).ToList();
    }

    private async Task<(StoredSegment[] Segments, bool Complete)> DetectAsync(
        Video item,
        IReadOnlyList<ChapterInfo> named,
        List<Episode> neighbours,
        CancellationToken cancellationToken)
    {
        var runtime = Seconds(item);
        var found = new Dictionary<MediaSegmentType, TimeSpanSeconds>();
        foreach (var type in Types)
        {
            if (ChapterMatcher.Find(named, type, runtime) is { } range)
            {
                found[type] = range;
            }
        }

        var complete = true;
        foreach (var type in new[] { MediaSegmentType.Intro, MediaSegmentType.Outro })
        {
            if (neighbours.Count == 0 || found.ContainsKey(type))
            {
                continue;
            }

            var own = await FingerprintAsync(item, type, cancellationToken).ConfigureAwait(false);
            if (own is null)
            {
                complete = false;
                continue;
            }

            var candidates = new List<TimeSpanSeconds>();
            var compared = 0;
            foreach (var neighbour in neighbours)
            {
                var other = await FingerprintAsync(neighbour, type, cancellationToken).ConfigureAwait(false);
                if (other is null)
                {
                    complete = false;
                    continue;
                }

                compared++;
                if (FingerprintMatcher.LongestShared(own, other, 15, type == MediaSegmentType.Intro ? 150 : 420) is { } match)
                {
                    candidates.Add(match);
                }
            }

            if (FingerprintMatcher.Agree(candidates, compared) is { } shared)
            {
                var offset = Part(item, type).Start;
                found[type] = new(shared.Start + offset, shared.End + offset);
            }
        }

        var segments = found
            .Select(pair =>
            {
                var start = pair.Value.Start < 3 ? 0 : pair.Value.Start;
                var end = pair.Value.End > runtime - 10 ? runtime : pair.Value.End;
                return new StoredSegment((int)pair.Key, TimeSpan.FromSeconds(start).Ticks, Math.Min(item.RunTimeTicks!.Value, TimeSpan.FromSeconds(end).Ticks));
            })
            .OrderBy(s => s.StartTicks)
            .ToArray();
        logger.LogInformation(
            "Mistral found {Segments} in {Path}",
            segments.Length == 0 ? "no segments" : string.Join(", ", segments.Select(s => $"{(MediaSegmentType)s.Type} {TimeSpan.FromTicks(s.StartTicks):mm\\:ss}-{TimeSpan.FromTicks(s.EndTicks):mm\\:ss}")),
            item.Path);
        return (segments, complete);
    }

    private static (double Start, double Length) Part(Video item, MediaSegmentType type)
    {
        var runtime = Seconds(item);
        if (type == MediaSegmentType.Intro)
        {
            return (0, Math.Min(600, runtime * 0.35));
        }

        var length = Math.Min(450, runtime * 0.35);
        return (runtime - length, length);
    }

    private Task<uint[]?> FingerprintAsync(Video item, MediaSegmentType type, CancellationToken cancellationToken)
    {
        var (start, length) = Part(item, type);
        return store.GetFingerprintAsync(item.Id, item.Path, type == MediaSegmentType.Intro ? "intro" : "outro", start, length, cancellationToken);
    }

    /// <summary>
    /// Types another provider, such as Intro Skipper, already covers for this item, so that
    /// clients do not get two slightly different segments for the same intro.
    /// </summary>
    private async Task<HashSet<MediaSegmentType>> TypesFromOthersAsync(
        Video item,
        MediaSegmentGenerationRequest request,
        StoredResult? previous,
        StoredResult current)
    {
        // Resolved late: the manager itself needs all providers.
        var manager = services.GetRequiredService<IMediaSegmentManager>();
        var stored = await manager.GetSegmentsAsync(item, null, library.GetLibraryOptions(item), false).ConfigureAwait(false);
        var own = (request.ExistingSegments ?? []).Select(s => ((int)s.Type, s.StartTicks, s.EndTicks))
            .Concat(current.Segments.Concat(previous?.Segments ?? []).Select(s => (s.Type, s.StartTicks, s.EndTicks)))
            .ToHashSet();
        return stored
            .Where(s => !own.Contains(((int)s.Type, s.StartTicks, s.EndTicks)))
            .Select(s => s.Type)
            .ToHashSet();
    }
}
