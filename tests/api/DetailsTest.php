<?php

declare(strict_types=1);

namespace Tests\Api;

use PHPUnit\Framework\Attributes\DataProvider;
use Tests\Api\Support\ApiTestCase;

require_once __DIR__ . '/../../api/src/picture.php';
require_once __DIR__ . '/../../api/src/details.php';

/** No test here reaches the internet. */
final class DetailsTest extends ApiTestCase
{
    public static function pages(): array
    {
        $ld = fn (string $json): string => "<script type=\"application/ld+json\">$json</script>";
        $meta = fn (string $name, string $content): string => "<meta property=\"$name\" content=\"$content\">";
        $mug = fn (string $offers): string => $ld("{\"@type\":\"Product\",\"name\":\"Mug\",\"offers\":$offers}");

        return [
            'product data' => [$mug('{"price":"12.50","priceCurrency":"USD"}'), 'Mug', 1250],
            'number price, offer list' => [$mug('[{"price":399}]'), 'Mug', 39900],
            'in a graph, type list' => [
                $ld('{"@graph":[{"@type":"Organization","name":"Shop"},{"@type":["Product"],"name":"Kite"}]}'),
                'Kite', null,
            ],
            'other currency' => [$mug('{"price":"12.50","priceCurrency":"EUR"}'), 'Mug', null],
            'a range of prices is not one price' => [$mug('{"@type":"AggregateOffer","lowPrice":"5"}'), 'Mug', null],
            'free or nonsense price' => [$mug('{"price":"0"}'), 'Mug', null],
            'meta tags' => [
                $meta('og:title', 'Kite &amp; string') . $meta('product:price:amount', '1,299.00'),
                'Kite & string', 129900,
            ],
            'store name after' => [$meta('og:title', 'Kite - Shop.com'), 'Kite', null],
            'store name before' => [$meta('og:title', 'Shop.com: Kite'), 'Kite', null],
            'other dashes stay' => [$meta('og:title', 'Kite - red'), 'Kite - red', null],
            'only the store name' => [$meta('og:title', 'Shop.com'), null, null],
            'broken product data' => [$ld('{nope') . $meta('og:title', 'Kite'), 'Kite', null],
            'page title alone is not trusted' => ['<title>Robot or human?</title>', null, null],
        ];
    }

    #[DataProvider('pages')]
    public function testDetailsInAPage(string $html, ?string $name, ?int $cents): void
    {
        self::assertSame([$name, $cents], [
            \find_name($html, 'www.shop.com'), \find_price($html),
        ]);
    }

    public static function links(): array
    {
        return [
            ['https://www.amazon.com/Nintendo-Switch-OLED/dp/B07VGRJDFY/ref=sr_1_1', 'Nintendo Switch OLED'],
            ['https://www.lego.com/en-us/product/tree-house-21318?x=a-b', 'Tree House 21318'],
            ['https://shop.example/collections/kitchen-things/products/blue_mug.html', 'Blue Mug'],
            ['https://www.walmart.com/ip/Caf%C3%A9-Press/910582148', 'Café Press'],
            ['https://www.amazon.com/dp/B07VGRJDFY', null],
            ['https://shop.example/', null],
        ];
    }

    #[DataProvider('links')]
    public function testNameFromTheLink(string $url, ?string $name): void
    {
        self::assertSame($name, \name_from_link($url));
    }

    public function testSteamIsAskedThroughItsDataFeed(): void
    {
        $asked = [];
        $fetch = function (string $url) use (&$asked): string {
            $asked[] = $url;

            return '{"413150":{"success":true,"data":{"name":"Stardew Valley",'
                . '"header_image":"https://cdn.example/h.jpg",'
                . '"price_overview":{"currency":"USD","initial":1499,"final":899}}}}';
        };

        $details = \link_details('https://store.steampowered.com/app/413150/Stardew_Valley/', $fetch);

        self::assertSame(
            ['name' => 'Stardew Valley', 'priceCents' => 1499, 'imageUrl' => 'https://cdn.example/h.jpg'],
            $details,
        );
        self::assertCount(1, $asked);
        self::assertStringStartsWith('https://store.steampowered.com/api/appdetails?appids=413150&', $asked[0]);
    }

    public function testABlockedPageStillGivesTheNameInTheLink(): void
    {
        $details = \link_details('https://shop.example/p/red-kite', fn (): ?string => null);

        self::assertSame(['name' => 'Red Kite', 'priceCents' => null, 'imageUrl' => null], $details);
    }

    /** A fetch that answers from a map of address beginnings, and records what was asked. */
    private function store(array $replies, array &$asked = []): callable
    {
        return function (string $url) use ($replies, &$asked): ?string {
            $asked[] = $url;
            foreach ($replies as $start => $body) {
                if (str_starts_with($url, $start)) {
                    return $body;
                }
            }

            return null;
        };
    }

    public static function guitarCenterPrices(): array
    {
        return [
            'no sale' => ['"wasPrice":"609.99","salePrice":"609.99"', 60999],
            'on sale' => ['"wasPrice":"609.99","salePrice":"499.99"', 60999],
            'no earlier price' => ['"salePrice":"499.99"', 49999],
            'no price' => ['"saving":"0"', null],
        ];
    }

    #[DataProvider('guitarCenterPrices')]
    public function testReadsGuitarCenter(string $prices, ?int $cents): void
    {
        $page = '<meta property="og:title" content="Player Bass | Guitar Center">'
            . '<meta property="og:image" content="https://media.guitarcenter.com/is/image/MMGS7/L1-00-86x86.jpg">'
            . '<script>{"Other":{"salePrice":"1.00"},"PDPRightPrice":{' . $prices . '},"x":1}</script>';

        $details = \link_details('https://www.guitarcenter.com/Fender/Player-Bass-1.gc', $this->store(['https://' => $page]));

        self::assertSame([
            'name' => 'Player Bass',
            'priceCents' => $cents,
            'imageUrl' => 'https://media.guitarcenter.com/is/image/MMGS7/L1-00.jpg',
        ], $details);
    }

