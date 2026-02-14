# SimpleBackup - File-Level Backup CLI Application

## Overview

**SimpleBackup** is a simple file-level backup application built in C# with .NET 8. It allows you to back up files and folders to a specified destination, supports incremental backups, compression, and file versioning. All backups are searchable and metadata-preserving. The application works on Windows, macOS, and Linux with .NET 8 installed.

### Features

- Backup files and directories recursively
- Preserve file attributes:
  - File name and directory structure
  - File size
  - Created, modified, accessed timestamps
  - Read-only flag
- Incremental backups (copy only new or modified files)
- File versioning
- Search backed-up files without restoring
- Optional compression for backup storage
- SQLite-based backup index for metadata storage
- CLI interface with structured commands
- Logging errors for unreadable files

---

## Installation

1. Ensure [.NET SDK 8](https://dotnet.microsoft.com/download) is installed.  
2. Clone this repository (or copy source files) into a folder:

```bash
git clone <repository_url>
cd SimpleBackup
Build the project:

dotnet build
Usage
The CLI supports the following commands:

Help
dotnet run -- --help
dotnet run -- create --help
dotnet run -- restore --help
dotnet run -- search --help
dotnet run -- list --help
Create Backup
Full backup:

dotnet run -- create --source <source_folder> --dest <backup_folder>
Incremental backup (only new or changed files):

dotnet run -- create --source <source_folder> --dest <backup_folder> --incremental
Compressed backup:

dotnet run -- create --source <source_folder> --dest <backup_folder> --compress
Examples:

dotnet run -- create --source testdata --dest backup
dotnet run -- create --source testdata --dest backup --incremental
dotnet run -- create --source testdata --dest backup --compress
Restore Backup
Restore a specific file and version:

dotnet run -- restore --dest <backup_folder> --file <file_path> --version <version_number>
Restore the latest version of a file:

dotnet run -- restore --dest <backup_folder> --file <file_path>
Restore a folder recursively:

dotnet run -- restore --dest <backup_folder> --folder <folder_path>
Examples:

dotnet run -- restore --dest backup --file testdata/a.txt --version 1
dotnet run -- restore --dest backup --folder testdata
Search Backup
dotnet run -- search --dest <backup_folder> [options]
Options:

--name <partial_name>: search by file name

--modified-after <YYYY-MM-DD>: filter by backup timestamp

--min-size <bytes>: minimum file size

--max-size <bytes>: maximum file size

--readonly <0|1>: filter read-only files

Examples:

dotnet run -- search --dest backup --name a.txt
dotnet run -- search --dest backup --modified-after 2025-01-01
dotnet run -- search --dest backup --min-size 100 --max-size 1000
List All Backups
dotnet run -- list --dest <backup_folder>
Displays all backed-up files with their sizes and backup timestamps.

Internal Architecture
File Scanner: Traverses source directories recursively

Metadata Extractor: Collects file size, timestamps, read-only flag, and SHA-256 hash

Backup Engine: Handles file copy, compression, and deduplication

Storage Writer: Writes backup files and compressed archives

Index Database: SQLite database storing metadata and versioning

Search Engine: Filters files using name, path, timestamps, size, and read-only flag

Restore Engine: Restores files by version or latest backup

CLI Parser: Handles user input and commands

Backup Index
The application maintains a SQLite database (backup.db) containing:

original_path: original file path

version: file version number

backup_path: path in backup destination

file_size: size in bytes

file_hash: SHA-256 hash

backup_timestamp: when file was backed up

created_time, modified_time, accessed_time

is_readonly: 0/1