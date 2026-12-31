<?php

declare(strict_types=1);

// Run once from the command line, after this was added: makes own copies of the outside
// pictures that gifts already have. Safe to run again, which retries the ones it could not.
//   php pictures.php

if (PHP_SAPI !== 'cli') {
    http_response_code(404);
    exit;
}

require __DIR__ . '/src/bootstrap.php';
require __DIR__ . '/src/validate.php';
require __DIR__ . '/src/picture.php';
require __DIR__ . '/src/upload.php';

// The web server must be able to read what is saved, whatever this shell's usual setting.
umask(0022);

$result = copy_outside_pictures(db(), uploads_dir(config()));

echo "Copied: {$result['copied']}\n";
echo 'Kept their old address: ' . count($result['kept']) . "\n";
foreach ($result['kept'] as $name) {
    echo "  $name\n";
}
