<?php

declare(strict_types=1);

namespace Tests\Api;

use PHPUnit\Framework\Attributes\DataProvider;
use Tests\Api\Support\ApiTestCase;

final class GiftsTest extends ApiTestCase
{
    public static function routes(): array
    {
        return [
            'list' => ['GET', '/admin/gifts'],
            'list removed' => ['GET', '/admin/gifts?removed=1'],
            'create' => ['POST', '/admin/gifts'],
            'update' => ['POST', '/admin/gifts/1'],
            'remove' => ['POST', '/admin/gifts/1/remove'],
            'duplicate' => ['POST', '/admin/gifts/1/duplicate'],
        ];
    }

    #[DataProvider('routes')]
    public function testRequiresLogin(string $method, string $path): void
    {
        self::assertSame(401, $this->request($method, $path)['status']);
    }

    public function testCreateReturnsEveryField(): void
    {
        $this->login();
        $person = $this->addPerson();
        $fields = [
            'name' => 'Teapot',
            'quantity' => 2,
            'url' => 'https://shop.example/teapot?colour=red&size=2',
            'secondUrl' => 'http://other.example/teapot',
            'priceCents' => 1999,
            'imageUrl' => 'https://shop.example/teapot.png',
            'notes' => "The red one.\nNot the blue one.",
        ];

        $gift = $this->createGift($person, $fields);

        self::assertSame([
            'id' => $gift['id'],
            'personId' => $person,
            'personName' => 'Grandma',
            'isOwnerWish' => false,
            ...array_slice($fields, 0, 2),
            'priority' => 3,
            ...array_slice($fields, 2),
            'removed' => false,
            'tags' => [],
            'bought' => 0,
            'boughtByList' => [],
        ], $gift);
        self::assertSame([$gift], $this->request('GET', '/admin/gifts')['body']);
    }

    public function testEmptyOptionalStringsBecomeNull(): void
    {
        $this->login();

        $gift = $this->createGift($this->ownerId(), ['url' => '', 'secondUrl' => ' ', 'imageUrl' => '  ', 'notes' => '']);

        foreach (['url', 'secondUrl', 'priceCents', 'imageUrl', 'notes'] as $field) {
            self::assertNull($gift[$field], $field);
        }
    }

    public function testAcceptsValuesAtTheLimits(): void
    {
        $this->login();
        $fields = [
            'name' => str_repeat('é', 200),
            'quantity' => 99,
            'url' => 'http://shop.example/' . str_repeat('a', 1980),
            'priceCents' => 10_000_000,
            'notes' => str_repeat('🎄', 2000),
        ];

        $gift = $this->createGift($this->ownerId(), $fields);

        foreach ($fields as $field => $value) {
            self::assertSame($value, $gift[$field], $field);
        }
        self::assertSame(0, $this->createGift($this->ownerId(), ['priceCents' => 0])['priceCents']);
    }

    public static function badInput(): array
    {
        return [
            'blank name' => [['name' => '   ']],
            'missing name' => [['name' => null]],
            'long name' => [['name' => str_repeat('a', 201)]],
            'quantity 0' => [['quantity' => 0]],
            'quantity 100' => [['quantity' => 100]],
            'quantity 1.5' => [['quantity' => 1.5]],
            'quantity as text' => [['quantity' => '2']],
            'missing quantity' => [['quantity' => null]],
            'javascript url' => [['url' => 'javascript:alert(1)']],
            'data url' => [['url' => 'data:text/html,x']],
            'url without host' => [['url' => 'https://']],
            'url with a space' => [['url' => 'https://shop.example/a b']],
            'long url' => [['url' => 'https://shop.example/' . str_repeat('a', 1980)]],
            'url not a string' => [['url' => ['https://shop.example']]],
            'javascript second url' => [['secondUrl' => 'javascript:alert(1)']],
            'long second url' => [['secondUrl' => 'https://shop.example/' . str_repeat('a', 1980)]],
            'http image' => [['imageUrl' => 'http://x/y.png']],
            'negative price' => [['priceCents' => -1]],
            'huge price' => [['priceCents' => 10_000_001]],
            'fractional price' => [['priceCents' => 19.99]],
            'long notes' => [['notes' => str_repeat('a', 2001)]],
        ];
    }

    #[DataProvider('badInput')]
    public function testRejectsBadInput(array $bad): void
    {
        $this->login();
        $gift = $this->createGift($this->ownerId());
        $input = $bad + ['name' => 'Mug', 'quantity' => 1];

        $created = $this->request('POST', '/admin/gifts', $input + ['personId' => $this->ownerId()]);
        $updated = $this->request('POST', "/admin/gifts/{$gift['id']}", $input);

        self::assertSame(422, $created['status']);
        self::assertIsString($created['body']['error']);
        self::assertSame(422, $updated['status']);
        self::assertSame([$gift], $this->request('GET', '/admin/gifts')['body']);
    }

    public function testCreateNeedsAnExistingPerson(): void
    {
        $this->login();

        foreach ([[], ['personId' => 999999], ['personId' => (string) $this->ownerId()]] as $person) {
            $response = $this->request('POST', '/admin/gifts', $person + ['name' => 'Mug', 'quantity' => 1]);
            self::assertSame(422, $response['status']);
        }
    }

    public function testTextRoundTrips(): void
    {
        $this->login();
        $name = "Nana's <b>mug</b> 🎄";

        $gift = $this->createGift($this->ownerId(), ['name' => $name, 'notes' => $name]);
        $read = $this->request('GET', '/admin/gifts')['body'][0];

        self::assertSame($name, $gift['name']);
        self::assertSame($name, $read['name']);
        self::assertSame($name, $read['notes']);
    }

