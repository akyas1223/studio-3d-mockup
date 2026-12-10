<?php
// Hanya untuk server lokal: php -S localhost:8000 router.php
$path = strtolower(str_replace('\\', '/', rawurldecode((string) parse_url($_SERVER['REQUEST_URI'], PHP_URL_PATH))));
if (preg_match('~/(private|\.)|database\.sql~', $path)) {
    http_response_code(404);
    exit('Tidak ditemukan');
}
return false;
