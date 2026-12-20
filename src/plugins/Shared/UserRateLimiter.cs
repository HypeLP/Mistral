using System.Security.Claims;
using System.Threading.RateLimiting;
using Microsoft.Extensions.Caching.Memory;

namespace Mistral.Plugin;

internal sealed class UpstreamBusyException() : Exception("Upstream request capacity reached.");

internal sealed class UserRateLimiter(int permitLimit, TimeSpan window, int segmentsPerWindow = 4) : IDisposable
{
    private readonly MemoryCache _limiters = new(new MemoryCacheOptions { SizeLimit = 1024 });
    private readonly int _defaultRetryAfter = Math.Max(1, (int)Math.Ceiling(window.TotalSeconds / Math.Max(1, segmentsPerWindow)));

    public bool TryAcquire(ClaimsPrincipal user, out int retryAfterSeconds)
    {
        var key = user.FindFirstValue("Jellyfin-UserId")
            ?? user.FindFirstValue(ClaimTypes.NameIdentifier)
            ?? user.Identity?.Name
            ?? "anonymous";

        var limiter = _limiters.GetOrCreate(key, entry =>
        {
            entry.Size = 1;
            entry.SlidingExpiration = TimeSpan.FromMinutes(10);
            entry.RegisterPostEvictionCallback((_, value, _, _) => (value as IDisposable)?.Dispose());
            return new SlidingWindowRateLimiter(new SlidingWindowRateLimiterOptions
            {
                PermitLimit = permitLimit,
                Window = window,
                SegmentsPerWindow = segmentsPerWindow,
                QueueLimit = 0,
                AutoReplenishment = true
            });
        })!;

        using var lease = limiter.AttemptAcquire(1);
        if (lease.IsAcquired)
        {
            retryAfterSeconds = 0;
            return true;
        }

        retryAfterSeconds = lease.TryGetMetadata(MetadataName.RetryAfter, out var retryAfter)
            ? Math.Max(1, (int)Math.Ceiling(retryAfter.TotalSeconds))
            : _defaultRetryAfter;
        return false;
    }

    public void Dispose() => _limiters.Dispose();
}