    public function testUpdateReplacesTheFields(): void
    {
        $this->login();
        $gift = $this->createGift($this->ownerId(), ['notes' => 'Old', 'priceCents' => 500]);

        $updated = $this->request('POST', "/admin/gifts/{$gift['id']}", ['name' => 'Cup', 'quantity' => 1]);

        self::assertSame(200, $updated['status']);
        self::assertSame(['name' => 'Cup', 'quantity' => 1, 'priceCents' => null, 'notes' => null], [
            'name' => $updated['body']['name'],
            'quantity' => $updated['body']['quantity'],
            'priceCents' => $updated['body']['priceCents'],
            'notes' => $updated['body']['notes'],
        ]);
        self::assertSame([$updated['body']], $this->request('GET', '/admin/gifts')['body']);
    }

    public function testPersonIdCannotChange(): void
    {
        $this->login();
        $person = $this->addPerson();
        $gift = $this->createGift($person);

        $updated = $this->request('POST', "/admin/gifts/{$gift['id']}", [
            'personId' => $this->ownerId(),
            'name' => 'Mug',
            'quantity' => 3,
        ]);

        self::assertSame(200, $updated['status']);
        self::assertSame($person, $updated['body']['personId']);
        self::assertSame($person, $this->request('GET', '/admin/gifts')['body'][0]['personId']);
    }

    public function testRemoveHidesFromDefaultListing(): void
    {
        $this->login();
        $kept = $this->createGift($this->ownerId());
        $gift = $this->createGift($this->ownerId());

        $removed = $this->request('POST', "/admin/gifts/{$gift['id']}/remove");

        self::assertSame(200, $removed['status']);
        self::assertTrue($removed['body']['removed']);
        self::assertSame([$kept], $this->request('GET', '/admin/gifts')['body']);
        self::assertSame([$kept, $removed['body']], $this->request('GET', '/admin/gifts?removed=1')['body']);
    }

    public function testDuplicateStartsFresh(): void
    {
        $this->login();
        $gift = $this->createGift($this->addPerson(), [
            'url' => 'https://shop.example/mug',
            'secondUrl' => 'https://other.example/mug',
            'priceCents' => 500,
        ]);
        $this->buy($gift['id'], 2);
        $this->request('POST', "/admin/gifts/{$gift['id']}/remove");

        $copy = $this->request('POST', "/admin/gifts/{$gift['id']}/duplicate");

        self::assertSame(201, $copy['status']);
        self::assertNotSame($gift['id'], $copy['body']['id']);
        // Everything but the id is as it was before the purchase and the removal.
        self::assertSame(['id' => $copy['body']['id']] + $gift, $copy['body']);
        $onLists = $this->db()->prepare('SELECT COUNT(*) FROM list_gifts WHERE gift_id = ?');
        $onLists->execute([$copy['body']['id']]);
        self::assertSame(0, (int) $onLists->fetchColumn());
    }

    public function testANewGiftCanGoOnLists(): void
    {
        $this->login();
        $used = $this->addList([$this->addGift()], 'Used')['id'];
        $empty = $this->addList([], 'Empty')['id'];

        $gift = $this->createGift($this->ownerId(), ['listIds' => [$used, $empty]]);

        $rows = $this->db()->prepare('SELECT list_id, position FROM list_gifts WHERE gift_id = ? ORDER BY list_id');
        $rows->execute([$gift['id']]);
        self::assertSame(
            [['list_id' => $used, 'position' => 1], ['list_id' => $empty, 'position' => 0]],
            $rows->fetchAll(),
        );
    }

    public static function badListIds(): array
    {
        return [
            'unknown' => [[999999]],
            'archived' => ['archived'],
            'repeated' => ['repeated'],
            'text' => [['1']],
            'not a list' => [['a' => 1]],
        ];
    }

    #[DataProvider('badListIds')]
    public function testBadListIdsCreateNothing(array|string $listIds): void
    {
        $this->login();
        $list = $this->addList([])['id'];
        if ($listIds === 'archived') {
            $this->db()->exec("UPDATE lists SET archived_at = UTC_TIMESTAMP() WHERE id = $list");
            $listIds = [$list];
        } elseif ($listIds === 'repeated') {
            $listIds = [$list, $list];
        }

        $response = $this->request('POST', '/admin/gifts', [
            'personId' => $this->ownerId(),
            'name' => 'Mug',
            'quantity' => 1,
            'listIds' => $listIds,
        ]);

        self::assertSame(422, $response['status']);
        self::assertSame(['error' => 'listIds must be lists that are not archived'], $response['body']);
        self::assertSame(0, (int) $this->db()->query('SELECT COUNT(*) FROM gifts')->fetchColumn());
    }

    public function testEditingIgnoresListIds(): void
    {
        $this->login();
        $gift = $this->createGift($this->ownerId());
        $list = $this->addList([])['id'];

        $updated = $this->request('POST', "/admin/gifts/{$gift['id']}", [
            'name' => 'Cup',
            'quantity' => 1,
            'listIds' => [$list],
        ]);

        self::assertSame(200, $updated['status']);
        self::assertSame(0, (int) $this->db()->query('SELECT COUNT(*) FROM list_gifts')->fetchColumn());
    }

    public function testUnknownGiftIs404(): void
    {
        $this->login();
        $id = $this->createGift($this->ownerId())['id'];

        foreach (['999999', "{$id}abc"] as $unknown) {
            foreach (['', '/remove', '/duplicate'] as $action) {
                $response = $this->request('POST', "/admin/gifts/$unknown$action", ['name' => 'Cup', 'quantity' => 1]);
                self::assertSame(404, $response['status'], "$unknown$action");
            }
        }
    }
}