    public function testReadsMusiciansFriend(): void
    {
        $page = '<meta property="og:title" content="Player&nbsp;Bass">'
            . '<link rel="preload" href="https://media.musiciansfriend.com/is/image/MMGS7/Bass/L1-00-500x500.jpg" as="image">'
            . '<div>{"product":{"wasPrice":"609.99","sku_id":"L1","price":"549.99"},"dept":"Bass"}</div>';

        $details = \link_details('https://www.musiciansfriend.com/bass/player-bass', $this->store(['https://' => $page]));

        self::assertSame([
            'name' => 'Player Bass',
            'priceCents' => 60999,
            'imageUrl' => 'https://media.musiciansfriend.com/is/image/MMGS7/Bass/L1-00.jpg',
        ], $details);
    }

    public function testStoreReadersLeaveOtherShopsAlone(): void
    {
        $page = '<meta property="og:title" content="Bass"><script>{"PDPRightPrice":{"salePrice":"5.00"}}</script>';

        $details = \link_details('https://notguitarcenter.com/bass', $this->store(['https://' => $page]));

        self::assertNull($details['priceCents']);
    }

    public function testAsksReverbForAListing(): void
    {
        $asked = [];
        $reply = json_encode([
            'title' => 'Old Bass',
            'price' => ['amount_cents' => 380000, 'currency' => 'USD'],
            'photos' => [['_links' => ['large_crop' => ['href' => 'https://rvb-img.reverb.com/a.jpg']]]],
        ]);

        $details = \link_details(
            'https://reverb.com/item/78337310-old-bass?bk=1',
            $this->store(['https://api.reverb.com/api/listings/78337310' => $reply], $asked),
        );

        self::assertSame(
            ['name' => 'Old Bass', 'priceCents' => 380000, 'imageUrl' => 'https://rvb-img.reverb.com/a.jpg'],
            $details,
        );
        self::assertSame(['https://api.reverb.com/api/listings/78337310'], $asked);
    }

    public static function reverbProducts(): array
    {
        $price = ['amount_cents' => 149999, 'currency' => 'USD'];

        return [
            'new ones for sale' => [['new_total' => 3, 'new_low_price' => $price], 149999],
            'only used ones' => [['new_total' => 0, 'new_low_price' => $price], null],
            'no new price' => [['new_total' => 3], null],
            'other currency' => [['new_total' => 3, 'new_low_price' => ['amount_cents' => 1, 'currency' => 'EUR']], null],
        ];
    }

    #[DataProvider('reverbProducts')]
    public function testAsksReverbForTheLowestNewPriceOfAProduct(array $counts, ?int $cents): void
    {
        $asked = [];
        $used = ['used_low_price' => ['amount_cents' => 100, 'currency' => 'USD']];
        $reply = json_encode(['comparison_shopping_pages' => [
            ['slug' => 'fender-bass-deluxe', 'title' => 'Wrong one', 'new_total' => 1,
                'new_low_price' => ['amount_cents' => 5, 'currency' => 'USD']],
            ['slug' => 'fender-bass', 'title' => 'Fender Bass'] + $counts + $used,
        ]]);

        $details = \link_details(
            'https://reverb.com/p/fender-bass',
            $this->store(['https://api.reverb.com/api/csps?' => $reply], $asked),
        );

        self::assertSame(['name' => 'Fender Bass', 'priceCents' => $cents, 'imageUrl' => null], $details);
        self::assertSame(['https://api.reverb.com/api/csps?query=fender+bass&per_page=50'], $asked);
    }

    public function testNamesAReverbLinkFromItsWordsWhenTheFeedSaysNothing(): void
    {
        $details = \link_details('https://reverb.com/p/fender-bass', $this->store([]));

        self::assertSame(['name' => 'Fender Bass', 'priceCents' => null, 'imageUrl' => null], $details);
    }

    public function testSendsReverbTheHeadersItsFeedNeeds(): void
    {
        self::assertSame(
            ['Accept: application/hal+json', 'Accept-Version: 3.0', 'X-Display-Currency: USD'],
            \request_headers('https://api.reverb.com:443/api/listings/1', 'text/html'),
        );
        self::assertSame(['Accept: text/html'], \request_headers('https://reverb.com:443/p/x', 'text/html'));
    }

    public function testDropsTheItemCodeFromASweetwaterName(): void
    {
        self::assertSame(
            'Fender Player II Precision Bass Black',
            \name_from_link('https://www.sweetwater.com/store/detail/PBassP2MBK--fender-player-ii-precision-bass-black'),
        );
    }

    public static function zzoundsPrices(): array
    {
        return [['USD', 75649], ['EUR', null]];
    }

    #[DataProvider('zzoundsPrices')]
    public function testReadsZzounds(string $currency, ?int $cents): void
    {
        $page = '<meta property="og:title" content="Player Bass">'
            . "<meta itemprop=\"priceCurrency\" content=\"$currency\">"
            . '<span itemprop="price" content="756.49">$756.49</span>'
            . '<span itemprop="price" content="9.99">A strap</span>';

        $details = \link_details('https://www.zzounds.com/item--FEN1', $this->store(['https://' => $page]));

        self::assertSame(['name' => 'Player Bass', 'priceCents' => $cents, 'imageUrl' => null], $details);
    }
}
