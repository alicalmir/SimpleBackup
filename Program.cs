using System;
using System.IO;
using System.Security.Cryptography;
using System.IO.Compression;
using Microsoft.Data.Sqlite;

if (args.Length < 1 || args[0] == "--help")
{
    RunHelp();
    return;
}

var command = args[0].ToLower();

switch (command)
{
    case "create":
        if (args.Length > 1 && args[1] == "--help")
            RunHelp("create");
        else
            RunCreate(args);
        break;
    case "restore":
        if (args.Length > 1 && args[1] == "--help")
            RunHelp("restore");
        else
            RunRestore(args);
        break;
    case "search":
        if (args.Length > 1 && args[1] == "--help")
            RunHelp("search");
        else
            RunSearch(args);
        break;
    case "list":
        if (args.Length > 1 && args[1] == "--help")
            RunHelp("list");
        else
            RunList(args);
        break;

    default:
        Console.WriteLine("Unknown command. Use create|restore|search --help");
        break;
}

// ----------------- HELP -----------------
void RunHelp(string command = "")
{
    if (string.IsNullOrEmpty(command))
    {
        Console.WriteLine("SimpleBackup CLI");
        Console.WriteLine("Usage: dotnet run -- [create|restore|search] [options]");
        Console.WriteLine("Commands:");
        Console.WriteLine("  create   Create a backup");
        Console.WriteLine("  restore  Restore files from backup");
        Console.WriteLine("  search   Search files in backup");
        Console.WriteLine("Use '--help' after a command for details, e.g., 'create --help'");
        return;
    }

    switch (command)
    {
        case "create":
            Console.WriteLine("Usage: dotnet run -- create --source <path> --dest <path> [--incremental] [--compress]");
            Console.WriteLine("--source       Source folder to backup");
            Console.WriteLine("--dest         Destination folder for backup");
            Console.WriteLine("--incremental  Only copy new or changed files");
            Console.WriteLine("--compress     Compress files into zip");
            break;
        case "restore":
            Console.WriteLine("Usage: dotnet run -- restore --dest <backup> [--file <file>] [--folder <folder>]");
            Console.WriteLine("--dest   Backup folder to restore from");
            Console.WriteLine("--file   Specific file to restore");
            Console.WriteLine("--folder Specific folder to restore");
            break;
        case "search":
            Console.WriteLine("Usage: dotnet run -- search --dest <backup> [--name <partial name>] [--modified-after <YYYY-MM-DD>] [--min-size <bytes>] [--readonly <0|1>]");
            Console.WriteLine("--dest           Backup folder to search in");
            Console.WriteLine("--name           Partial file name match");
            Console.WriteLine("--modified-after Filter by backup timestamp");
            Console.WriteLine("--min-size       Minimum file size in bytes");
            Console.WriteLine("--readonly       Filter read-only files (1 for yes, 0 for no)");
            break;
        default:
            Console.WriteLine("Unknown command for help.");
            break;
    }
}

// ----------------- CREATE -----------------

