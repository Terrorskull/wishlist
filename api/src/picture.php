<?php

declare(strict_types=1);

require_once __DIR__ . '/stores.php';

// Fetches store pages and pictures, and finds a page's picture. The server fetches an address typed by a user, so every
// address is checked before it is requested (server-side request forgery).

const PICTURE_TIMEOUT_MS = 8000;
const PICTURE_MAX_BYTES = 2 * 1024 * 1024;
const PICTURE_MAX_REDIRECTS = 3;

/** The page's og:image, or else its twitter:image, if it is an https address that a gift can hold. */
function find_picture(string $html): ?string
{
    $metas = Dom\HTMLDocument::createFromString($html, LIBXML_NOERROR)->getElementsByTagName('meta');

    foreach (['og:image', 'twitter:image'] as $wanted) {
        foreach ($metas as $meta) {
            $name = $meta->getAttribute('property') ?? $meta->getAttribute('name') ?? '';
            if (strcasecmp($name, $wanted) !== 0) {
                continue;
            }
            $url = trim($meta->getAttribute('content') ?? '');
            // The same shape that optional_url() accepts.
            if (preg_match('#^https://[^/?\#\s\p{Cc}][^\s\p{Cc}]*$#iuD', $url) && mb_strlen($url) <= 2000) {
                return $url;
            }
        }
    }

    return null;
}

/** True only for an address on the public internet. */
function is_public_ip(string $ip): bool
{
    if (!filter_var($ip, FILTER_VALIDATE_IP, FILTER_FLAG_GLOBAL_RANGE)) {
        return false;
    }

    // The filter lets multicast through, and several IPv6 ranges that lead to IPv4 or local hosts.
    $bytes = inet_pton($ip);
    $first = ord($bytes[0]);

    // IPv4 below multicast, or IPv6 global unicast (2000::/3).
    return strlen($bytes) === 4 ? $first < 224 : ($first & 0xe0) === 0x20;
}

/** @return list<string> every address of a host name */
function resolve_host(string $host): array
{
    return array_merge(
        gethostbynamel($host) ?: [],
        array_column(@dns_get_record($host, DNS_AAAA) ?: [], 'ipv6'),
    );
}

/**
 * Checks an address and says how to request it, or returns null to refuse it.
 * The URL is rebuilt from the checked parts, so curl cannot read a different host out of it.
 *
 * @return array{url: string, pin: list<string>}|null
 */
function picture_target(string $url, callable $resolve): ?array
{
    // parse_url and curl disagree about backslashes, spaces and control characters.
    if (preg_match('#[\\\\\x00-\x20\x7f]#', $url)) {
        return null;
    }

    $parts = parse_url($url);
    $scheme = strtolower($parts['scheme'] ?? '');
    if ($scheme !== 'http' && $scheme !== 'https') {
        return null;
    }
    $port = $parts['port'] ?? ($scheme === 'http' ? 80 : 443);
    if ($port !== 80 && $port !== 443) {
        return null;
    }

    $host = strtolower($parts['host'] ?? '');
    $pin = [];

    if (str_starts_with($host, '[') && str_ends_with($host, ']')) {
        if (!is_public_ip(substr($host, 1, -1))) {
            return null;
        }
    } else {
        $host = rtrim($host, '.');
        if (!preg_match('/^[a-z0-9_.-]{1,253}$/D', $host)) {
            return null;
        }

        if (filter_var($host, FILTER_VALIDATE_IP)) {
            if (!is_public_ip($host)) {
                return null;
            }
        } else {
            // curl reads 2130706433, 127.1 or 0x7f.0.0.1 as an address and would skip the pin.
            if (preg_match('/(^|\.)(0x[0-9a-f]*|\d+)$/D', $host)) {
                return null;
            }

            $addresses = $resolve($host);
            if ($addresses === [] || !array_all($addresses, fn (string $ip): bool => is_public_ip($ip))) {
                return null;
            }

            // curl connects to these and does no lookup of its own, which could answer differently.
            $list = array_map(fn (string $ip): string => str_contains($ip, ':') ? "[$ip]" : $ip, $addresses);
            $pin = ["$host:$port:" . implode(',', $list)];
        }
    }

    $query = isset($parts['query']) ? "?$parts[query]" : '';

    return ['url' => "$scheme://$host:$port" . ($parts['path'] ?? '/') . $query, 'pin' => $pin];
}

