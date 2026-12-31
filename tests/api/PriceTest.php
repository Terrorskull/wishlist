<?php

declare(strict_types=1);

namespace Tests\Api;

use PHPUnit\Framework\Attributes\DataProvider;
use Tests\Api\Support\ApiTestCase;

require_once __DIR__ . '/../../api/src/picture.php';
require_once __DIR__ . '/../../api/src/details.php';

/** No test here reaches the internet. */
final class PriceTest extends ApiTestCase
{
    /** A gift with a store link and this saved price, as the database has it. */
    private function gift(?int $cents, string $url = 'https://shop.example/mug'): array
    {
        $id = $this->addGift();
        $this->db()->prepare('UPDATE gifts SET url = ?, price_cents = ? WHERE id = ?')->execute([$url, $cents, $id]);

        return $this->db()->query("SELECT * FROM gifts WHERE id = $id")->fetch();
    }

    private function savedPrice(array $gift): ?int
    {
        return $this->db()->query("SELECT price_cents FROM gifts WHERE id = {$gift['id']}")->fetchColumn();
    }

    private function page(?string $price): callable
    {
        return fn (string $url): ?string => $price === null
            ? null
            : "<meta property=\"product:price:amount\" content=\"$price\">";
    }

    public static function checks(): array
    {
        return [
            'dearer' => [1000, '12.50', 'changed', 1250],
            'cheaper' => [1000, '8.00', 'changed', 800],
            'first price' => [null, '8.00', 'changed', 800],
            'same' => [1000, '10.00', 'same', 1000],
            'no price on the page' => [1000, 'ask us', 'unchecked', 1000],
            'refused' => [1000, null, 'unchecked', 1000],
        ];
    }

    #[DataProvider('checks')]
    public function testSavesTheStoresPrice(?int $before, ?string $found, string $status, int $after): void
    {
        $gift = $this->gift($before);

        $result = \check_price($this->db(), $gift, $this->page($found));

        self::assertSame(['status' => $status, 'oldCents' => $before, 'priceCents' => $after], $result);
        self::assertSame($after, $this->savedPrice($gift));
    }

    public function testLeavesAPriceAloneWhenTheLinkChangedMeanwhile(): void
    {
        $gift = $this->gift(1000);
        $this->db()->exec("UPDATE gifts SET url = 'https://other.example/mug'");

        $result = \check_price($this->db(), $gift, $this->page('12.50'));

        self::assertSame('unchecked', $result['status']);
        self::assertSame(1000, $this->savedPrice($gift));
    }

    public function testRequiresLogin(): void
    {
        $gift = $this->gift(1000);

        self::assertSame(401, $this->request('POST', "/admin/gifts/{$gift['id']}/price")['status']);
    }

    public function testRefusesUnknownRemovedAndLinklessGifts(): void
    {
        $this->login();
        $linkless = $this->addGift();
        $removed = $this->gift(1000)['id'];
        $this->request('POST', "/admin/gifts/$removed/remove");

        self::assertSame(404, $this->request('POST', '/admin/gifts/999999/price')['status']);
        self::assertSame(409, $this->request('POST', "/admin/gifts/$removed/price")['status']);
        self::assertSame(409, $this->request('POST', "/admin/gifts/$linkless/price")['status']);
    }

    public function testAnswersForAGiftWithPurchasesAsForOneWithout(): void
    {
        $this->login();
        // An address the server will not request, so nothing leaves this container.
        $gift = $this->gift(1000, 'http://localhost/mug');
        $before = $this->request('POST', "/admin/gifts/{$gift['id']}/price");
        $this->buy($gift['id'], 1);
        $after = $this->request('POST', "/admin/gifts/{$gift['id']}/price");

        self::assertSame(200, $before['status']);
        self::assertSame(['status' => 'unchecked', 'oldCents' => 1000, 'priceCents' => 1000], $before['body']);
        self::assertSame($before['body'], $after['body']);
    }
}
