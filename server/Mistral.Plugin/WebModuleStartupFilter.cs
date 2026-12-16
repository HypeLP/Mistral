using System.Net;
using System.Text;
using MediaBrowser.Common.Net;
using MediaBrowser.Controller.Configuration;
using Microsoft.AspNetCore.Builder;
using Microsoft.AspNetCore.Hosting;
using Microsoft.AspNetCore.Http;
using Microsoft.Net.Http.Headers;

namespace Mistral.Plugin;

internal sealed class WebModuleStartupFilter(IServerConfigurationManager configuration) : IStartupFilter
{
    // The independently installed assemblies coordinate once for each index response.
    private const string RequestKey = "Mistral.WebModules.Scripts";
    private static readonly PathString AssetPath = new($"/web/mistral/{Module.Key}.js");
    private static readonly byte[] Script = Module.ReadScript();

    public Action<IApplicationBuilder> Configure(Action<IApplicationBuilder> next) => app =>
    {
        var baseUrl = new PathString(configuration.GetNetworkConfiguration().BaseUrl?.TrimEnd('/'));

        app.Use((context, downstream) => ServeAsync(context, downstream, baseUrl));
        next(app);
    };

    private static async Task ServeAsync(HttpContext context, RequestDelegate next, PathString baseUrl)
    {
        var request = context.Request;
        var path = request.Path;
        if (baseUrl.HasValue && !path.StartsWithSegments(baseUrl, out path))
        {
            await next(context);
            return;
        }

        if (path.Equals(AssetPath) && (HttpMethods.IsGet(request.Method) || HttpMethods.IsHead(request.Method)))
        {
            context.Response.ContentType = "text/javascript; charset=utf-8";
            context.Response.Headers.CacheControl = "no-cache";
            context.Response.Headers[HeaderNames.XContentTypeOptions] = "nosniff";
            context.Response.ContentLength = Script.Length;
            if (HttpMethods.IsGet(request.Method))
            {
                await context.Response.Body.WriteAsync(Script, context.RequestAborted);
            }

            return;
        }

        if (!HttpMethods.IsGet(request.Method) || !(path == "/web/index.html" || path == "/web/" || path == "/web"))
        {
            await next(context);
            return;
        }

        var scriptUrl = request.PathBase.Add(baseUrl).Add(AssetPath).ToUriComponent() + "?v=" + Module.Version;
        if (context.Items.TryGetValue(RequestKey, out var value) && value is SortedSet<string> scripts)
        {
            scripts.Add(scriptUrl);
            await next(context);
            return;
        }

        var urls = new SortedSet<string>(StringComparer.Ordinal) { scriptUrl };
        context.Items[RequestKey] = urls;
        await WritePageAsync(context, next, urls);
    }

    private static async Task WritePageAsync(HttpContext context, RequestDelegate next, SortedSet<string> urls)
    {
        // The upstream HTML must be uncompressed and complete before adding script tags.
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

        if (IsHtml(response))
        {
            var html = Encoding.UTF8.GetString(capture.GetBuffer(), 0, (int)capture.Length);
            var head = html.IndexOf("</head>", StringComparison.OrdinalIgnoreCase);
            if (head >= 0)
            {
                var tags = string.Concat(urls.Select(url => $"<script defer src=\"{WebUtility.HtmlEncode(url)}\"></script>"));
                await response.WriteAsync(html.Insert(head, tags), context.RequestAborted);
                return;
            }
        }

        capture.Position = 0;
        await capture.CopyToAsync(originalBody, context.RequestAborted);
    }

    private static bool IsHtml(HttpResponse response) =>
        response.StatusCode == StatusCodes.Status200OK &&
        response.ContentType?.StartsWith("text/html", StringComparison.OrdinalIgnoreCase) == true &&
        !response.Headers.ContainsKey(HeaderNames.ContentEncoding);
}