void RunCreate(string[] args)
{
    string? source = null;
    string? dest = null;
    bool incremental = false;
    bool compress = false;

    for (int i = 1; i < args.Length; i++)
    {
        if (args[i] == "--source" && i + 1 < args.Length) source = args[i + 1];
        if (args[i] == "--dest" && i + 1 < args.Length) dest = args[i + 1];
        if (args[i] == "--incremental") incremental = true;
        if (args[i] == "--compress") compress = true;
    }

    if (source == null || dest == null)
    {
        Console.WriteLine("Source and destination required.");
        return;
    }

    Directory.CreateDirectory(dest);

    var dbPath = Path.Combine(dest, "backup.db");
    var connectionString = $"Data Source={dbPath}";
    using var connection = new SqliteConnection(connectionString);
    connection.Open();

    // Dictionary za hash -> path (deduplikacija)
    var hashToBackupPath = new Dictionary<string, string>();

    // Kreiranje tabele
    var createTableCmd = connection.CreateCommand();
    createTableCmd.CommandText =
    @"
    CREATE TABLE IF NOT EXISTS backup_files (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        original_path TEXT,
        version INTEGER,
        backup_path TEXT,
        file_size INTEGER,
        file_hash TEXT,
        backup_timestamp TEXT,
        created_time TEXT,
        modified_time TEXT,
        accessed_time TEXT,
        is_readonly INTEGER
    );
    ";
    createTableCmd.ExecuteNonQuery();

    foreach (var file in Directory.EnumerateFiles(source, "*", SearchOption.AllDirectories))
    {
        try
        {
            var relativePath = Path.GetRelativePath(source, file);

            // **Dohvati verziju**
            int version = 1;
            var versionCmd = connection.CreateCommand();
            versionCmd.CommandText = @"
                SELECT MAX(version)
                FROM backup_files
                WHERE original_path = $path
            ";
            versionCmd.Parameters.AddWithValue("$path", file);
            var result = versionCmd.ExecuteScalar();
            if (result != DBNull.Value && result != null)
            {
                version = Convert.ToInt32(result) + 1;
            }

            // **Kreiraj versioned ime fajla**
            var fileName = Path.GetFileNameWithoutExtension(relativePath);
            var extension = Path.GetExtension(relativePath);
            var versionedFileName = $"{fileName}_v{version}{extension}";
            var destinationPath = Path.Combine(dest, Path.GetDirectoryName(relativePath)!, versionedFileName);
            Directory.CreateDirectory(Path.GetDirectoryName(destinationPath)!);

            // SHA-256 hash
            string hash;
            using (var sha = SHA256.Create())
            using (var stream = File.OpenRead(file))
            {
                hash = Convert.ToHexString(sha.ComputeHash(stream));
            }

            // Metadata
            var fileInfo = new FileInfo(file);
            var created = fileInfo.CreationTimeUtc.ToString("o");
            var modified = fileInfo.LastWriteTimeUtc.ToString("o");
            var accessed = fileInfo.LastAccessTimeUtc.ToString("o");
            var readOnly = fileInfo.IsReadOnly ? 1 : 0;

            // Copy ili compress sa hash mapom
            if (compress)
            {
                if (hashToBackupPath.ContainsKey(hash))
                {
                    destinationPath = hashToBackupPath[hash];
                }
                else
                {
                    var zipPath = destinationPath + ".zip";
                    Directory.CreateDirectory(Path.GetDirectoryName(zipPath)!);

                    if (File.Exists(zipPath)) File.Delete(zipPath);

                    using (var zip = ZipFile.Open(zipPath, ZipArchiveMode.Create))
                    {
                        zip.CreateEntryFromFile(file, Path.GetFileName(file), CompressionLevel.Optimal);
                    }

                    destinationPath = zipPath;
                    hashToBackupPath[hash] = destinationPath;
                }
            }
            else
            {
                if (!hashToBackupPath.ContainsKey(hash))
                {
                    File.Copy(file, destinationPath, true);
                    hashToBackupPath[hash] = destinationPath;
                }
                else
                {
                    destinationPath = hashToBackupPath[hash];
                }
            }

            // INSERT nova verzija
            var insertCmd = connection.CreateCommand();
            insertCmd.CommandText =
            @"
            INSERT INTO backup_files 
            (original_path, version, backup_path, file_size, file_hash, backup_timestamp, created_time, modified_time, accessed_time, is_readonly)
            VALUES 
            ($original, $version, $backup, $size, $hash, $timestamp, $created, $modified, $accessed, $readonly);
            ";
            insertCmd.Parameters.AddWithValue("$original", file);
            insertCmd.Parameters.AddWithValue("$version", version);
            insertCmd.Parameters.AddWithValue("$backup", destinationPath);
            insertCmd.Parameters.AddWithValue("$size", new FileInfo(file).Length);
            insertCmd.Parameters.AddWithValue("$hash", hash);
            insertCmd.Parameters.AddWithValue("$timestamp", DateTime.UtcNow.ToString("o"));
            insertCmd.Parameters.AddWithValue("$created", created);
            insertCmd.Parameters.AddWithValue("$modified", modified);
            insertCmd.Parameters.AddWithValue("$accessed", accessed);
            insertCmd.Parameters.AddWithValue("$readonly", readOnly);
            insertCmd.ExecuteNonQuery();

            Console.WriteLine($"Copied: {relativePath} {(compress ? "(compressed)" : "")}");
        }
        catch (Exception ex)
        {
            Console.WriteLine($"Error copying {file}: {ex.Message}");
        }
    }

    Console.WriteLine("Backup finished.");
}


