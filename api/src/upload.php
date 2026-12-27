<?php

declare(strict_types=1);

// Keeps our own copy of a pasted picture. The bytes are untrusted: they are never stored as
// sent, only what GD draws from them, and the name and extension are chosen here.

const UPLOAD_MAX_BYTES = 5 * 1024 * 1024;
const UPLOAD_MAX_PIXELS = 40_000_000;
const UPLOAD_MAX_SIDE = 800;
// GD's PNG reader holds the picture twice, 8 bytes a pixel or 305 MB at the limit above, on top
// of the request body.
const UPLOAD_MEMORY_LIMIT = '384M';
const UPLOAD_TYPES = [IMAGETYPE_JPEG, IMAGETYPE_PNG, IMAGETYPE_WEBP, IMAGETYPE_GIF];

function picture_upload(): never
{
    require_admin();
    raise_memory_limit(UPLOAD_MEMORY_LIMIT);

    $data = body()['data'] ?? null;
    if (!is_string($data) || $data === '') {
        fail(422, 'data is required');
    }
    // Refused by length before decoding, to spare the memory.
    if (strlen($data) > intdiv(UPLOAD_MAX_BYTES + 2, 3) * 4) {
        fail(422, 'The picture must be 5 MB or smaller');
    }
    $bytes = base64_decode($data, true);
    if ($bytes === false) {
        fail(422, 'data must be base64');
    }

    $name = save_picture($bytes, uploads_dir(config()));
    respond(['imageUrl' => UPLOAD_URL . $name]);
}

/** Never lowers the limit. -1 means there is none. */
function raise_memory_limit(string $limit): void
{
    $current = ini_parse_quantity(ini_get('memory_limit'));
    if ($current !== -1 && $current < ini_parse_quantity($limit)) {
        ini_set('memory_limit', $limit);
    }
}

/** The folder for saved pictures. Whatever it is, the web server must serve it at UPLOAD_URL. */
function uploads_dir(array $config): string
{
    return ($config['uploads_dir'] ?? '') ?: dirname(__DIR__) . '/uploads';
}

/** Saves a shrunk JPEG copy of the picture and returns its file name, or ends the request with 422. */
function save_picture(string $bytes, string $folder): string
{
    if (strlen($bytes) > UPLOAD_MAX_BYTES) {
        fail(422, 'The picture must be 5 MB or smaller');
    }

    // Reads only the header. A small file can declare a picture too big to decode.
    $size = @getimagesizefromstring($bytes);
    if ($size === false || !in_array($size[2], UPLOAD_TYPES, true)) {
        fail(422, 'The picture must be a JPEG, PNG, WebP or GIF');
    }
    [$width, $height] = $size;
    if ($width * $height > UPLOAD_MAX_PIXELS) {
        fail(422, 'The picture must be 40 megapixels or smaller');
    }

    // Silenced, as GD warns about broken files and the error handler would turn that into a 500.
    $source = @imagecreatefromstring($bytes);
    if ($source === false) {
        fail(422, 'The picture could not be read');
    }
    // A GIF frame can be bigger than the size in the header.
    $width = imagesx($source);
    $height = imagesy($source);

    $scale = min(1, UPLOAD_MAX_SIDE / max($width, $height));
    $newWidth = max(1, (int) round($width * $scale));
    $newHeight = max(1, (int) round($height * $scale));

    $copy = imagecreatetruecolor($newWidth, $newHeight);
    // JPEG has no transparency, so the picture is drawn over white.
    imagefill($copy, 0, 0, 0xffffff);
    imagecopyresampled($copy, $source, 0, 0, 0, 0, $newWidth, $newHeight, $width, $height);

    // Checked again after a failure, as another request may have just made it.
    if (!is_dir($folder) && !@mkdir($folder, 0755, true) && !is_dir($folder)) {
        throw new RuntimeException("Cannot create the uploads folder $folder");
    }
    $name = bin2hex(random_bytes(16)) . '.jpg';
    if (!imagejpeg($copy, "$folder/$name", 85)) {
        throw new RuntimeException("Cannot save a picture in $folder");
    }

    return $name;
}
