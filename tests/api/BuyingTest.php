<?php

declare(strict_types=1);

namespace Tests\Api;

use CurlHandle;
use PHPUnit\Framework\Attributes\DataProvider;
use Tests\Api\Support\ApiTestCase;

final class BuyingTest extends ApiTestCase
{
    public function testBuyingReturnsTheUpdatedList(): void
    {
        $gift = $this->addGift(3);
        $list = $this->addList([$gift]);

        $response = $this->setMine($list, $gift, 2);

        self::assertSame(200, $response['status']);
        self::assertArrayNotHasKey('set-cookie', $response['headers']);
        self::assertSame($this->request('GET', "/list/{$list['token']}")['body'], $response['body']);
        self::assertSame([1, 2], [$response['body']['gifts'][0]['left'], $response['body']['gifts'][0]['mine']]);
    }

    public function testCannotExceedWanted(): void
    {
        $gift = $this->addGift(3);
        $a = $this->addList([$gift]);
        $b = $this->addList([$gift]);
        $this->setMine($a, $gift, 2);

        self::assertSame(409, $this->setMine($b, $gift, 2)['status']);
        self::assertSame(409, $this->setMine($a, $gift, 4, 2)['status']);
        self::assertSame(2, $this->total($gift));
        self::assertSame(200, $this->setMine($b, $gift, 1)['status']);
        self::assertSame(3, $this->total($gift));
    }

    public function testRepeatedRequestDoesNotDoubleCount(): void
    {
        $gift = $this->addGift(3);
        $list = $this->addList([$gift]);

        self::assertSame(200, $this->setMine($list, $gift, 1)['status']);
        self::assertSame(409, $this->setMine($list, $gift, 1)['status']);
        self::assertSame(1, $this->total($gift));
    }

    public function testUndo(): void
    {
        $gift = $this->addGift(3);
        $list = $this->addList([$gift]);
        $this->setMine($list, $gift, 2);

        $response = $this->setMine($list, $gift, 0, 2);

        self::assertSame(200, $response['status']);
        self::assertSame([3, 0], [$response['body']['gifts'][0]['left'], $response['body']['gifts'][0]['mine']]);
        self::assertSame(0, $this->total($gift));
    }

    public function testCannotUndoAnotherListsPurchase(): void
    {
        $gift = $this->addGift(3);
        $a = $this->addList([$gift]);
        $b = $this->addList([$gift]);
        $this->setMine($a, $gift, 2);

        // List B has bought none, whatever its page claims.
        self::assertSame(409, $this->setMine($b, $gift, 1, 2)['status']);
        self::assertSame(200, $this->setMine($b, $gift, 0)['status']);
        self::assertSame(2, $this->total($gift));
    }

    public function testLoweredQuantityShowsZeroLeftAndAllowsUndo(): void
    {
        $gift = $this->addGift(3);
        $list = $this->addList([$gift]);
        $this->setMine($list, $gift, 3);
        $this->db()->exec('UPDATE gifts SET quantity = 1');

        $view = $this->sharedGifts($list)[0];
        self::assertSame([1, 0, 3], [$view['wanted'], $view['left'], $view['mine']]);
        self::assertSame(409, $this->setMine($list, $gift, 4, 3)['status']);

        // Still overbought afterwards, which does not stop the undo.
        $response = $this->setMine($list, $gift, 2, 3);
        self::assertSame(200, $response['status']);
        self::assertSame(0, $response['body']['gifts'][0]['left']);
        self::assertSame(2, $this->total($gift));
    }

    public function testGiftNeverOnTheListIsNotFound(): void
    {
        $gift = $this->addGift();
        $elsewhere = $this->addGift();
        $list = $this->addList([$gift]);
        $this->addList([$elsewhere]);

        foreach ([$elsewhere, 999999] as $id) {
            self::assertSame(404, $this->setMine($list, $id, 1)['status']);
        }
        self::assertSame(404, $this->request('POST', "/list/{$list['token']}/gifts/{$gift}abc", [
            'mine' => 1,
            'was' => 0,
        ])['status']);
        self::assertSame(0, $this->total($gift) + $this->total($elsewhere));
    }

    public static function badCounts(): array
    {
        return [
            'no mine' => [['was' => 0]],
            'no was' => [['mine' => 1]],
            'negative' => [['mine' => -1, 'was' => 0]],
            'too large' => [['mine' => 100, 'was' => 0]],
            'text' => [['mine' => '1', 'was' => 0]],
            'fraction' => [['mine' => 1, 'was' => 0.5]],
        ];
    }

    #[DataProvider('badCounts')]
    public function testRefusesBadCounts(array $body): void
    {
        $gift = $this->addGift(3);
        $list = $this->addList([$gift]);

        $response = $this->request('POST', "/list/{$list['token']}/gifts/$gift", $body);

        self::assertSame(422, $response['status']);
        self::assertSame(0, $this->total($gift));
    }

