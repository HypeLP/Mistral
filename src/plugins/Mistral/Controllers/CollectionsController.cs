using System.Globalization;
using System.Security.Claims;
using System.Text.RegularExpressions;
using MediaBrowser.Controller.Library;
using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Http;
using Microsoft.AspNetCore.Mvc;
using Mistral.Plugin.Collections;

namespace Mistral.Plugin;

[ApiController]
[Authorize]
[Route("Mistral/Collections")]
public sealed partial class CollectionsController(CollectionLibrary library, IUserManager users) : ControllerBase
{
    private const int MaxIds = 20;

    [GeneratedRegex(@"^[a-z]{2}$", RegexOptions.CultureInvariant)]
    private static partial Regex LanguagePattern();

    /// <summary>Lists the film collections found in the user's libraries.</summary>
    [HttpGet]
    public IActionResult Get()
    {
        if (CurrentUserId() is not { } userId) return Forbid();
        Response.Headers.CacheControl = "no-store";
        return Ok(new
        {
            collections = library.GetCollections(userId).Select(entry => new
            {
                tmdbId = entry.TmdbId,
                name = entry.Name,
                itemIds = entry.ItemIds.Select(Format),
                copyIds = entry.CopyIds.Select(Format),
                boxSetId = entry.BoxSetId is { } id ? Format(id) : null
            })
        });
    }

    /// <summary>Lists every film of the given TMDB collections and names the library item for those the user has.</summary>
    [HttpGet("Parts")]
    public async Task<IActionResult> GetParts([FromQuery] string? ids = null, [FromQuery] string language = "en")
    {
        var requested = (ids ?? "").Split(',', StringSplitOptions.RemoveEmptyEntries).Select(CollectionDetector.ParseId).Distinct().ToList();
        if (requested.Count is 0 or > MaxIds || requested.Contains(null) || !LanguagePattern().IsMatch(language)) return BadRequest();
        if (CurrentUserId() is not { } userId) return Forbid();
        if (!library.TryAcquireRateLimit(User, out var retryAfter))
        {
            Response.Headers.RetryAfter = retryAfter.ToString(CultureInfo.InvariantCulture);
            return StatusCode(StatusCodes.Status429TooManyRequests, new { code = "rate_limited" });
        }

        Response.Headers.CacheControl = "no-store";
        var infos = await Task.WhenAll(requested.Select(id => library.GetInfoAsync(id!.Value, language, HttpContext.RequestAborted)));
        var visible = library.GetFilms(userId);
        var everything = library.GetFilms(null);
        var today = DateTime.UtcNow.Date;

        return Ok(new
        {
            collections = infos.OfType<CollectionInfo>().Select(info => new
            {
                tmdbId = info.Id,
                name = info.Name,
                overview = info.Overview,
                parts = info.Parts
                    .Select(part => (Part: part, Item: CollectionDetector.Find(visible, part.Id, part.Title, part.Released?.Year)))
                    // A film the server has but this user may not see is left out instead of being called missing.
                    .Where(entry => entry.Item is not null
                        || CollectionDetector.Find(everything, entry.Part.Id, entry.Part.Title, entry.Part.Released?.Year) is null)
                    .Select(entry => new
                    {
                        id = entry.Part.Id,
                        title = entry.Part.Title,
                        date = entry.Part.Released?.ToString("yyyy-MM-dd", CultureInfo.InvariantCulture),
                        released = entry.Part.Released is { } date && date.Date <= today,
                        poster = entry.Part.Poster,
                        itemId = entry.Item is { } item ? Format(item.Id) : null
                    })
            })
        });
    }

    private static string Format(Guid id) => id.ToString("N", CultureInfo.InvariantCulture);

    private Guid? CurrentUserId() =>
        Guid.TryParse(User.FindFirstValue("Jellyfin-UserId"), out var id) && users.GetUserById(id) is not null ? id : null;
}
