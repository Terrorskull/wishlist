<?php

declare(strict_types=1);

namespace Tests\Api;

use Tests\Api\Support\ApiTestCase;

final class PublicTest extends ApiTestCase
{
    private function publish(int $listId, int $public = 1): void
    {
        $this->db()->prepare('UPDATE lists SET is_public = ? WHERE id = ?')->execute([$public, $listId]);
    }

    public function testOnlyPublishedListsThatAreNotArchivedAreShown(): void
    {
        $private = $this->addList([], 'Private');
        $public = $this->addList([], 'All year');
        $archived = $this->addList([], 'Old');
        $this->publish($public['id']);
        $this->publish($archived['id']);
        $this->db()->exec("UPDATE lists SET archived_at = UTC_TIMESTAMP() WHERE id = {$archived['id']}");

        $all = $this->request('GET', '/public/lists');

        self::assertSame(200, $all['status']);
        self::assertSame(['All year'], array_column($all['body'], 'title'));
        foreach ([$private['id'], $archived['id'], 999999, 'abc'] as $id) {
            self::assertSame(404, $this->request('GET', "/public/lists/$id")['status']);
        }
    }

    public function testAPublicListSaysNothingAboutPurchasesOrItsLink(): void
    {
        $gift = $this->addGift();
        $list = $this->addList([$gift], 'All year');
        $this->publish($list['id']);
        $before = $this->request('GET', "/public/lists/{$list['id']}")['body'];

        $this->db()->exec("INSERT INTO purchases (list_id, gift_id, quantity) VALUES ({$list['id']}, $gift, 1)");
        $after = $this->request('GET', "/public/lists/{$list['id']}");

        self::assertSame($before, $after['body']);
        self::assertSame(['id', 'title', 'theme', 'wishers', 'date', 'gifts'], array_keys($after['body']));
        self::assertSame(
            ['id', 'name', 'wishedBy', 'url', 'secondUrl', 'priceCents', 'imageUrl', 'notes', 'priority', 'wanted', 'tags'],
            array_keys($after['body']['gifts'][0]),
        );
        self::assertStringNotContainsString($list['token'], json_encode([$after, $this->request('GET', '/public/lists')]));
    }

    public function testNothingCanBeChangedThroughThePublicAddresses(): void
    {
        $gift = $this->addGift();
        $list = $this->addList([$gift]);
        $this->publish($list['id']);

        foreach (["/public/lists/{$list['id']}", "/public/lists/{$list['id']}/gifts/$gift"] as $path) {
            self::assertSame(404, $this->request('POST', $path, ['mine' => 1, 'was' => 0])['status']);
        }
        // The list's id is not its private link.
        self::assertSame(404, $this->request('POST', "/list/{$list['id']}/gifts/$gift", ['mine' => 1, 'was' => 0])['status']);
        self::assertSame(0, (int) $this->db()->query('SELECT COUNT(*) FROM purchases')->fetchColumn());
    }

    public function testTheOwnerChoosesWhichListsArePublic(): void
    {
        $this->login();
        $person = $this->addPerson();
        $made = $this->request('POST', '/admin/lists', ['title' => 'A', 'personId' => $person])['body'];
        self::assertFalse($made['public']);

        $path = "/admin/lists/{$made['id']}";
        $details = ['title' => 'A', 'personId' => $person];
        self::assertTrue($this->request('POST', $path, $details + ['public' => true])['body']['public']);
        // A save that says nothing about it leaves it as it is.
        self::assertTrue($this->request('POST', $path, $details)['body']['public']);
        foreach ([1, 'true', null] as $wrong) {
            self::assertSame(422, $this->request('POST', $path, $details + ['public' => $wrong])['status']);
        }
        self::assertFalse($this->request('POST', $path, $details + ['public' => false])['body']['public']);
    }

    public function testSendsTheOccasionDateOfAPublicList(): void
    {
        $list = $this->addList([$this->addGift()]);
        $this->db()->exec("UPDATE lists SET is_public = 1, occasion_date = '2027-12-25'");

        self::assertSame('2027-12-25', $this->request('GET', "/public/lists/{$list['id']}")['body']['date']);
    }

    public function testSendsBothStoreLinksOfAPublicGift(): void
    {
        $list = $this->addList([$this->addGift()]);
        $this->db()->exec('UPDATE lists SET is_public = 1');
        $this->db()->exec("UPDATE gifts SET second_url = 'https://other.example/mug'");

        $gift = $this->request('GET', "/public/lists/{$list['id']}")['body']['gifts'][0];

        self::assertSame('https://other.example/mug', $gift['secondUrl']);
    }
}
