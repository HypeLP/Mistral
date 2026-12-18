using System.Reflection;
using System.Text.Json;
using MediaBrowser.Common.Plugins;
using MediaBrowser.Controller;
using MediaBrowser.Controller.Plugins;
using Microsoft.AspNetCore.Hosting;
using Microsoft.Extensions.DependencyInjection;
#if MISTRAL_RADAR || MISTRAL_SPECS || MISTRAL_REQUESTS
using MediaBrowser.Common.Configuration;
using MediaBrowser.Model.Plugins;
using MediaBrowser.Model.Serialization;
#endif

namespace Mistral.Plugin;

#if MISTRAL_RADAR
public sealed class RadarConfiguration : BasePluginConfiguration
{
    public string TmdbToken { get; set; } = "";
}

public sealed class Plugin : BasePlugin<RadarConfiguration>, IHasWebPages
{
    public Plugin(IApplicationPaths applicationPaths, IXmlSerializer serializer)
        : base(applicationPaths, serializer)
    {
        Instance = this;
    }

    internal static Plugin? Instance { get; private set; }

    public override string Name => Module.Name;

    public override string Description => Module.Description;

    public override Guid Id => Module.Id;

    public IEnumerable<PluginPageInfo> GetPages() =>
    [
        new() { Name = "Mistral Release Radar", EmbeddedResourcePath = "Mistral.RadarSettings.html" }
    ];
}
#elif MISTRAL_SPECS
public sealed class SpecsConfiguration : BasePluginConfiguration
{
    public string OmdbKey { get; set; } = "";

    public string MdblistKey { get; set; } = "";
}

public sealed class Plugin : BasePlugin<SpecsConfiguration>, IHasWebPages
{
    public Plugin(IApplicationPaths applicationPaths, IXmlSerializer serializer)
        : base(applicationPaths, serializer)
    {
        Instance = this;
    }

    internal static Plugin? Instance { get; private set; }

    public override string Name => Module.Name;

    public override string Description => Module.Description;

    public override Guid Id => Module.Id;

    public IEnumerable<PluginPageInfo> GetPages() =>
    [
        new() { Name = "Mistral Specs & Ratings", EmbeddedResourcePath = "Mistral.SpecsSettings.html" }
    ];
}
#elif MISTRAL_REQUESTS
public sealed class RequestsConfiguration : BasePluginConfiguration
{
    public string SeerrUrl { get; set; } = "";

    public string SeerrKey { get; set; } = "";
}

public sealed class Plugin : BasePlugin<RequestsConfiguration>, IHasWebPages
{
    public Plugin(IApplicationPaths applicationPaths, IXmlSerializer serializer)
        : base(applicationPaths, serializer)
    {
        Instance = this;
    }

    internal static Plugin? Instance { get; private set; }

    public override string Name => Module.Name;

    public override string Description => Module.Description;

    public override Guid Id => Module.Id;

    public IEnumerable<PluginPageInfo> GetPages() =>
    [
        new() { Name = "Mistral Requests", EmbeddedResourcePath = "Mistral.RequestsSettings.html" }
    ];
}
#else
public sealed class Plugin : BasePlugin
{
    public Plugin()
    {
        var assembly = typeof(Plugin).Assembly;
        var path = assembly.Location;
        SetAttributes(path, Path.GetDirectoryName(path)!, assembly.GetName().Version!);
    }

    public override string Name => Module.Name;

    public override string Description => Module.Description;

    public override Guid Id => Module.Id;
}
#endif

public sealed class ServiceRegistrator : IPluginServiceRegistrator
{
    public void RegisterServices(IServiceCollection serviceCollection, IServerApplicationHost applicationHost)
    {
        serviceCollection.AddTransient<IStartupFilter, WebModuleStartupFilter>();
#if MISTRAL_RADAR
        serviceCollection.AddSingleton<RadarFeed>();
        serviceCollection.AddSingleton<RadarSchedules>();
#elif MISTRAL_SPECS
        serviceCollection.AddSingleton<SpecsRatingsFeed>();
#elif MISTRAL_SEASONS
        serviceCollection.AddSingleton<FillerFeed>();
#elif MISTRAL_REQUESTS
        serviceCollection.AddSingleton<SeerrClient>();
#endif
    }
}

internal static class Module
{
    private static readonly Assembly Assembly = typeof(Module).Assembly;
    public static string Key { get; } = Assembly.GetCustomAttributes<AssemblyMetadataAttribute>()
        .Single(attribute => attribute.Key == "MistralModule").Value!;

    private static readonly ModuleInfo Info = ReadInfo();

    public static string Name => Info.Name;

    public static string Description => Info.Description;

    public static Guid Id => Info.Id;

    public static string Version { get; } = Assembly.GetName().Version!.ToString();

    public static byte[] ReadScript()
    {
        using var resource = OpenResource("Mistral.Module.js");
        using var bytes = new MemoryStream();
        resource.CopyTo(bytes);
        return bytes.ToArray();
    }

    private static ModuleInfo ReadInfo()
    {
        using var stream = OpenResource("Mistral.Catalog.json");
        using var catalog = JsonDocument.Parse(stream);
        var entry = catalog.RootElement.GetProperty("plugins").EnumerateArray()
            .Single(plugin => plugin.GetProperty("module").GetString() == Key);
        return new ModuleInfo(
            entry.GetProperty("name").GetString()!,
            entry.GetProperty("description").GetString()!,
            entry.GetProperty("guid").GetGuid());
    }

    private static Stream OpenResource(string name) => Assembly.GetManifestResourceStream(name)
        ?? throw new InvalidOperationException($"The embedded resource {name} is missing.");

    private sealed record ModuleInfo(string Name, string Description, Guid Id);
}
