<?php

declare(strict_types=1);

namespace Tests\Api;

use PHPUnit\Framework\Attributes\DataProvider;
use Tests\Api\Support\ApiTestCase;

final class ListsTest extends ApiTestCase
{
    public static function routes(): array
    {
        return [
            ['GET', '/admin/lists'],
            ['POST', '/admin/lists'],
            ['GET', '/admin/lists/1'],
            ['POST', '/admin/lists/1'],
            ['POST', '/admin/lists/1/gifts'],
            ['POST', '/admin/lists/1/archive'],
            ['POST', '/admin/lists/1/link'],
        ];
    }

    #[DataProvider('routes')]
    public function testRequiresLogin(string $method, string $path): void
    {
        self::assertSame(401, $this->request($method, $path)['status']);
    }

    public function testNewListHasThirtyTwoHexToken(): void
    {
        $this->login();
        $person = $this->addPerson();

        $list = $this->createList($person, '  Christmas  ');

        self::assertSame(['id', 'title', 'theme', 'public', 'personId', 'personName', 'token', 'archived'], array_keys($list));
        self::assertSame(['Christmas', $person, 'Grandma', false], [
            $list['title'], $list['personId'], $list['personName'], $list['archived'],
        ]);
        self::assertMatchesRegularExpression('/^[0-9a-f]{32}$/D', $list['token']);
        self::assertNotSame($list['token'], $this->createList($person)['token']);
    }

    public function testListsAllListsAndOne(): void
    {
        $this->login();
        $first = $this->createList($this->addPerson(), 'First');
        $second = $this->createList($this->ownerId(), 'Second');

        self::assertSame([$first, $second], $this->request('GET', '/admin/lists')['body']);
        self::assertSame($first + ['gifts' => []], $this->request('GET', "/admin/lists/{$first['id']}")['body']);
    }

    public function testUpdatesTitleAndRecipient(): void
    {
        $this->login();
        $list = $this->createList($this->ownerId());
        $person = $this->addPerson();

        $response = $this->request('POST', "/admin/lists/{$list['id']}", ['title' => 'Birthday', 'personId' => $person]);

        self::assertSame(200, $response['status']);
        self::assertSame(
            array_replace($list, ['title' => 'Birthday', 'personId' => $person, 'personName' => 'Grandma']),
            $response['body'],
        );
    }

    public static function badFields(): array
    {
        return [
            'no title' => [['title' => null]],
            'blank title' => [['title' => '  ']],
            'long title' => [['title' => str_repeat('a', 201)]],
            'no person' => [['personId' => null]],
            'unknown person' => [['personId' => 999999]],
            'person as text' => [['personId' => '1']],
        ];
    }

    #[DataProvider('badFields')]
    public function testRefusesBadFields(array $change): void
    {
        $this->login();
        $list = $this->createList($this->ownerId());
        $fields = $change + ['title' => 'Birthday', 'personId' => $this->ownerId()];

        self::assertSame(422, $this->request('POST', '/admin/lists', $fields)['status']);
        self::assertSame(422, $this->request('POST', "/admin/lists/{$list['id']}", $fields)['status']);
        self::assertSame([$list], $this->request('GET', '/admin/lists')['body']);
    }

    public function testUnknownListIsNotFound(): void
    {
        $this->login();

        foreach (['999999', '1abc'] as $id) {
            self::assertSame(404, $this->request('GET', "/admin/lists/$id")['status']);
            self::assertSame(404, $this->request('POST', "/admin/lists/$id")['status']);
            self::assertSame(404, $this->request('POST', "/admin/lists/$id/gifts", ['giftIds' => []])['status']);
            self::assertSame(404, $this->request('POST', "/admin/lists/$id/archive", ['archived' => true])['status']);
            self::assertSame(404, $this->request('POST', "/admin/lists/$id/link", ['action' => 'off'])['status']);
        }
    }

    public function testSetGiftsKeepsOrder(): void
    {
        $this->login();
        $list = $this->createList($this->ownerId());
        $ids = array_map(fn (): int => $this->createGift($this->ownerId())['id'], range(1, 3));
        $order = [$ids[2], $ids[0], $ids[1]];

        $response = $this->setGifts($list['id'], $order);

        self::assertSame(200, $response['status']);
        self::assertSame($order, array_column($response['body']['gifts'], 'id'));
        self::assertSame($response['body'], $this->request('GET', "/admin/lists/{$list['id']}")['body']);

        self::assertSame([$ids[1]], array_column($this->setGifts($list['id'], [$ids[1]])['body']['gifts'], 'id'));
        self::assertSame([], $this->setGifts($list['id'], [])['body']['gifts']);
    }

    public static function badGiftIds(): array
    {
        return [
            'unknown' => ['unknown'],
            'removed' => ['removed'],
            'repeated' => ['repeated'],
            'text' => ['text'],
            'not a list' => ['object'],
            'missing' => ['missing'],
        ];
    }

