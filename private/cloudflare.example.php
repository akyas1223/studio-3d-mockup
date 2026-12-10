<?php
// Salin file ini menjadi cloudflare.php (di folder yang sama), lalu isi nilainya.
if (!defined('STUDIO')) { http_response_code(404); exit; }

return [
    'account_id' => 'ISI_ACCOUNT_ID',
    'api_token' => 'ISI_API_TOKEN',
    'limit_per_user' => 5,
    'limit_per_ip'   => 15,
    'limit_total'    => 60,
];
