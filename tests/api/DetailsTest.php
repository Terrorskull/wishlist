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
}
