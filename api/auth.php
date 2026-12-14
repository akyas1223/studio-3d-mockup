<?php
require __DIR__ . '/config.php';

if (($_SERVER['REQUEST_METHOD'] ?? '') === 'GET') {
    if (empty($_SESSION['user_id'])) respond(200, ['ok' => true, 'user' => null]);
    respond(200, ['ok' => true, 'user' => [
        'userId' => (string) $_SESSION['user_id'],
        'name' => (string) $_SESSION['name'],
        'email' => (string) $_SESSION['email'],
    ]]);
}

require_post();
$action = (string) ($_POST['action'] ?? '');

if ($action === 'logout') {
    $_SESSION = [];
    session_destroy();
    respond(200, ['ok' => true]);
}

if (!in_array($action, ['login', 'register'], true)) fail(422, 'Aksi akun tidak dikenal.');

$email = strtolower(trim((string) ($_POST['email'] ?? '')));
$password = (string) ($_POST['password'] ?? '');
$name = trim((string) ($_POST['name'] ?? ''));
if (!filter_var($email, FILTER_VALIDATE_EMAIL) || strlen($email) > 150
    || strlen($password) < 6 || strlen($password) > 200) {
    fail(422, 'Email atau kata sandi tidak valid.');
}
if ($action === 'register' && (strlen($name) < 2 || strlen($name) > 100)) {
    fail(422, 'Nama lengkap harus terdiri dari 2 sampai 100 karakter.');
}
if (take_quota(['try:' . client_ip() => 30])) fail(429, 'Terlalu banyak percobaan masuk hari ini.');

try {
    $pdo = database();
    if ($action === 'register') {
        if (take_quota(['new:' . client_ip() => 5])) {
            fail(429, 'Batas pembuatan akun baru hari ini sudah tercapai.');
        }

        $statement = $pdo->prepare(
            'INSERT INTO users (name, email, password_hash) VALUES (:name, :email, :password_hash)'
        );
        try {
            $statement->execute([
                'name' => $name,
                'email' => $email,
                'password_hash' => password_hash($password, PASSWORD_DEFAULT),
            ]);
        } catch (PDOException $error) {
            if ($error->getCode() === '23000') fail(409, 'Email sudah terdaftar. Silakan masuk.');
            throw $error;
        }
        $user = [
            'userId' => (string) $pdo->lastInsertId(),
            'name' => $name,
            'email' => $email,
        ];
    } else {
        $statement = $pdo->prepare(
            'SELECT id, name, email, password_hash FROM users WHERE email = :email LIMIT 1'
        );
        $statement->execute(['email' => $email]);
        $row = $statement->fetch();
        if (!$row || !password_verify($password, $row['password_hash'])) {
            fail(401, 'Email atau kata sandi salah.');
        }
        $user = [
            'userId' => (string) $row['id'],
            'name' => $row['name'],
            'email' => $row['email'],
        ];
    }
} catch (PDOException $error) {
    error_log('Operasi akun MySQL gagal: ' . $error->getMessage());
    fail(500, 'Tidak dapat memproses akun. Periksa koneksi dan struktur database.');
}

session_regenerate_id(true);
$_SESSION['user_id'] = $user['userId'];
$_SESSION['name'] = $user['name'];
$_SESSION['email'] = $user['email'];
respond(200, ['ok' => true, 'user' => $user]);