// ----------------- SEARCH -----------------
void RunSearch(string[] args)
{
    string? dest = null;
    string? name = null;
    string? modifiedAfter = null;
    long? minSize = null;
    long? maxSize = null;
    int? readOnly = null;

    for (int i = 1; i < args.Length; i++)
    {
        if (args[i] == "--dest" && i + 1 < args.Length) dest = args[i + 1];
        if (args[i] == "--name" && i + 1 < args.Length) name = args[i + 1];
        if (args[i] == "--modified-after" && i + 1 < args.Length) modifiedAfter = args[i + 1];
        if (args[i] == "--min-size" && i + 1 < args.Length && long.TryParse(args[i + 1], out var min)) minSize = min;
        if (args[i] == "--max-size" && i + 1 < args.Length && long.TryParse(args[i + 1], out var max)) maxSize = max;
        if (args[i] == "--readonly" && i + 1 < args.Length && int.TryParse(args[i + 1], out var ro)) readOnly = ro;
    }

    if (dest == null)
    {
        Console.WriteLine("--dest required");
        return;
    }

    var dbPath = Path.Combine(dest, "backup.db");
    var connectionString = $"Data Source={dbPath}";
    using var connection = new SqliteConnection(connectionString);
    connection.Open();

    var query = "SELECT original_path, backup_path, file_size, backup_timestamp, created_time, modified_time, accessed_time, is_readonly FROM backup_files WHERE 1=1";

    if (!string.IsNullOrEmpty(name)) query += " AND original_path LIKE $name";
    if (!string.IsNullOrEmpty(modifiedAfter)) query += " AND backup_timestamp >= $modified";
    if (minSize.HasValue) query += " AND file_size >= $minSize";
    if (maxSize.HasValue) query += " AND file_size <= $maxSize";
    if (readOnly.HasValue) query += " AND is_readonly = $readonly";

    var cmd = connection.CreateCommand();
    cmd.CommandText = query;

    if (!string.IsNullOrEmpty(name)) cmd.Parameters.AddWithValue("$name", $"%{name}%");
    if (!string.IsNullOrEmpty(modifiedAfter)) cmd.Parameters.AddWithValue("$modified", modifiedAfter);
    if (minSize.HasValue) cmd.Parameters.AddWithValue("$minSize", minSize.Value);
    if (maxSize.HasValue) cmd.Parameters.AddWithValue("$maxSize", maxSize.Value);
    if (readOnly.HasValue) cmd.Parameters.AddWithValue("$readonly", readOnly.Value);

    using var reader = cmd.ExecuteReader();
    while (reader.Read())
    {
        Console.WriteLine($"{reader.GetString(0)} | {reader.GetString(1)} | {reader.GetInt64(2)} bytes | backup: {reader.GetString(3)} | created: {reader.GetString(4)} | modified: {reader.GetString(5)} | accessed: {reader.GetString(6)} | readonly: {reader.GetInt32(7)}");
    }
}


