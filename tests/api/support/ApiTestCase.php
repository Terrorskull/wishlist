<?php

declare(strict_types=1);

namespace Tests\Api\Support;

use CurlHandle;
use PDO;
use PHPUnit\Framework\TestCase;
use RuntimeException;

/** Sends real HTTP requests to Apache in this container, against the test database. */
abstract class ApiTestCase extends TestCase
{
    protected const BASE = 'http://localhost/api';

    private CurlHandle $curl;
    // Shared: PHPUnit keeps every test object, so a connection each would use them all up.
    private static ?PDO $pdo = null;

    protected function setUp(): void
    {
        // Tests empty every table, so never run them against the development database.
        if (getenv('DB_HOST') !== 'db-test') {
            throw new RuntimeException('Run the tests in the web-test container.');
        }

        $this->curl = curl_init();

        foreach (['purchases', 'list_gifts', 'lists', 'gift_tags', 'tags', 'gifts', 'people', 'login_attempts'] as $table) {
            $this->db()->exec("DELETE FROM $table");
        }
        $this->db()->exec("INSERT INTO people (name, is_owner) VALUES ('Me', 1)");
    }

    protected function db(): PDO
    {
        if (self::$pdo === null) {
            $config = require __DIR__ . '/../../../api/config.php';
            self::$pdo = new PDO(
                "mysql:host={$config['db_host']};dbname={$config['db_name']};charset=utf8mb4",
                $config['db_user'],
                $config['db_pass'],
                [
                    PDO::ATTR_ERRMODE => PDO::ERRMODE_EXCEPTION,
                    PDO::ATTR_EMULATE_PREPARES => false,
                    PDO::ATTR_DEFAULT_FETCH_MODE => PDO::FETCH_ASSOC,
                ],
            );
        }

        return self::$pdo;
    }

    /** Logs in as the admin; the cookie stays for the rest of the test. */
    protected function login(): void
    {
        $response = $this->request('POST', '/admin/login', ['password' => 'testpassword']);
        self::assertSame(200, $response['status']);
    }

    /** Creates a gift through the API (the test must be logged in) and returns its JSON. */
    protected function createGift(int $personId, array $fields = []): array
    {
        $response = $this->request('POST', '/admin/gifts', $fields + [
            'personId' => $personId,
            'name' => 'Mug',
            'quantity' => 3,
        ]);
        self::assertSame(201, $response['status']);

        return $response['body'];
    }

    protected function ownerId(): int
    {
        return (int) $this->db()->query('SELECT id FROM people WHERE is_owner = 1')->fetchColumn();
    }

    /** Inserts a person who is not the owner. */
    protected function addPerson(string $name = 'Grandma'): int
    {
        $this->db()->prepare('INSERT INTO people (name) VALUES (?)')->execute([$name]);

        return (int) $this->db()->lastInsertId();
    }

    /** Inserts a gift without logging in, wished by the owner unless said otherwise. Returns its id. */
    protected function addGift(
        int $quantity = 1,
        string $name = 'Mug',
        ?int $personId = null,
        int $priority = 3,
    ): int {
        $this->db()->prepare('INSERT INTO gifts (person_id, name, quantity, priority) VALUES (?, ?, ?, ?)')
            ->execute([$personId ?? $this->ownerId(), $name, $quantity, $priority]);

        return (int) $this->db()->lastInsertId();
    }

    /**
     * Inserts a list with these gifts, in order, and a private link.
     *
     * @return array{id: int, token: string}
     */
    protected function addList(array $giftIds, string $title = 'Christmas'): array
    {
        $token = bin2hex(random_bytes(16));
        $this->db()->prepare('INSERT INTO lists (title, person_id, token) VALUES (?, ?, ?)')
            ->execute([$title, $this->ownerId(), $token]);
        $listId = (int) $this->db()->lastInsertId();
        $insert = $this->db()->prepare('INSERT INTO list_gifts (list_id, gift_id, position) VALUES (?, ?, ?)');
        foreach ($giftIds as $position => $giftId) {
            $insert->execute([$listId, $giftId, $position]);
        }

        return ['id' => $listId, 'token' => $token];
    }

    /** Records a purchase through a recipient's link. Reveals, as the test may be logged in. */
    protected function setMine(array $list, int $giftId, int $mine, int $was = 0): array
    {
        return $this->request('POST', "/list/{$list['token']}/gifts/$giftId?reveal=1", ['mine' => $mine, 'was' => $was]);
    }

    /** The gifts a recipient sees. Reveals, as the test may be logged in. */
    protected function sharedGifts(array $list): array
    {
        $response = $this->request('GET', "/list/{$list['token']}?reveal=1");
        self::assertSame(200, $response['status']);

        return $response['body']['gifts'];
    }

    /** Puts the gift on a new list and records a purchase through it. Returns the list id. */
    protected function buy(int $giftId, int $quantity, string $title = 'Christmas'): int
    {
        $this->db()->prepare('INSERT INTO lists (title, person_id) VALUES (?, ?)')
            ->execute([$title, $this->ownerId()]);
        $listId = (int) $this->db()->lastInsertId();
        $this->db()->prepare('INSERT INTO list_gifts (list_id, gift_id) VALUES (?, ?)')
            ->execute([$listId, $giftId]);
        $this->db()->prepare('INSERT INTO purchases (list_id, gift_id, quantity) VALUES (?, ?, ?)')
            ->execute([$listId, $giftId, $quantity]);

        return $listId;
    }

    /**
     * A POST without $json sends an empty object, as the front end does.
     *
     * @return array{status: int, body: mixed, headers: array<string, string>}
     */
    protected function request(string $method, string $path, ?array $json = null): array
    {
        if ($json === null && $method !== 'POST') {
            return $this->send($method, $path);
        }

        return $this->send(
            $method,
            $path,
            json_encode($json ?: (object) [], JSON_THROW_ON_ERROR),
            'application/json',
        );
    }

    /**
     * Sends a raw body with any content type. Cookies persist for the whole test.
     * Header names are lower case; repeated headers are joined with newlines.
     *
     * @return array{status: int, body: mixed, headers: array<string, string>}
     */
    protected function send(string $method, string $path, ?string $body = null, ?string $contentType = null): array
    {
        $headers = [];
        curl_reset($this->curl);
        curl_setopt_array($this->curl, [
            CURLOPT_URL => self::BASE . $path,
            CURLOPT_CUSTOMREQUEST => $method,
            CURLOPT_RETURNTRANSFER => true,
            CURLOPT_COOKIEFILE => '',
            CURLOPT_TIMEOUT => 10,
            CURLOPT_HTTPHEADER => $contentType === null ? [] : ["Content-Type: $contentType"],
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
        if ($body !== null) {
            curl_setopt($this->curl, CURLOPT_POSTFIELDS, $body);
        }

        $response = curl_exec($this->curl);
        if ($response === false) {
            throw new RuntimeException(curl_error($this->curl));
        }

        $decoded = json_decode($response, true);

        return [
            'status' => curl_getinfo($this->curl, CURLINFO_RESPONSE_CODE),
            'body' => json_last_error() === JSON_ERROR_NONE ? $decoded : $response,
            'headers' => $headers,
        ];
    }
}
