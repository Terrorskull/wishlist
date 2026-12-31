<?php

declare(strict_types=1);

// Backups of the database and pasted pictures, one dated folder each. Run by ../backup.php.

const BACKUPS_KEPT = 14;
// Only folders named like this are ever deleted.
const BACKUP_NAME = '/^wishlist-\d{8}-\d{6}(\.partial)?$/D';

/** The folder to back up into, refused when a web server could serve it. */
function backup_folder(string $folder, string $webRoot): string
{
    $folder = rtrim($folder, '/');
    if (!str_starts_with($folder, '/') || in_array('..', explode('/', $folder), true)) {
        throw new RuntimeException('The backup folder must be a full path, without "..".');
    }
    // Links are followed in the part that exists already.
    $exists = $folder;
    while (!file_exists($exists)) {
        $exists = dirname($exists);
    }
    $real = rtrim(realpath($exists), '/') . substr($folder, strlen(rtrim($exists, '/')));

    if (str_starts_with("$real/", realpath($webRoot) . '/') || str_contains("$real/", '/public_html/')) {
        throw new RuntimeException('The backup folder must be outside public_html and the site\'s own folder.');
    }

    return $real;
}

/** Writes a new backup, then removes all but the newest. It only gets its name once complete. */
function make_backup(PDO $db, string $uploads, string $folder): void
{
    // Only this account may read what is written here.
    umask(0077);
    $target = $folder . '/wishlist-' . gmdate('Ymd-His');
    $partial = "$target.partial";
    if (!is_dir($folder)) {
        mkdir($folder, 0700, true);
    }
    mkdir($partial, 0700);
    mkdir("$partial/uploads", 0700);

    write_dump($db, "$partial/database.sql");
    foreach (glob("$uploads/*.jpg") as $picture) {
        $copy = "$partial/uploads/" . basename($picture);
        copy($picture, $copy);
        chmod($copy, 0600);
    }

    rename($partial, $target);
    prune_backups($folder);
}

/** SQL that puts every table back as it is now, for importing with phpMyAdmin. */
function write_dump(PDO $db, string $file): void
{
    $sql = "SET NAMES utf8mb4;\nSET FOREIGN_KEY_CHECKS = 0;\n";
    // Every table is read as of one moment, even if someone buys meanwhile.
    $db->exec('START TRANSACTION WITH CONSISTENT SNAPSHOT');
    foreach ($db->query('SHOW TABLES')->fetchAll(PDO::FETCH_COLUMN) as $table) {
        $create = $db->query("SHOW CREATE TABLE `$table`")->fetch(PDO::FETCH_NUM)[1];
        $sql .= "\nDROP TABLE IF EXISTS `$table`;\n$create;\n";
        foreach ($db->query("SELECT * FROM `$table`")->fetchAll(PDO::FETCH_ASSOC) as $row) {
            $columns = implode('`, `', array_keys($row));
            $values = implode(', ', array_map(
                fn (mixed $value): string => $value === null ? 'NULL' : $db->quote((string) $value),
                $row,
            ));
            $sql .= "INSERT INTO `$table` (`$columns`) VALUES ($values);\n";
        }
    }
    $db->exec('COMMIT');
    $sql .= "\nSET FOREIGN_KEY_CHECKS = 1;\n";

    if (file_put_contents($file, $sql) !== strlen($sql)) {
        throw new RuntimeException("Could not write $file");
    }
}

/** Keeps the newest complete backups and clears what unfinished runs left. */
function prune_backups(string $folder): void
{
    $complete = [];
    $old = [];
    // In name order, which is date order.
    foreach (scandir($folder) as $name) {
        if (!preg_match(BACKUP_NAME, $name, $match) || !is_dir("$folder/$name")) {
            continue;
        }
        if (isset($match[1])) {
            $old[] = $name;
        } else {
            $complete[] = $name;
        }
    }

    foreach ([...$old, ...array_slice($complete, 0, -BACKUPS_KEPT)] as $name) {
        $backup = "$folder/$name";
        array_map(unlink(...), [...glob("$backup/uploads/*.jpg"), ...glob("$backup/database.sql")]);
        if (is_dir("$backup/uploads")) {
            rmdir("$backup/uploads");
        }
        rmdir($backup);
    }
}
