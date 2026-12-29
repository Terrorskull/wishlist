<?php

declare(strict_types=1);

namespace Tests\Api;

use Tests\Api\Support\ApiTestCase;

/** A private list opened in the owner's browser says nothing about purchases unless asked. */
final class HiddenPurchasesTest extends ApiTestCase
{
    private function view(array $list, string $query = ''): array
    {
        $response = $this->request('GET', "/list/{$list['token']}$query");
        self::assertSame(200, $response['status']);

        return $response['body'];
    }

    /** A list with a gift wanted twice, one of them bought through it. */
    private function boughtList(): array
    {
        $gift = $this->addGift(2);
        $list = $this->addList([$gift]);
        $this->setMine($list, $gift, 1);

        return $list + ['gift' => $gift];
    }

    private function assertHidden(array $view): void
    {
        self::assertTrue($view['hidden'] ?? false);
        self::assertSame(2, $view['gifts'][0]['wanted']);
        self::assertArrayNotHasKey('left', $view['gifts'][0]);
        self::assertArrayNotHasKey('mine', $view['gifts'][0]);
    }

    /** The name=value pairs that logging in sets, by cookie name. */
    private function loginCookies(): array
    {
        $response = $this->request('POST', '/admin/login', ['password' => 'testpassword']);
        $cookies = [];
        foreach (explode("\n", $response['headers']['set-cookie']) as $line) {
            $cookies[explode('=', $line, 2)[0]] = $line;
        }

        return $cookies;
    }

    /** Sends a GET with exactly this cookie, outside the test's cookie jar. */
    private function getWithCookie(string $path, string $cookie): array
    {
        $curl = curl_init(self::BASE . $path);
        curl_setopt_array($curl, [CURLOPT_RETURNTRANSFER => true, CURLOPT_TIMEOUT => 10, CURLOPT_COOKIE => $cookie]);

        return json_decode(curl_exec($curl), true);
    }

    public function testAVisitorSeesPurchases(): void
    {
        $view = $this->view($this->boughtList());

        self::assertArrayNotHasKey('hidden', $view);
        self::assertSame(1, $view['gifts'][0]['left']);
        self::assertSame(1, $view['gifts'][0]['mine']);
    }

    public function testTheLoggedInAdminDoesNot(): void
    {
        $list = $this->boughtList();
        $this->login();

        $this->assertHidden($this->view($list));
    }

    public function testRevealShowsThem(): void
    {
        $list = $this->boughtList();
        $this->login();

        $view = $this->view($list, '?reveal=1');

        self::assertArrayNotHasKey('hidden', $view);
        self::assertSame(1, $view['gifts'][0]['left']);
        self::assertSame(1, $view['gifts'][0]['mine']);
    }

    public function testARemovedGiftThatWasBoughtIsLeftOut(): void
    {
        $list = $this->boughtList();
        $this->db()->exec("UPDATE gifts SET removed_at = UTC_TIMESTAMP() WHERE id = {$list['gift']}");
        $this->login();

        self::assertSame([], $this->view($list)['gifts']);
        self::assertCount(1, $this->view($list, '?reveal=1')['gifts']);
    }

    public function testBuyingWithoutRevealAnswersHidden(): void
    {
        $list = $this->boughtList();
        $this->login();

        $response = $this->request('POST', "/list/{$list['token']}/gifts/{$list['gift']}", ['mine' => 2, 'was' => 1]);

        self::assertSame(200, $response['status']);
        $this->assertHidden($response['body']);
    }

    public function testLoggingInMarksTheBrowserForAYear(): void
    {
        $mark = $this->loginCookies()['wishlist_owner'] ?? '';

        self::assertStringContainsString('; Max-Age=31536000;', $mark);
        self::assertStringContainsStringIgnoringCase('; path=/', $mark);
        self::assertStringContainsStringIgnoringCase('; HttpOnly', $mark);
        self::assertStringContainsStringIgnoringCase('; SameSite=Strict', $mark);
    }

    /** As after the eight-hour login has ended. */
    public function testTheMarkAloneStillHidesButIsNotALogin(): void
    {
        $list = $this->boughtList();
        $mark = explode(';', $this->loginCookies()['wishlist_owner'] ?? '')[0];

        $this->assertHidden($this->getWithCookie("/list/{$list['token']}", $mark));
        self::assertSame(['admin' => false], $this->getWithCookie('/admin/session', $mark));
        self::assertArrayHasKey('error', $this->getWithCookie('/admin/gifts', $mark));
    }

    public function testLoggingOutRemovesTheMark(): void
    {
        $list = $this->boughtList();
        $this->login();

        $this->request('POST', '/admin/logout');

        self::assertArrayNotHasKey('hidden', $this->view($list));
    }
}
