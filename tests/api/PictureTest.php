<?php

declare(strict_types=1);

namespace Tests\Api;

use PHPUnit\Framework\Attributes\DataProvider;
use Tests\Api\Support\ApiTestCase;

require_once __DIR__ . '/../../api/src/picture.php';

/** No test here reaches the internet: names are resolved and pages sent by fakes, or by the local Apache. */
final class PictureTest extends ApiTestCase
{
    public static function pages(): array
    {
        $og = '<meta property="og:image" content="https://shop.example/og.jpg">';
        $twitter = '<meta name="twitter:image" content="https://shop.example/twitter.jpg">';
        $long = 'https://shop.example/' . str_repeat('a', 1979);

        return [
            'og' => ["<html><head>$og</head></html>", 'https://shop.example/og.jpg'],
            'twitter only' => ["<head>$twitter</head>", 'https://shop.example/twitter.jpg'],
            'og before twitter' => [$twitter . $og, 'https://shop.example/og.jpg'],
            'twitter in property' => [
                '<meta property="twitter:image" content="https://shop.example/t.jpg">',
                'https://shop.example/t.jpg',
            ],
            'none' => ['<html><head><title>Mug</title></head><body><img src="https://shop.example/a.jpg"></body>', null],
            'empty page' => ['', null],
            'http image' => ['<meta property="og:image" content="http://shop.example/og.jpg">', null],
            'relative image' => ['<meta property="og:image" content="/og.jpg">', null],
            'http og falls back to twitter' => [
                '<meta property="og:image" content="http://shop.example/og.jpg">' . $twitter,
                'https://shop.example/twitter.jpg',
            ],
            'entities decoded' => [
                '<meta property="og:image" content="https://shop.example/i?a=1&amp;b=2">',
                'https://shop.example/i?a=1&b=2',
            ],
            'space inside' => ['<meta property="og:image" content="https://shop.example/a b.jpg">', null],
            '2000 characters' => ["<meta property=\"og:image\" content=\"$long\">", $long],
            '2001 characters' => ["<meta property=\"og:image\" content=\"{$long}a\">", null],
        ];
    }

    #[DataProvider('pages')]
    public function testFindPicture(string $html, ?string $expected): void
    {
        self::assertSame($expected, \find_picture($html));
    }

    public static function privateAddresses(): array
    {
        $addresses = [
            '127.0.0.1', '10.0.0.1', '172.16.0.1', '192.168.1.1', '169.254.169.254', '0.0.0.0',
            '100.64.0.1', '192.0.2.1', '198.18.0.1', '224.0.0.1', '239.255.255.250', '255.255.255.255',
            '::', '::1', 'fd00::1', 'fe80::1', 'fec0::1', 'ff02::1', '::ffff:127.0.0.1', '::ffff:8.8.8.8',
            '::127.0.0.1', '64:ff9b::7f00:1', '2002:7f00:1::', '2001::1', '2001:db8::1',
            '', 'localhost', '127.1',
        ];

        return array_combine($addresses, array_map(fn (string $ip): array => [$ip], $addresses));
    }

    #[DataProvider('privateAddresses')]
    public function testAddressIsNotPublic(string $ip): void
    {
        self::assertFalse(\is_public_ip($ip));
    }

    public function testPublicAddresses(): void
    {
        self::assertTrue(\is_public_ip('8.8.8.8'));
        self::assertTrue(\is_public_ip('2606:4700:4700::1111'));
    }

    public static function refusedLinks(): array
    {
        return [
            'file' => ['file:///etc/passwd'],
            'ftp' => ['ftp://shop.example/'],
            'gopher' => ['gopher://shop.example/'],
            'no scheme' => ['shop.example/mug'],
            'other port' => ['http://shop.example:8080/'],
            'database port' => ['https://shop.example:3306/'],
            'loopback' => ['http://127.0.0.1/'],
            'metadata' => ['http://169.254.169.254/latest/meta-data/'],
            'ipv6 loopback' => ['http://[::1]/'],
            'mapped loopback' => ['http://[::ffff:127.0.0.1]/'],
            'decimal address' => ['http://2130706433/'],
            'short address' => ['http://127.1/'],
            'hex address' => ['http://0x7f.0.0.1/'],
            'octal address' => ['http://0177.0.0.1/'],
            'percent encoded host' => ['http://%31%32%37.0.0.1/'],
            'backslash' => ['http://shop.example\\@127.0.0.1/'],
            'space' => ['http://shop.example /'],
            'line break' => ["http://shop.example/\r\nX-Evil: 1"],
        ];
    }

    #[DataProvider('refusedLinks')]
    public function testRefusedLinkIsNeverRequested(string $url): void
    {
        $sent = [];
        // Even a resolver that calls every name public must not rescue these.
        $page = \fetch_page($url, fn (): array => ['8.8.8.8'], $this->sender($sent, []));

        self::assertNull($page);
        self::assertSame([], $sent);
    }

    public static function privateResolutions(): array
    {
        return [
            'private' => [['10.0.0.1']],
            'one of several private' => [['8.8.8.8', '127.0.0.1']],
            'private ipv6' => [['8.8.8.8', 'fd00::1']],
            'unknown name' => [[]],
        ];
    }

