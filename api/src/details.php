<?php

declare(strict_types=1);

// Reads a gift's name, price and picture from its store link, as far as the store allows.
// Every request goes through fetch_page() in picture.php, which checks the address.

require_once __DIR__ . '/stores.php';

const PRICE_MAX_CENTS = 10_000_000;

function details_from_link(): never
{
    require_admin();
    $url = optional_url(body(), 'url', ['http', 'https']) ?? fail(422, 'url is required');
    respond(link_details($url));
}

/**
 * Reads the price at a gift's store link and saves it when it differs. A price that cannot be
 * read, or one for a link that has since been changed, leaves the gift as it was.
 *
 * @return array{status: 'changed'|'same'|'unchecked', oldCents: ?int, priceCents: ?int}
 */
function check_price(PDO $db, array $gift, callable $fetch = fetch_page(...)): array
{
    $old = $gift['price_cents'];
    $found = link_details($gift['url'], $fetch)['priceCents'];
    $status = match ($found) {
        null => 'unchecked',
        $old => 'same',
        default => 'changed',
    };
    if ($status === 'changed') {
        $update = $db->prepare('UPDATE gifts SET price_cents = ? WHERE id = ? AND url = ? AND removed_at IS NULL');
        $update->execute([$found, $gift['id'], $gift['url']]);
        $status = $update->rowCount() === 1 ? 'changed' : 'unchecked';
    }

    return ['status' => $status, 'oldCents' => $old, 'priceCents' => $status === 'changed' ? $found : $old];
}

function refresh_price(string $id): never
{
    require_admin();
    $gift = find_gift($id);
    if ($gift['removed_at'] !== null || $gift['url'] === null) {
        fail(409, 'This gift has no price to check');
    }
    respond(check_price(db(), $gift));
}

/** @return array{name: ?string, priceCents: ?int, imageUrl: ?string} */
function link_details(string $url, callable $fetch = fetch_page(...)): array
{
    $details = steam_details($url, $fetch) ?? reverb_details($url, $fetch);
    if ($details === null) {
        $page = $fetch($url) ?? '';
        $details = [
            'name' => find_name($page, (string) parse_url($url, PHP_URL_HOST)),
            'priceCents' => find_price($page),
            'imageUrl' => find_picture($page),
        ];
        $details = array_replace($details, store_page_details($url, $page, $details));
    }
    $details['name'] ??= name_from_link($url);

    return $details;
}

/** Steam publishes its details as data, which is surer than reading the page. */
function steam_details(string $url, callable $fetch): ?array
{
    if (!preg_match('#^https?://store\.steampowered\.com/app/(\d+)#i', $url, $match)) {
        return null;
    }
    $reply = $fetch("https://store.steampowered.com/api/appdetails?appids=$match[1]&cc=us&filters=basic,price_overview");
    $data = json_decode($reply ?? '', true)[$match[1]]['data'] ?? null;
    if (!is_array($data)) {
        return null;
    }

    $price = $data['price_overview'] ?? [];
    $image = $data['header_image'] ?? null;

    return [
        'name' => clean_name($data['name'] ?? null),
        // The usual price, not today's sale.
        'priceCents' => ($price['currency'] ?? null) === 'USD' ? sensible_cents($price['initial'] ?? null) : null,
        'imageUrl' => is_string($image) && str_starts_with($image, 'https://') ? $image : null,
    ];
}

/** The page's schema.org product, which many shops include for search engines. */
function find_product(string $html): array
{
    $scripts = Dom\HTMLDocument::createFromString($html, LIBXML_NOERROR)->getElementsByTagName('script');
    foreach ($scripts as $script) {
        if (strcasecmp($script->getAttribute('type') ?? '', 'application/ld+json') !== 0) {
            continue;
        }
        $queue = [json_decode($script->textContent, true)];
        while ($queue !== []) {
            $node = array_shift($queue);
            if (!is_array($node)) {
                continue;
            }
            if (in_array('Product', (array) ($node['@type'] ?? []), true)) {
                return $node;
            }
            array_push($queue, ...array_values($node['@graph'] ?? (array_is_list($node) ? $node : [])));
        }
    }

    return [];
}

