<?php

declare(strict_types=1);

namespace Tests\Api;

use Tests\Api\Support\ApiTestCase;

require_once __DIR__ . '/../../api/src/bootstrap.php';
require_once __DIR__ . '/../../api/src/validate.php';
require_once __DIR__ . '/../../api/src/picture.php';
require_once __DIR__ . '/../../api/src/upload.php';

/** Own copies of store pictures. No test here reaches the internet. */
final class OwnPictureTest extends ApiTestCase
{
    private const OUTSIDE = 'https://shop.example/kite.jpg';

    private string $folder;

    protected function setUp(): void
    {
        parent::setUp();
        $this->folder = sys_get_temp_dir() . '/own-pictures-' . bin2hex(random_bytes(8));
    }

    protected function tearDown(): void
    {
        exec('rm -rf ' . escapeshellarg($this->folder));
    }

    private function png(): string
    {
        ob_start();
        imagepng(imagecreatetruecolor(20, 10));

        return ob_get_clean();
    }

    /** A sender that answers every request with this. */
    private function answer(string $body, int $status = 200, bool $cut = false): callable
    {
        return fn (): array => ['status' => $status, 'location' => null, 'body' => $body, 'cut' => $cut];
    }

    private function fetched(callable $send): ?string
    {
        return \fetch_picture(self::OUTSIDE, fn (): array => ['8.8.8.8'], $send);
    }

    public function testFetchesAPicture(): void
    {
        self::assertSame('bytes', $this->fetched($this->answer('bytes')));
    }

    public function testRejectsACutOffDownload(): void
    {
        self::assertNull($this->fetched($this->answer('half a pict', 200, true)));
    }

    public function testNeverRequestsAPrivateAddress(): void
    {
        $send = fn () => self::fail('requested');

        self::assertNull(\fetch_picture('https://127.0.0.1/a.jpg', fn (): array => [], $send));
    }

    public function testKeepsACopyOfAnOutsidePicture(): void
    {
        $url = \own_picture(self::OUTSIDE, $this->folder, fn (): string => $this->png());

        self::assertMatchesRegularExpression('#^/api/uploads/[0-9a-f]{32}\.jpg$#', $url);
        $file = "{$this->folder}/" . basename($url);
        self::assertSame([20, 10, IMAGETYPE_JPEG], array_slice(getimagesize($file), 0, 3));
    }

    public function testKeepsTheAddressWhenThereIsNoPicture(): void
    {
        foreach ([null, '<html>blocked</html>', ''] as $reply) {
            self::assertSame(self::OUTSIDE, \own_picture(self::OUTSIDE, $this->folder, fn (): ?string => $reply));
        }
        self::assertDirectoryDoesNotExist($this->folder);
    }

    public function testLeavesNothingAndSavedPicturesAlone(): void
    {
        $fetch = fn () => self::fail('fetched');
        $saved = '/api/uploads/' . str_repeat('a', 32) . '.jpg';

        self::assertNull(\own_picture(null, $this->folder, $fetch));
        self::assertSame($saved, \own_picture($saved, $this->folder, $fetch));
    }

    public function testSavingAGiftKeepsAnAddressThatCannotBeFetched(): void
    {
        $this->login();
        $url = 'https://127.0.0.1/a.jpg';

        $gift = $this->createGift($this->ownerId(), ['imageUrl' => $url]);
        $updated = $this->request('POST', "/admin/gifts/{$gift['id']}", ['name' => 'Kite', 'quantity' => 1, 'imageUrl' => $url]);

        self::assertSame($url, $gift['imageUrl']);
        self::assertSame(200, $updated['status']);
        self::assertSame($url, $updated['body']['imageUrl']);
    }

    public function testConvertsExistingGifts(): void
    {
        $saved = '/api/uploads/' . str_repeat('a', 32) . '.jpg';
        $gifts = [];
        foreach (['Kite' => self::OUTSIDE, 'Mug' => 'https://shop.example/blocked.jpg', 'Sock' => $saved, 'Hat' => null] as $name => $url) {
            $gifts[$name] = $this->addGift(1, $name);
            $this->db()->prepare('UPDATE gifts SET image_url = ? WHERE id = ?')->execute([$url, $gifts[$name]]);
        }
        $this->db()->exec("UPDATE gifts SET removed_at = UTC_TIMESTAMP() WHERE id = {$gifts['Kite']}");
        $fetch = fn (string $url): ?string => $url === self::OUTSIDE ? $this->png() : null;

        $result = \copy_outside_pictures($this->db(), $this->folder, $fetch);

        self::assertSame(['copied' => 1, 'kept' => ['Mug']], $result);
        $now = $this->db()->query('SELECT name, image_url FROM gifts')->fetchAll(\PDO::FETCH_KEY_PAIR);
        self::assertStringStartsWith('/api/uploads/', $now['Kite']);
        self::assertSame('https://shop.example/blocked.jpg', $now['Mug']);
        self::assertSame($saved, $now['Sock']);
        self::assertNull($now['Hat']);
    }

    public function testTheConverterCannotBeRunFromTheWeb(): void
    {
        self::assertSame(404, $this->request('GET', '/pictures.php')['status']);
    }
}
