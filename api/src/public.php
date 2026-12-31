<?php

declare(strict_types=1);

// The front page: lists the owner has marked public, for anyone to look at. View only.
// Purchases are never read here, so neither a stranger nor the person whose wishes these are
// can learn or change anything about them. Private links are never sent.

/** A list is public only while it is marked so and not archived. */
const PUBLIC_WHERE = 'is_public = 1 AND archived_at IS NULL';

/** The list's gifts that are still wanted, in the order shown. */
function public_gifts(int $listId): array
{
    $select = db()->prepare(
        'SELECT g.id, g.name, p.name AS wished_by, g.url, g.second_url, g.price_cents, g.image_url, g.notes, g.quantity, g.priority
         FROM list_gifts lg
         JOIN gifts g ON g.id = lg.gift_id
         JOIN people p ON p.id = g.person_id
         WHERE lg.list_id = ? AND g.removed_at IS NULL
         ORDER BY g.priority DESC, lg.position, g.id',
    );
    $select->execute([$listId]);

    return array_map(fn (array $row): array => [
        'id' => $row['id'],
        'name' => $row['name'],
        'wishedBy' => $row['wished_by'],
        'url' => $row['url'],
        'secondUrl' => $row['second_url'],
        'priceCents' => $row['price_cents'],
        'imageUrl' => $row['image_url'],
        'notes' => $row['notes'],
        'priority' => $row['priority'],
        'wanted' => $row['quantity'],
        'tags' => gift_tags($row['id']),
    ], $select->fetchAll());
}

/** What a list is called, how it looks and whose wishes are on it. */
function public_summary(array $list, array $gifts): array
{
    return [
        'id' => $list['id'],
        'title' => $list['title'],
        'theme' => $list['theme'],
        'wishers' => array_values(array_unique(array_column($gifts, 'wishedBy'))),
    ];
}

function public_lists(): never
{
    $lists = db()->query('SELECT id, title, theme FROM lists WHERE ' . PUBLIC_WHERE . ' ORDER BY id')->fetchAll();
    respond(array_map(fn (array $list): array => public_summary($list, public_gifts($list['id'])), $lists));
}

function public_list(string $id): never
{
    $select = db()->prepare('SELECT id, title, theme, occasion_date FROM lists WHERE id = ? AND ' . PUBLIC_WHERE);
    $select->execute([path_id($id)]);
    $list = $select->fetch() ?: fail(404, 'Not found');
    $gifts = public_gifts($list['id']);

    respond(public_summary($list, $gifts) + ['date' => $list['occasion_date'], 'gifts' => $gifts]);
}
