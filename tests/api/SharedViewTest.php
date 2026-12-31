<?php

declare(strict_types=1);

namespace Tests\Api;

use PHPUnit\Framework\Attributes\DataProvider;
use Tests\Api\Support\ApiTestCase;

final class SharedViewTest extends ApiTestCase
{
    public function testShowsGiftsInListOrderWithoutLogin(): void
    {
        $grandma = $this->addPerson();
        $book = $this->addGift(1, 'Book');
        $socks = $this->addGift(3, 'Socks', $grandma);
        $this->db()->prepare(
            'UPDATE gifts SET url = ?, second_url = ?, price_cents = ?, image_url = ?, notes = ? WHERE id = ?',
        )->execute(['https://shop.test/socks', 'https://other.test/socks', 1250, 'https://shop.test/socks.jpg', 'Wool', $socks]);
        $list = $this->addList([$socks, $book], 'For Sam');

        $response = $this->request('GET', "/list/{$list['token']}");

        self::assertSame(200, $response['status']);
        self::assertArrayNotHasKey('set-cookie', $response['headers']);
        self::assertSame([
            'title' => 'For Sam',
            'theme' => 'lights',
            'archived' => false,
            'date' => null,
            'gifts' => [
                [
                    'id' => $socks,
                    'name' => 'Socks',
                    'wishedBy' => 'Grandma',
                    'url' => 'https://shop.test/socks',
                    'secondUrl' => 'https://other.test/socks',
                    'priceCents' => 1250,
                    'imageUrl' => 'https://shop.test/socks.jpg',
                    'notes' => 'Wool',
                    'priority' => 3,
                    'removed' => false,
                    'tags' => [],
                    'wanted' => 3,
                    'left' => 3,
                    'mine' => 0,
                ],
                [
                    'id' => $book,
                    'name' => 'Book',
                    'wishedBy' => 'Me',
                    'url' => null,
                    'secondUrl' => null,
                    'priceCents' => null,
                    'imageUrl' => null,
                    'notes' => null,
                    'priority' => 3,
                    'removed' => false,
                    'tags' => [],
                    'wanted' => 1,
                    'left' => 1,
                    'mine' => 0,
                ],
            ],
        ], $response['body']);
    }

    public function testViewNeverNamesOtherBuyers(): void
    {
        $gift = $this->addGift(3);
        $a = $this->addList([$gift], 'Secret list of Aunt Jo');
        $b = $this->addList([$gift], 'For Sam');
        $before = $this->request('GET', "/list/{$b['token']}")['body'];

        self::assertSame(200, $this->setMine($a, $gift, 2)['status']);
        $after = $this->request('GET', "/list/{$b['token']}")['body'];

        // Nothing changes for the other list but the number left.
        $before['gifts'][0]['left'] = 1;
        self::assertSame($before, $after);
        self::assertSame(0, $after['gifts'][0]['mine']);
    }

    public function testAllBoughtStaysVisible(): void
    {
        $gift = $this->addGift(2);
        $a = $this->addList([$gift]);
        $b = $this->addList([$gift]);
        $this->setMine($a, $gift, 2);

        foreach ([[$a, 2], [$b, 0]] as [$list, $mine]) {
            $gifts = $this->sharedGifts($list);
            self::assertSame([[$gift, 0, $mine]], array_map(
                fn (array $g): array => [$g['id'], $g['left'], $g['mine']],
                $gifts,
            ));
        }
    }

    /** A gift can be removed altogether, or only taken off this list (which drops its list_gifts row). */
    public static function waysToRemove(): array
    {
        return ['removed gift' => ['removed'], 'taken off the list' => ['off']];
    }

