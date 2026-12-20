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

public sealed class RequestsConfiguration : BasePluginConfiguration
{
    public string SeerrUrl { get; set; } = "";
    public string SeerrKey { get; set; } = "";

    public RequestsConfiguration Clone() => new() { SeerrUrl = SeerrUrl, SeerrKey = SeerrKey };
}

public sealed class Plugin : BasePlugin<RequestsConfiguration>, IHasWebPages
{
    public static readonly Guid PluginGuid = new("b8ac8981-cfc8-4fea-a96f-f060a49b2237");

    public Plugin(IApplicationPaths applicationPaths, IXmlSerializer serializer)
        : base(applicationPaths, serializer)
    {
        Instance = this;
    }

    internal static Plugin? Instance { get; private set; }

    public override string Name => "Mistral Requests";

    public override string Description => "Connect Jellyseerr or Seerr to search and request missing titles directly inside Mistral Search.";

    public override Guid Id => PluginGuid;

    public IEnumerable<PluginPageInfo> GetPages() =>
    [
        new()
        {
            Name = "Mistral Requests",
            EmbeddedResourcePath = "Mistral.RequestsSettings.html"
        }
    ];
}

public sealed class ServiceRegistrator : IPluginServiceRegistrator
{
    public void RegisterServices(IServiceCollection serviceCollection, IServerApplicationHost applicationHost)
    {
        serviceCollection.AddTransient<IStartupFilter, WebModuleStartupFilter>();
        serviceCollection.AddSingleton<SeerrClient>();
    }
}

internal static class Module
{
    private static readonly Assembly Assembly = typeof(Module).Assembly;

    public static readonly string[] OrderedKeys = ["requests"];

    public static string Version { get; } = Assembly.GetName().Version?.ToString() ?? "2.0.0.0";

    public static bool IsEnabled(string key) => key == "requests";

    public static Dictionary<string, byte[]> ReadAllScripts()
    {
        using var stream = Assembly.GetManifestResourceStream("Mistral.Modules.mistral-requests.js")
            ?? throw new InvalidOperationException("Embedded web module 'Mistral.Modules.mistral-requests.js' is missing.");
        using var buffer = new MemoryStream();
        stream.CopyTo(buffer);
        return new Dictionary<string, byte[]>(StringComparer.Ordinal) { ["requests"] = buffer.ToArray() };
    }
}
