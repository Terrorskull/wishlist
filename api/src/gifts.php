<?php

declare(strict_types=1);

// Admin handlers for gifts.

/** Gift rows as present_admin_gift() takes them. Add WHERE and ORDER BY. */
const ADMIN_GIFT_SELECT = 'SELECT g.*, p.name AS person_name, p.is_owner
    FROM gifts g JOIN people p ON p.id = g.person_id';

/**
 * The only place admin gift JSON is built. For the owner's own wishes nothing
 * about purchases is read, so nothing about them can leak.
 */
function present_admin_gift(array $gift): array
{
    $json = [
        'id' => $gift['id'],
        'personId' => $gift['person_id'],
        'personName' => $gift['person_name'],
        'isOwnerWish' => (bool) $gift['is_owner'],
        'name' => $gift['name'],
        'quantity' => $gift['quantity'],
        'priority' => $gift['priority'],
        'url' => $gift['url'],
        'secondUrl' => $gift['second_url'],
        'priceCents' => $gift['price_cents'],
        'imageUrl' => $gift['image_url'],
        'notes' => $gift['notes'],
        'removed' => $gift['removed_at'] !== null,
        'tags' => gift_tags($gift['id']),
    ];
    if ($json['isOwnerWish']) {
        return $json;
    }

    $select = db()->prepare(
        'SELECT l.id AS listId, l.title, pu.quantity
         FROM purchases pu JOIN lists l ON l.id = pu.list_id
         WHERE pu.gift_id = ? AND pu.quantity > 0
         ORDER BY l.id',
    );
    $select->execute([$gift['id']]);
    $byList = $select->fetchAll();

    return $json + ['bought' => array_sum(array_column($byList, 'quantity')), 'boughtByList' => $byList];
}

/** The gift with the id from the path, or 404. */
function find_gift(string $id): array
{
    $select = db()->prepare(ADMIN_GIFT_SELECT . ' WHERE g.id = ?');
    $select->execute([path_id($id)]);

    return $select->fetch() ?: fail(404, 'Not found');
}

/** The editable columns from the request. Whose wish it is is not one of them. */
function gift_columns(array $input): array
{
    // Left out of the columns when not sent: a new gift gets the default, an old one keeps its own.
    $priority = optional_int($input, 'priority', 1, 5);

    return ($priority === null ? [] : ['priority' => $priority]) + [
        'name' => require_text($input, 'name', 200),
        'quantity' => require_int($input, 'quantity', 1, 99),
        'url' => optional_url($input, 'url', ['http', 'https']),
        'second_url' => optional_url($input, 'secondUrl', ['http', 'https']),
        'price_cents' => optional_int($input, 'priceCents', 0, 10_000_000),
        'image_url' => optional_image_url($input, 'imageUrl'),
        'notes' => optional_text($input, 'notes', 2000),
    ];
}

/** Inserts a gift and returns its id. The keys of $columns are column names set by this file. */
function insert_gift(array $columns): string
{
    $names = implode(', ', array_keys($columns));
    $marks = implode(', ', array_fill(0, count($columns), '?'));
    db()->prepare("INSERT INTO gifts ($names) VALUES ($marks)")->execute(array_values($columns));

    return db()->lastInsertId();
}

/** Active gifts, or with ?removed=1 the removed ones as well. */
function list_gifts(): never
{
    require_admin();
    $where = ($_GET['removed'] ?? '') === '1' ? '' : ' WHERE g.removed_at IS NULL';
    $gifts = db()->query(ADMIN_GIFT_SELECT . $where . ' ORDER BY g.priority DESC, g.id')->fetchAll();
    respond(array_map(present_admin_gift(...), $gifts));
}

/** The lists a new gift goes on: different ids of lists that are not archived. None when not sent. */
function new_gift_list_ids(array $input): array
{
    $message = 'listIds must be lists that are not archived';
    $listIds = $input['listIds'] ?? [];
    if (!is_array($listIds) || !array_is_list($listIds)) {
        fail(422, $message);
    }
    $active = db()->prepare('SELECT 1 FROM lists WHERE id = ? AND archived_at IS NULL');
    $seen = [];
    foreach ($listIds as $listId) {
        if (!is_int($listId) || isset($seen[$listId])) {
            fail(422, $message);
        }
        $seen[$listId] = true;
        $active->execute([$listId]);
        if ($active->fetchColumn() === false) {
            fail(422, $message);
        }
    }

    return $listIds;
}

