<?php

declare(strict_types=1);

// Recipient handlers, reached through a list's private link. No login is needed: one is only
// looked for to keep purchases from the admin. Nothing sent from here says which other list
// bought anything.

/** The list behind a private link, or 404. */
function find_shared_list(string $token): array
{
    $select = db()->prepare('SELECT id, title, theme, archived_at, occasion_date FROM lists WHERE token = ?');
    $select->execute([$token]);

    return $select->fetch() ?: fail(404, 'Not found');
}

/** True when the reply must say nothing about purchases: the admin has not asked to see them. */
function hides_purchases(): bool
{
    return !isset($_GET['reveal']) && is_owner_browser();
}

/**
 * The list as its recipient sees it. Gifts are the ones on the list plus the ones
 * bought through it, as saving a list drops the gifts taken off it. When hiding, only
 * the gifts on the list are sent, without counts.
 */
function shared_list(array $list, bool $hide): array
{
    $select = db()->prepare(
        'SELECT g.id, g.name, p.name AS wished_by, g.url, g.second_url, g.price_cents, g.image_url, g.notes, g.quantity, g.priority,
             g.removed_at IS NULL AND lg.gift_id IS NOT NULL AS active,
             COALESCE(mine.quantity, 0) AS mine,
             (SELECT COALESCE(SUM(quantity), 0) FROM purchases WHERE gift_id = g.id) AS bought
         FROM gifts g
         JOIN people p ON p.id = g.person_id
         LEFT JOIN list_gifts lg ON lg.gift_id = g.id AND lg.list_id = ?
         LEFT JOIN purchases mine ON mine.gift_id = g.id AND mine.list_id = ?
         WHERE lg.gift_id IS NOT NULL OR mine.quantity > 0
         ORDER BY active DESC, g.priority DESC, lg.position IS NULL, lg.position, g.id',
    );
    $select->execute([$list['id'], $list['id']]);

    $gifts = [];
    foreach ($select->fetchAll() as $row) {
        // A gift that is no longer offered is only shown to whoever bought it.
        $mine = (int) $row['mine'];
        // Showing it at all would say that it was bought.
        if (!$row['active'] && ($hide || $mine === 0)) {
            continue;
        }
        $gift = [
            'id' => $row['id'],
            'name' => $row['name'],
            'wishedBy' => $row['wished_by'],
            'url' => $row['url'],
            'secondUrl' => $row['second_url'],
            'priceCents' => $row['price_cents'],
            'imageUrl' => $row['image_url'],
            'notes' => $row['notes'],
            'priority' => $row['priority'],
            'removed' => !$row['active'],
            'tags' => gift_tags($row['id']),
        ];
        if ($row['active']) {
            $gift['wanted'] = $row['quantity'];
        }
        if (!$hide) {
            if ($row['active']) {
                $gift['left'] = max(0, $row['quantity'] - (int) $row['bought']);
            }
            $gift['mine'] = $mine;
        }
        $gifts[] = $gift;
    }

    $shared = [
        'title' => $list['title'],
        'theme' => $list['theme'],
        'archived' => $list['archived_at'] !== null,
        'date' => $list['occasion_date'],
        'gifts' => $gifts,
    ];

    return $hide ? $shared + ['hidden' => true] : $shared;
}

function show_shared_list(string $token): never
{
    respond(shared_list(find_shared_list($token), hides_purchases()));
}

/**
 * Sets how many of a gift this list has bought. "was" is the count the page showed,
 * so a repeated or out of date request changes nothing.
 */
function buy_gift(string $token, string $giftId): never
{
    // Before the transaction: a plain read inside it, ahead of the lock, would fix a
    // stale snapshot and let two buyers both take the last one.
    $list = find_shared_list($token);
    if ($list['archived_at'] !== null) {
        fail(409, 'This list is closed');
    }
    $id = path_id($giftId);
    $input = body();
    $mine = require_int($input, 'mine', 0, 99);
    $was = require_int($input, 'was', 0, 99);

    // Every fail() below ends the request, which rolls the transaction back.
    db()->beginTransaction();

    // Must stay the first statement: it makes buyers of one gift take turns.
    $lock = db()->prepare('SELECT quantity, removed_at FROM gifts WHERE id = ? FOR UPDATE');
    $lock->execute([$id]);
    $gift = $lock->fetch() ?: fail(404, 'Not found');

    // The list may have been archived or its link changed during the wait. A locking read
    // sees the latest row and leaves the snapshot for the counts below unset.
    $again = db()->prepare('SELECT id, title, theme, archived_at, occasion_date FROM lists WHERE id = ? AND token = ? LOCK IN SHARE MODE');
    $again->execute([$list['id'], $token]);
    $list = $again->fetch() ?: fail(404, 'Not found');
    if ($list['archived_at'] !== null) {
        fail(409, 'This list is closed');
    }

    $select = db()->prepare(
        'SELECT
             EXISTS (SELECT 1 FROM list_gifts WHERE list_id = ? AND gift_id = ?) AS on_list,
             (SELECT quantity FROM purchases WHERE list_id = ? AND gift_id = ?) AS mine,
             (SELECT COALESCE(SUM(quantity), 0) FROM purchases WHERE gift_id = ?) AS bought',
    );
    $select->execute([$list['id'], $id, $list['id'], $id, $id]);
    $now = $select->fetch();

    if (!$now['on_list'] && $now['mine'] === null) {
        fail(404, 'Not found');
    }
    $current = (int) $now['mine'];
    if ($was !== $current) {
        fail(409, 'This list has changed');
    }
    if ($mine > $current) {
        $active = $now['on_list'] && $gift['removed_at'] === null;
        $left = max(0, $gift['quantity'] - (int) $now['bought']);
        if (!$active || $mine - $current > $left) {
            fail(409, 'Not that many left');
        }
    }

    db()->prepare(
        'INSERT INTO purchases (list_id, gift_id, quantity) VALUES (?, ?, ?)
         ON DUPLICATE KEY UPDATE quantity = VALUES(quantity)',
    )->execute([$list['id'], $id, $mine]);
    db()->commit();

    respond(shared_list($list, hides_purchases()));
}
