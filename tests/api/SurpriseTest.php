<?php

declare(strict_types=1);

namespace Tests\Api;

use Tests\Api\Support\ApiTestCase;

/** The owner must never learn what was bought for them. */
final class SurpriseTest extends ApiTestCase
{
    private const BASE_FIELDS = [
        'id', 'personId', 'personName', 'isOwnerWish', 'name', 'quantity',
        'url', 'priceCents', 'imageUrl', 'notes', 'removed',
    ];

    private function assertBaseFieldsOnly(array $gift): void
    {
        self::assertTrue($gift['isOwnerWish']);
        self::assertSame(self::BASE_FIELDS, array_keys($gift));
    }

    public function testOwnerGiftNeverExposesPurchases(): void
    {
        $this->login();
        $created = $this->createGift($this->ownerId());
        $this->assertBaseFieldsOnly($created);
        $other = $this->createGift($this->ownerId());
        $id = $created['id'];
        $before = $this->request('GET', '/admin/gifts')['body'];
        $this->buy($id, 2);
        $this->buy($id, 1, 'Birthday');

        $list = $this->request('GET', '/admin/gifts');
        self::assertSame(200, $list['status']);
        // Buying changes nothing at all, ordering included.
        self::assertSame($before, $list['body']);

        $updated = $this->request('POST', "/admin/gifts/$id", ['name' => 'Mug', 'quantity' => 1]);
        self::assertSame(200, $updated['status']);
        $this->assertBaseFieldsOnly($updated['body']);
        self::assertSame(1, $updated['body']['quantity']);

        $removed = $this->request('POST', "/admin/gifts/$id/remove");
        self::assertSame(200, $removed['status']);
        $this->assertBaseFieldsOnly($removed['body']);

        $all = $this->request('GET', '/admin/gifts?removed=1');
        self::assertSame(200, $all['status']);
        self::assertSame([$id, $other['id']], array_column($all['body'], 'id'));
        array_walk($all['body'], $this->assertBaseFieldsOnly(...));

        $copy = $this->request('POST', "/admin/gifts/$id/duplicate");
        self::assertSame(201, $copy['status']);
        $this->assertBaseFieldsOnly($copy['body']);
    }

    public function testOtherPersonsGiftShowsCountByList(): void
    {
        $this->login();
        $gift = $this->createGift($this->addPerson());
        $listId = $this->buy($gift['id'], 2, 'Christmas 2027, for Grandma');

        $listed = $this->request('GET', '/admin/gifts')['body'][0];

        self::assertSame(2, $listed['bought']);
        self::assertSame(
            [['listId' => $listId, 'title' => 'Christmas 2027, for Grandma', 'quantity' => 2]],
            $listed['boughtByList'],
        );
    }

    public function testCountAddsUpListsAndSkipsUndonePurchases(): void
    {
        $this->login();
        $gift = $this->createGift($this->addPerson());
        $first = $this->buy($gift['id'], 1, 'First');
        $this->buy($gift['id'], 0, 'Undone');
        $second = $this->buy($gift['id'], 2, 'Second');

        $listed = $this->request('GET', '/admin/gifts')['body'][0];

        self::assertSame(3, $listed['bought']);
        self::assertSame([$first, $second], array_column($listed['boughtByList'], 'listId'));
    }
}