    public function testSimultaneousLastItem(): void
    {
        for ($round = 1; $round <= 20; $round++) {
            $gift = $this->addGift();
            $lists = [$this->addList([$gift]), $this->addList([$gift])];

            $statuses = $this->buyAtOnce($lists, $gift);

            sort($statuses);
            self::assertSame([200, 409], $statuses, "round $round");
            self::assertSame(1, $this->total($gift), "round $round");
        }
    }

    /** The list can change while a buyer waits for the gift, so it is read again after the lock. */
    public static function changesWhileWaiting(): array
    {
        return [
            'archived' => ['UPDATE lists SET archived_at = UTC_TIMESTAMP() WHERE id = ?', 409],
            'link replaced' => ["UPDATE lists SET token = REPEAT('a', 32) WHERE id = ?", 404],
            'link turned off' => ['UPDATE lists SET token = NULL WHERE id = ?', 404],
        ];
    }

    #[DataProvider('changesWhileWaiting')]
    public function testListChangedWhileWaitingForTheGiftIsRefused(string $change, int $expected): void
    {
        $gift = $this->addGift(3);
        $list = $this->addList([$gift]);

        [$status] = $this->buyWhileGiftIsLocked($list, $gift, $change);

        self::assertSame($expected, $status);
        self::assertSame(0, $this->total($gift));
    }

    public function testListRenamedWhileWaitingShowsTheNewTitle(): void
    {
        $gift = $this->addGift(3);
        $list = $this->addList([$gift]);

        [$status, $body] = $this->buyWhileGiftIsLocked($list, $gift, "UPDATE lists SET title = 'Birthday' WHERE id = ?");

        self::assertSame(200, $status);
        self::assertSame('Birthday', $body['title']);
    }

    /**
     * Holds the gift's row lock, sends a "bought 1" request, and changes the list once that
     * request is waiting for the lock.
     *
     * @return array{int, mixed} the request's status and body
     */
    private function buyWhileGiftIsLocked(array $list, int $gift, string $change): array
    {
        $multi = curl_multi_init();
        $curl = $this->buyRequest($list, $gift);

        $this->db()->beginTransaction();
        try {
            $this->db()->query("SELECT id FROM gifts WHERE id = $gift FOR UPDATE")->fetchAll();
            curl_multi_add_handle($multi, $curl);
            $deadline = microtime(true) + 5;
            do {
                curl_multi_exec($multi, $running);
                usleep(10_000);
                self::assertTrue($running && microtime(true) < $deadline, 'The request never waited for the lock');
            } while (!$this->isBuyerWaiting());

            $this->db()->prepare($change)->execute([$list['id']]);
            $this->db()->commit();
        } finally {
            if ($this->db()->inTransaction()) {
                $this->db()->rollBack();
            }
        }

        do {
            curl_multi_exec($multi, $running);
            if ($running) {
                curl_multi_select($multi);
            }
        } while ($running);

        return [curl_getinfo($curl, CURLINFO_RESPONSE_CODE), json_decode(curl_multi_getcontent($curl), true)];
    }

    /** MySQL shows this user's own connections, with the statement each one is running. */
    private function isBuyerWaiting(): bool
    {
        foreach ($this->db()->query('SHOW FULL PROCESSLIST')->fetchAll() as $thread) {
            if (str_starts_with((string) $thread['Info'], 'SELECT quantity, removed_at FROM gifts')) {
                return true;
            }
        }

        return false;
    }

    private function buyRequest(array $list, int $gift): CurlHandle
    {
        $curl = curl_init(self::BASE . "/list/{$list['token']}/gifts/$gift");
        curl_setopt_array($curl, [
            CURLOPT_POSTFIELDS => '{"mine":1,"was":0}',
            CURLOPT_HTTPHEADER => ['Content-Type: application/json'],
            CURLOPT_RETURNTRANSFER => true,
            CURLOPT_TIMEOUT => 10,
        ]);

        return $curl;
    }

    /** Sends one "bought 1" request per list, all in flight together. Returns their statuses. */
    private function buyAtOnce(array $lists, int $gift): array
    {
        $multi = curl_multi_init();
        $handles = array_map(function (array $list) use ($multi, $gift): CurlHandle {
            $curl = $this->buyRequest($list, $gift);
            curl_multi_add_handle($multi, $curl);

            return $curl;
        }, $lists);

        do {
            curl_multi_exec($multi, $running);
            if ($running) {
                curl_multi_select($multi);
            }
        } while ($running);

        return array_map(fn (CurlHandle $curl): int => curl_getinfo($curl, CURLINFO_RESPONSE_CODE), $handles);
    }

    private function total(int $gift): int
    {
        $select = $this->db()->prepare('SELECT COALESCE(SUM(quantity), 0) FROM purchases WHERE gift_id = ?');
        $select->execute([$gift]);

        return (int) $select->fetchColumn();
    }
}
