using System.Numerics;

namespace Mistral.Plugin.Segments;

internal readonly record struct TimeSpanSeconds(double Start, double End)
{
    public double Duration => End - Start;
}

/// <summary>
/// Finds audio that two episodes share by comparing their raw Chromaprint fingerprints.
/// </summary>
internal static class FingerprintMatcher
{
    /// <summary>Seconds between two raw Chromaprint points (4096 samples, two-thirds overlap, 11025 Hz).</summary>
    public const double SecondsPerPoint = 4096d / 3 / 11025;

    // One point describes about this much audio after its own start.
    private const double PointWindow = 1.5;
    private const int MaxBitErrors = 6;
    private const double MaxGapSeconds = 3.25;
    private const double MinMatchRatio = 0.5;
    private const double MinVariety = 0.2;
    private const double ClusterTolerance = 5;

    /// <summary>Returns the longest shared stretch in the time of <paramref name="own"/>, relative to its first point.</summary>
    public static TimeSpanSeconds? LongestShared(uint[] own, uint[] other, double minSeconds, double maxSeconds)
    {
        var minPoints = (int)(minSeconds / SecondsPerPoint);
        var maxGap = (int)(MaxGapSeconds / SecondsPerPoint);
        TimeSpanSeconds? best = null;

        for (var shift = minPoints - own.Length; shift <= other.Length - minPoints; shift++)
        {
            var from = Math.Max(0, -shift);
            var to = Math.Min(own.Length, other.Length - shift);
            int first = -1, last = -1, matches = 0;

            for (var i = from; i < to; i++)
            {
                if (BitOperations.PopCount(own[i] ^ other[i + shift]) > MaxBitErrors)
                {
                    continue;
                }

                if (first >= 0 && i - last > maxGap)
                {
                    Close(first, last, matches);
                    first = -1;
                }

                if (first < 0)
                {
                    first = i;
                    matches = 0;
                }

                last = i;
                matches++;
            }

            if (first >= 0)
            {
                Close(first, last, matches);
            }
        }

        return best;

        void Close(int first, int last, int matches)
        {
            var points = last - first + 1;
            if (points < minPoints || matches < points * MinMatchRatio)
            {
                return;
            }

            var range = new TimeSpanSeconds(first * SecondsPerPoint, (last * SecondsPerPoint) + PointWindow);
            if (range.Duration > maxSeconds || range.Duration <= (best?.Duration ?? 0))
            {
                return;
            }

            // Silence and steady noise match everywhere but hardly change.
            var variety = new HashSet<uint>(own.AsSpan(first, points).ToArray()).Count;
            if (variety >= points * MinVariety)
            {
                best = range;
            }
        }
    }

    /// <summary>
    /// Picks the stretch most neighbours agree on. With several neighbours, one lone match is
    /// more likely a recap or a reused scene than the season's intro.
    /// </summary>
    public static TimeSpanSeconds? Agree(IReadOnlyList<TimeSpanSeconds> candidates, int compared)
    {
        var needed = compared >= 2 ? 2 : 1;
        List<TimeSpanSeconds>? winner = null;
        foreach (var candidate in candidates)
        {
            var cluster = candidates.Where(c =>
                Math.Abs(c.Start - candidate.Start) <= ClusterTolerance
                && Math.Abs(c.End - candidate.End) <= ClusterTolerance).ToList();
            if (cluster.Count >= needed
                && (winner is null
                    || cluster.Count > winner.Count
                    || (cluster.Count == winner.Count && cluster[0].Duration > winner[0].Duration)))
            {
                winner = cluster;
            }
        }

        return winner is null ? null : new(Median(winner.Select(c => c.Start)), Median(winner.Select(c => c.End)));
    }

    private static double Median(IEnumerable<double> values)
    {
        var sorted = values.Order().ToArray();
        return sorted[sorted.Length / 2];
    }
}
