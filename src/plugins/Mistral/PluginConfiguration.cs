using MediaBrowser.Model.Plugins;

namespace Mistral.Plugin;

public sealed class PluginConfiguration : BasePluginConfiguration
{
    public bool EnableTheme { get; set; } = true;
    public bool EnableSplash { get; set; } = true;
    public bool EnableNavigation { get; set; } = true;
    public bool EnableSpotlight { get; set; } = true;
    public bool EnableSeasons { get; set; } = true;
    public bool EnableExtras { get; set; } = true;
    public bool EnableSearch { get; set; } = true;
    public bool EnableIntermission { get; set; } = true;
    public bool EnablePreview { get; set; } = true;
    public bool EnableSpecs { get; set; } = true;
    public bool EnableCollections { get; set; } = true;
    public bool EnableUpNext { get; set; } = true;
    public bool EnableTransitions { get; set; } = true;

    public string MdblistKey { get; set; } = "";
    public string OmdbKey { get; set; } = "";

    public bool IsModuleEnabled(string key) => key switch
    {
        "theme" => EnableTheme,
        "splash" => EnableSplash,
        "navigation" => EnableNavigation,
        "spotlight" => EnableSpotlight,
        "seasons" => EnableSeasons,
        "extras" => EnableExtras,
        "search" => EnableSearch,
        "intermission" => EnableIntermission,
        "preview" => EnablePreview,
        "specs" => EnableSpecs,
        "collections" => EnableCollections,
        "upnext" => EnableUpNext,
        "transitions" => EnableTransitions,
        _ => false
    };

    public PluginConfiguration Clone() => new()
    {
        EnableTheme = EnableTheme,
        EnableSplash = EnableSplash,
        EnableNavigation = EnableNavigation,
        EnableSpotlight = EnableSpotlight,
        EnableSeasons = EnableSeasons,
        EnableExtras = EnableExtras,
        EnableSearch = EnableSearch,
        EnableIntermission = EnableIntermission,
        EnablePreview = EnablePreview,
        EnableSpecs = EnableSpecs,
        EnableCollections = EnableCollections,
        EnableUpNext = EnableUpNext,
        EnableTransitions = EnableTransitions,
        MdblistKey = MdblistKey,
        OmdbKey = OmdbKey
    };
}
