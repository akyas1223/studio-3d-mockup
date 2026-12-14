<?php
require __DIR__ . '/config.php';
require_post();

$email = $_SESSION['email'] ?? null;
if (!$email) fail(401, 'Silakan masuk terlebih dahulu untuk membuat foto AI.', 'login');
session_write_close();

$configFile = PRIVATE_DIR . '/cloudflare.php';
$config = is_file($configFile) ? require $configFile : [];
$account = (string) ($config['account_id'] ?? '');
$token = (string) ($config['api_token'] ?? '');
if (!preg_match('/^[a-f0-9]{32}$/i', $account) || strlen($token) < 20) {
    fail(500, 'Account ID atau API Token belum diisi di private/cloudflare.php.');
}
if (!function_exists('curl_init')) fail(500, 'Ekstensi PHP cURL belum aktif (aktifkan extension=curl di php.ini).');

$mode = (string) ($_POST['mode'] ?? '');
$ratio = (string) ($_POST['ratio'] ?? '');
$angle = (string) ($_POST['angle'] ?? '');
$userPrompt = trim((string) ($_POST['prompt'] ?? ''));
$sizes = ['1:1' => [1024, 1024], '9:16' => [720, 1280]];
if (!in_array($mode, ['ai', 'asli'], true) || !isset($sizes[$ratio])) fail(422, 'Mode atau rasio tidak dikenal.');
if ($userPrompt === '' || strlen($userPrompt) > 1500) fail(422, 'Prompt wajib diisi, maksimal sekitar 1.000 karakter.');

if ($mode === 'ai') {
    $base = 'Turn the 3D render in image 0 into a realistic professional product photograph. '
        . 'Keep the product exactly the same shape, color, proportions and viewing angle. '
        . 'Realistic material, lighting and contact shadow. No text, no logo, no watermark. Scene: ';
} else {
    $view = $angle === 'top' ? 'top-down flat lay view of an empty surface' : 'empty tabletop in the lower half, seen from a slightly high angle';
    $base = "Realistic product photography backdrop only, $view, with a clear empty space in the center. "
        . 'No product, no objects in the center, no people, no text, no watermark. Scene: ';
}
$fields = ['prompt' => $base . $userPrompt, 'width' => (string) $sizes[$ratio][0], 'height' => (string) $sizes[$ratio][1]];

if ($mode === 'ai') {
    $image = $_FILES['image'] ?? null;
    if (!$image || !is_int($image['error']) || $image['error'] !== UPLOAD_ERR_OK || !is_uploaded_file($image['tmp_name'])) {
        fail(422, 'Potret model gagal diunggah.');
    }
    if ($image['size'] > 1024 * 1024) fail(413, 'Potret model terlalu besar (maksimal 1 MB).');
    $info = @getimagesize($image['tmp_name']);
    if (!$info || !in_array($info['mime'], ['image/png', 'image/jpeg'], true)) fail(415, 'Potret harus berupa PNG atau JPEG.');
    if ($info[0] >= 512 || $info[1] >= 512) fail(422, 'Potret harus lebih kecil dari 512×512 piksel.');
    $fields['input_image_0'] = new CURLFile($image['tmp_name'], $info['mime'], 'model.png');
}

$memoryPrompt = trim((string) ($_POST['memory_prompt'] ?? ''));
if (strlen($memoryPrompt) > 600) fail(422, 'Aturan gaya memori terlalu panjang (maksimal 600 karakter).');
if ($memoryPrompt !== '') $fields['prompt'] .= ' Visual style rules: ' . $memoryPrompt;
$promptWithoutRef = $fields['prompt'];
$refFile = null;
$refData = (string) ($_POST['reference_image'] ?? '');
if ($mode === 'ai' && $refData !== '') {
    $refBytes = null;
    if (strlen($refData) <= 300000 && preg_match('~^data:image/(?:png|jpeg);base64,([A-Za-z0-9+/=]+)$~', $refData, $m)) {
        $refBytes = base64_decode($m[1], true);
    }
    $refInfo = $refBytes ? @getimagesizefromstring($refBytes) : false;
    if (!$refInfo || $refInfo[0] >= 512 || $refInfo[1] >= 512) fail(422, 'Gambar referensi memori tidak valid (PNG/JPEG, lebih kecil dari 512×512).');
    $refFile = tempnam(sys_get_temp_dir(), 'ref');
    file_put_contents($refFile, $refBytes);
    register_shutdown_function(fn () => @unlink($refFile));
    $fields['input_image_1'] = new CURLFile($refFile, $refInfo['mime'], 'reference.png');
    $fields['prompt'] .= ' Image 1 shows the same product and its reference look: follow its finish and style, but keep the product shape and angle from image 0.';
}

