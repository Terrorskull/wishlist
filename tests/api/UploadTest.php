<?php

declare(strict_types=1);

namespace Tests\Api;

use GdImage;
use PHPUnit\Framework\Attributes\DataProvider;
use Tests\Api\Support\ApiTestCase;

final class UploadTest extends ApiTestCase
{
    /** The folder Apache serves, which the development site shares. Tests remove only what they made. */
    private const FOLDER = __DIR__ . '/../../api/uploads';

    private const MAX_BYTES = 5 * 1024 * 1024;

    /** @var list<string> */
    private array $made = [];

    protected function tearDown(): void
    {
        foreach ($this->made as $file) {
            if (is_file($file)) {
                unlink($file);
            }
        }
    }

    public function testRequiresLogin(): void
    {
        $response = $this->upload($this->png(10, 10));

        self::assertSame(401, $response['status']);
    }

    public function testStoresAShrunkJpegAndServesIt(): void
    {
        $this->login();

        $picture = $this->stored($this->encode('imagepng', $this->canvas(1600, 1000)));

        self::assertSame('image/jpeg', $picture['type']);
        self::assertSame([800, 500, IMAGETYPE_JPEG], array_slice(getimagesizefromstring($picture['bytes']), 0, 3));
    }

    public function testShrinksTheLongestSideOfATallPicture(): void
    {
        $this->login();

        $picture = $this->stored($this->encode('imagepng', $this->canvas(500, 2000)));

        self::assertSame([200, 800], array_slice(getimagesizefromstring($picture['bytes']), 0, 2));
    }

    public static function formats(): array
    {
        return [
            'jpeg' => ['imagejpeg'],
            'png' => ['imagepng'],
            'gif' => ['imagegif'],
            'webp' => ['imagewebp'],
        ];
    }

    #[DataProvider('formats')]
    public function testAcceptsEachFormatWithoutEnlargingIt(string $encoder): void
    {
        $this->login();

        $picture = $this->stored($this->encode($encoder, $this->canvas(40, 30)));

        self::assertSame([40, 30, IMAGETYPE_JPEG], array_slice(getimagesizefromstring($picture['bytes']), 0, 3));
    }

    public static function transparentPictures(): array
    {
        return ['png' => ['imagepng'], 'gif' => ['imagegif'], 'webp' => ['imagewebp']];
    }

    #[DataProvider('transparentPictures')]
    public function testTransparencyBecomesWhite(string $encoder): void
    {
        $this->login();
        if ($encoder === 'imagegif') {
            // A palette picture whose first colour, a black, is the transparent one.
            $image = imagecreate(20, 20);
            imagecolortransparent($image, imagecolorallocate($image, 0, 0, 0));
        } else {
            $image = imagecreatetruecolor(20, 20);
            imagealphablending($image, false);
            imagesavealpha($image, true);
            imagefill($image, 0, 0, imagecolorallocatealpha($image, 0, 0, 0, 127));
        }

        $picture = $this->stored($this->encode($encoder, $image));

        $saved = imagecreatefromstring($picture['bytes']);
        self::assertSame(0xffffff, imagecolorat($saved, 10, 10));
    }

    public function testDoesNotKeepBytesHiddenInThePicture(): void
    {
        $this->login();
        $marker = '<?php echo "hidden"; ?>';

        $picture = $this->stored($this->png(10, 10) . $marker);

        self::assertStringNotContainsString($marker, $picture['bytes']);
    }

    public function testEachPictureGetsItsOwnName(): void
    {
        $this->login();
        $bytes = $this->png(10, 10);

        self::assertNotSame($this->stored($bytes)['url'], $this->stored($bytes)['url']);
    }

    public function testAcceptsExactlyFiveMegabytes(): void
    {
        $this->login();

        $this->stored(str_pad($this->png(10, 10), self::MAX_BYTES, "\0"));
    }

    public function testAcceptsExactlyFortyMegapixels(): void
    {
        $this->login();

        // The case that needs the most memory: transparency, and a request body at its largest.
        $picture = $this->stored(str_pad($this->png(8000, 5000, true), self::MAX_BYTES, "\0"));

        self::assertSame([800, 500], array_slice(getimagesizefromstring($picture['bytes']), 0, 2));
    }

