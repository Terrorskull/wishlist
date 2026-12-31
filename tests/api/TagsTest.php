<?php

declare(strict_types=1);

namespace Tests\Api;

use PHPUnit\Framework\Attributes\DataProvider;
use Tests\Api\Support\ApiTestCase;

final class TagsTest extends ApiTestCase
{
    public static function routes(): array
    {
        return [
            'list' => ['GET', '/admin/tags'],
            'rename' => ['POST', '/admin/tags/1'],
            'remove' => ['POST', '/admin/tags/1/remove'],
        ];
    }

    #[DataProvider('routes')]
    public function testRequiresLogin(string $method, string $path): void
    {
        self::assertSame(401, $this->request($method, $path)['status']);
    }

    private function tags(): array
    {
        return $this->request('GET', '/admin/tags')['body'];
    }

    /** name => how many gifts */
    private function counts(): array
    {
        return array_column($this->tags(), 'gifts', 'name');
    }

    private function tagId(string $name): int
    {
        return array_column($this->tags(), 'id', 'name')[$name];
    }

    private function update(array $gift, array $fields): array
    {
        return $this->request('POST', "/admin/gifts/{$gift['id']}", $fields + [
            'name' => $gift['name'],
            'quantity' => $gift['quantity'],
        ]);
    }

    public function testTagsAreSavedInNameOrderKeptWhenLeftOutAndClearedWhenEmpty(): void
    {
        $this->login();

        $gift = $this->createGift($this->ownerId(), ['tags' => [' Book ', 'Bass']]);
        self::assertSame(['Bass', 'Book'], $gift['tags']);
        self::assertSame(['Bass', 'Book'], $this->update($gift, [])['body']['tags']);
        self::assertSame([], $this->update($gift, ['tags' => []])['body']['tags']);
        // A tag stays until it is removed on purpose.
        self::assertSame(['Bass' => 0, 'Book' => 0], $this->counts());
    }

    public function testCapitalsDoNotMakeANewTagAndTheFirstSpellingIsKept(): void
    {
        $this->login();
        $this->createGift($this->ownerId(), ['tags' => ['Bass']]);

        $gift = $this->createGift($this->ownerId(), ['tags' => ['bass', 'BASS']]);

        self::assertSame(['Bass'], $gift['tags']);
        self::assertSame(['Bass' => 2], $this->counts());
    }

    public static function badTags(): array
    {
        return [
            'not a list' => ['Bass'],
            'not text' => [[5]],
            'blank' => [['  ']],
            'too long' => [[str_repeat('a', 31)]],
            'too many' => [array_map(fn (int $i): string => "t$i", range(1, 11))],
        ];
    }

    #[DataProvider('badTags')]
    public function testRefusesBadTagsAndSavesNothing(mixed $tags): void
    {
        $this->login();

        $response = $this->request('POST', '/admin/gifts', [
            'personId' => $this->ownerId(), 'name' => 'Mug', 'quantity' => 1, 'tags' => $tags,
        ]);

        self::assertSame(422, $response['status']);
        self::assertSame([], $this->request('GET', '/admin/gifts')['body']);
        self::assertSame([], $this->tags());
    }

    public function testRecipientsAndTheFrontPageGetTags(): void
    {
        $this->login();
        $gift = $this->createGift($this->ownerId(), ['tags' => ['Bass']]);
        $list = $this->addList([$gift['id']]);
        $this->db()->exec('UPDATE lists SET is_public = 1');

        self::assertSame(['Bass'], $this->sharedGifts($list)[0]['tags']);
        self::assertSame(['Bass'], $this->request('GET', "/public/lists/{$list['id']}")['body']['gifts'][0]['tags']);
    }

    public function testDuplicatingAGiftAndCopyingAListKeepTags(): void
    {
        $this->login();
        $gift = $this->createGift($this->ownerId(), ['tags' => ['Bass']]);
        $list = $this->addList([$gift['id']]);

        $copy = $this->request('POST', "/admin/gifts/{$gift['id']}/duplicate")['body'];
        $copied = $this->request('POST', "/admin/lists/{$list['id']}/copy")['body'];

        self::assertSame(['Bass'], $copy['tags']);
        self::assertSame(['Bass'], $this->request('GET', "/admin/lists/{$copied['id']}")['body']['gifts'][0]['tags']);
        self::assertSame(['Bass' => 3], $this->counts());
    }

    public function testRenameChangesEveryGiftIncludingCapitalsOnly(): void
    {
        $this->login();
        $this->createGift($this->ownerId(), ['tags' => ['bass']]);

        self::assertSame(200, $this->request('POST', "/admin/tags/{$this->tagId('bass')}", ['name' => 'Bass'])['status']);
        self::assertSame(['Bass'], $this->request('GET', '/admin/gifts')['body'][0]['tags']);
    }

    public function testTakingAnotherTagsNameNeedsMergeAndCombinesThem(): void
    {
        $this->login();
        $this->createGift($this->ownerId(), ['tags' => ['Book', 'Books']]);
        $this->createGift($this->ownerId(), ['tags' => ['Books']]);
        $path = "/admin/tags/{$this->tagId('Books')}";

        self::assertSame(409, $this->request('POST', $path, ['name' => 'book'])['status']);
        self::assertSame(['Book' => 1, 'Books' => 2], $this->counts());

        self::assertSame(200, $this->request('POST', $path, ['name' => 'Book', 'merge' => true])['status']);
        self::assertSame(['Book' => 2], $this->counts());
    }

    public function testRemoveTakesTheTagOffGiftsAndKeepsThem(): void
    {
        $this->login();
        $this->createGift($this->ownerId(), ['tags' => ['Bass', 'Book']]);

        $response = $this->request('POST', "/admin/tags/{$this->tagId('Bass')}/remove");

        self::assertSame(['Book'], array_column($response['body'], 'name'));
        self::assertSame(['Book'], $this->request('GET', '/admin/gifts')['body'][0]['tags']);
    }

    public function testAnUnknownTagIsNotFound(): void
    {
        $this->login();

        self::assertSame(404, $this->request('POST', '/admin/tags/999', ['name' => 'x'])['status']);
        self::assertSame(404, $this->request('POST', '/admin/tags/999/remove')['status']);
    }
}
