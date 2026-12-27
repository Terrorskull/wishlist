<?php

declare(strict_types=1);

// The app page for a private list link, with the list's title and theme picture so that a
// shared link can be told apart in a chat. Chat apps do not run JavaScript, so this is done
// here. Only the title and theme are read: nothing about gifts or purchases belongs in a preview.

require __DIR__ . '/src/bootstrap.php';

ini_set('display_errors', '0');

$page = file_get_contents(dirname(__DIR__) . '/index.html');
$path = (string) parse_url($_SERVER['REQUEST_URI'] ?? '', PHP_URL_PATH);

// The page works without the title, so no failure here may stop it from being sent.
try {
    if (preg_match('#^/l/([0-9a-f]{32})/?$#D', $path, $match)) {
        $select = db()->prepare('SELECT title, theme FROM lists WHERE token = ?');
        $select->execute([$match[1]]);
        $list = $select->fetch();

        if ($list !== false) {
            $title = htmlspecialchars($list['title'], ENT_QUOTES | ENT_SUBSTITUTE, 'UTF-8');
            $theme = in_array($list['theme'], LIST_THEMES, true) ? $list['theme'] : 'lights';
            $page = strtr($page, [
                // The page's colors are then right before the list has loaded.
                '<html lang="en">' => "<html lang=\"en\" data-theme=\"$theme\">",
                // String lights is also the generic picture, og.png.
                '/og.png?' => $theme === 'lights' ? '/og.png?' : "/og-$theme.png?",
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
