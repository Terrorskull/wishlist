<?php
// Copy to config.php. These defaults suit the local containers.
// In production, replace them with literal values and set cookie_secure to true.

$password = getenv('ADMIN_PASSWORD');

return [
    'db_host' => getenv('DB_HOST') ?: 'db',
    'db_name' => getenv('DB_NAME') ?: 'wishlist',
    'db_user' => getenv('DB_USER') ?: 'wishlist',
    'db_pass' => getenv('DB_PASS') ?: 'wishlist',
    // An empty hash means nobody can log in. This line runs on every request, so the
    // cost is kept low for local use. In production, paste a literal hash instead.
    'admin_password_hash' => $password ? password_hash($password, PASSWORD_BCRYPT, ['cost' => 4]) : '',
    'cookie_secure' => false,
    // Folder for session files; empty or absent means PHP's default. In production, set
    // a private directory outside the web root, so other apps on the host cannot write
    // sessions there. It is created (mode 0700) if missing.
    'session_path' => '',
    // Folder for pasted pictures; empty or absent means api/uploads. It is created if
    // missing. The site links to them as /api/uploads/..., so another folder must be
    // served at that address. Keep it when uploading a new version of the site.
    'uploads_dir' => '',
];
