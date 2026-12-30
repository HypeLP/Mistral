using System.Text.RegularExpressions;
using Jellyfin.Database.Implementations.Enums;
using MediaBrowser.Model.Entities;

namespace Mistral.Plugin.Segments;

/// <summary>Recognises intro, recap and credits chapters by name.</summary>
internal static partial class ChapterMatcher
{
    public static TimeSpanSeconds? Find(IReadOnlyList<ChapterInfo> chapters, MediaSegmentType type, double runtime)
    {
        var (pattern, min, max) = type switch
        {
            MediaSegmentType.Intro => (IntroName(), 10d, 180d),
            MediaSegmentType.Recap => (RecapName(), 10d, 240d),
            _ => (OutroName(), 10d, 1200d)
        };

        TimeSpanSeconds? found = null;
        for (var i = 0; i < chapters.Count; i++)
        {
            if (chapters[i].Name is not { } name || !pattern.IsMatch(name.Trim()))
            {
                continue;
            }

            var start = TimeSpan.FromTicks(chapters[i].StartPositionTicks).TotalSeconds;
            var end = i + 1 < chapters.Count ? TimeSpan.FromTicks(chapters[i + 1].StartPositionTicks).TotalSeconds : runtime;
            var range = new TimeSpanSeconds(start, end);
            if (range.Duration < min || range.Duration > max)
            {
                continue;
            }

            if (type != MediaSegmentType.Outro)
            {
                return range;
            }

            if (start > runtime / 2)
            {
                found ??= range;
            }
        }

        return found;
    }

    [GeneratedRegex(@"^(intro(duction)?|op(ening)?\s*\d*|(opening|main|title)\s+(credits|theme|titles?|sequence|song)|vorspann)$", RegexOptions.IgnoreCase | RegexOptions.CultureInvariant)]
    private static partial Regex IntroName();

    [GeneratedRegex(@"^(recap|previously(\s+on\b.*)?|was bisher geschah|zusammenfassung|rückblick)$", RegexOptions.IgnoreCase | RegexOptions.CultureInvariant)]
    private static partial Regex RecapName();

    [GeneratedRegex(@"^(outro|ed\s*\d*|ending(\s+(credits|theme|song))?|(end|closing)\s+(credits|titles?|theme)|(the\s+)?credits|abspann)$", RegexOptions.IgnoreCase | RegexOptions.CultureInvariant)]
    private static partial Regex OutroName();
}