$limits = [
    'user:' . $email => (int) ($config['limit_per_user'] ?? 5),
    'ip:' . client_ip() => (int) ($config['limit_per_ip'] ?? 15),
    'all' => (int) ($config['limit_total'] ?? 60),
];
$hit = take_quota($limits);
if ($hit !== null) {
    $who = $hit === 'all' ? 'seluruh aplikasi' : 'Anda';
    fail(429, "Batas foto harian untuk $who sudah tercapai. Coba lagi setelah pukul 07.00 WIB.", 'limit');
}

set_time_limit(150);
$call = function (array $f) use ($account, $token): array {
    $curl = curl_init("https://api.cloudflare.com/client/v4/accounts/$account/ai/run/@cf/black-forest-labs/flux-2-klein-4b");
    curl_setopt_array($curl, [
        CURLOPT_POST => true,
        CURLOPT_POSTFIELDS => $f, // array = multipart/form-data
        CURLOPT_HTTPHEADER => ["Authorization: Bearer $token"],
        CURLOPT_RETURNTRANSFER => true,
        CURLOPT_CONNECTTIMEOUT => 15,
        CURLOPT_TIMEOUT => 120,
    ]);
    return [curl_exec($curl), (int) curl_getinfo($curl, CURLINFO_HTTP_CODE), curl_error($curl)];
};
[$body, $status, $curlError] = $call($fields);
// Cadangan: bila model menolak gambar referensi kedua, ulangi tanpa gambar (gaya tetap lewat teks).
if ($refFile && $status >= 400 && $status < 500 && !in_array($status, [401, 403, 429], true)) {
    unset($fields['input_image_1']);
    $fields['prompt'] = $promptWithoutRef;
    [$body, $status, $curlError] = $call($fields);
}

$json = is_string($body) ? json_decode($body, true) : null;
$base64 = $json['result']['image'] ?? null;
if ($status === 200 && is_string($base64) && $base64 !== '') {
    $mime = str_starts_with($base64, 'iVBOR') ? 'image/png' : 'image/jpeg';
    $left = with_store('usage', fn (array &$d) => $limits['user:' . $email] - ($d['count']['user:' . $email] ?? 0));
    respond(200, ['ok' => true, 'image' => "data:$mime;base64,$base64", 'remaining' => max(0, $left)]);
}

take_quota($limits, -1); // gagal: jatah dikembalikan
$cfCode = (int) ($json['errors'][0]['code'] ?? 0);
$cfMessage = (string) ($json['errors'][0]['message'] ?? $curlError);
error_log("Cloudflare AI gagal: HTTP $status, kode $cfCode, $cfMessage");

if ($cfCode === 3036 || stripos($cfMessage, 'daily free allocation') !== false) {
    fail(429, 'Kuota gratis Cloudflare hari ini habis. Kuota pulih pukul 07.00 WIB.', 'quota');
}
if ($body === false) fail(504, "Tidak bisa terhubung ke Cloudflare: $curlError");
if ($status === 401 || $status === 403) fail(502, 'Cloudflare menolak akses. Periksa Account ID dan izin API Token.');
if ($cfCode === 3030) fail(422, 'Permintaan ditolak filter konten AI. Ubah prompt lalu coba lagi.');
if ($status === 429) fail(429, 'Layanan AI sedang sibuk. Tunggu sebentar lalu coba lagi.');
fail(502, "Layanan AI gagal membuat gambar (HTTP $status, kode $cfCode). Coba lagi nanti.");
