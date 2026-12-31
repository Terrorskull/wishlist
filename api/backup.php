<?php

declare(strict_types=1);

// Backs up the database and the pasted pictures, for a daily cron job:
//   php backup.php /home/you/wishlist_backups
// Command line only. Nothing on the web may make or fetch a backup, as it holds purchases.

if (PHP_SAPI !== 'cli') {
    http_response_code(404);
    exit;
}

require __DIR__ . '/src/bootstrap.php';
require __DIR__ . '/src/upload.php';
require __DIR__ . '/src/backup.php';

// Silent when it works, as cron emails whatever is printed.
try {
    if (!isset($argv[1])) {
        throw new RuntimeException('Usage: php backup.php /full/path/to/backup/folder');
    }
    $folder = backup_folder($argv[1], dirname(__DIR__));
    make_backup(db(), uploads_dir(config()), $folder);
} catch (Throwable $e) {
    fwrite(STDERR, 'Backup failed: ' . $e->getMessage() . "\n");
    exit(1);
}
