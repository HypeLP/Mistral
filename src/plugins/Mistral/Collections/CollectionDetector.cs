namespace Mistral.Plugin.Collections;

/// <summary>A film as far as collection detection needs it.</summary>
public sealed record LibraryFilm(
    Guid Id, string? TmdbId, string? CollectionId, string? CollectionName, string Name, string? OriginalName, int? Year, DateTime? Released);

public sealed record LibraryBoxSet(Guid Id, string? TmdbId, IReadOnlyCollection<Guid> Children);

/// <param name="ItemIds">One item per film, in release order.</param>
/// <param name="CopyIds">Further copies of the same films, for example a 4K version in another library.</param>
public sealed record DetectedCollection(
    int? TmdbId, string? Name, IReadOnlyList<Guid> ItemIds, IReadOnlyList<Guid> CopyIds, Guid? BoxSetId);

/// <summary>Groups films by the collection that Jellyfin's metadata providers stored with them.</summary>
public static class CollectionDetector
{
    public static IReadOnlyList<DetectedCollection> Detect(IEnumerable<LibraryFilm> films, IReadOnlyCollection<LibraryBoxSet> boxSets)
    {
        var tagged = films
            .Select(film => (Film: film, Id: ParseId(film.CollectionId), Name: Clean(film.CollectionName)))
            .Where(entry => entry.Id is not null || entry.Name is not null)
            .ToList();

        // Some NFO files only name the collection. Those films join the group that has the same name and an id.
        var idsByName = tagged
            .Where(entry => entry.Id is not null && entry.Name is not null)
            .GroupBy(entry => entry.Name!, StringComparer.OrdinalIgnoreCase)
            .ToDictionary(group => group.Key, group => group.First().Id, StringComparer.OrdinalIgnoreCase);

        return tagged
            .Select(entry => entry with { Id = entry.Id ?? idsByName.GetValueOrDefault(entry.Name!) })
            .GroupBy(entry => entry.Id?.ToString() ?? "name:" + entry.Name!.ToUpperInvariant())
            .Select(group =>
            {
                var ordered = group
                    .OrderBy(entry => entry.Film.Released ?? (entry.Film.Year is { } year ? new DateTime(year, 1, 1) : DateTime.MaxValue))
                    .ThenBy(entry => entry.Film.Name, StringComparer.OrdinalIgnoreCase)
                    .Select(entry => entry.Film)
                    .ToList();
                var unique = ordered.DistinctBy(film => ParseId(film.TmdbId)?.ToString() ?? film.Id.ToString()).Select(film => film.Id).ToList();
                var all = ordered.Select(film => film.Id).ToHashSet();
                var tmdbId = group.First().Id;
                return new DetectedCollection(
                    tmdbId,
                    group.Select(entry => entry.Name).FirstOrDefault(name => name is not null),
                    unique,
                    all.Except(unique).ToList(),
                    FindBoxSet(tmdbId, unique, all, boxSets));
            })
            .ToList();
    }

    /// <summary>Returns the item that holds a film, matched by TMDB id or else by title and year.</summary>
    public static LibraryFilm? Find(IEnumerable<LibraryFilm> films, int tmdbId, string? title, int? year)
    {
        LibraryFilm? byTitle = null;
        foreach (var film in films)
        {
            var id = ParseId(film.TmdbId);
            if (id == tmdbId) return film;
            if (id is null && byTitle is null && title is not null && year is not null && film.Year is { } filmYear
                && Math.Abs(filmYear - year.Value) <= 1
                && (string.Equals(film.Name, title, StringComparison.OrdinalIgnoreCase)
                    || string.Equals(film.OriginalName, title, StringComparison.OrdinalIgnoreCase)))
            {
                byTitle = film;
            }
        }

        return byTitle;
    }

    public static int? ParseId(string? value) =>
        int.TryParse(value, System.Globalization.NumberStyles.None, System.Globalization.CultureInfo.InvariantCulture, out var id) && id > 0 ? id : null;

    // A Jellyfin collection replaces the detected one when it stands for the same franchise,
    // but not when the films are merely part of a larger mix such as "Favourites".
    private static Guid? FindBoxSet(int? tmdbId, List<Guid> unique, HashSet<Guid> all, IReadOnlyCollection<LibraryBoxSet> boxSets) =>
        (boxSets.FirstOrDefault(set => tmdbId is not null && ParseId(set.TmdbId) == tmdbId)
            ?? boxSets.FirstOrDefault(set =>
            {
                var shared = set.Children.Count(all.Contains);
                return unique.Count > 1 && shared >= unique.Count && shared * 2 > set.Children.Count;
            }))?.Id;

    private static string? Clean(string? value) => string.IsNullOrWhiteSpace(value) ? null : value.Trim();
}
