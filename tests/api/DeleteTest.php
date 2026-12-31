<?php

declare(strict_types=1);

namespace Tests\Api;

use Tests\Api\Support\ApiTestCase;

/** "Delete forever": archived lists, removed gifts and people with nothing left. */
final class DeleteTest extends ApiTestCase
{
    /** How many rows of the table have this value in the column. */
    private function rows(string $table, string $column, int $value): int
    {
        $count = $this->db()->prepare("SELECT COUNT(*) FROM $table WHERE $column = ?");
        $count->execute([$value]);

        return (int) $count->fetchColumn();
    }

    private function removeGift(int $id): void
    {
        self::assertSame(200, $this->request('POST', "/admin/gifts/$id/remove")['status']);
    }

    private function archiveList(int $id): void
    {
        $response = $this->request('POST', "/admin/lists/$id/archive", ['archived' => true]);
        self::assertSame(200, $response['status']);
    }

    private function assertDeleted(string $path): void
    {
        $response = $this->request('POST', $path);
        self::assertSame(200, $response['status']);
        self::assertSame(['deleted' => true], $response['body']);
    }

    public function testDeletingNeedsALogin(): void
    {
        $gift = $this->addGift();
        $list = $this->addList([$gift]);
        $person = $this->addPerson();

        foreach (["gifts/$gift", "lists/{$list['id']}", "people/$person"] as $path) {
            self::assertSame(401, $this->request('POST', "/admin/$path/delete")['status'], $path);
        }
    }

    public function testUnknownIdsAreNotFound(): void
    {
        $this->login();

        foreach (['gifts', 'lists', 'people'] as $kind) {
            self::assertSame(404, $this->request('POST', "/admin/$kind/999999/delete")['status'], $kind);
        }
    }

    public function testRemovedGiftIsDeletedWithEverythingAboutIt(): void
    {
        $this->login();
        $gift = $this->createGift($this->ownerId(), ['tags' => ['Kitchen']])['id'];
        $kept = $this->createGift($this->ownerId(), ['tags' => ['Kitchen']])['id'];
        $list = $this->addList([$gift, $kept]);
        self::assertSame(200, $this->setMine($list, $gift, 1)['status']);
        self::assertSame(200, $this->setMine($list, $kept, 1)['status']);
        $this->removeGift($gift);

        $this->assertDeleted("/admin/gifts/$gift/delete");

        self::assertSame(0, $this->rows('gifts', 'id', $gift));
        self::assertSame(0, $this->rows('purchases', 'gift_id', $gift));
        self::assertSame(0, $this->rows('list_gifts', 'gift_id', $gift));
        self::assertSame(0, $this->rows('gift_tags', 'gift_id', $gift));
        self::assertSame(1, $this->rows('purchases', 'gift_id', $kept));
        self::assertSame(1, $this->rows('gift_tags', 'gift_id', $kept));
        self::assertSame([$kept], array_column($this->sharedGifts($list), 'id'));
    }

    public function testGiftThatIsNotRemovedStays(): void
    {
        $this->login();
        $gift = $this->addGift();

        self::assertSame(409, $this->request('POST', "/admin/gifts/$gift/delete")['status']);
        self::assertSame(1, $this->rows('gifts', 'id', $gift));
    }

    public function testArchivedListIsDeletedAndItsPurchasesCountAsUnbought(): void
    {
        $this->login();
        $gift = $this->addGift(3);
        $old = $this->addList([$gift], 'Last year');
        $live = $this->addList([$gift], 'This year');
        self::assertSame(200, $this->setMine($old, $gift, 2)['status']);
        self::assertSame(200, $this->setMine($live, $gift, 1)['status']);
        $this->archiveList($old['id']);

        $this->assertDeleted("/admin/lists/{$old['id']}/delete");

        self::assertSame(0, $this->rows('lists', 'id', $old['id']));
        self::assertSame(0, $this->rows('list_gifts', 'list_id', $old['id']));
        self::assertSame(0, $this->rows('purchases', 'list_id', $old['id']));
        self::assertSame(404, $this->request('GET', "/list/{$old['token']}")['status']);
        self::assertSame(1, $this->rows('gifts', 'id', $gift));
        self::assertSame(2, $this->sharedGifts($live)[0]['left']);
    }

    public function testListThatIsNotArchivedStays(): void
    {
        $this->login();
        $list = $this->addList([$this->addGift()]);

        self::assertSame(409, $this->request('POST', "/admin/lists/{$list['id']}/delete")['status']);
        self::assertSame(1, $this->rows('lists', 'id', $list['id']));
        self::assertSame(1, $this->rows('list_gifts', 'list_id', $list['id']));
    }

    public function testDeletingTellsTheOwnerNothingAboutPurchases(): void
    {
        $this->login();
        // The same steps with and without a purchase must get the same replies.
        $run = function (bool $bought): array {
            $gift = $this->addGift();
            $list = $this->addList([$gift]);
            if ($bought) {
                self::assertSame(200, $this->setMine($list, $gift, 1)['status']);
            }
            $replies = [
                $this->request('POST', "/admin/gifts/$gift/delete"),
                $this->request('POST', "/admin/lists/{$list['id']}/delete"),
            ];
            $this->removeGift($gift);
            $this->archiveList($list['id']);
            $replies[] = $this->request('POST', "/admin/gifts/$gift/delete");
            $replies[] = $this->request('POST', "/admin/lists/{$list['id']}/delete");

            return array_map(fn (array $reply): array => [$reply['status'], $reply['body']], $replies);
        };

        self::assertSame($run(false), $run(true));
    }

    /** The people by id, as the admin area gets them. */
    private function people(): array
    {
        return array_column($this->request('GET', '/admin/people')['body'], null, 'id');
    }

    public function testPersonWithNothingIsDeleted(): void
    {
        $this->login();
        $person = $this->addPerson();
        self::assertTrue($this->people()[$person]['deletable']);

        $this->assertDeleted("/admin/people/$person/delete");

        self::assertSame(0, $this->rows('people', 'id', $person));
    }

    public function testTheOwnerStays(): void
    {
        $this->login();
        $owner = $this->ownerId();

        self::assertFalse($this->people()[$owner]['deletable']);
        self::assertSame(409, $this->request('POST', "/admin/people/$owner/delete")['status']);
        self::assertSame(1, $this->rows('people', 'id', $owner));
    }

    public function testPersonWithARemovedGiftOrAnArchivedListStays(): void
    {
        $this->login();
        $wisher = $this->addPerson('Wisher');
        $this->removeGift($this->addGift(1, 'Mug', $wisher));
        $reader = $this->addPerson('Reader');
        $list = $this->request('POST', '/admin/lists', ['title' => 'Old', 'personId' => $reader])['body']['id'];
        $this->archiveList($list);

        foreach ([$wisher, $reader] as $person) {
            self::assertFalse($this->people()[$person]['deletable']);
            self::assertSame(409, $this->request('POST', "/admin/people/$person/delete")['status']);
            self::assertSame(1, $this->rows('people', 'id', $person));
        }
    }
}