// ----------------- RESTORE -----------------
void RunRestore(string[] args)
{
    string? dest = null;
    string? filePath = null;
    string? folderPath = null;
    int? requestedVersion = null;

    for (int i = 1; i < args.Length; i++)
    {
        if (args[i] == "--dest" && i + 1 < args.Length) dest = args[i + 1];
        if (args[i] == "--file" && i + 1 < args.Length) filePath = args[i + 1];
        if (args[i] == "--folder" && i + 1 < args.Length) folderPath = args[i + 1];
        if (args[i] == "--version" && i + 1 < args.Length && int.TryParse(args[i + 1], out var v))
            requestedVersion = v;
    }

    if (dest == null)
    {
        Console.WriteLine("--dest required");
        return;
    }

    var dbPath = Path.Combine(dest, "backup.db");
    var connectionString = $"Data Source={dbPath}";
    using var connection = new SqliteConnection(connectionString);
    connection.Open();

    if (!string.IsNullOrEmpty(filePath))
    {
        var cmd = connection.CreateCommand();

        if (requestedVersion.HasValue)
        {
            cmd.CommandText = @"
            SELECT backup_path, original_path, file_hash 
            FROM backup_files 
            WHERE original_path=$path AND version=$version
            LIMIT 1
            ";
            cmd.Parameters.AddWithValue("$version", requestedVersion.Value);
        }
        else
        {
            cmd.CommandText = @"
            SELECT backup_path, original_path, file_hash 
            FROM backup_files 
            WHERE original_path=$path
            ORDER BY version DESC
            LIMIT 1
            ";
        }

        cmd.Parameters.AddWithValue("$path", filePath);

        using var reader = cmd.ExecuteReader();
        if (reader.Read())
        {
            var backupPath = reader.GetString(0);
            var originalPath = reader.GetString(1);
            var backupHash = reader.GetString(2);

            Directory.CreateDirectory(Path.GetDirectoryName(originalPath)!);

            bool shouldCopy = true;

            if (File.Exists(originalPath))
            {
                using var stream = File.OpenRead(originalPath);
                using var sha = SHA256.Create();
                var currentHash = Convert.ToHexString(sha.ComputeHash(stream));
                if (currentHash == backupHash)
                {
                    shouldCopy = false;
                }
            }

            if (shouldCopy)
            {
                if (backupPath.EndsWith(".zip"))
                {
                    using (var archive = ZipFile.OpenRead(backupPath))
                    {
                        foreach (var entry in archive.Entries)
                        {
                            var fullPath = Path.Combine(Path.GetDirectoryName(originalPath)!, entry.FullName);
                            Directory.CreateDirectory(Path.GetDirectoryName(fullPath)!);
                            entry.ExtractToFile(fullPath, true);
                        }
                    }
                }
                else
                {
                    File.Copy(backupPath, originalPath, true);
                }

                Console.WriteLine($"Restored file (version {(requestedVersion ?? -1)}): {originalPath}");
            }
            else
            {
                Console.WriteLine($"Skipped (no changes): {originalPath}");
            }
        }
        else
        {
            Console.WriteLine("File/version not found in backup.");
        }
    }
    else if (!string.IsNullOrEmpty(folderPath))
    {
        var cmd = connection.CreateCommand();
        cmd.CommandText = @"
        SELECT backup_path, original_path, file_hash 
        FROM backup_files 
        WHERE original_path LIKE $folder || '%'
        ORDER BY version DESC
        ";
        cmd.Parameters.AddWithValue("$folder", folderPath);

        using var reader = cmd.ExecuteReader();
        while (reader.Read())
        {
            var backupPath = reader.GetString(0);
            var originalPath = reader.GetString(1);
            var backupHash = reader.GetString(2);

            Directory.CreateDirectory(Path.GetDirectoryName(originalPath)!);

            bool shouldCopy = true;
            if (File.Exists(originalPath))
            {
                using var stream = File.OpenRead(originalPath);
                using var sha = SHA256.Create();
                var currentHash = Convert.ToHexString(sha.ComputeHash(stream));
                if (currentHash == backupHash)
                {
                    shouldCopy = false;
                }
            }

            if (shouldCopy)
            {
                if (backupPath.EndsWith(".zip"))
                    ZipFile.ExtractToDirectory(backupPath, Path.GetDirectoryName(originalPath)!, true);
                else
                    File.Copy(backupPath, originalPath, true);

                Console.WriteLine($"Restored file: {originalPath}");
            }
            else
            {
                Console.WriteLine($"Skipped (no changes): {originalPath}");
            }
        }
    }
    else
    {
        Console.WriteLine("Specify --file or --folder to restore.");
    }
}

void RunList(string[] args)
{
    string? dest = null;

    for (int i = 1; i < args.Length; i++)
    {
        if (args[i] == "--dest" && i + 1 < args.Length)
            dest = args[i + 1];
    }

    if (dest == null)
    {
        Console.WriteLine("--dest required");
        return;
    }

    var dbPath = Path.Combine(dest, "backup.db");

    if (!File.Exists(dbPath))
    {
        Console.WriteLine("backup.db not found!");
        return;
    }

    var connectionString = $"Data Source={dbPath}";
    using var connection = new SqliteConnection(connectionString);
    connection.Open();

    var cmd = connection.CreateCommand();
    cmd.CommandText = @"
        SELECT original_path, file_size, backup_timestamp
        FROM backup_files
        ORDER BY backup_timestamp DESC
    ";

    using var reader = cmd.ExecuteReader();

    Console.WriteLine("FILES IN BACKUP:");
    Console.WriteLine("-------------------------------------");

    while (reader.Read())
    {
        Console.WriteLine(
            $"{reader.GetString(0)} | {reader.GetInt64(1)} bytes | {reader.GetString(2)}"
        );
    }
}


