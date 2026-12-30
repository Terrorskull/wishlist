<?php

declare(strict_types=1);

/** The looks a list can have. web/src/themes.ts names them for the admin. */
const LIST_THEMES = ['lights', 'wrap', 'snow', 'birthday', 'anniversary', 'spring', 'summer', 'fall', 'pixel', 'bass', 'photo'];

/** Turns anything unexpected into a generic 500, so no details reach the client. */
function install_error_handlers(): void
{
    ini_set('display_errors', '0');

    // Deprecations are left to PHP's logging: a host upgrade should not break requests.
    set_error_handler(function (int $level, string $message, string $file, int $line): bool {
        if (!(error_reporting() & $level)) {
            return false;
        }
        throw new ErrorException($message, 0, $level, $file, $line);
    }, E_ALL & ~E_DEPRECATED & ~E_USER_DEPRECATED);

    set_exception_handler(function (Throwable $e): void {
        error_log((string) $e);
        fail(500, 'Server error');
    });
}

/** @return array{db_host: string, db_name: string, db_user: string, db_pass: string, admin_password_hash: string, cookie_secure: bool, session_path?: string} */
function config(): array
{
    static $config = null;

    return $config ??= require __DIR__ . '/../config.php';
}

function db(): PDO
{
    static $pdo = null;

    if ($pdo === null) {
        $config = config();
        $pdo = new PDO(
            "mysql:host={$config['db_host']};dbname={$config['db_name']};charset=utf8mb4",
            $config['db_user'],
            $config['db_pass'],
            [
                PDO::ATTR_ERRMODE => PDO::ERRMODE_EXCEPTION,
                PDO::ATTR_EMULATE_PREPARES => false,
                PDO::ATTR_DEFAULT_FETCH_MODE => PDO::FETCH_ASSOC,
            ],
        );
    }

    return $pdo;
}

function respond(mixed $data, int $status = 200): never
{
    $json = json_encode($data, JSON_THROW_ON_ERROR | JSON_UNESCAPED_SLASHES | JSON_UNESCAPED_UNICODE);
    http_response_code($status);
    header('Content-Type: application/json; charset=utf-8');
    header('Cache-Control: no-store');
    echo $json;
    exit;
}

function fail(int $status, string $message): never
{
    respond(['error' => $message], $status);
}

/**
 * Another site can send a form or plain text POST with the admin's cookie,
 * but not a JSON one without a CORS preflight, which this API never allows.
 */
function require_json_post(): void
{
    if (($_SERVER['REQUEST_METHOD'] ?? '') !== 'POST') {
        return;
    }

    $type = strtolower(trim(explode(';', $_SERVER['CONTENT_TYPE'] ?? '')[0]));
    if ($type !== 'application/json') {
        fail(415, 'Content type must be application/json');
    }
}

/** The request body, which must be a JSON object. */
function body(): array
{
    require_json_post();

    $raw = file_get_contents('php://input');
    if (!json_decode($raw) instanceof stdClass) {
        fail(400, 'Body must be a JSON object');
    }

    return json_decode($raw, true);
}

/** Registers a handler. Each {name} in the pattern is passed to it, in order, as a string. */
function route(string $method, string $pattern, callable $handler): void
{
    $regex = preg_replace('/\\\\\{\w+\\\\\}/', '([^/]+)', preg_quote($pattern, '#'));
    $GLOBALS['routes'][] = [$method, "#^$regex$#D", $handler];
}

/** Runs the first matching route. Every POST is checked here, whether or not its handler reads a body. */
function dispatch(string $method, string $path): never
{
    $_SERVER['REQUEST_METHOD'] = $method;
    require_json_post();

    foreach ($GLOBALS['routes'] ?? [] as [$routeMethod, $regex, $handler]) {
        if ($routeMethod === $method && preg_match($regex, $path, $matches)) {
            $handler(...array_slice($matches, 1));
            exit;
        }
    }

    fail(404, 'Not found');
}
