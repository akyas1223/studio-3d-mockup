<?php
// Fungsi bersama API. Rahasia TIDAK disimpan di sini, melainkan di private/cloudflare.php.
declare(strict_types=1);
define('STUDIO', true);
define('PRIVATE_DIR', dirname(__DIR__) . '/private');
ini_set('display_errors', '0');

session_set_cookie_params(['httponly' => true, 'samesite' => 'Lax', 'secure' => !empty($_SERVER['HTTPS'])]);
session_start();

function respond(int $status, array $body): void {
    http_response_code($status);
    header('Content-Type: application/json; charset=utf-8');
    header('Cache-Control: no-store');
    echo json_encode($body);
    exit;
}
function fail(int $status, string $message, string $code = 'error'): void {
    respond($status, ['ok' => false, 'code' => $code, 'error' => $message]);
}
// Header khusus ini tidak bisa dikirim situs lain tanpa izin CORS (penangkal CSRF).
function require_post(): void {
    if (($_SERVER['REQUEST_METHOD'] ?? '') !== 'POST' || ($_SERVER['HTTP_X_STUDIO'] ?? '') !== '1') {
        fail(405, 'Permintaan tidak diizinkan.');
    }
}
// Baca-ubah-tulis data JSON dengan kunci file. Baris pertama mencegah isinya terbaca lewat browser.
function with_store(string $name, callable $change) {
    $file = @fopen(PRIVATE_DIR . "/$name.data.php", 'c+');
    if (!$file) fail(500, 'Folder private/ tidak bisa ditulisi oleh PHP.');
    flock($file, LOCK_EX);
    $raw = (string) stream_get_contents($file);
    $data = json_decode((string) substr($raw, (int) strpos($raw, "\n") + 1), true) ?: [];
    $result = $change($data);
    ftruncate($file, 0);
    rewind($file);
    fwrite($file, "<?php exit; ?>\n" . json_encode($data));
    fclose($file);
    return $result;
}
// Penghitung harian (UTC, sama dengan reset kuota Cloudflare). Semua batas dicek lalu ditambah sekaligus.
function take_quota(array $limits, int $step = 1): ?string {
    return with_store('usage', function (array &$data) use ($limits, $step) {
        $today = gmdate('Y-m-d');
        if (($data['day'] ?? '') !== $today) $data = ['day' => $today, 'count' => []];
        if ($step > 0) {
            foreach ($limits as $key => $max) {
                if (($data['count'][$key] ?? 0) >= $max) return (string) $key;
            }
        }
        foreach ($limits as $key => $max) $data['count'][$key] = max(0, ($data['count'][$key] ?? 0) + $step);
        return null;
    });
}
function client_ip(): string { return (string) ($_SERVER['REMOTE_ADDR'] ?? '?'); }
