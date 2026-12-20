using System.Reflection;
using MediaBrowser.Common.Configuration;
using MediaBrowser.Common.Plugins;
using MediaBrowser.Controller;
using MediaBrowser.Controller.Plugins;
using MediaBrowser.Model.Plugins;
using MediaBrowser.Model.Serialization;
using Microsoft.AspNetCore.Hosting;
using Microsoft.Extensions.DependencyInjection;

namespace Mistral.Plugin;

public sealed class RadarConfiguration : BasePluginConfiguration
{
    public string TmdbToken { get; set; } = "";

    public RadarConfiguration Clone() => new() { TmdbToken = TmdbToken };
}

public sealed class Plugin : BasePlugin<RadarConfiguration>, IHasWebPages
{
    public static readonly Guid PluginGuid = new("545ab4be-806c-44fc-a2ab-cd7755ca685a");

    public Plugin(IApplicationPaths applicationPaths, IXmlSerializer serializer)
        : base(applicationPaths, serializer)
    {
        Instance = this;
    }

    internal static Plugin? Instance { get; private set; }

    public override string Name => "Mistral Release Radar";

    public override string Description => "Discover major cinema, streaming and anime releases by country.";

    public override Guid Id => PluginGuid;

    public IEnumerable<PluginPageInfo> GetPages() =>
    [
        new()
        {
            Name = "Mistral Release Radar",
            EmbeddedResourcePath = "Mistral.RadarSettings.html"
        }
    ];
}

public sealed class ServiceRegistrator : IPluginServiceRegistrator
{
    public void RegisterServices(IServiceCollection serviceCollection, IServerApplicationHost applicationHost)
    {
        serviceCollection.AddTransient<IStartupFilter, WebModuleStartupFilter>();
        serviceCollection.AddSingleton<RadarFeed>();
        serviceCollection.AddSingleton<RadarSchedules>();
    }
}

internal static class Module
{
    private static readonly Assembly Assembly = typeof(Module).Assembly;

    public static readonly string[] OrderedKeys = ["radar"];

    public static string Version { get; } = Assembly.GetName().Version?.ToString() ?? "2.0.0.0";

    public static bool IsEnabled(string key) => key == "radar";

    public static Dictionary<string, byte[]> ReadAllScripts()
    {
        using var stream = Assembly.GetManifestResourceStream("Mistral.Modules.mistral-radar.js")
            ?? throw new InvalidOperationException("Embedded web module 'Mistral.Modules.mistral-radar.js' is missing.");
        using var buffer = new MemoryStream();
        stream.CopyTo(buffer);
        return new Dictionary<string, byte[]>(StringComparer.Ordinal) { ["radar"] = buffer.ToArray() };
    }
}
