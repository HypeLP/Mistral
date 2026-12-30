using System.Diagnostics;
using System.Globalization;
using System.Runtime.InteropServices;
using System.Text.Json;
using MediaBrowser.Common.Configuration;
using MediaBrowser.Controller.MediaEncoding;
using Microsoft.Extensions.Logging;

namespace Mistral.Plugin.Segments;

internal sealed record StoredSegment(int Type, long StartTicks, long EndTicks);

internal sealed record StoredResult(string Signature, StoredSegment[] Segments);

/// <summary>Creates audio fingerprints with Jellyfin's ffmpeg and keeps them, and the results, on disk.</summary>
public sealed class SegmentStore(IApplicationPaths paths, IMediaEncoder encoder, ILogger<SegmentStore> logger)
{
    private static readonly TimeSpan FfmpegTimeout = TimeSpan.FromMinutes(5);

    private readonly string _root = Path.Combine(paths.DataPath, "mistral", "segments");

    internal static string Stamp(string path)
    {
        var file = new FileInfo(path);
        return file.Exists ? FormattableString.Invariant($"{file.Length:x}-{file.LastWriteTimeUtc.Ticks:x}") : "missing";
    }

    internal async Task<StoredResult?> ReadResultAsync(Guid itemId, CancellationToken cancellationToken)
    {
        var path = Path.Combine(Folder(itemId), "result.json");
        try
        {
            return File.Exists(path)
                ? JsonSerializer.Deserialize<StoredResult>(await File.ReadAllTextAsync(path, cancellationToken).ConfigureAwait(false))
                : null;
        }
        catch (Exception ex) when (ex is IOException or JsonException or UnauthorizedAccessException)
        {
            return null;
        }
    }

    internal Task WriteResultAsync(Guid itemId, StoredResult result, CancellationToken cancellationToken) =>
        WriteAsync(Path.Combine(Folder(itemId), "result.json"), JsonSerializer.SerializeToUtf8Bytes(result), cancellationToken);

    internal void Delete(Guid itemId)
    {
        var folder = Folder(itemId);
        if (Directory.Exists(folder))
        {
            Directory.Delete(folder, true);
        }
    }

    /// <summary>Returns the fingerprint of a part of the file, or null when ffmpeg could not create one.</summary>
    internal async Task<uint[]?> GetFingerprintAsync(Guid itemId, string file, string part, double start, double length, CancellationToken cancellationToken)
    {
        var key = FormattableString.Invariant($"{part}-{Stamp(file)}-{start:F0}-{length:F0}.fp");
        var path = Path.Combine(Folder(itemId), key);
        if (File.Exists(path))
        {
            return ToPoints(await File.ReadAllBytesAsync(path, cancellationToken).ConfigureAwait(false));
        }

        var data = await RunFfmpegAsync(file, start, length, cancellationToken).ConfigureAwait(false);
        if (data is null)
        {
            return null;
        }

        if (Directory.Exists(Folder(itemId)))
        {
            foreach (var old in Directory.EnumerateFiles(Folder(itemId), part + "-*.fp"))
            {
                File.Delete(old);
            }
        }

        await WriteAsync(path, data, cancellationToken).ConfigureAwait(false);
        return ToPoints(data);
    }

    private static uint[] ToPoints(byte[] data) => MemoryMarshal.Cast<byte, uint>(data.AsSpan(0, data.Length & ~3)).ToArray();

    private static async Task WriteAsync(string path, byte[] data, CancellationToken cancellationToken)
    {
        Directory.CreateDirectory(Path.GetDirectoryName(path)!);
        var temporary = path + ".tmp";
        await File.WriteAllBytesAsync(temporary, data, cancellationToken).ConfigureAwait(false);
        File.Move(temporary, path, true);
    }

    private string Folder(Guid itemId) => Path.Combine(_root, itemId.ToString("N"));

    private async Task<byte[]?> RunFfmpegAsync(string file, double start, double length, CancellationToken cancellationToken)
    {
        var info = new ProcessStartInfo(encoder.EncoderPath)
        {
            RedirectStandardOutput = true,
            RedirectStandardError = true,
            UseShellExecute = false,
            CreateNoWindow = true
        };
        foreach (var argument in new[]
        {
            "-hide_banner", "-loglevel", "error", "-nostdin", "-threads", "1",
            "-ss", start.ToString("F3", CultureInfo.InvariantCulture),
            "-t", length.ToString("F3", CultureInfo.InvariantCulture),
            "-i", file,
            "-map", "0:a:0", "-vn", "-sn", "-dn", "-ac", "2",
            "-f", "chromaprint", "-fp_format", "raw", "-"
        })
        {
            info.ArgumentList.Add(argument);
        }

        using var limit = CancellationTokenSource.CreateLinkedTokenSource(cancellationToken);
        limit.CancelAfter(FfmpegTimeout);
        using var process = new Process { StartInfo = info };
        try
        {
            process.Start();
            LowerPriority(process);
            using var output = new MemoryStream();
            var errors = process.StandardError.ReadToEndAsync(limit.Token);
            await process.StandardOutput.BaseStream.CopyToAsync(output, limit.Token).ConfigureAwait(false);
            await process.WaitForExitAsync(limit.Token).ConfigureAwait(false);
            var message = await errors.ConfigureAwait(false);
            if (process.ExitCode == 0 && output.Length > 0)
            {
                return output.ToArray();
            }

            logger.LogWarning("Mistral could not fingerprint {File}: {Message}", file, message.Trim());
        }
        catch (OperationCanceledException)
        {
            Kill(process);
            cancellationToken.ThrowIfCancellationRequested();
            logger.LogWarning("Mistral stopped fingerprinting {File} after {Minutes} minutes", file, FfmpegTimeout.TotalMinutes);
        }
        catch (Exception ex) when (ex is IOException or System.ComponentModel.Win32Exception or InvalidOperationException)
        {
            logger.LogWarning(ex, "Mistral could not run ffmpeg for {File}", file);
        }

        return null;
    }

    private static void LowerPriority(Process process)
    {
        try
        {
            process.PriorityClass = ProcessPriorityClass.BelowNormal;
        }
        catch (Exception ex) when (ex is InvalidOperationException or System.ComponentModel.Win32Exception or PlatformNotSupportedException)
        {
            // Optional: the process may already be done, or the system does not allow it.
        }
    }

    private static void Kill(Process process)
    {
        try
        {
            process.Kill(true);
        }
        catch (Exception ex) when (ex is InvalidOperationException or System.ComponentModel.Win32Exception)
        {
            // It already ended.
        }
    }
}
