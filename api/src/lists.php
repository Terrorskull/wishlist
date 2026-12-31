<?php

declare(strict_types=1);

// Admin handlers for lists. Nothing here reads purchases: gift JSON comes from present_admin_gift().

/** List rows as present_list() takes them. Add WHERE and ORDER BY. */
const LIST_SELECT = 'SELECT l.*, p.name AS person_name
    FROM lists l JOIN people p ON p.id = l.person_id';

function present_list(array $list): array
{
    return [
        'id' => $list['id'],
        'title' => $list['title'],
        'theme' => $list['theme'],
        'public' => (bool) $list['is_public'],
        'personId' => $list['person_id'],
        'personName' => $list['person_name'],
        'token' => $list['token'],
        'archived' => $list['archived_at'] !== null,
        'date' => $list['occasion_date'],
    ];
}

/** One of LIST_THEMES, or the given one when the request names none. */
function list_theme(array $input, string $otherwise): string
{
    $theme = $input['theme'] ?? $otherwise;
    if (!in_array($theme, LIST_THEMES, true)) {
        fail(422, 'theme must be one of ' . implode(', ', LIST_THEMES));
    }

    return $theme;
}

/** A date as YYYY-MM-DD or null, or the given one when the request has none. */
function list_date(array $input, ?string $otherwise): ?string
{
    if (!array_key_exists('date', $input)) {
        return $otherwise;
    }
    $date = $input['date'];
    if (
        $date !== null && (!is_string($date)
            || !preg_match('/^([1-9]\d{3})-(\d\d)-(\d\d)$/D', $date, $parts)
            || !checkdate((int) $parts[2], (int) $parts[3], (int) $parts[1]))
    ) {
        fail(422, 'date must be a date like 2027-12-25, or null');
    }

    return $date;
}

/** The list with the id from the path, or 404. */
function find_list(string $id): array
{
    $select = db()->prepare(LIST_SELECT . ' WHERE l.id = ?');
    $select->execute([path_id($id)]);

    return $select->fetch() ?: fail(404, 'Not found');
}

/** The secret in a list's private link. */
function new_token(): string
{
    return bin2hex(random_bytes(16));
}

/** The list with its gifts, highest priority first, then in the chosen order. Removed gifts are left out. */
function list_detail(string $id): array
{
    $list = find_list($id);
    $select = db()->prepare(
        ADMIN_GIFT_SELECT . ' JOIN list_gifts lg ON lg.gift_id = g.id
         WHERE lg.list_id = ? AND g.removed_at IS NULL
         ORDER BY g.priority DESC, lg.position, g.id',
    );
    $select->execute([$list['id']]);

    return present_list($list) + ['gifts' => array_map(present_admin_gift(...), $select->fetchAll())];
}

function list_lists(): never
{
    require_admin();
    $lists = db()->query(LIST_SELECT . ' ORDER BY l.id')->fetchAll();
    respond(array_map(present_list(...), $lists));
}

function show_list(string $id): never
{
    require_admin();
    respond(list_detail($id));
}

function create_list(): never
{
    require_admin();
    $input = body();
    $title = require_text($input, 'title', 200);
    $personId = require_person_id($input);

    $theme = list_theme($input, 'lights');

    db()->prepare('INSERT INTO lists (title, theme, person_id, token) VALUES (?, ?, ?, ?)')
        ->execute([$title, $theme, $personId, new_token()]);
    respond(present_list(find_list(db()->lastInsertId())), 201);
}

function update_list(string $id): never
{
    require_admin();
    $list = find_list($id);
    $input = body();
    $title = require_text($input, 'title', 200);
    $personId = require_person_id($input);
    $theme = list_theme($input, $list['theme']);
    $public = array_key_exists('public', $input) ? $input['public'] : (bool) $list['is_public'];
    if (!is_bool($public)) {
        fail(422, 'public must be true or false');
    }
    $date = list_date($input, $list['occasion_date']);

    db()->prepare('UPDATE lists SET title = ?, theme = ?, is_public = ?, person_id = ?, occasion_date = ? WHERE id = ?')
        ->execute([$title, $theme, (int) $public, $personId, $date, $list['id']]);
    respond(present_list(find_list($id)));
}

/**
 * Replaces the list's gifts, in the order given. Purchases are kept in their own table,
 * so they are neither read nor touched here.
 */
