<?php

declare(strict_types=1);

namespace Tests\Api;

use PHPUnit\Framework\Attributes\DataProvider;
use Tests\Api\Support\ApiTestCase;

/** Removing the ticked gifts in one go. */
final class RemoveSeveralTest extends ApiTestCase
{
    /** The names of the gifts that are not removed. */
    private function left(): array
    {
        return $this->db()->query('SELECT name FROM gifts WHERE removed_at IS NULL ORDER BY id')
            ->fetchAll(\PDO::FETCH_COLUMN);
    }

    public function testNeedsALogin(): void
    {
        $gift = $this->addGift();

        $response = $this->request('POST', '/admin/gifts/remove', ['giftIds' => [$gift]]);

        self::assertSame(401, $response['status']);
        self::assertSame(['Mug'], $this->left());
    }

    public function testRemovesTheChosenGiftsOnly(): void
    {
        $this->login();
        $kite = $this->addGift(1, 'Kite');
        $this->addGift(1, 'Mug');
        $sock = $this->addGift(1, 'Sock');

        $response = $this->request('POST', '/admin/gifts/remove', ['giftIds' => [$kite, $sock]]);

        self::assertSame(200, $response['status']);
        self::assertSame(['removed' => true], $response['body']);
        self::assertSame(['Mug'], $this->left());
    }

    public function testRepliesTheSameWhetherOrNotAnythingWasBought(): void
    {
        $this->login();
        $bought = $this->addGift();
        $this->buy($bought, 1);
        $not = $this->addGift();

        $first = $this->request('POST', '/admin/gifts/remove', ['giftIds' => [$bought]]);
        $second = $this->request('POST', '/admin/gifts/remove', ['giftIds' => [$not]]);

        self::assertSame([$first['status'], $first['body']], [$second['status'], $second['body']]);
    }

    public static function badIds(): array
    {
        return [
            'missing' => [null],
            'empty' => [[]],
            'not a list' => [['a' => 1]],
            'text' => [['1']],
            'unknown' => [['GIFT', 999999]],
            'repeated' => [['GIFT', 'GIFT']],
        ];
    }

    #[DataProvider('badIds')]
    public function testRemovesNothingWhenTheIdsAreWrong(?array $ids): void
    {
        $this->login();
        $gift = $this->addGift();
        $ids = $ids === null ? null : array_map(fn (mixed $id): mixed => $id === 'GIFT' ? $gift : $id, $ids);

        $response = $this->request('POST', '/admin/gifts/remove', ['giftIds' => $ids]);

        self::assertSame(422, $response['status']);
        self::assertSame(['Mug'], $this->left());
    }
}