/** Adds the gift, and puts it last on each of the lists asked for. */
function create_gift(): never
{
    require_admin();
    $input = body();
    $columns = ['person_id' => require_person_id($input)] + gift_columns($input);
    $listIds = new_gift_list_ids($input);
    $tags = tag_names($input) ?? [];
    // Before the transaction, as fetching can take seconds.
    $columns['image_url'] = own_picture($columns['image_url'], uploads_dir(config()));

    db()->beginTransaction();
    $id = insert_gift($columns);
    set_gift_tags((int) $id, $tags);
    $append = db()->prepare(
        'INSERT INTO list_gifts (list_id, gift_id, position)
         SELECT ?, ?, COALESCE(MAX(position), -1) + 1 FROM list_gifts WHERE list_id = ?',
    );
    foreach ($listIds as $listId) {
        $append->execute([$listId, $id, $listId]);
    }
    db()->commit();

    respond(present_admin_gift(find_gift($id)), 201);
}

function update_gift(string $id): never
{
    require_admin();
    $giftId = find_gift($id)['id'];
    $input = body();
    $columns = gift_columns($input);
    $tags = tag_names($input);
    $columns['image_url'] = own_picture($columns['image_url'], uploads_dir(config()));

    $set = implode(', ', array_map(fn (string $name): string => "$name = ?", array_keys($columns)));
    db()->beginTransaction();
    db()->prepare("UPDATE gifts SET $set WHERE id = ?")->execute([...array_values($columns), $giftId]);
    if ($tags !== null) {
        set_gift_tags($giftId, $tags);
    }
    db()->commit();
    respond(present_admin_gift(find_gift($id)));
}

function remove_gift(string $id): never
{
    require_admin();
    $giftId = find_gift($id)['id'];
    db()->prepare('UPDATE gifts SET removed_at = COALESCE(removed_at, UTC_TIMESTAMP()) WHERE id = ?')
        ->execute([$giftId]);
    respond(present_admin_gift(find_gift($id)));
}

/** Removes every gift asked for, or none when an id is wrong. */
function remove_gifts(): never
{
    require_admin();
    $message = 'giftIds must be different gift ids';
    $giftIds = body()['giftIds'] ?? null;
    if (!is_array($giftIds) || !array_is_list($giftIds) || $giftIds === []) {
        fail(422, $message);
    }
    $exists = db()->prepare('SELECT 1 FROM gifts WHERE id = ?');
    $seen = [];
    foreach ($giftIds as $giftId) {
        if (!is_int($giftId) || isset($seen[$giftId])) {
            fail(422, $message);
        }
        $seen[$giftId] = true;
        $exists->execute([$giftId]);
        if ($exists->fetchColumn() === false) {
            fail(422, $message);
        }
    }

    db()->beginTransaction();
    $remove = db()->prepare('UPDATE gifts SET removed_at = COALESCE(removed_at, UTC_TIMESTAMP()) WHERE id = ?');
    foreach ($giftIds as $giftId) {
        $remove->execute([$giftId]);
    }
    db()->commit();

    respond(['removed' => true]);
}

/**
 * Deletes a removed gift for good, with what was bought of it. The reply and the refusal
 * are the same whether or not anything was.
 */
function delete_gift(string $id): never
{
    require_admin();
    $giftId = find_gift($id)['id'];

    db()->beginTransaction();
    // Must stay the first statement: it takes turns with buyers of this gift, as buy_gift() does.
    $lock = db()->prepare('SELECT removed_at FROM gifts WHERE id = ? FOR UPDATE');
    $lock->execute([$giftId]);
    if ($lock->fetchColumn() === null) {
        fail(409, 'Remove the gift first');
    }
    foreach (['purchases', 'list_gifts', 'gift_tags'] as $table) {
        db()->prepare("DELETE FROM $table WHERE gift_id = ?")->execute([$giftId]);
    }
    db()->prepare('DELETE FROM gifts WHERE id = ?')->execute([$giftId]);
    db()->commit();

    respond(['deleted' => true]);
}

/** Inserts a new, active gift with the same details as this gifts row and returns its id. */
function copy_gift(array $gift): string
{
    $copied = ['person_id', 'name', 'quantity', 'priority', 'url', 'second_url', 'price_cents', 'image_url', 'notes'];

    $id = insert_gift(array_intersect_key($gift, array_flip($copied)));
    db()->prepare('INSERT INTO gift_tags (gift_id, tag_id) SELECT ?, tag_id FROM gift_tags WHERE gift_id = ?')
        ->execute([$id, $gift['id']]);

    return $id;
}

/** A new, active gift with the same details, on no list and with nothing bought. */
function duplicate_gift(string $id): never
{
    require_admin();
    $copy = copy_gift(find_gift($id));
    respond(present_admin_gift(find_gift($copy)), 201);
}