    public static function badData(): array
    {
        return [
            'missing' => [null],
            'empty' => [''],
            'not text' => [5],
            'list' => [['a']],
            'not base64' => ['not base64!'],
            'data address' => ['data:image/png;base64,iVBORw0KGgo='],
            'text' => [base64_encode('<?php phpinfo();')],
            'svg' => [base64_encode('<svg xmlns="http://www.w3.org/2000/svg" width="1" height="1"/>')],
        ];
    }

    #[DataProvider('badData')]
    public function testRefusesWhatIsNotAPicture(mixed $data): void
    {
        $this->login();

        $response = $this->request('POST', '/admin/picture/upload', ['data' => $data]);

        self::assertSame(422, $response['status']);
    }

    public static function badPictures(): array
    {
        return [
            'bmp' => ['bmp'],
            'cut short' => ['cut'],
            'over 5 MB' => ['big'],
            'over 40 megapixels' => ['wide'],
            'huge header only' => ['header'],
            'huge gif frame on a small screen' => ['gif'],
        ];
    }

    #[DataProvider('badPictures')]
    public function testRefusesBadPictures(string $kind): void
    {
        $this->login();
        $bytes = match ($kind) {
            'bmp' => $this->encode('imagebmp', $this->canvas(10, 10)),
            'cut' => substr($this->png(100, 100), 0, 40),
            'big' => str_pad($this->png(10, 10), self::MAX_BYTES + 1, "\0"),
            'wide' => $this->png(8000, 5001),
            'header' => "\x89PNG\r\n\x1a\n" . $this->chunk('IHDR', pack('NN', 100_000, 100_000) . "\x08\x02\0\0\0"),
            // A 1x1 screen holding a frame of 60000x60000.
            'gif' => 'GIF89a' . pack('vv', 1, 1) . "\x80\0\0" . "\0\0\0\xff\xff\xff"
                . ',' . pack('vvvv', 0, 0, 60_000, 60_000) . "\0" . "\x02\x02\x44\x01\0;",
        };

        $response = $this->upload($bytes);

        self::assertSame(422, $response['status']);
    }

    public function testBodyOverThePostLimitGetsAJsonError(): void
    {
        $this->login();

        // Over PHP's post_max_size of 8 MB, which it warns about before any of our code runs.
        $response = $this->upload(str_repeat('a', 7 * 1024 * 1024));

        self::assertSame(422, $response['status']);
        self::assertArrayHasKey('error', (array) $response['body']);
    }

    public function testCreatesTheConfiguredFolder(): void
    {
        require_once __DIR__ . '/../../api/src/upload.php';
        $folder = sys_get_temp_dir() . '/wishlist-' . bin2hex(random_bytes(8)) . '/uploads';

        $name = \save_picture($this->png(10, 10), \uploads_dir(['uploads_dir' => $folder]));

        self::assertFileExists("$folder/$name");
        self::assertSame(realpath(__DIR__ . '/../../api') . '/uploads', \uploads_dir([]));
    }

    public static function otherFiles(): array
    {
        return [
            'php' => ['probe.php', '/uploads/probe.php'],
            'php with path info' => ['probe.php', '/uploads/probe.php/x.jpg'],
            'php in capitals' => ['probe.PHP', '/uploads/probe.PHP'],
            'html' => ['probe.html', '/uploads/probe.html'],
            'jpg with another name' => ['probe.jpg', '/uploads/probe.jpg'],
            'listing' => ['probe.txt', '/uploads/'],
            'hex name as php' => [str_repeat('a', 32) . '.php', '/uploads/' . str_repeat('a', 32) . '.php'],
        ];
    }

