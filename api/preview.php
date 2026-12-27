<?php

declare(strict_types=1);

// The app page for a private list link, titled after the list so that a shared link can
// be told apart in a chat. Chat apps do not run JavaScript, so this is done here.
// Only the title is read: nothing about gifts or purchases belongs in a preview.

require __DIR__ . '/src/bootstrap.php';

ini_set('display_errors', '0');

$page = file_get_contents(dirname(__DIR__) . '/index.html');
$path = (string) parse_url($_SERVER['REQUEST_URI'] ?? '', PHP_URL_PATH);

// The page works without the title, so no failure here may stop it from being sent.
try {
    if (preg_match('#^/l/([0-9a-f]{32})/?$#D', $path, $match)) {
        $select = db()->prepare('SELECT title FROM lists WHERE token = ?');
        $select->execute([$match[1]]);
        $title = $select->fetchColumn();

        if ($title !== false) {
            $title = htmlspecialchars($title, ENT_QUOTES | ENT_SUBSTITUTE, 'UTF-8');
            $page = strtr($page, [
                '<title>Wishlist</title>' => "<title>$title</title>",
                '<meta property="og:title" content="Wishlist"' => "<meta property=\"og:title\" content=\"$title\"",
            ]);
        }
    }
} catch (Throwable $e) {
    error_log((string) $e);
}

header('Content-Type: text/html; charset=utf-8');
header('Cache-Control: no-cache');
echo $page;