    #[DataProvider('privateResolutions')]
    public function testNameWithAPrivateAddressIsNeverRequested(array $addresses): void
    {
        $sent = [];
        $page = \fetch_page('https://shop.example/', fn (): array => $addresses, $this->sender($sent, []));

        self::assertNull($page);
        self::assertSame([], $sent);
    }

    public function testConnectsOnlyToTheCheckedAddresses(): void
    {
        $sent = [];
        $page = \fetch_page(
            'HTTPS://user:pass@Shop.Example./mug?size=2#top',
            fn (string $host): array => $host === 'shop.example' ? ['8.8.8.8', '2606:4700:4700::1111'] : [],
            $this->sender($sent, [['status' => 200, 'location' => null, 'body' => 'page']]),
        );

        self::assertSame('page', $page);
        self::assertSame('https://shop.example:443/mug?size=2', $sent[0][0]);
        self::assertSame(['shop.example:443:8.8.8.8,[2606:4700:4700::1111]'], $sent[0][1]);
    }

    public function testRedirectToAPrivateAddressIsNotRequested(): void
    {
        $sent = [];
        $page = \fetch_page(
            'http://shop.example/',
            fn (string $host): array => [$host === 'shop.example' ? '8.8.8.8' : '10.0.0.1'],
            $this->sender($sent, [['status' => 302, 'location' => 'http://internal.example/', 'body' => '']]),
        );

        self::assertNull($page);
        self::assertCount(1, $sent);
    }

    public function testFollowsThreeRedirectsAndNoMore(): void
    {
        $redirect = ['status' => 301, 'location' => 'https://shop.example/next', 'body' => ''];
        $found = ['status' => 200, 'location' => null, 'body' => 'page'];
        $resolve = fn (): array => ['8.8.8.8'];

        $sent = [];
        $send = $this->sender($sent, [$redirect, $redirect, $redirect, $found]);
        self::assertSame('page', \fetch_page('https://shop.example/', $resolve, $send));

        $sent = [];
        $send = $this->sender($sent, [$redirect, $redirect, $redirect, $redirect, $found]);
        self::assertNull(\fetch_page('https://shop.example/', $resolve, $send));
        self::assertCount(4, $sent);
    }

    public function testRedirectsShareOneTimeLimit(): void
    {
        $limits = [];
        $send = function (string $url, array $pin, int $milliseconds) use (&$limits): array {
            $limits[] = $milliseconds;
            usleep(20_000);

            return ['status' => 302, 'location' => 'https://shop.example/next', 'body' => ''];
        };

        \fetch_page('https://shop.example/', fn (): array => ['8.8.8.8'], $send);

        self::assertLessThanOrEqual(8000, $limits[0]);
        self::assertLessThan($limits[0], $limits[1]);
    }

    public function testFailedOrUnsuccessfulRequestGivesNull(): void
    {
        $resolve = fn (): array => ['8.8.8.8'];

        foreach ([null, ['status' => 404, 'location' => null, 'body' => 'gone']] as $response) {
            $sent = [];
            self::assertNull(\fetch_page('https://shop.example/', $resolve, $this->sender($sent, [$response])));
        }
    }

    public function testRequestGoesToThePinnedAddressWithoutFollowingRedirects(): void
    {
        // store.test does not exist, so only the pinned address can answer.
        $pin = ['store.test:80:127.0.0.1'];

        $page = \send_request($this->plainPage(), $pin, 5000);
        self::assertSame(200, $page['status']);
        self::assertSame('{"ok":true}', $page['body']);

        // Apache adds the missing slash to a folder's address with a redirect.
        $redirect = \send_request('http://store.test:80/.well-known', $pin, 5000);
        self::assertSame(301, $redirect['status']);
        self::assertSame('http://store.test/.well-known/', $redirect['location']);
    }

    public function testStopsReadingAtTheSizeLimit(): void
    {
        $page = \send_request($this->plainPage(), ['store.test:80:127.0.0.1'], 5000, 5);

        self::assertSame(200, $page['status']);
        self::assertSame('{"ok"', $page['body']);
    }

    /** The address of a file in this container. Under .well-known, so it is not sent to HTTPS. */
    private function plainPage(): string
    {
        $folder = '/var/www/html/.well-known';
        if (!is_dir($folder)) {
            mkdir($folder, 0755);
        }
        file_put_contents("$folder/plain.json", '{"ok":true}');

        return 'http://store.test:80/.well-known/plain.json';
    }

    public function testEndpointRequiresLogin(): void
    {
        $response = $this->request('POST', '/admin/details', ['url' => 'https://shop.example/']);

        self::assertSame(401, $response['status']);
    }

    public function testEndpointRefusesOtherSchemes(): void
    {
        $this->login();

        foreach (['file:///etc/passwd', '', null, 5] as $url) {
            self::assertSame(422, $this->request('POST', '/admin/details', ['url' => $url])['status']);
        }
    }

    public function testEndpointGivesNullForALocalAddress(): void
    {
        $this->login();

        $response = $this->request('POST', '/admin/details', ['url' => 'http://localhost/']);

        self::assertSame(200, $response['status']);
        self::assertSame(['name' => null, 'priceCents' => null, 'imageUrl' => null], $response['body']);
    }

    /** A stand-in for send_request that records each call and replies from the list. */
    private function sender(array &$sent, array $responses): callable
    {
        return function (string $url, array $pin) use (&$sent, &$responses): ?array {
            $sent[] = [$url, $pin];

            return array_shift($responses);
        };
    }
}
