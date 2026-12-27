<?php

declare(strict_types=1);

namespace Tests\Api;

use PHPUnit\Framework\Attributes\DataProvider;
use PHPUnit\Framework\TestCase;

/**
 * Tests bootstrap helpers that no real route exercises yet. Each test serves a short
 * script from the test container's document root, which is outside the repository.
 */
final class BootstrapTest extends TestCase
{
    /** @return array{status: int, body: string} */
    private function probe(string $code, string $method = 'GET', ?string $body = null, string $type = 'application/json'): array
    {
        // A new name each time, so opcache never serves an earlier script.
        $name = 'probe-' . bin2hex(random_bytes(8)) . '.php';
        $file = "/var/www/html/$name";
        $bootstrap = var_export(dirname(__DIR__, 2) . '/api/src/bootstrap.php', true);
        file_put_contents($file, "<?php require $bootstrap; install_error_handlers(); $code");

        try {
            $curl = curl_init("http://localhost/$name");
            curl_setopt_array($curl, [
                CURLOPT_CUSTOMREQUEST => $method,
                CURLOPT_RETURNTRANSFER => true,
                CURLOPT_TIMEOUT => 10,
            ]);
            if ($body !== null) {
                curl_setopt($curl, CURLOPT_HTTPHEADER, ["Content-Type: $type"]);
                curl_setopt($curl, CURLOPT_POSTFIELDS, $body);
            }
            $response = curl_exec($curl);

            return ['status' => curl_getinfo($curl, CURLINFO_RESPONSE_CODE), 'body' => $response];
        } finally {
            unlink($file);
        }
    }

    public static function unexpectedFailures(): array
    {
        return [
            'exception' => ['throw new RuntimeException("db password hunter2");'],
            'error' => ['no_such_function();'],
            'warning' => ['file_get_contents("/no/such/file"); echo "went on";'],
        ];
    }

    #[DataProvider('unexpectedFailures')]
    public function testUnexpectedFailureGivesGenericError(string $code): void
    {
        self::assertSame(['status' => 500, 'body' => '{"error":"Server error"}'], $this->probe($code));
    }

    public function testBodyReturnsTheJsonObject(): void
    {
        $response = $this->probe('respond(body(), 201);', 'POST', '{"name":"mug","tags":[1]}');

        self::assertSame(['status' => 201, 'body' => '{"name":"mug","tags":[1]}'], $response);
    }

    public static function notObjects(): array
    {
        return [[''], ['[]'], ['[1]'], ['1'], ['"a"'], ['null'], ['{broken']];
    }

    #[DataProvider('notObjects')]
    public function testBodyRejectsAnythingButAnObject(string $input): void
    {
        $response = $this->probe('body(); respond("accepted");', 'POST', $input);

        self::assertSame(400, $response['status']);
        self::assertStringStartsWith('{"error":', $response['body']);
    }

    public function testBodyRejectsNonJsonPost(): void
    {
        $response = $this->probe('body(); respond("accepted");', 'POST', '{}', 'text/plain');

        self::assertSame(415, $response['status']);
    }

    public function testRoutePassesPathParamsAsStrings(): void
    {
        $response = $this->probe(
            'route("GET", "/gifts/{id}/remove", fn () => respond("wrong method"));'
            . 'route("POST", "/gifts/{id}/remove", fn ($id) => respond(["id" => $id]));'
            . 'dispatch("POST", "/gifts/7/remove");',
            'POST',
            '{}',
        );

        self::assertSame(['status' => 200, 'body' => '{"id":"7"}'], $response);
    }

    public static function unmatched(): array
    {
        return [['GET', '/gifts'], ['GET', '/gifts/7/x'], ['GET', '/x/gifts/7'], ['POST', '/gifts/7']];
    }

    #[DataProvider('unmatched')]
    public function testRouteMatchesTheWholePathAndMethod(string $method, string $path): void
    {
        $response = $this->probe(
            'route("GET", "/gifts/{id}", fn () => respond("matched"));'
            . "dispatch('$method', '$path');",
            $method,
            $method === 'POST' ? '{}' : null,
        );

        self::assertSame(['status' => 404, 'body' => '{"error":"Not found"}'], $response);
    }
}
