using System.Net;
using System.Security.Cryptography;
using System.Text;
using MediaBrowser.Common.Configuration;
using MediaBrowser.Common.Net;
using MediaBrowser.Controller.Configuration;
using MediaBrowser.Model.Branding;
using Microsoft.AspNetCore.Builder;
using Microsoft.AspNetCore.Hosting;
using Microsoft.AspNetCore.Http;
using Microsoft.Net.Http.Headers;

namespace Mistral.Plugin;

internal sealed class WebModuleStartupFilter(IServerConfigurationManager configuration) : IStartupFilter
{
    private const string RequestKey = "Mistral.WebModules.Scripts";
    private static readonly PathString AssetPrefix = new("/web/mistral");
    private static readonly Dictionary<string, byte[]> Scripts = Module.ReadAllScripts();
    private static readonly Dictionary<string, string> ScriptHashes = Scripts.ToDictionary(
        kv => kv.Key,
        kv => Convert.ToHexString(SHA256.HashData(kv.Value))[..8].ToLowerInvariant(),
        StringComparer.Ordinal);

    public Action<IApplicationBuilder> Configure(Action<IApplicationBuilder> next) => app =>
    {
        var baseUrl = new PathString(configuration.GetNetworkConfiguration().BaseUrl?.TrimEnd('/'));
        app.Use((context, downstream) => ServeAsync(context, downstream, baseUrl, configuration));
        next(app);
    };

    private static async Task ServeAsync(HttpContext context, RequestDelegate next, PathString baseUrl, IServerConfigurationManager configuration)
    {
        var request = context.Request;
        var path = request.Path;
        if (baseUrl.HasValue && !path.StartsWithSegments(baseUrl, out path))
        {
            await next(context);
            return;
        }

        if (path.StartsWithSegments(AssetPrefix, out var remainder)
            && (HttpMethods.IsGet(request.Method) || HttpMethods.IsHead(request.Method)))
        {
            var segment = remainder.Value;
            if (segment is not null && segment.StartsWith('/') && segment.EndsWith(".js", StringComparison.Ordinal))
            {
                var key = segment[1..^3];
                if (Scripts.TryGetValue(key, out var payload))
                {
                    context.Response.ContentType = "text/javascript; charset=utf-8";
                    context.Response.Headers.CacheControl = "no-cache";
                    context.Response.Headers[HeaderNames.XContentTypeOptions] = "nosniff";
                    context.Response.ContentLength = payload.Length;
                    if (HttpMethods.IsGet(request.Method))
                    {
                        await context.Response.Body.WriteAsync(payload, context.RequestAborted);
                    }

                    return;
                }
            }
        }

        if (!HttpMethods.IsGet(request.Method) || !(path == "/web/index.html" || path == "/web/" || path == "/web"))
        {
            await next(context);
            return;
        }

        var ownUrls = new List<string>(Module.OrderedKeys.Length);
        foreach (var key in Module.OrderedKeys)
        {
            if (!Module.IsEnabled(key)) continue;
            var assetPath = new PathString($"/web/mistral/{key}.js");
            var hash = ScriptHashes.TryGetValue(key, out var h) ? $"-{h}" : "";
            ownUrls.Add(request.PathBase.Add(baseUrl).Add(assetPath).ToUriComponent() + "?v=" + Module.Version + hash
                + (key == "splash" && HasOwnSplash(configuration) ? "&own=1" : ""));
        }

        if (context.Items.TryGetValue(RequestKey, out var value) && value is List<string> shared)
        {
            shared.AddRange(ownUrls);
            await next(context);
            return;
        }

        var urls = new List<string>(ownUrls);
        context.Items[RequestKey] = urls;
        await WritePageAsync(context, next, urls);
    }

    private static async Task WritePageAsync(HttpContext context, RequestDelegate next, List<string> urls)
    {
        var request = context.Request;
        request.Headers.Remove(HeaderNames.AcceptEncoding);
        request.Headers.Remove(HeaderNames.IfNoneMatch);
        request.Headers.Remove(HeaderNames.IfModifiedSince);
        request.Headers.Remove(HeaderNames.Range);

        var response = context.Response;
        var originalBody = response.Body;
        using var capture = new MemoryStream();
        response.Body = capture;
        response.OnStarting(() =>
        {
            if (IsHtml(response))
            {
                response.ContentLength = null;
                response.Headers.Remove(HeaderNames.ETag);
                response.Headers.Remove(HeaderNames.LastModified);
                response.Headers.CacheControl = "no-store";
            }

            return Task.CompletedTask;
        });

        try
        {
            await next(context);
        }
        finally
        {
            response.Body = originalBody;
        }

        if (IsHtml(response) && urls.Count > 0)
        {
            var html = Encoding.UTF8.GetString(capture.GetBuffer(), 0, (int)capture.Length);
            var head = html.IndexOf("</head>", StringComparison.OrdinalIgnoreCase);
            if (head >= 0)
            {
                var ordered = urls
                    .Distinct(StringComparer.Ordinal)
                    .OrderBy(u => u.Contains("/web/mistral/theme.js", StringComparison.Ordinal) ? 0 : 1);
                // The splash module must run before Jellyfin's banner is painted, so it is not deferred.
                var tags = string.Concat(ordered.Select(url =>
                    $"<script{(url.Contains("/web/mistral/splash.js", StringComparison.Ordinal) ? "" : " defer")} src=\"{WebUtility.HtmlEncode(url)}\"></script>"));
                await response.WriteAsync(html.Insert(head, tags), context.RequestAborted);
                return;
            }
        }

        capture.Position = 0;
        await capture.CopyToAsync(originalBody, context.RequestAborted);
    }

    private static bool HasOwnSplash(IServerConfigurationManager configuration)
    {
        var branding = configuration.GetConfiguration<BrandingOptions>("branding");
        return (branding.SplashscreenEnabled && !string.IsNullOrEmpty(branding.SplashscreenLocation))
            || branding.CustomCss?.Contains("splashLogo", StringComparison.OrdinalIgnoreCase) == true;
    }

    private static bool IsHtml(HttpResponse response) =>
        response.StatusCode == StatusCodes.Status200OK &&
        response.ContentType?.StartsWith("text/html", StringComparison.OrdinalIgnoreCase) == true &&
        !response.Headers.ContainsKey(HeaderNames.ContentEncoding);
}
