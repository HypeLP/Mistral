using System.Reflection;
using MediaBrowser.Common.Configuration;
using MediaBrowser.Common.Plugins;
using MediaBrowser.Controller;
using MediaBrowser.Controller.MediaSegments;
using MediaBrowser.Controller.Plugins;
using MediaBrowser.Model.Plugins;
using MediaBrowser.Model.Serialization;
using Microsoft.AspNetCore.Hosting;
using Microsoft.Extensions.DependencyInjection;
using Mistral.Plugin.Collections;
using Mistral.Plugin.Segments;

namespace Mistral.Plugin;

public sealed class Plugin : BasePlugin<PluginConfiguration>, IHasWebPages
{
    public static readonly Guid PluginGuid = new("d9b771cf-5c78-41f0-94e3-8cb83b48305a");

    public Plugin(IApplicationPaths applicationPaths, IXmlSerializer serializer)
        : base(applicationPaths, serializer)
    {
        Instance = this;
    }

    internal static Plugin? Instance { get; private set; }

    public override string Name => "Mistral";

    public override string Description => "Dark cinema experience and UI feature suite for Jellyfin Web.";

    public override Guid Id => PluginGuid;

    public IEnumerable<PluginPageInfo> GetPages() =>
    [
        new()
        {
            Name = "Mistral",
            EmbeddedResourcePath = "Mistral.Settings.configPage.html"
        }
    ];
}

public sealed class ServiceRegistrator : IPluginServiceRegistrator
{
    public void RegisterServices(IServiceCollection serviceCollection, IServerApplicationHost applicationHost)
    {
        serviceCollection.AddTransient<IStartupFilter, WebModuleStartupFilter>();
        serviceCollection.AddSingleton<SpecsRatingsFeed>();
        serviceCollection.AddSingleton<FillerFeed>();
        serviceCollection.AddSingleton<CollectionLibrary>();
        serviceCollection.AddSingleton<SegmentStore>();
        serviceCollection.AddSingleton<IMediaSegmentProvider, MistralSegmentProvider>();
    }
}

internal static class Module
{
    private static readonly Assembly Assembly = typeof(Module).Assembly;

    public static readonly string[] OrderedKeys =
    [
        "theme",
        "splash",
        "navigation",
        "spotlight",
        "seasons",
        "extras",
        "search",
        "intermission",
        "preview",
        "specs",
        "collections",
        "upnext",
        "transitions"
    ];

    public static string Version { get; } = Assembly.GetName().Version?.ToString() ?? "2.0.0.0";

    public static bool IsEnabled(string key) => Plugin.Instance?.Configuration.IsModuleEnabled(key) ?? true;

    public static Dictionary<string, byte[]> ReadAllScripts()
    {
        var scripts = new Dictionary<string, byte[]>(StringComparer.Ordinal);
        foreach (var key in OrderedKeys)
        {
            var resourceName = $"Mistral.Modules.mistral-{key}.js";
            using var stream = Assembly.GetManifestResourceStream(resourceName)
                ?? throw new InvalidOperationException($"Embedded web module '{resourceName}' is missing.");
            using var buffer = new MemoryStream();
            stream.CopyTo(buffer);
            scripts[key] = buffer.ToArray();
        }

        return scripts;
    }
}
