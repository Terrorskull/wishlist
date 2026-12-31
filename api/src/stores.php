<?php

declare(strict_types=1);

// What the general reader in details.php misses at particular stores. Each depends on how the
// store builds its pages or data feed today, and finds nothing once that changes.

/** Headers for a request. Reverb's feed refuses one without its own. */
function request_headers(string $url, string $accept): array
{
    return parse_url($url, PHP_URL_HOST) === 'api.reverb.com'
        ? ['Accept: application/hal+json', 'Accept-Version: 3.0', 'X-Display-Currency: USD']
        : ["Accept: $accept"];
}

/** True when the link is to this site or a part of it. */
function on_site(string $url, string $site): bool
{
    $host = strtolower((string) parse_url($url, PHP_URL_HOST));

    return $host === $site || str_ends_with($host, ".$site");
}

/** The first JSON object without objects inside it that follows this pattern in a page. */
function page_object(string $html, string $before): array
{
    return preg_match("/$before(\{[^{}]*\})/", $html, $match) ? (json_decode($match[1], true) ?? []) : [];
}

/** The price before any sale: the higher of the two. */
function usual_price(mixed ...$prices): ?int
{
    $cents = [];
    foreach ($prices as $price) {
        $price = is_string($price) ? str_replace(',', '', $price) : $price;
        if (is_numeric($price)) {
            $cents[] = sensible_cents((int) round($price * 100));
        }
    }

    return array_filter($cents) ? max(array_filter($cents)) : null;
}

/**
 * Better details for a store's page than the general ones, leaving out what is not found.
 *
 * @return array{name?: string, priceCents?: int, imageUrl?: string}
 */
function store_page_details(string $url, string $html, array $general): array
{
    $found = [];
    if (on_site($url, 'guitarcenter.com')) {
        $prices = page_object($html, '"PDPRightPrice":');
        $found = [
            'name' => clean_name(preg_replace('/\s*\|\s*Guitar Center$/i', '', $general['name'] ?? '')),
            'priceCents' => usual_price($prices['wasPrice'] ?? null, $prices['salePrice'] ?? null),
            // Without the size at the end, the store sends the large picture.
            'imageUrl' => $general['imageUrl'] === null ? null
                : preg_replace('/-\d+x\d+(?=\.jpg$)/', '', $general['imageUrl']),
        ];
    } elseif (on_site($url, 'musiciansfriend.com')) {
        $product = page_object($html, '\{"product":');
        $found = [
            'priceCents' => usual_price($product['wasPrice'] ?? null, $product['price'] ?? null),
            'imageUrl' => preg_match(
                '#<link rel="preload" href="(https://media\.musiciansfriend\.com/is/image/[^"]+?)(?:-\d+x\d+)?\.jpg" as="image"#',
                $html,
                $match,
            ) ? "$match[1].jpg" : null,
        ];
    } elseif (on_site($url, 'zzounds.com')) {
        // The price is marked up in the page itself, the one for the color shown first.
        $page = Dom\HTMLDocument::createFromString($html, LIBXML_NOERROR);
        $marked = fn (string $name): ?string => $page->querySelector("[itemprop=$name]")?->getAttribute('content');
        $found = ['priceCents' => $marked('priceCurrency') === 'USD' ? usual_price($marked('price')) : null];
    }

    return array_filter($found, fn (mixed $value): bool => $value !== null);
}

/** A dollar price from Reverb's feed. */
function reverb_cents(mixed $price): ?int
{
    return ($price['currency'] ?? null) === 'USD' ? sensible_cents($price['amount_cents'] ?? null) : null;
}

/**
 * Reverb refuses page requests, so its feed is asked: a listing for its asking price, or a
 * product page, which covers many sellers, for the lowest price of a new one.
 */
function reverb_details(string $url, callable $fetch): ?array
{
    $path = (string) parse_url($url, PHP_URL_PATH);
    if (!on_site($url, 'reverb.com') || !preg_match('#^/(?:item/(\d+)|p/([a-z0-9-]+))#i', $path, $match)) {
        return null;
    }

    if ($match[1] !== '') {
        $item = json_decode($fetch("https://api.reverb.com/api/listings/$match[1]") ?? '', true);
        $price = $item['price'] ?? null;
    } else {
        $slug = strtolower($match[2]);
        $query = http_build_query(['query' => str_replace('-', ' ', $slug), 'per_page' => 50]);
        $reply = json_decode($fetch("https://api.reverb.com/api/csps?$query") ?? '', true);
        $item = array_find($reply['comparison_shopping_pages'] ?? [], fn (array $page): bool => ($page['slug'] ?? null) === $slug);
        // With nothing new for sale there is no new price to give.
        $price = ($item['new_total'] ?? 0) > 0 ? ($item['new_low_price'] ?? null) : null;
    }
    if (!is_array($item)) {
        return null;
    }
    $image = $item['photos'][0]['_links']['large_crop']['href'] ?? null;

    return [
        'name' => clean_name($item['title'] ?? null),
        'priceCents' => reverb_cents($price),
        'imageUrl' => is_string($image) && str_starts_with($image, 'https://') ? $image : null,
    ];
}