    #[DataProvider('badGiftIds')]
    public function testSetGiftsRejectsUnknownOrRemovedGift(string $kind): void
    {
        $this->login();
        $list = $this->createList($this->ownerId());
        $kept = $this->createGift($this->ownerId())['id'];
        $other = $this->createGift($this->ownerId())['id'];
        $this->setGifts($list['id'], [$kept]);
        if ($kind === 'removed') {
            $this->request('POST', "/admin/gifts/$other/remove");
        }
        $giftIds = match ($kind) {
            'unknown' => [$other, 999999],
            'removed' => [$other],
            'repeated' => [$other, $other],
            'text' => [(string) $other],
            'object' => ['a' => $other],
            'missing' => null,
        };

        $response = $this->request('POST', "/admin/lists/{$list['id']}/gifts", ['giftIds' => $giftIds]);

        self::assertSame(422, $response['status']);
        $gifts = $this->request('GET', "/admin/lists/{$list['id']}")['body']['gifts'];
        self::assertSame([$kept], array_column($gifts, 'id'));
    }

    public function testDetailOmitsRemovedGifts(): void
    {
        $this->login();
        $list = $this->createList($this->ownerId());
        $first = $this->createGift($this->ownerId())['id'];
        $second = $this->createGift($this->ownerId())['id'];
        $this->setGifts($list['id'], [$first, $second]);

        $this->request('POST', "/admin/gifts/$first/remove");

        $gifts = $this->request('GET', "/admin/lists/{$list['id']}")['body']['gifts'];
        self::assertSame([$second], array_column($gifts, 'id'));
    }

    public function testReplaceLinkChangesToken(): void
    {
        $this->login();
        $list = $this->createList($this->ownerId());

        $response = $this->link($list['id'], 'replace');

        self::assertSame(200, $response['status']);
        self::assertMatchesRegularExpression('/^[0-9a-f]{32}$/D', $response['body']['token']);
        self::assertNotSame($list['token'], $response['body']['token']);
    }

    public function testOffNullsToken(): void
    {
        $this->login();
        $list = $this->createList($this->ownerId());

        $response = $this->link($list['id'], 'off');

        self::assertSame(200, $response['status']);
        self::assertSame(array_replace($list, ['token' => null]), $response['body']);
        // Replacing turns the link on again.
        self::assertNotNull($this->link($list['id'], 'replace')['body']['token']);
    }

    public function testRefusesUnknownLinkAction(): void
    {
        $this->login();
        $list = $this->createList($this->ownerId());

        self::assertSame(422, $this->link($list['id'], 'on')['status']);
        self::assertSame(422, $this->request('POST', "/admin/lists/{$list['id']}/link")['status']);
        self::assertSame([$list], $this->request('GET', '/admin/lists')['body']);
    }

    public function testArchiveToggles(): void
    {
        $this->login();
        $list = $this->createList($this->ownerId());
        $path = "/admin/lists/{$list['id']}/archive";

        $archived = $this->request('POST', $path, ['archived' => true]);
        self::assertSame(200, $archived['status']);
        self::assertSame(array_replace($list, ['archived' => true]), $archived['body']);

        self::assertSame($list, $this->request('POST', $path, ['archived' => false])['body']);
        self::assertSame(422, $this->request('POST', $path, ['archived' => 1])['status']);
        self::assertSame(422, $this->request('POST', $path)['status']);
    }

    public function testRemovingBoughtGiftFromListKeepsPurchaseRow(): void
    {
        $this->login();
        $gift = $this->createGift($this->addPerson())['id'];
        $listId = $this->buy($gift, 2);

        self::assertSame(200, $this->setGifts($listId, [])['status']);

        self::assertSame(
            [['list_id' => $listId, 'gift_id' => $gift, 'quantity' => 2]],
            $this->db()->query('SELECT * FROM purchases')->fetchAll(),
        );
    }

    private function createList(int $personId, string $title = 'Christmas'): array
    {
        $response = $this->request('POST', '/admin/lists', ['title' => $title, 'personId' => $personId]);
        self::assertSame(201, $response['status']);

        return $response['body'];
    }

    private function setGifts(int $listId, array $giftIds): array
    {
        return $this->request('POST', "/admin/lists/$listId/gifts", ['giftIds' => $giftIds]);
    }

    private function link(int $listId, string $action): array
    {
        return $this->request('POST', "/admin/lists/$listId/link", ['action' => $action]);
    }

    public function testAListHasAThemeThatCanBeChanged(): void
    {
        $this->login();
        $person = $this->addPerson();

        $made = $this->request('POST', '/admin/lists', ['title' => 'Party', 'personId' => $person])['body'];
        self::assertSame('lights', $made['theme']);

        $path = "/admin/lists/{$made['id']}";
        $changed = $this->request('POST', $path, ['title' => 'Party', 'personId' => $person, 'theme' => 'birthday']);
        self::assertSame('birthday', $changed['body']['theme']);
        self::assertSame('birthday', $this->request('GET', "/list/{$made['token']}")['body']['theme']);

        // A save that names no theme keeps the one the list has.
        $kept = $this->request('POST', $path, ['title' => 'Party 2', 'personId' => $person]);
        self::assertSame('birthday', $kept['body']['theme']);
    }

    public function testAnUnknownThemeIsRefused(): void
    {
        $this->login();
        $person = $this->addPerson();

        foreach (['neon', 'LIGHTS', 3, ['wrap']] as $theme) {
            $reply = $this->request('POST', '/admin/lists', ['title' => 'A', 'personId' => $person, 'theme' => $theme]);
            self::assertSame(422, $reply['status']);
        }
    }
}
