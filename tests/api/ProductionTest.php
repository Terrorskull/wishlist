<?php

declare(strict_types=1);

namespace Tests\Api;

use CurlHandle;
use PHPUnit\Framework\Attributes\DataProvider;
use PHPUnit\Framework\TestCase;
use RuntimeException;

/**
 * The site as it is uploaded: the built front end in the document root with its .htaccess,
 * next to api/. Needs `npm --prefix web run build` first.
 */
final class ProductionTest extends TestCase
{
    private const LIVE_HOST = 'wishlist.terrorskull.com';

    protected function setUp(): void
    {
        if (getenv('DB_HOST') !== 'db-test') {
            throw new RuntimeException('Run the tests in the web-test container.');
        }
        if (!is_file('/var/www/html/index.html')) {
            self::fail('No built front end. Run "npm --prefix web run build", then '
                . '"docker compose up -d --force-recreate web-test".');
        }
    }

    public static function pages(): array
    {
        return [['/'], ['/l/abc'], ['/admin/gifts'], ['/assets/no-such-file.js']];
    }

    #[DataProvider('pages')]
    public function testPagesGetTheAppAndThePrivacyHeaders(string $path): void
    {
        $response = $this->get($path);

        self::assertSame(200, $response['status']);
        self::assertStringStartsWith('text/html', $response['headers']['content-type']);
        self::assertStringContainsString('<div id="root">', $response['body']);
        $this->assertPrivacyHeaders($response['headers']);
    }

    #[DataProvider('pages')]
    public function testPagesAreLockedDown(string $path): void
    {
        $headers = $this->get($path)['headers'];

        self::assertSame('max-age=31536000', $headers['strict-transport-security'] ?? null);
        self::assertStringContainsString("default-src 'self'", $headers['content-security-policy'] ?? '');
        self::assertStringContainsString("frame-ancestors 'none'", $headers['content-security-policy'] ?? '');
        self::assertSame('DENY', $headers['x-frame-options'] ?? null);
    }

    public function testNothingIsLoadedFromAFontService(): void
    {
        $built = file_get_contents('/var/www/html/index.html');
        foreach (glob('/var/www/html/assets/*.{css,js}', GLOB_BRACE) as $file) {
            $built .= file_get_contents($file);
        }

        self::assertStringNotContainsString('fonts.googleapis.com', $built);
        self::assertStringNotContainsString('fonts.gstatic.com', $built);
        self::assertStringNotContainsString('data:font', $built);
    }

    public function testBuiltFilesAreServedAsThemselves(): void
    {
        $scripts = glob('/var/www/html/assets/*.js');
        self::assertNotEmpty($scripts);

        $response = $this->get('/assets/' . basename($scripts[0]));

        self::assertSame(200, $response['status']);
        self::assertStringContainsString('javascript', $response['headers']['content-type']);
        $this->assertPrivacyHeaders($response['headers']);
    }

    public static function icons(): array
    {
        return [['/favicon.svg', 'image/svg+xml'], ['/apple-touch-icon.png', 'image/png']];
    }

    #[DataProvider('icons')]
    public function testIconsAreServedAsImages(string $path, string $type): void
    {
        $response = $this->get($path);

        self::assertSame(200, $response['status']);
        self::assertSame($type, $response['headers']['content-type']);
        self::assertStringContainsString("href=\"$path\"", file_get_contents('/var/www/html/index.html'));
        if ($type === 'image/png') {
            self::assertSame([180, 180], array_slice(getimagesizefromstring($response['body']), 0, 2));
        }
    }

    public static function appAddresses(): array
    {
        return [['/'], ['/index.html'], ['/l/abc'], ['/admin']];
    }

    /** A cached index.html would still ask for assets that a later deploy has removed. */
    #[DataProvider('appAddresses')]
    public function testTheAppPageIsAlwaysRevalidated(string $path): void
    {
        $response = $this->get($path);

        self::assertSame(200, $response['status']);
        self::assertSame('no-cache', $response['headers']['cache-control'] ?? null);
    }

    public function testBuiltFilesMayBeCached(): void
    {
        $scripts = glob('/var/www/html/assets/*.js');
        self::assertNotEmpty($scripts);

        $response = $this->get('/assets/' . basename($scripts[0]));

        self::assertArrayNotHasKey('cache-control', $response['headers']);
    }

    public function testApiStillAnswersWithJson(): void
    {
        $response = $this->get('/api/health');

        self::assertSame(200, $response['status']);
        self::assertStringStartsWith('application/json', $response['headers']['content-type']);
        self::assertTrue(json_decode($response['body'], true)['ok']);
        $this->assertPrivacyHeaders($response['headers']);
    }

    public function testUnknownApiAddressIsNotTheApp(): void
    {
        $response = $this->get('/api/nope');

        self::assertSame(404, $response['status']);
        self::assertStringStartsWith('application/json', $response['headers']['content-type']);
    }

    /** The api folder has its own rewrite rules, so it needs its own redirect. */
    public static function addresses(): array
    {
        return [['/'], ['/l/abc'], ['/api/health'], ['/api/list/abc?x=1']];
    }

    #[DataProvider('addresses')]
    public function testPlainHttpIsSentToHttps(string $path): void
    {
        $response = $this->get($path, ['Host: ' . self::LIVE_HOST]);

        self::assertSame(301, $response['status']);
        self::assertSame('https://' . self::LIVE_HOST . $path, $response['headers']['location']);
        $this->assertPrivacyHeaders($response['headers']);
    }

    public function testCertificateChecksAreNotRedirected(): void
    {
        $response = $this->get('/.well-known/acme-challenge/token', ['Host: ' . self::LIVE_HOST]);

        self::assertSame(404, $response['status']);
    }

    public function testALookalikeOfLocalhostIsRedirected(): void
    {
        self::assertSame(301, $this->get('/', ['Host: localhost.example.com'])['status']);
    }

    /** @param array<string, string> $headers */
    private function assertPrivacyHeaders(array $headers): void
    {
        self::assertSame('no-referrer', $headers['referrer-policy'] ?? null);
        self::assertSame('noindex, nofollow', $headers['x-robots-tag'] ?? null);
        self::assertSame('nosniff', $headers['x-content-type-options'] ?? null);
    }

    /**
     * @param list<string> $send
     * @return array{status: int, headers: array<string, string>, body: string}
     */
    private function get(string $path, array $send = []): array
    {
        $headers = [];
        $curl = curl_init("http://localhost$path");
        curl_setopt_array($curl, [
            CURLOPT_HTTPHEADER => $send,
            CURLOPT_RETURNTRANSFER => true,
            CURLOPT_TIMEOUT => 10,
            CURLOPT_HEADERFUNCTION => function (CurlHandle $curl, string $line) use (&$headers): int {
                $parts = explode(':', $line, 2);
                if (count($parts) === 2) {
                    $name = strtolower(trim($parts[0]));
                    $value = trim($parts[1]);
                    $headers[$name] = isset($headers[$name]) ? "$headers[$name]\n$value" : $value;
                }

                return strlen($line);
            },
        ]);
        $body = curl_exec($curl);
        if ($body === false) {
            throw new RuntimeException(curl_error($curl));
        }

        return ['status' => curl_getinfo($curl, CURLINFO_RESPONSE_CODE), 'headers' => $headers, 'body' => $body];
    }
}