    #[DataProvider('otherFiles')]
    public function testNothingElseInTheFolderIsRunOrServed(string $name, string $path): void
    {
        // Apache must be the one to create the folder, as tests run as root and it could not
        // write to a folder made by them.
        $this->login();
        $this->stored($this->png(1, 1));
        $this->made[] =$file = self::FOLDER . "/$name";
        file_put_contents($file, '<?php echo "ran-", 6 * 7;');

        $response = $this->request('GET', $path);

        self::assertSame(403, $response['status']);
        self::assertStringNotContainsString('ran-', (string) json_encode($response['body']));
    }

    public function testGiftAcceptsAStoredPicture(): void
    {
        $this->login();
        $url = $this->stored($this->png(10, 10))['url'];

        $gift = $this->createGift($this->ownerId(), ['imageUrl' => $url]);

        self::assertSame($url, $gift['imageUrl']);
    }

    public static function refusedImageUrls(): array
    {
        $name = str_repeat('a', 32) . '.jpg';

        return [
            'traversal' => ['/api/uploads/../config.php'],
            'file' => ['/etc/passwd'],
            'traversal before a name' => ["/api/uploads/../uploads/$name"],
            'short name' => ['/api/uploads/abc.jpg'],
            'capitals' => ['/api/uploads/' . str_repeat('A', 32) . '.jpg'],
            'other extension' => ['/api/uploads/' . str_repeat('a', 32) . '.php'],
            'query' => ["/api/uploads/$name?x=1"],
            'relative' => ["api/uploads/$name"],
            'other host' => ["//evil.example/api/uploads/$name"],
            'http' => ["http://shop.example/api/uploads/$name"],
        ];
    }

    #[DataProvider('refusedImageUrls')]
    public function testGiftRefusesOtherPaths(string $url): void
    {
        $this->login();

        $response = $this->request('POST', '/admin/gifts', [
            'personId' => $this->ownerId(),
            'name' => 'Mug',
            'quantity' => 1,
            'imageUrl' => $url,
        ]);

        self::assertSame(422, $response['status']);
    }

    private function upload(string $bytes): array
    {
        return $this->request('POST', '/admin/picture/upload', ['data' => base64_encode($bytes)]);
    }

    /**
     * Uploads a picture that must be accepted, then fetches it as a browser would.
     *
     * @return array{url: string, type: string, bytes: string}
     */
    private function stored(string $bytes): array
    {
        $response = $this->upload($bytes);
        self::assertSame(200, $response['status']);
        $url = $response['body']['imageUrl'];
        self::assertMatchesRegularExpression('#^/api/uploads/[0-9a-f]{32}\.jpg$#D', $url);
        $this->made[] = self::FOLDER . '/' . basename($url);

        $served = $this->request('GET', substr($url, strlen('/api')));
        self::assertSame(200, $served['status']);

        return ['url' => $url, 'type' => $served['headers']['content-type'], 'bytes' => $served['body']];
    }

    private function canvas(int $width, int $height): GdImage
    {
        $image = imagecreatetruecolor($width, $height);
        imagefill($image, 0, 0, 0xcc0000);

        return $image;
    }

    private function encode(string $encoder, GdImage $image): string
    {
        ob_start();
        $encoder($image);

        return ob_get_clean();
    }

    private function chunk(string $type, string $data): string
    {
        return pack('N', strlen($data)) . $type . $data . pack('N', crc32($type . $data));
    }

    /** A black PNG, or a see-through one with $alpha, written row by row so that a huge one does not need the memory to draw it. */
    private function png(int $width, int $height, bool $alpha = false): string
    {
        $deflate = deflate_init(ZLIB_ENCODING_DEFLATE);
        $row = str_repeat("\0", 1 + ($alpha ? 4 : 3) * $width);
        $data = '';
        for ($y = 0; $y < $height; $y++) {
            $data .= deflate_add($deflate, $row, ZLIB_NO_FLUSH);
        }
        $data .= deflate_add($deflate, '', ZLIB_FINISH);

        return "\x89PNG\r\n\x1a\n" . $this->chunk('IHDR', pack('NN', $width, $height) . "\x08" . ($alpha ? "\x06" : "\x02") . "\0\0\0")
            . $this->chunk('IDAT', $data) . $this->chunk('IEND', '');
    }
}
