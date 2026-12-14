<?php
// Salin file ini menjadi database.php, lalu sesuaikan dengan MySQL lokal/hosting.
if (!defined('STUDIO')) { http_response_code(404); exit; }

return [
    'host' => '127.0.0.1',
    'port' => 3306,
    'database' => 'studio_3d_mockup',
    'username' => 'GANTI_USERNAME',
    'password' => 'GANTI_PASSWORD',
];