/** The content of the first of these meta tags that the page has. */
function find_meta(string $html, array $names): ?string
{
    $metas = Dom\HTMLDocument::createFromString($html, LIBXML_NOERROR)->getElementsByTagName('meta');
    foreach ($names as $wanted) {
        foreach ($metas as $meta) {
            $name = $meta->getAttribute('property') ?? $meta->getAttribute('name') ?? '';
            if (strcasecmp($name, $wanted) === 0 && trim($meta->getAttribute('content') ?? '') !== '') {
                return trim($meta->getAttribute('content'));
            }
        }
    }

    return null;
}

function find_name(string $html, string $host): ?string
{
    $name = clean_name(find_product($html)['name'] ?? null)
        ?? clean_name(find_meta($html, ['og:title', 'twitter:title']));
    if ($name === null) {
        return null;
    }

    // Titles often carry the store's name, as in "Kite - Walmart.com" or "Amazon.com: Kite".
    $labels = explode('.', strtolower($host));
    $store = preg_quote($labels[count($labels) - 2] ?? $labels[0], '/');
    $name = preg_replace(
        ["/\s*[-|:\x{2013}]\s*$store(\.com)?$/iu", "/^$store(\.com)?\s*[:|]\s*/iu", "/^$store(\.com)?$/iu"],
        '',
        $name,
    );

    return clean_name($name);
}

/** A price in US dollars that the page states as data, never one picked out of its text. */
function find_price(string $html): ?int
{
    $offers = find_product($html)['offers'] ?? [];
    $offer = is_array($offers) ? (array_is_list($offers) ? ($offers[0] ?? []) : $offers) : [];

    $price = $offer['price'] ?? null;
    $currency = $offer['priceCurrency'] ?? null;
    if ($price === null) {
        $price = find_meta($html, ['product:price:amount', 'og:price:amount']);
        $currency = find_meta($html, ['product:price:currency', 'og:price:currency']);
    }
    if (($currency ?? 'USD') !== 'USD') {
        return null;
    }
    $price = is_string($price) ? str_replace(',', '', $price) : $price;

    return is_numeric($price) ? sensible_cents((int) round($price * 100)) : null;
}

function sensible_cents(mixed $cents): ?int
{
    return is_int($cents) && $cents > 0 && $cents <= PRICE_MAX_CENTS ? $cents : null;
}

/** Single-spaced text that fits a gift's name, or null. */
function clean_name(mixed $name): ?string
{
    if (!is_string($name) || !mb_check_encoding($name, 'UTF-8')) {
        return null;
    }
    $name = mb_trim(mb_substr(mb_trim(preg_replace('/\s+/u', ' ', $name)), 0, 200));

    return $name === '' ? null : $name;
}

/** Long store links spell out the product: the last part of the path that reads like words. */
function name_from_link(string $url): ?string
{
    foreach (array_reverse(explode('/', (string) parse_url($url, PHP_URL_PATH))) as $part) {
        $part = preg_replace('/\.(html?|php|aspx?)$/i', '', rawurldecode($part));
        // Sweetwater puts its item code first.
        if (on_site($url, 'sweetwater.com')) {
            $part = preg_replace('/^[A-Za-z0-9]+--/', '', $part);
        }
        // Skip tracking codes such as "ref=sr_1" and languages such as "en-us".
        if (str_contains($part, '=') || preg_match('/^[a-z]{2}[-_][a-z]{2}$/i', $part)) {
            continue;
        }
        $words = preg_split('/[-_+\s]+/', $part, -1, PREG_SPLIT_NO_EMPTY);
        if (count(preg_grep('/\p{L}{2}/u', $words) ?: []) < 2) {
            continue;
        }
        $name = implode(' ', $words);

        $name = $name === mb_strtolower($name) ? mb_convert_case($name, MB_CASE_TITLE) : $name;

        // Model names such as "Player II".
        return clean_name(preg_replace('/\bIi\b/', 'II', $name));
    }

    return null;
}