    #[DataProvider('waysToRemove')]
    public function testRemovedGiftShownOnlyToBuyer(string $way): void
    {
        $gift = $this->addGift(3);
        $buyer = $this->addList([$gift]);
        $other = $this->addList([$gift]);
        $this->setMine($buyer, $gift, 1);

        $this->remove($way, $gift);

        self::assertSame([[
            'id' => $gift,
            'name' => 'Mug',
            'wishedBy' => 'Me',
            'url' => null,
            'secondUrl' => null,
            'priceCents' => null,
            'imageUrl' => null,
            'notes' => null,
            'priority' => 3,
            'removed' => true,
            'tags' => [],
            'mine' => 1,
        ]], $this->sharedGifts($buyer));
        self::assertSame([], $this->sharedGifts($other));
    }

    #[DataProvider('waysToRemove')]
    public function testRemovedGiftCannotBeRaised(string $way): void
    {
        $gift = $this->addGift(3);
        $list = $this->addList([$gift]);
        $this->setMine($list, $gift, 1);
        $this->remove($way, $gift);

        self::assertSame(409, $this->setMine($list, $gift, 2, 1)['status']);
        self::assertSame(1, $this->sharedGifts($list)[0]['mine']);
    }

    #[DataProvider('waysToRemove')]
    public function testUndoingRemovedGiftDropsIt(string $way): void
    {
        $gift = $this->addGift(3);
        $list = $this->addList([$gift]);
        $this->setMine($list, $gift, 1);
        $this->remove($way, $gift);

        $response = $this->setMine($list, $gift, 0, 1);

        self::assertSame(200, $response['status']);
        self::assertSame([], $response['body']['gifts']);
        self::assertSame([], $this->sharedGifts($list));
    }

    public function testArchivedListIsReadOnly(): void
    {
        $gift = $this->addGift(3);
        $list = $this->addList([$gift]);
        $this->setMine($list, $gift, 1);
        $this->db()->exec('UPDATE lists SET archived_at = UTC_TIMESTAMP()');

        self::assertSame(409, $this->setMine($list, $gift, 2, 1)['status']);
        self::assertSame(409, $this->setMine($list, $gift, 0, 1)['status']);
        $view = $this->request('GET', "/list/{$list['token']}")['body'];
        self::assertTrue($view['archived']);
        self::assertSame(1, $view['gifts'][0]['mine']);
    }

    public function testReplacedLinkKeepsPurchases(): void
    {
        $gift = $this->addGift(3);
        $old = $this->addList([$gift]);
        $this->setMine($old, $gift, 1);

        $this->login();
        $new = $this->request('POST', "/admin/lists/{$old['id']}/link", ['action' => 'replace'])['body'];

        self::assertSame(404, $this->request('GET', "/list/{$old['token']}")['status']);
        self::assertSame(404, $this->setMine($old, $gift, 0, 1)['status']);
        self::assertSame(1, $this->sharedGifts($new)[0]['mine']);
    }

    public function testOffLinkIs404(): void
    {
        $gift = $this->addGift();
        $list = $this->addList([$gift]);
        $this->login();
        $this->request('POST', "/admin/lists/{$list['id']}/link", ['action' => 'off']);

        self::assertSame(404, $this->request('GET', "/list/{$list['token']}")['status']);
        self::assertSame(404, $this->setMine($list, $gift, 1)['status']);
    }

    public function testUnknownLinkIs404(): void
    {
        $this->addList([$this->addGift()]);

        self::assertSame(404, $this->request('GET', '/list/' . str_repeat('0', 32))['status']);
        self::assertSame(404, $this->request('GET', '/list/nope')['status']);
    }

    private function remove(string $way, int $gift): void
    {
        $sql = $way === 'removed'
            ? 'UPDATE gifts SET removed_at = UTC_TIMESTAMP() WHERE id = ?'
            : 'DELETE FROM list_gifts WHERE gift_id = ?';
        $this->db()->prepare($sql)->execute([$gift]);
    }

    public function testSendsTheOccasionDate(): void
    {
        $list = $this->addList([$this->addGift()]);
        $this->db()->exec("UPDATE lists SET occasion_date = '2027-12-25'");

        self::assertSame('2027-12-25', $this->request('GET', "/list/{$list['token']}")['body']['date']);
    }
}
