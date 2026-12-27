<?php

declare(strict_types=1);

// Input validation. Each function returns the clean value, or ends the request with 422.

/** The address of the saved pictures, before the file name. */
const UPLOAD_URL = '/api/uploads/';

/** Trimmed text of 1 to $max characters. */
function require_text(array $input, string $key, int $max): string
{
    $value = optional_text($input, $key, $max);
    if ($value === null) {
        fail(422, "$key is required");
    }

    return $value;
}

/** Trimmed text of up to $max characters, or null when missing or empty. */
function optional_text(array $input, string $key, int $max): ?string
{
    $value = $input[$key] ?? '';
    if (!is_string($value)) {
        fail(422, "$key must be text");
    }

    $value = mb_trim($value);
    if (mb_strlen($value) > $max) {
        fail(422, "$key must be $max characters or fewer");
    }

    return $value === '' ? null : $value;
}

/** A web address with one of these schemes, or null. It is shown as a link or an image. */
function optional_url(array $input, string $key, array $schemes): ?string
{
    $url = optional_text($input, $key, 2000);
    $allowed = implode('|', $schemes);
    if ($url !== null && !preg_match("#^(?:$allowed)://[^/?\#\s\p{Cc}][^\s\p{Cc}]*$#iuD", $url)) {
        fail(422, "$key must be an " . implode(' or ', $schemes) . ' address');
    }

    return $url;
}

/** An https address, or a picture saved by upload.php, or null. */
function optional_image_url(array $input, string $key): ?string
{
    $url = optional_text($input, $key, 2000);
    $saved = '#^' . preg_quote(UPLOAD_URL, '#') . '[0-9a-f]{32}\.jpg$#D';

    return $url !== null && preg_match($saved, $url) ? $url : optional_url($input, $key, ['https']);
}

/** A JSON integer from $min to $max. Text and fractions are refused. */
function require_int(array $input, string $key, int $min, int $max): int
{
    $value = $input[$key] ?? null;
    if (!is_int($value) || $value < $min || $value > $max) {
        fail(422, "$key must be a whole number from $min to $max");
    }

    return $value;
}

function optional_int(array $input, string $key, int $min, int $max): ?int
{
    return isset($input[$key]) ? require_int($input, $key, $min, $max) : null;
}

/** An id taken from the path. Anything but digits is 404, as MySQL would read "1abc" as 1. */
function path_id(string $id): int
{
    if (!ctype_digit($id)) {
        fail(404, 'Not found');
    }

    return (int) $id;
}
