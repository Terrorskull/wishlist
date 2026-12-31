<?php

declare(strict_types=1);

// Admin handlers for the people gifts are for.

function present_person(array $person): array
{
    return [
        'id' => $person['id'],
        'name' => $person['name'],
        'isOwner' => (bool) $person['is_owner'],
        'deletable' => is_deletable($person),
    ];
}

/** Not the owner, and with no gifts (removed ones included) and no lists. */
function is_deletable(array $person): bool
{
    if ($person['is_owner']) {
        return false;
    }
    $used = db()->prepare(
        'SELECT EXISTS (SELECT 1 FROM gifts WHERE person_id = ?) OR EXISTS (SELECT 1 FROM lists WHERE person_id = ?)',
    );
    $used->execute([$person['id'], $person['id']]);

    return !$used->fetchColumn();
}

function find_person(int $id): ?array
{
    $select = db()->prepare('SELECT id, name, is_owner FROM people WHERE id = ?');
    $select->execute([$id]);

    return $select->fetch() ?: null;
}

/** The id of an existing person from the request, or 422. */
function require_person_id(array $input): int
{
    $id = $input['personId'] ?? null;
    if (!is_int($id) || find_person($id) === null) {
        fail(422, 'personId must be an existing person');
    }

    return $id;
}

function list_people(): never
{
    require_admin();
    $people = db()->query('SELECT id, name, is_owner FROM people ORDER BY is_owner DESC, name, id')->fetchAll();
    respond(array_map(present_person(...), $people));
}

function create_person(): never
{
    require_admin();
    $name = require_text(body(), 'name', 100);
    db()->prepare('INSERT INTO people (name) VALUES (?)')->execute([$name]);
    respond(present_person(find_person((int) db()->lastInsertId())), 201);
}

function rename_person(string $id): never
{
    require_admin();
    $person = find_person(path_id($id)) ?? fail(404, 'Not found');
    $person['name'] = require_text(body(), 'name', 100);
    db()->prepare('UPDATE people SET name = ? WHERE id = ?')->execute([$person['name'], $person['id']]);
    respond(present_person($person));
}

function delete_person(string $id): never
{
    require_admin();
    $person = find_person(path_id($id)) ?? fail(404, 'Not found');
    if (!is_deletable($person)) {
        fail(409, 'This person cannot be deleted');
    }
    db()->prepare('DELETE FROM people WHERE id = ?')->execute([$person['id']]);
    respond(['deleted' => true]);
}
