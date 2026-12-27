<?php
// Copy to config.php. These defaults suit the local containers.
// In production, replace them with literal values and set cookie_secure to true.

$password = getenv('ADMIN_PASSWORD');

return [
    'db_host' => getenv('DB_HOST') ?: 'db',
    'db_name' => getenv('DB_NAME') ?: 'wishlist',
    'db_user' => getenv('DB_USER') ?: 'wishlist',
    'db_pass' => getenv('DB_PASS') ?: 'wishlist',
    // An empty hash means nobody can log in.
    'admin_password_hash' => $password ? password_hash($password, PASSWORD_DEFAULT) : '',
    'cookie_secure' => false,
];
