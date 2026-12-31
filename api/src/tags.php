<?php

declare(strict_types=1);

// Gift tags: the labels visitors filter lists by. Nothing here reads purchases.

const MAX_TAGS = 10;
const MAX_TAG_LENGTH = 30;

/** The names on a gift, in name order. */
function gift_tags(int $giftId): array
{
    $select = db()->prepare(
        'SELECT t.name FROM gift_tags gt JOIN tags t ON t.id = gt.tag_id WHERE gt.gift_id = ? ORDER BY t.name',
    );
    $select->execute([$giftId]);

    return $select->fetchAll(PDO::FETCH_COLUMN);
}

/** The tags asked for, without repeats, or null when the request does not mention them. */
function tag_names(array $input): ?array
{
    if (!array_key_exists('tags', $input)) {
        return null;
    }
    $tags = $input['tags'];
    if (!is_array($tags) || !array_is_list($tags)) {
        fail(422, 'tags must be a list of names');
    }
    $names = [];
    foreach ($tags as $tag) {
        $name = require_text(['tag' => $tag], 'tag', MAX_TAG_LENGTH);
        $names[mb_strtolower($name)] ??= $name;
    }
    if (count($names) > MAX_TAGS) {
        fail(422, 'A gift can have up to ' . MAX_TAGS . ' tags');
    }

    return array_values($names);
}

/** Gives the gift exactly these tags, making any that are new. Call inside a transaction. */
function set_gift_tags(int $giftId, array $names): void
{
    db()->prepare('DELETE FROM gift_tags WHERE gift_id = ?')->execute([$giftId]);
    // A name already there, in any capitals, keeps its row and first spelling.
    $tag = db()->prepare('INSERT INTO tags (name) VALUES (?) ON DUPLICATE KEY UPDATE id = LAST_INSERT_ID(id)');
    // Ignore: the database may treat two names as one that PHP did not, such as with accents.
    $link = db()->prepare('INSERT IGNORE INTO gift_tags (gift_id, tag_id) VALUES (?, ?)');
    foreach ($names as $name) {
        $tag->execute([$name]);
        $link->execute([$giftId, db()->lastInsertId()]);
    }
}

/** Every tag, with how many gifts have it. */
function all_tags(): array
{
    return db()->query(
        'SELECT t.id, t.name, COUNT(gt.gift_id) AS gifts
         FROM tags t LEFT JOIN gift_tags gt ON gt.tag_id = t.id
         GROUP BY t.id, t.name
         ORDER BY t.name',
    )->fetchAll();
}

/** The id from the path, or 404. */
function find_tag(string $id): int
{
    $select = db()->prepare('SELECT id FROM tags WHERE id = ?');
    $select->execute([path_id($id)]);

    return (int) ($select->fetchColumn() ?: fail(404, 'Not found'));
}

function list_tags(): never
{
    require_admin();
    respond(all_tags());
}

/** Renames a tag on every gift. Taking another tag's name merges the two, if "merge" says so. */
function rename_tag(string $id): never
{
    require_admin();
    $tagId = find_tag($id);
    $input = body();
    $name = require_text($input, 'name', MAX_TAG_LENGTH);

    db()->beginTransaction();
    $other = db()->prepare('SELECT id FROM tags WHERE name = ? AND id <> ? FOR UPDATE');
    $other->execute([$name, $tagId]);
    $into = $other->fetchColumn();
    if ($into !== false) {
        if (($input['merge'] ?? false) !== true) {
            fail(409, 'There is already a tag with that name');
        }
        db()->prepare('INSERT IGNORE INTO gift_tags (gift_id, tag_id) SELECT gift_id, ? FROM gift_tags WHERE tag_id = ?')
            ->execute([$into, $tagId]);
        delete_tag_rows($tagId);
        $tagId = $into;
    }
    db()->prepare('UPDATE tags SET name = ? WHERE id = ?')->execute([$name, $tagId]);
    db()->commit();

    respond(all_tags());
}

/** Takes the tag off every gift and deletes it. */
function delete_tag_rows(int $tagId): void
{
    db()->prepare('DELETE FROM gift_tags WHERE tag_id = ?')->execute([$tagId]);
    db()->prepare('DELETE FROM tags WHERE id = ?')->execute([$tagId]);
}

function remove_tag(string $id): never
{
    require_admin();
    $tagId = find_tag($id);
    db()->beginTransaction();
    delete_tag_rows($tagId);
    db()->commit();

    respond(all_tags());
}
