<?php
// Sesi server untuk fitur AI. Akun dibuat otomatis saat pertama kali masuk.
require __DIR__ . '/config.php';
require_post();

if (($_POST['action'] ?? '') === 'logout') {
    $_SESSION = [];
    session_destroy();
    respond(200, ['ok' => true]);
}

$email = strtolower(trim((string) ($_POST['email'] ?? '')));
$password = (string) ($_POST['password'] ?? '');
if (!filter_var($email, FILTER_VALIDATE_EMAIL) || strlen($password) < 6 || strlen($password) > 200) {
    fail(422, 'Email atau kata sandi tidak valid.');
}
if (take_quota(['try:' . client_ip() => 30])) fail(429, 'Terlalu banyak percobaan masuk hari ini.');

$status = with_store('users', function (array &$users) use ($email, $password) {
    if (isset($users[$email])) return password_verify($password, $users[$email]) ? 'ok' : 'wrong';
    if (take_quota(['new:' . client_ip() => 5])) return 'limit';
    $users[$email] = password_hash($password, PASSWORD_DEFAULT);
    return 'ok';
});
if ($status === 'wrong') fail(401, 'Email ini sudah terdaftar di server dengan kata sandi lain.');
if ($status === 'limit') fail(429, 'Batas pembuatan akun baru hari ini sudah tercapai.');

session_regenerate_id(true);
$_SESSION['email'] = $email;
respond(200, ['ok' => true]);
