<?php

declare(strict_types=1);

namespace Tests\Api;

use PHPUnit\Framework\Attributes\DataProvider;
use Tests\Api\Support\ApiTestCase;

final class AuthTest extends ApiTestCase
{
    private function attempt(string $password): array
    {
        return $this->request('POST', '/admin/login', ['password' => $password]);
    }

    private function isAdmin(): bool
    {
        $response = $this->request('GET', '/admin/session');
        self::assertSame(200, $response['status']);

        return $response['body']['admin'];
    }

    /** The name=value of the session cookie a browser would keep: the last one set. */
    private function sessionCookie(array $response): string
    {
        self::assertArrayHasKey('set-cookie', $response['headers']);

        $cookies = explode("\n", $response['headers']['set-cookie']);

        return explode(';', end($cookies))[0];
    }

    /** Sends a request with exactly this cookie, outside the test's cookie jar. */
    private function statusAndBody(string $url, ?string $cookie = null): array
    {
        $curl = curl_init($url);
        curl_setopt_array($curl, [CURLOPT_RETURNTRANSFER => true, CURLOPT_TIMEOUT => 10]);
        if ($cookie !== null) {
            curl_setopt($curl, CURLOPT_COOKIE, $cookie);
        }
        $body = curl_exec($curl);

        return [curl_getinfo($curl, CURLINFO_RESPONSE_CODE), $body];
    }

    private function failedAttempts(int $count, int $minutesAgo): void
    {
        $insert = $this->db()->prepare(
            "INSERT INTO login_attempts (ip, attempted_at) VALUES (?, NOW() - INTERVAL $minutesAgo MINUTE)",
        );
        for ($i = 0; $i < $count; $i++) {
            // The address the tests' own requests come from.
            $insert->execute([gethostbyname('localhost')]);
        }
    }

    public function testWrongPasswordIs401(): void
    {
        $response = $this->attempt('wrong');

        self::assertSame(401, $response['status']);
        self::assertIsString($response['body']['error']);
        self::assertFalse($this->isAdmin());
    }

    public static function notPasswords(): array
    {
        return [[[]], [['password' => null]], [['password' => 1]], [['password' => ['testpassword']]]];
    }

    #[DataProvider('notPasswords')]
    public function testMissingOrNonStringPasswordIs401(array $body): void
    {
        self::assertSame(401, $this->request('POST', '/admin/login', $body)['status']);
    }

    public function testAnonymousSessionIsNotAdminAndSetsNoCookie(): void
    {
        $response = $this->request('GET', '/admin/session');

        self::assertSame(['admin' => false], $response['body']);
        self::assertArrayNotHasKey('set-cookie', $response['headers']);
    }

    public function testLoginThenSessionIsAdmin(): void
    {
        $this->login();

        self::assertTrue($this->isAdmin());
    }

    public function testLoginReplacesAnExistingSessionId(): void
    {
        $first = $this->sessionCookie($this->attempt('testpassword'));
        $second = $this->sessionCookie($this->attempt('testpassword'));

        self::assertNotSame($first, $second);
        $url = 'http://localhost/api/admin/session';
        self::assertSame([200, '{"admin":false}'], $this->statusAndBody($url, $first));
        self::assertSame([200, '{"admin":true}'], $this->statusAndBody($url, $second));
    }

    public function testLogoutEndsSession(): void
    {
        $cookie = $this->sessionCookie($this->attempt('testpassword'));

        $url = 'http://localhost/api/admin/session';
        self::assertSame([200, '{"admin":true}'], $this->statusAndBody($url, $cookie));

        self::assertSame(200, $this->request('POST', '/admin/logout')['status']);
        self::assertFalse($this->isAdmin());
        // The old cookie is dead on the server, not just dropped by the browser.
        self::assertSame([200, '{"admin":false}'], $this->statusAndBody($url, $cookie));
    }

    public function testCookieIsHttpOnlySameSiteStrict(): void
    {
        $cookie = $this->attempt('testpassword')['headers']['set-cookie'] ?? '';

        self::assertStringContainsStringIgnoringCase('; HttpOnly', $cookie);
        self::assertStringContainsStringIgnoringCase('; SameSite=Strict', $cookie);
        // The local config has cookie_secure off, as the containers serve plain HTTP.
        self::assertStringNotContainsStringIgnoringCase('; secure', $cookie);
    }

    public function testMalformedSessionCookieIsNotAdmin(): void
    {
        self::assertSame(
            [200, '{"admin":false}'],
            $this->statusAndBody('http://localhost/api/admin/session', 'wishlist=not!a/session'),
        );
    }

    public function testSixthAttemptAfterFiveFailuresIs429(): void
    {
        for ($i = 0; $i < 5; $i++) {
            self::assertSame(401, $this->attempt('wrong')['status']);
        }

        $response = $this->attempt('testpassword');

        self::assertSame(429, $response['status']);
        self::assertIsString($response['body']['error']);
        self::assertFalse($this->isAdmin());
    }

    public function testRefusedAttemptsDoNotExtendTheLock(): void
    {
        $this->failedAttempts(5, 14);

        self::assertSame(429, $this->attempt('wrong')['status']);
        self::assertSame(5, (int) $this->db()->query('SELECT COUNT(*) FROM login_attempts')->fetchColumn());
    }

    public function testFailuresOlderThanFifteenMinutesDoNotCount(): void
    {
        $this->failedAttempts(5, 16);

        $this->login();
    }

    public function testSuccessfulLoginsAreNotCountedAsFailures(): void
    {
        for ($i = 0; $i < 6; $i++) {
            $this->login();
        }
    }

    public function testFormPostIsRejected415(): void
    {
        $response = $this->send(
            'POST',
            '/admin/login',
            'password=testpassword',
            'application/x-www-form-urlencoded',
        );

        self::assertSame(415, $response['status']);
        self::assertFalse($this->isAdmin());
    }

    public function testEmptyHashNeverLogsIn(): void
    {
        require_once __DIR__ . '/../../api/src/auth.php';

        self::assertFalse(verify_admin_password('', ''));
        self::assertFalse(verify_admin_password('testpassword', ''));

        $hash = password_hash('testpassword', PASSWORD_BCRYPT, ['cost' => 4]);
        self::assertTrue(verify_admin_password('testpassword', $hash));
        self::assertFalse(verify_admin_password('wrong', $hash));
    }

    public function testRequireAdminIs401UntilLoggedIn(): void
    {
        // No real route needs a login yet, so serve a script from the test container's document root.
        $name = 'probe-' . bin2hex(random_bytes(8)) . '.php';
        $src = var_export(dirname(__DIR__, 2) . '/api/src', true);
        file_put_contents(
            "/var/www/html/$name",
            "<?php \$src = $src; require \"\$src/bootstrap.php\"; require \"\$src/auth.php\";"
            . ' install_error_handlers(); require_admin(); respond("in");',
        );

        try {
            [$status, $body] = $this->statusAndBody("http://localhost/$name");
            self::assertSame(401, $status);
            self::assertStringStartsWith('{"error":', $body);

            $cookie = $this->sessionCookie($this->attempt('testpassword'));
            self::assertSame([200, '"in"'], $this->statusAndBody("http://localhost/$name", $cookie));
        } finally {
            unlink("/var/www/html/$name");
        }
    }
}