function set_list_gifts(string $id): never
{
    require_admin();
    $listId = find_list($id)['id'];

    $giftIds = body()['giftIds'] ?? null;
    if (!is_array($giftIds) || !array_is_list($giftIds)) {
        fail(422, 'giftIds must be a list of gift ids');
    }
    $active = db()->prepare('SELECT 1 FROM gifts WHERE id = ? AND removed_at IS NULL');
    $seen = [];
    foreach ($giftIds as $giftId) {
        if (!is_int($giftId) || isset($seen[$giftId])) {
            fail(422, 'giftIds must be different gift ids');
        }
        $seen[$giftId] = true;
        $active->execute([$giftId]);
        if ($active->fetchColumn() === false) {
            fail(422, 'giftIds must be existing gifts that are not removed');
        }
    }

    db()->beginTransaction();
    db()->prepare('DELETE FROM list_gifts WHERE list_id = ?')->execute([$listId]);
    $insert = db()->prepare('INSERT INTO list_gifts (list_id, gift_id, position) VALUES (?, ?, ?)');
    foreach ($giftIds as $position => $giftId) {
        $insert->execute([$listId, $giftId, $position]);
    }
    db()->commit();

    respond(list_detail($id));
}

function archive_list(string $id): never
{
    require_admin();
    $listId = find_list($id)['id'];
    $archived = body()['archived'] ?? null;
    if (!is_bool($archived)) {
        fail(422, 'archived must be true or false');
    }

    $value = $archived ? 'COALESCE(archived_at, UTC_TIMESTAMP())' : 'NULL';
    db()->prepare("UPDATE lists SET archived_at = $value WHERE id = ?")->execute([$listId]);
    respond(present_list(find_list($id)));
}

/**
 * A new list for the same person, with fresh copies of the gifts that are not removed.
 * It has its own link and no occasion date, is off the front page and is not archived.
 */
function copy_list(string $id): never
{
    require_admin();
    $list = find_list($id);

    db()->beginTransaction();
    db()->prepare('INSERT INTO lists (title, theme, person_id, token) VALUES (?, ?, ?, ?)')
        ->execute([mb_substr("Copy of {$list['title']}", 0, 200), $list['theme'], $list['person_id'], new_token()]);
    $copyId = db()->lastInsertId();

    $gifts = db()->prepare(
        'SELECT g.* FROM gifts g JOIN list_gifts lg ON lg.gift_id = g.id
         WHERE lg.list_id = ? AND g.removed_at IS NULL
         ORDER BY g.priority DESC, lg.position, g.id',
    );
    $gifts->execute([$list['id']]);
    $insert = db()->prepare('INSERT INTO list_gifts (list_id, gift_id, position) VALUES (?, ?, ?)');
    foreach ($gifts->fetchAll() as $position => $gift) {
        $insert->execute([$copyId, copy_gift($gift), $position]);
    }
    db()->commit();

    respond(present_list(find_list($copyId)), 201);
}

/**
 * Deletes an archived list for good, with what was bought through it, so those count as
 * unbought again. The reply and the refusal are the same whether or not anything was.
 */
function delete_list(string $id): never
{
    require_admin();
    $listId = find_list($id)['id'];

    db()->beginTransaction();
    $lock = db()->prepare('SELECT archived_at FROM lists WHERE id = ? FOR UPDATE');
    $lock->execute([$listId]);
    if ($lock->fetchColumn() === null) {
        fail(409, 'Archive the list first');
    }
    foreach (['purchases', 'list_gifts'] as $table) {
        db()->prepare("DELETE FROM $table WHERE list_id = ?")->execute([$listId]);
    }
    db()->prepare('DELETE FROM lists WHERE id = ?')->execute([$listId]);
    db()->commit();

    respond(['deleted' => true]);
}

/** "replace" gives the list a new private link and "off" leaves it with none. */
function change_list_link(string $id): never
{
    require_admin();
    $listId = find_list($id)['id'];
    $token = match (body()['action'] ?? null) {
        'replace' => new_token(),
        'off' => null,
        default => fail(422, 'action must be replace or off'),
    };

    db()->prepare('UPDATE lists SET token = ? WHERE id = ?')->execute([$token, $listId]);
    respond(present_list(find_list($id)));
}
