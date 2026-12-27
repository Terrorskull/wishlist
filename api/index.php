<?php

declare(strict_types=1);

require __DIR__ . '/src/bootstrap.php';
require __DIR__ . '/src/auth.php';

install_error_handlers();

route('GET', '/health', function (): void {
    $owners = db()->query('SELECT COUNT(*) FROM people WHERE is_owner = 1')->fetchColumn();
    respond(['ok' => true, 'owners' => (int) $owners]);
});

route('POST', '/admin/login', function (): void {
    $password = body()['password'] ?? null;
    log_in(is_string($password) ? $password : '');
    respond(['admin' => true]);
});

route('POST', '/admin/logout', function (): void {
    log_out();
    respond(['admin' => false]);
});

route('GET', '/admin/session', function (): void {
    respond(['admin' => is_admin()]);
});

// The path below this folder, without the query string.
$path = explode('?', $_SERVER['REQUEST_URI'], 2)[0];
$base = rtrim(dirname($_SERVER['SCRIPT_NAME']), '/');

dispatch($_SERVER['REQUEST_METHOD'], substr($path, strlen($base)));
