<?php

declare(strict_types=1);

require __DIR__ . '/src/bootstrap.php';
require __DIR__ . '/src/auth.php';
require __DIR__ . '/src/validate.php';
require __DIR__ . '/src/people.php';
require __DIR__ . '/src/tags.php';
require __DIR__ . '/src/gifts.php';
require __DIR__ . '/src/lists.php';
require __DIR__ . '/src/picture.php';
require __DIR__ . '/src/details.php';
require __DIR__ . '/src/upload.php';
require __DIR__ . '/src/shared.php';
require __DIR__ . '/src/public.php';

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

route('GET', '/admin/people', list_people(...));
route('POST', '/admin/people', create_person(...));
route('POST', '/admin/people/{id}', rename_person(...));
route('POST', '/admin/people/{id}/delete', delete_person(...));

route('GET', '/admin/gifts', list_gifts(...));
route('POST', '/admin/gifts', create_gift(...));
// Before the route for one gift, which would take "remove" for an id.
route('POST', '/admin/gifts/remove', remove_gifts(...));
route('POST', '/admin/gifts/{id}', update_gift(...));
route('POST', '/admin/gifts/{id}/remove', remove_gift(...));
route('POST', '/admin/gifts/{id}/duplicate', duplicate_gift(...));
route('POST', '/admin/gifts/{id}/delete', delete_gift(...));
route('POST', '/admin/gifts/{id}/price', refresh_price(...));

route('GET', '/admin/tags', list_tags(...));
route('POST', '/admin/tags/{id}', rename_tag(...));
route('POST', '/admin/tags/{id}/remove', remove_tag(...));

route('GET', '/admin/lists', list_lists(...));
route('POST', '/admin/lists', create_list(...));
route('GET', '/admin/lists/{id}', show_list(...));
route('POST', '/admin/lists/{id}', update_list(...));
route('POST', '/admin/lists/{id}/gifts', set_list_gifts(...));
route('POST', '/admin/lists/{id}/archive', archive_list(...));
route('POST', '/admin/lists/{id}/link', change_list_link(...));
route('POST', '/admin/lists/{id}/copy', copy_list(...));
route('POST', '/admin/lists/{id}/delete', delete_list(...));

route('POST', '/admin/details', details_from_link(...));
route('POST', '/admin/picture/upload', picture_upload(...));

route('GET', '/public/lists', public_lists(...));
route('GET', '/public/lists/{id}', public_list(...));

route('GET', '/list/{token}', show_shared_list(...));
route('POST', '/list/{token}/gifts/{giftId}', buy_gift(...));

// The path below this folder, without the query string.
$path = explode('?', $_SERVER['REQUEST_URI'], 2)[0];
$base = rtrim(dirname($_SERVER['SCRIPT_NAME']), '/');

dispatch($_SERVER['REQUEST_METHOD'], substr($path, strlen($base)));
