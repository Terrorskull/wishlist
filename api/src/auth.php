<?php

declare(strict_types=1);

// Admin login. Uses config(), db() and fail() from bootstrap.php.

const SESSION_NAME = 'wishlist';
const SESSION_SECONDS = 8 * 60 * 60;
const MAX_LOGIN_FAILURES = 5;
// Marks a browser the admin has logged in on. It only hides purchases, and grants nothing.
const OWNER_COOKIE = 'wishlist_owner';
const OWNER_SECONDS = 365 * 24 * 60 * 60;

/**
 * The settings for session_start(). Creates the configured session folder if it is
 * missing. Host defaults are not relied on: the folder may be shared with other apps,
 * and the lifetime unknown.
 */
function session_options(array $config): array
{
    $options = [
        'use_strict_mode' => true,
        'cookie_path' => '/',
        'cookie_secure' => $config['cookie_secure'],
        'cookie_httponly' => true,
        'cookie_samesite' => 'Strict',
        'cookie_lifetime' => SESSION_SECONDS,
        'gc_maxlifetime' => SESSION_SECONDS,
        // Some hosts clean only their own session folder, so PHP has to clean a custom one.
        'gc_probability' => 1,
        'gc_divisor' => 100,
    ];

    $path = $config['session_path'] ?? '';
    if ($path !== '') {
        // Checked again after a failure, as another request may have just made it.
        if (!is_dir($path) && !@mkdir($path, 0700, true) && !is_dir($path)) {
            throw new RuntimeException("Cannot create the session folder $path");
        }
        $options['save_path'] = $path;
    }

    return $options;
}

function start_session(): void
{
    if (session_status() === PHP_SESSION_ACTIVE) {
        return;
    }

    session_name(SESSION_NAME);
    session_start(session_options(config()));
}

function is_admin(): bool
{
    // Visitors without the cookie get no session, so none is stored for them.
    if (!isset($_COOKIE[SESSION_NAME])) {
        return false;
    }
    start_session();
    $admin = ($_SESSION['wishlist_admin'] ?? false) === true;
    // Releases the session lock, so a slow request does not hold up the others.
    session_write_close();

    return $admin;
}

/** True in the admin's own browser, also after the login has ended. */
function is_owner_browser(): bool
{
    return isset($_COOKIE[OWNER_COOKIE]) || is_admin();
}

function set_owner_cookie(string $value, int $expires): void
{
    setcookie(OWNER_COOKIE, $value, [
        'expires' => $expires,
        'path' => '/',
        'secure' => config()['cookie_secure'],
        'httponly' => true,
        'samesite' => 'Strict',
    ]);
}

function require_admin(): void
{
    if (!is_admin()) {
        fail(401, 'Login required');
    }
}

function verify_admin_password(string $password, string $hash): bool
{
    return $hash !== '' && password_verify($password, $hash);
}

/** Logs the admin in, or ends the request with 401 or 429. */
function log_in(string $password): void
{
    $ip = $_SERVER['REMOTE_ADDR'];

    // Old attempts no longer count for anything, so they are not kept.
    db()->exec('DELETE FROM login_attempts WHERE attempted_at < UTC_TIMESTAMP() - INTERVAL 1 DAY');

    // Count this attempt as a failure before checking it, so that parallel
    // requests cannot all slip in under the limit.
    db()->prepare('INSERT INTO login_attempts (ip, attempted_at) VALUES (?, UTC_TIMESTAMP())')->execute([$ip]);
    $attempt = db()->lastInsertId();
    $forget = db()->prepare('DELETE FROM login_attempts WHERE id = ?');

    $recent = db()->prepare(
        'SELECT COUNT(*) FROM login_attempts WHERE ip = ? AND attempted_at > UTC_TIMESTAMP() - INTERVAL 15 MINUTE',
    );
    $recent->execute([$ip]);
    if ($recent->fetchColumn() > MAX_LOGIN_FAILURES) {
        // Refused attempts are not kept, or retrying would extend the lock.
        $forget->execute([$attempt]);
        fail(429, 'Too many failed logins. Try again in 15 minutes.');
    }

    if (!verify_admin_password($password, config()['admin_password_hash'])) {
        fail(401, 'Wrong password');
    }

    $forget->execute([$attempt]);
    // Ahead of the session, so the session cookie stays the last one sent.
    set_owner_cookie('1', time() + OWNER_SECONDS);
    start_session();
    session_regenerate_id(true);
    $_SESSION['wishlist_admin'] = true;
}

function log_out(): void
{
    // Also when the login has already ended, so a page left open can still remove it.
    set_owner_cookie('', 1);
    if (!isset($_COOKIE[SESSION_NAME])) {
        return;
    }
    start_session();
    $_SESSION = [];
    session_destroy();

    $cookie = session_get_cookie_params();
    unset($cookie['lifetime']);
    setcookie(SESSION_NAME, '', ['expires' => 1] + $cookie);
}
