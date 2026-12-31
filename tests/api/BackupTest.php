<?php

declare(strict_types=1);

namespace Tests\Api;

use PDO;
use Tests\Api\Support\ApiTestCase;

/** The daily backup, run from the command line as the server's cron job runs it. */
final class BackupTest extends ApiTestCase
{
    private const SCRIPT = '/var/www/html/api/backup.php';
    private const UPLOADS = '/var/www/html/api/uploads';
    private const TABLES = ['people', 'gifts', 'tags', 'gift_tags', 'lists', 'list_gifts', 'purchases', 'login_attempts'];

    private string $folder;
    private string $picture;

    protected function setUp(): void
    {
        parent::setUp();
        $this->folder = sys_get_temp_dir() . '/backup-test-' . bin2hex(random_bytes(8));
        if (!is_dir(self::UPLOADS)) {
            mkdir(self::UPLOADS);
        }
        $this->picture = bin2hex(random_bytes(16)) . '.jpg';
        file_put_contents(self::UPLOADS . "/{$this->picture}", 'picture bytes');
    }

    protected function tearDown(): void
    {
        unlink(self::UPLOADS . "/{$this->picture}");
        exec('rm -rf ' . escapeshellarg($this->folder));
    }

    /** @return array{status: int, output: string} */
    private function backup(string ...$arguments): array
    {
        $command = implode(' ', array_map(escapeshellarg(...), [PHP_BINARY, self::SCRIPT, ...$arguments]));
        exec("$command 2>&1", $output, $status);

        return ['status' => $status, 'output' => implode("\n", $output)];
    }

    /** The finished backups, oldest first. */
    private function backups(): array
    {
        return array_map(basename(...), glob("{$this->folder}/*"));
    }

    private function everything(): array
    {
        $all = [];
        foreach (self::TABLES as $table) {
            $all[$table] = $this->db()->query("SELECT * FROM $table ORDER BY 1, 2")->fetchAll();
        }

        return $all;
    }

    public function testBackupRestoresEveryRow(): void
    {
        $gift = $this->addGift(3, "O'Brien's \"mug\"; -- \\ 🎄\nsecond line");
        $this->buy($gift, 2);
        $this->db()->exec("INSERT INTO tags (name) VALUES ('Kitchen')");
        $this->db()->exec("INSERT INTO gift_tags (gift_id, tag_id) VALUES ($gift, LAST_INSERT_ID())");
        $this->db()->exec("INSERT INTO login_attempts (ip, attempted_at) VALUES ('::1', '2026-12-31 10:00:00')");
        $before = $this->everything();

        $run = $this->backup($this->folder);

        self::assertSame(['status' => 0, 'output' => ''], $run);
        [$name] = $this->backups();
        self::assertMatchesRegularExpression('/^wishlist-\d{8}-\d{6}$/', $name);

        // Change the data, then import the dump as phpMyAdmin would.
        $this->db()->exec('DELETE FROM purchases');
        $this->db()->exec("UPDATE gifts SET name = 'changed'");
        $config = require '/var/www/html/api/config.php';
        $import = new PDO(
            "mysql:host={$config['db_host']};dbname={$config['db_name']};charset=utf8mb4",
            $config['db_user'],
            $config['db_pass'],
            [PDO::ATTR_ERRMODE => PDO::ERRMODE_EXCEPTION, PDO::ATTR_EMULATE_PREPARES => true],
        );
        $result = $import->query(file_get_contents("{$this->folder}/$name/database.sql"));
        while ($result->nextRowset()) {
        }

        self::assertSame($before, $this->everything());
    }

    public function testBackupCopiesThePicturesAndIsPrivate(): void
    {
        self::assertSame(0, $this->backup($this->folder)['status']);

        [$name] = $this->backups();
        $copy = "{$this->folder}/$name";
        self::assertSame('picture bytes', file_get_contents("$copy/uploads/{$this->picture}"));
        self::assertSame(0700, fileperms($this->folder) & 0777);
        self::assertSame(0700, fileperms($copy) & 0777);
        self::assertSame(0600, fileperms("$copy/database.sql") & 0777);
        self::assertSame(0600, fileperms("$copy/uploads/{$this->picture}") & 0777);
    }

    public function testKeepsTheNewestFourteenAndLeavesOtherThingsAlone(): void
    {
        mkdir($this->folder);
        foreach (range(1, 15) as $day) {
            $old = sprintf('%s/wishlist-202001%02d-000000', $this->folder, $day);
            mkdir("$old/uploads", 0700, true);
            file_put_contents("$old/database.sql", 'old');
        }
        // What a run that died leaves behind, and things that are not backups.
        mkdir("{$this->folder}/wishlist-20200101-000000.partial");
        mkdir("{$this->folder}/wishlist-keep-me");
        file_put_contents("{$this->folder}/notes.txt", 'mine');

        self::assertSame(0, $this->backup($this->folder)['status']);

        $left = $this->backups();
        $dated = array_values(preg_grep('/^wishlist-\d{8}-\d{6}$/', $left));
        self::assertCount(14, $dated);
        self::assertSame('wishlist-20200103-000000', $dated[0]);
        self::assertContains('wishlist-keep-me', $left);
        self::assertContains('notes.txt', $left);
        self::assertNotContains('wishlist-20200101-000000.partial', $left);
    }

    public function testRefusesAFolderTheWebCouldServe(): void
    {
        foreach (['/var/www/html/backups', '/var/www/html', '/tmp/public_html/backups', 'backups'] as $folder) {
            $run = $this->backup($folder);
            self::assertSame(1, $run['status'], $folder);
            self::assertStringContainsString('folder', $run['output'], $folder);
        }
        self::assertDirectoryDoesNotExist('/var/www/html/backups');
    }

    public function testNeedsAFolder(): void
    {
        $run = $this->backup();

        self::assertSame(1, $run['status']);
        self::assertStringContainsString('Usage', $run['output']);
    }

    public function testCannotBeRunFromTheWeb(): void
    {
        self::assertSame(404, $this->request('GET', '/backup.php')['status']);
    }
}
