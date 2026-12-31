<?php

declare(strict_types=1);

namespace Tests\Api;

use PHPUnit\Framework\Attributes\DataProvider;
use Tests\Api\Support\ApiTestCase;

final class PeopleTest extends ApiTestCase
{
    public static function routes(): array
    {
        return [
            'list' => ['GET', '/admin/people'],
            'create' => ['POST', '/admin/people'],
            'rename' => ['POST', '/admin/people/1'],
        ];
    }

    #[DataProvider('routes')]
    public function testRequiresLogin(string $method, string $path): void
    {
        $response = $this->request($method, $path, $method === 'POST' ? ['name' => 'Sam'] : null);

        self::assertSame(401, $response['status']);
        self::assertSame('1', (string) $this->db()->query('SELECT COUNT(*) FROM people')->fetchColumn());
    }

    public function testCreateRenameAndList(): void
    {
        $this->login();
        $owner = ['id' => $this->ownerId(), 'name' => 'Me', 'isOwner' => true, 'deletable' => false];

        $created = $this->request('POST', '/admin/people', ['name' => '  Grandma  ']);
        self::assertSame(201, $created['status']);
        $id = $created['body']['id'];
        self::assertSame(['id' => $id, 'name' => 'Grandma', 'isOwner' => false, 'deletable' => true], $created['body']);

        $renamed = $this->request('POST', "/admin/people/$id", ['name' => 'Nana 🎄']);
        self::assertSame(200, $renamed['status']);
        self::assertSame(['id' => $id, 'name' => 'Nana 🎄', 'isOwner' => false, 'deletable' => true], $renamed['body']);

        $list = $this->request('GET', '/admin/people');
        self::assertSame(200, $list['status']);
        self::assertSame([$owner, $renamed['body']], $list['body']);
    }

    public static function badNames(): array
    {
        return [
            'missing' => [[]],
            'blank' => [['name' => "  \u{00A0} "]],
            'not a string' => [['name' => 5]],
            'longer than the column' => [['name' => str_repeat('a', 101)]],
        ];
    }

    #[DataProvider('badNames')]
    public function testRejectsBadName(array $input): void
    {
        $this->login();

        $created = $this->request('POST', '/admin/people', $input);
        $renamed = $this->request('POST', '/admin/people/' . $this->ownerId(), $input);

        self::assertSame(422, $created['status']);
        self::assertSame(422, $renamed['status']);
        self::assertSame(['Me'], $this->db()->query('SELECT name FROM people')->fetchAll(\PDO::FETCH_COLUMN));
    }

    public function testRenamingUnknownPersonIs404(): void
    {
        $this->login();

        foreach (['999999', $this->ownerId() . 'abc'] as $id) {
            self::assertSame(404, $this->request('POST', "/admin/people/$id", ['name' => 'Sam'])['status']);
        }
    }
}
