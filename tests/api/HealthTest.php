<?php

declare(strict_types=1);

namespace Tests\Api;

use PHPUnit\Framework\Attributes\DataProvider;
use Tests\Api\Support\ApiTestCase;

final class HealthTest extends ApiTestCase
{
    public function testHealthReportsOneOwner(): void
    {
        $response = $this->request('GET', '/health');

        self::assertSame(200, $response['status']);
        self::assertSame(['ok' => true, 'owners' => 1], $response['body']);
        self::assertStringStartsWith('application/json', $response['headers']['content-type']);
    }

    public function testUnknownRouteIs404WithError(): void
    {
        $response = $this->request('GET', '/nope');

        self::assertSame(404, $response['status']);
        self::assertIsString($response['body']['error']);
    }

    public static function jsonResponses(): array
    {
        return [
            'success' => ['GET', '/health'],
            'unknown route' => ['GET', '/nope'],
            'admin session' => ['GET', '/admin/session'],
            'failed login' => ['POST', '/admin/login'],
            'login required' => ['GET', '/admin/lists'],
        ];
    }

    #[DataProvider('jsonResponses')]
    public function testJsonResponsesAreNotStored(string $method, string $path): void
    {
        self::assertSame('no-store', $this->request($method, $path)['headers']['cache-control'] ?? null);
    }

    public function testResponsesWithASessionAreNotStored(): void
    {
        $this->login();

        foreach (['/admin/session', '/admin/lists'] as $path) {
            self::assertSame('no-store', $this->request('GET', $path)['headers']['cache-control'] ?? null, $path);
        }
    }

    public static function privateFiles(): array
    {
        return [['/src/bootstrap.php'], ['/config.php'], ['/config.example.php']];
    }

    #[DataProvider('privateFiles')]
    public function testPrivateFilesAreNotServed(string $path): void
    {
        self::assertNotSame(200, $this->request('GET', $path)['status']);
    }

    public static function crossSiteContentTypes(): array
    {
        return [
            'urlencoded form' => ['application/x-www-form-urlencoded'],
            'multipart form' => ['multipart/form-data; boundary=x'],
            'plain text' => ['text/plain'],
            'lookalike' => ['application/jsonp'],
        ];
    }

    #[DataProvider('crossSiteContentTypes')]
    public function testPostWithoutJsonContentTypeIs415(string $contentType): void
    {
        $response = $this->send('POST', '/health', 'a=1', $contentType);

        self::assertSame(415, $response['status']);
        self::assertIsString($response['body']['error']);
    }

    public function testJsonContentTypeWithCharsetPassesTheCheck(): void
    {
        // There is no POST route for /health, so passing the check ends in 404.
        $response = $this->send('POST', '/health', '{}', 'Application/JSON; charset=utf-8');

        self::assertSame(404, $response['status']);
    }
}
