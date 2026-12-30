<?php

declare(strict_types=1);

namespace Tests\Api;

use PHPUnit\Framework\Attributes\DataProvider;
use Tests\Api\Support\ApiTestCase;

/**
 * The tags chat apps read to draw a card for a shared link. They do not run JavaScript,
 * so these are read from the page as Apache sends it. Needs the front end built.
 */
final class PreviewTest extends ApiTestCase
{
    private const GENERIC = 'Wishlist';

    public function testAListLinkIsTitledAfterTheList(): void
    {
        $list = $this->addList([$this->addGift()], 'Christmas 2027, for Grandma');

        $page = $this->page("/l/{$list['token']}");

        self::assertSame('Christmas 2027, for Grandma', $this->tag($page['body'], 'og:title'));
        self::assertStringContainsString('<title>Christmas 2027, for Grandma</title>', $page['body']);
        self::assertStringContainsString('<div id="root">', $page['body']);
    }

    public function testTheTitleCannotBreakOutOfTheTags(): void
    {
        $title = 'Tom\'s "big" <script>alert(1)</script> & more $1 \\0';
        $list = $this->addList([], $title);

        $body = $this->page("/l/{$list['token']}")['body'];

        self::assertStringNotContainsString('<script>alert', $body);
        self::assertSame($title, $this->tag($body, 'og:title'));
    }

    public function testThePreviewSaysNothingAboutGiftsOrPurchases(): void
    {
        $gift = $this->addGift(quantity: 2, name: 'Telescope');
        $list = $this->addList([$gift]);
        $before = $this->page("/l/{$list['token']}")['body'];

        $this->setMine($list, $gift, 1);
        $after = $this->page("/l/{$list['token']}")['body'];

        self::assertSame($before, $after);
        self::assertStringNotContainsString('Telescope', $after);
    }

    public static function otherAddresses(): array
    {
        return [['/'], ['/admin'], ['/l/0123456789abcdef0123456789abcdef'], ['/l/'], ['/l/a%27b']];
    }

    #[DataProvider('otherAddresses')]
    public function testOtherPagesAndDeadLinksGetTheGenericCard(string $path): void
    {
        $this->addList([], 'Secret title');

        $page = $this->page($path);

        self::assertSame(self::GENERIC, $this->tag($page['body'], 'og:title'));
        self::assertStringNotContainsString('Secret title', $page['body']);
    }

    public function testTheCardHasADescriptionAndAPictureThatExists(): void
    {
        $body = $this->page('/')['body'];

        self::assertNotSame('', $this->tag($body, 'og:description'));
        self::assertSame('https://wishlist.terrorskull.com/og.png?v=3', $this->tag($body, 'og:image'));

        $image = $this->page('/og.png');
        self::assertSame('image/png', $image['headers']['content-type']);
        [$width, $height] = getimagesizefromstring($image['body']);
        self::assertSame([1200, 630], [$width, $height]);
    }

    public static function themes(): array
    {
        return [['lights', '/og.png'], ['birthday', '/og-birthday.png'], ['wrap', '/og-wrap.png'],
            ['snow', '/og-snow.png'], ['anniversary', '/og-anniversary.png'],
            ['spring', '/og-spring.png'], ['summer', '/og-summer.png'], ['fall', '/og-fall.png'],
            ['pixel', '/og-pixel.png'], ['bass', '/og-bass.png'], ['photo', '/og-photo.png']];
    }

    #[DataProvider('themes')]
    public function testTheCardAndThePageFollowTheListsTheme(string $theme, string $picture): void
    {
        $list = $this->addList([]);
        $this->db()->prepare('UPDATE lists SET theme = ? WHERE id = ?')->execute([$theme, $list['id']]);

        $body = $this->page("/l/{$list['token']}")['body'];

        self::assertStringContainsString("<html lang=\"en\" data-theme=\"$theme\">", $body);
        $address = $this->tag($body, 'og:image');
        self::assertSame($picture, parse_url($address, PHP_URL_PATH));
        $image = $this->page($picture);
        self::assertSame('image/png', $image['headers']['content-type']);
    }

    /** The list page must keep the headers every other page has. */
    public function testAListPageIsSentLikeTheAppPage(): void
    {
        $list = $this->addList([]);

        $headers = $this->page("/l/{$list['token']}")['headers'];

        self::assertStringStartsWith('text/html', $headers['content-type']);
        self::assertSame('no-cache', $headers['cache-control']);
        self::assertSame('no-referrer', $headers['referrer-policy']);
        self::assertSame('noindex, nofollow', $headers['x-robots-tag']);
        self::assertSame('nosniff', $headers['x-content-type-options']);
    }

    /** @return array{status: int, body: string, headers: array<string, string>} */
    private function page(string $path): array
    {
        $headers = [];
        $curl = curl_init("http://localhost$path");
        curl_setopt_array($curl, [
            CURLOPT_RETURNTRANSFER => true,
            CURLOPT_TIMEOUT => 10,
            CURLOPT_HEADERFUNCTION => function ($curl, string $line) use (&$headers): int {
                $parts = explode(':', $line, 2);
                if (count($parts) === 2) {
                    $headers[strtolower(trim($parts[0]))] = trim($parts[1]);
                }

                return strlen($line);
            },
        ]);
        $body = curl_exec($curl);
        $status = curl_getinfo($curl, CURLINFO_RESPONSE_CODE);
        self::assertSame(200, $status);

        return ['status' => $status, 'body' => $body, 'headers' => $headers];
    }

    private function tag(string $html, string $property): string
    {
        self::assertSame(1, preg_match("~<meta property=\"$property\" content=\"([^\"]*)\"~", $html, $match), $property);

        return html_entity_decode($match[1], ENT_QUOTES | ENT_HTML5);
    }
}