/**
 * One request, without following redirects or sending cookies. Reads at most $maxBytes.
 *
 * @param list<string> $pin
 * @return array{status: int, location: ?string, body: string, cut: bool}|null null when the request fails
 */
function send_request(
    string $url,
    array $pin,
    int $milliseconds,
    int $maxBytes = PICTURE_MAX_BYTES,
    string $accept = 'text/html',
): ?array {
    $body = '';
    $full = false;

    $curl = curl_init();
    curl_setopt_array($curl, [
        CURLOPT_URL => $url,
        CURLOPT_RESOLVE => $pin,
        // A proxy from the environment would resolve the name itself.
        CURLOPT_PROXY => '',
        CURLOPT_PROTOCOLS => CURLPROTO_HTTP | CURLPROTO_HTTPS,
        CURLOPT_FOLLOWLOCATION => false,
        CURLOPT_TIMEOUT_MS => $milliseconds,
        CURLOPT_NOSIGNAL => true,
        // Any compression curl can undo. The size limit applies to the unpacked page.
        CURLOPT_ENCODING => '',
        CURLOPT_USERAGENT => 'Mozilla/5.0 (compatible; WishlistPicture/1.0)',
        CURLOPT_HTTPHEADER => request_headers($url, $accept),
        CURLOPT_WRITEFUNCTION => function (CurlHandle $curl, string $chunk) use (&$body, &$full, $maxBytes): int {
            $room = $maxBytes - strlen($body);
            $body .= substr($chunk, 0, $room);
            $full = strlen($chunk) > $room;

            // Anything but the chunk's length stops the download.
            return $full ? 0 : strlen($chunk);
        },
    ]);

    if (curl_exec($curl) === false && !$full) {
        return null;
    }

    return [
        'status' => curl_getinfo($curl, CURLINFO_RESPONSE_CODE),
        'location' => curl_getinfo($curl, CURLINFO_REDIRECT_URL) ?: null,
        'body' => $body,
        'cut' => $full,
    ];
}

/** The page at an address, or null if it is refused or cannot be fetched. A long page is cut short. */
function fetch_page(string $url, callable $resolve = resolve_host(...), callable $send = send_request(...)): ?string
{
    return fetch_response($url, $resolve, $send)['body'] ?? null;
}

/** As send_request(), for a picture of up to the size that can be saved, in a format that can be read. */
function send_picture_request(string $url, array $pin, int $milliseconds): ?array
{
    return send_request($url, $pin, $milliseconds, UPLOAD_MAX_BYTES, 'image/jpeg,image/png,image/webp,image/gif');
}

/** The bytes of the picture at an address, or null if it cannot be fetched whole. */
function fetch_picture(string $url, callable $resolve = resolve_host(...), callable $send = send_picture_request(...)): ?string
{
    $response = fetch_response($url, $resolve, $send);

    return $response === null || ($response['cut'] ?? false) ? null : $response['body'];
}

/** The successful reply at the end of any redirects, checking every address on the way. */
function fetch_response(string $url, callable $resolve, callable $send): ?array
{
    // One time limit for the whole chain of redirects.
    $deadline = hrtime(true) + PICTURE_TIMEOUT_MS * 1_000_000;

    for ($redirects = 0; $redirects <= PICTURE_MAX_REDIRECTS; $redirects++) {
        $target = picture_target($url, $resolve);
        $left = intdiv($deadline - hrtime(true), 1_000_000);
        // curl takes 0 to mean no time limit.
        if ($target === null || $left <= 0) {
            return null;
        }

        $response = $send($target['url'], $target['pin'], $left);
        if ($response === null) {
            return null;
        }

        $status = $response['status'];
        if ($status >= 200 && $status < 300) {
            return $response;
        }
        if ($status < 300 || $status >= 400 || $response['location'] === null) {
            return null;
        }
        $url = $response['location'];
    }

    return null;
}
