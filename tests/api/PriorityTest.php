<?php

declare(strict_types=1);

namespace Tests\Api;

use PHPUnit\Framework\Attributes\DataProvider;
use Tests\Api\Support\ApiTestCase;

/** Priority runs from 5 (highest) to 1 (lowest), and gifts are listed highest first. */
final class PriorityTest extends ApiTestCase
{
    public function testDefaultsToMediumAndCanBeSet(): void
    {
        $this->login();

        self::assertSame(3, $this->createGift($this->ownerId())['priority']);
        foreach ([1, 5] as $priority) {
            self::assertSame($priority, $this->createGift($this->ownerId(), ['priority' => $priority])['priority']);
        }
    }

    public function testUpdateChangesItOrLeavesIt(): void
    {
        $this->login();
        $id = $this->createGift($this->ownerId(), ['priority' => 4])['id'];
        $fields = ['name' => 'Mug', 'quantity' => 1];

        self::assertSame(4, $this->request('POST', "/admin/gifts/$id", $fields)['body']['priority']);
        self::assertSame(1, $this->request('POST', "/admin/gifts/$id", $fields + ['priority' => 1])['body']['priority']);
        self::assertSame(1, $this->request('GET', '/admin/gifts')['body'][0]['priority']);
    }

    public static function badPriorities(): array
    {
        return ['zero' => [0], 'six' => [6], 'fraction' => [2.5], 'text' => ['5'], 'list' => [[5]]];
    }

    #[DataProvider('badPriorities')]
    public function testRefusesBadPriority(mixed $priority): void
    {
        $this->login();
        $gift = $this->createGift($this->ownerId());
        $fields = ['name' => 'Mug', 'quantity' => 1, 'priority' => $priority];

        $created = $this->request('POST', '/admin/gifts', $fields + ['personId' => $this->ownerId()]);
        $updated = $this->request('POST', "/admin/gifts/{$gift['id']}", $fields);

        self::assertSame(422, $created['status']);
        self::assertSame(422, $updated['status']);
        self::assertSame([$gift], $this->request('GET', '/admin/gifts')['body']);
    }

    public function testDuplicateCopiesIt(): void
    {
        $this->login();
        $id = $this->createGift($this->ownerId(), ['priority' => 5])['id'];

        self::assertSame(5, $this->request('POST', "/admin/gifts/$id/duplicate")['body']['priority']);
    }

    public function testAdminGiftsAreHighestFirstThenOldest(): void
    {
        $this->login();
        $low = $this->addGift(priority: 2);
        $first = $this->addGift(priority: 5);
        $medium = $this->addGift();
        $second = $this->addGift(priority: 5);
        $removed = $this->addGift(priority: 4);
        $this->request('POST', "/admin/gifts/$removed/remove");

        self::assertSame(
            [$first, $second, $medium, $low],
            array_column($this->request('GET', '/admin/gifts')['body'], 'id'),
        );
        self::assertSame(
            [$first, $second, $removed, $medium, $low],
            array_column($this->request('GET', '/admin/gifts?removed=1')['body'], 'id'),
        );
    }

    public function testListIsByPriorityThenChosenOrder(): void
    {
        $this->login();
        $low = $this->addGift(priority: 1);
        $older = $this->addGift();
        $newer = $this->addGift();
        $high = $this->addGift(priority: 4);
        $list = $this->addList([$low, $newer, $older, $high]);
        $expected = [$high, $newer, $older, $low];

        $detail = $this->request('GET', "/admin/lists/{$list['id']}")['body'];
        self::assertSame($expected, array_column($detail['gifts'], 'id'));
        self::assertSame($expected, array_column($this->sharedGifts($list), 'id'));
        self::assertSame([4, 3, 3, 1], array_column($this->sharedGifts($list), 'priority'));
    }

    public function testChangingItOnASavedListMovesToTheEndOfTheNewGroup(): void
    {
        $this->login();
        $high = $this->addGift(priority: 4);
        $raised = $this->addGift();
        $lowered = $this->addGift(priority: 4);
        $medium = $this->addGift();
        // Saved highest priority first, as the admin page sends it.
        $list = $this->addList([$high, $lowered, $raised, $medium]);

        $this->request('POST', "/admin/gifts/$raised", ['name' => 'Mug', 'quantity' => 1, 'priority' => 4]);
        self::assertSame([$high, $lowered, $raised, $medium], array_column($this->sharedGifts($list), 'id'));

        $this->request('POST', "/admin/gifts/$lowered", ['name' => 'Mug', 'quantity' => 1, 'priority' => 3]);
        self::assertSame([$high, $raised, $lowered, $medium], array_column($this->sharedGifts($list), 'id'));
    }

    public function testBuyingDoesNotReorder(): void
    {
        $high = $this->addGift(1, priority: 5);
        $medium = $this->addGift(2);
        $low = $this->addGift(1, priority: 1);
        $list = $this->addList([$low, $medium, $high]);
        $this->login();
        $adminOrder = fn (): array => [
            array_column($this->request('GET', '/admin/gifts')['body'], 'id'),
            array_column($this->request('GET', "/admin/lists/{$list['id']}")['body']['gifts'], 'id'),
        ];
        $before = $adminOrder();

        $this->setMine($list, $high, 1);
        $this->setMine($list, $medium, 1);

        self::assertSame([$high, $medium, $low], array_column($this->sharedGifts($list), 'id'));
        // All three are owner wishes, so the admin's order must not give the purchases away.
        self::assertSame([[$high, $medium, $low], [$high, $medium, $low]], $before);
        self::assertSame($before, $adminOrder());
    }

    public function testRemovedGiftsComeAfterActiveOnes(): void
    {
        $gone = $this->addGift(priority: 5);
        $taken = $this->addGift(priority: 4);
        $low = $this->addGift(priority: 1);
        $list = $this->addList([$gone, $taken, $low]);
        $this->setMine($list, $gone, 1);
        $this->setMine($list, $taken, 1);

        $this->db()->exec("UPDATE gifts SET removed_at = UTC_TIMESTAMP() WHERE id = $gone");
        $this->db()->exec("DELETE FROM list_gifts WHERE gift_id = $taken");

        $gifts = $this->sharedGifts($list);
        self::assertSame([$low, $gone, $taken], array_column($gifts, 'id'));
        self::assertSame([1, 5, 4], array_column($gifts, 'priority'));
    }
}
