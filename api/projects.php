<?php
require __DIR__ . '/config.php';

$userId = (string) ($_SESSION['user_id'] ?? '');
if ($userId === '') fail(401, 'Silakan masuk terlebih dahulu.', 'login');
session_write_close();
$pdo = database();

function project_text($value, int $max): string {
    return substr(trim((string) $value), 0, $max);
}

function project_token($value, string $fallback): string {
    $value = trim((string) $value);
    return preg_match('/^[\w:.-]{1,32}$/', $value) ? $value : $fallback;
}

function project_payload(array $raw): array {
    $id = project_text($raw['id'] ?? '', 80);
    if (!preg_match('/^[\w.-]{1,80}$/', $id)) fail(422, 'ID projek tidak valid.');

    $origin = ($raw['origin'] ?? '') === 'poster' ? 'poster' : 'manual';
    $model = is_array($raw['modelSettings'] ?? null) ? $raw['modelSettings'] : [];
    $catalog = is_array($raw['catalogText'] ?? null) ? $raw['catalogText'] : [];
    $export = is_array($raw['exportConfig'] ?? null) ? $raw['exportConfig'] : [];
    $badges = is_array($catalog['badges'] ?? null) ? $catalog['badges'] : [];
    $color = strtolower(trim((string) ($model['color'] ?? '#f8fafc')));
    if (!preg_match('/^#[0-9a-f]{3,8}$/i', $color)) $color = '#f8fafc';

    $thumbnail = $raw['thumbnail'] ?? null;
    if ($thumbnail !== null && (!is_string($thumbnail) || strlen($thumbnail) > 120000
        || !preg_match('~^data:image/(?:jpeg|webp|png);base64,[A-Za-z0-9+/=]+$~i', $thumbnail))) {
        fail(422, 'Thumbnail projek tidak valid atau terlalu besar.');
    }

    return [
        'id' => $id,
        'origin' => $origin,
        'catalogId' => project_text($raw['catalogId'] ?? '', 80),
        'fileName' => project_text($raw['fileName'] ?? 'Model 3D', 160) ?: 'Model 3D',
        'modelSettings' => [
            'color' => $color,
            'material' => project_token($model['material'] ?? '', 'matte'),
            'lighting' => project_token($model['lighting'] ?? '', 'studio'),
            'angle' => project_token($model['angle'] ?? '', 'isometric'),
        ],
        'scenePreset' => project_token($raw['scenePreset'] ?? '', 'custom'),
        'aiPrompt' => project_text($raw['aiPrompt'] ?? '', 1200),
        'catalogText' => [
            'title' => project_text($catalog['title'] ?? '', 80),
            'subtitle' => project_text($catalog['subtitle'] ?? '', 160),
            'badges' => [
                project_text($badges[0] ?? '', 40),
                project_text($badges[1] ?? '', 40),
                project_text($badges[2] ?? '', 40),
            ],
        ],
        'exportConfig' => [
            'style' => project_token($export['style'] ?? '', 'playful'),
            'ratio' => project_token($export['ratio'] ?? '', '1:1'),
        ],
        'thumbnail' => $thumbnail,
    ];
}

function project_signature(array $project): string {
    return json_encode([
        $project['fileName'],
        $project['modelSettings'],
        $project['scenePreset'],
        $project['aiPrompt'],
        $project['catalogText'],
        $project['exportConfig'],
    ], JSON_UNESCAPED_UNICODE | JSON_THROW_ON_ERROR);
}

function project_from_row(array $row): array {
    return [
        'id' => $row['id'],
        'schemaVersion' => 2,
        'savedAt' => (new DateTime($row['saved_at'], new DateTimeZone('UTC')))->format(DateTime::ATOM),
        'origin' => $row['origin'],
        'catalogId' => $row['catalog_id'] ?? '',
        'fileName' => $row['file_name'],
        'modelSettings' => json_decode($row['model_settings_json'], true),
        'scenePreset' => $row['scene_preset'],
        'aiPrompt' => $row['ai_prompt'],
        'catalogText' => json_decode($row['catalog_text_json'], true),
        'exportConfig' => json_decode($row['export_config_json'], true),
        'thumbnail' => $row['thumbnail'],
    ];
}

try {
    if (($_SERVER['REQUEST_METHOD'] ?? '') === 'GET') {
        $statement = $pdo->prepare(
            'SELECT id, origin, catalog_id, file_name, model_settings_json, scene_preset,
                    ai_prompt, catalog_text_json, export_config_json, thumbnail, saved_at
             FROM projects WHERE user_id = :user_id
             ORDER BY saved_at DESC LIMIT 30'
        );
        $statement->execute(['user_id' => $userId]);
        $projects = array_map('project_from_row', $statement->fetchAll());
        respond(200, ['ok' => true, 'projects' => $projects]);
    }

    require_post();
    $body = json_decode((string) file_get_contents('php://input'), true);
    if (!is_array($body)) fail(422, 'Isi permintaan tidak valid.');
    $action = (string) ($body['action'] ?? '');

    if ($action === 'delete') {
        $id = project_text($body['id'] ?? '', 80);
        if (!preg_match('/^[\w.-]{1,80}$/', $id)) fail(422, 'ID projek tidak valid.');
        $statement = $pdo->prepare('DELETE FROM projects WHERE id = :id AND user_id = :user_id');
        $statement->execute(['id' => $id, 'user_id' => $userId]);
        if ($statement->rowCount() === 0) fail(404, 'Projek tidak ditemukan.');
        respond(200, ['ok' => true]);
    }

    if ($action !== 'save' || !is_array($body['project'] ?? null)) {
        fail(422, 'Aksi projek tidak dikenal.');
    }

    $project = project_payload($body['project']);
    $pdo->beginTransaction();
    $lock = $pdo->prepare('SELECT id FROM users WHERE id = :user_id FOR UPDATE');
    $lock->execute(['user_id' => $userId]);
    if (!$lock->fetch()) {
        $pdo->rollBack();
        fail(401, 'Sesi akun tidak valid. Silakan masuk kembali.', 'login');
    }

    $latestQuery = $pdo->prepare(
        'SELECT id, origin, catalog_id, file_name, model_settings_json, scene_preset,
                ai_prompt, catalog_text_json, export_config_json, thumbnail, saved_at
         FROM projects WHERE user_id = :user_id ORDER BY saved_at DESC LIMIT 1'
    );
    $latestQuery->execute(['user_id' => $userId]);
    $latest = $latestQuery->fetch();
    $savedId = $project['id'];

    if ($latest) {
        $latestProject = project_from_row($latest);
        if (project_signature($latestProject) === project_signature($project)) {
            $savedId = $latest['id'];
            $statement = $pdo->prepare(
                'UPDATE projects
                 SET origin = :origin, catalog_id = :catalog_id, thumbnail = COALESCE(:thumbnail, thumbnail),
                     saved_at = UTC_TIMESTAMP(3)
                 WHERE id = :id AND user_id = :user_id'
            );
            $statement->execute([
                'origin' => $project['origin'],
                'catalog_id' => $project['catalogId'] ?: null,
                'thumbnail' => $project['thumbnail'],
                'id' => $savedId,
                'user_id' => $userId,
            ]);
        }
    }

    if ($savedId === $project['id']) {
        $statement = $pdo->prepare(
            'INSERT INTO projects
                (id, user_id, origin, catalog_id, file_name, model_settings_json, scene_preset,
                 ai_prompt, catalog_text_json, export_config_json, thumbnail, saved_at)
             VALUES
                (:id, :user_id, :origin, :catalog_id, :file_name, :model_settings_json, :scene_preset,
                 :ai_prompt, :catalog_text_json, :export_config_json, :thumbnail, UTC_TIMESTAMP(3))'
        );
        $statement->execute([
            'id' => $savedId,
            'user_id' => $userId,
            'origin' => $project['origin'],
            'catalog_id' => $project['catalogId'] ?: null,
            'file_name' => $project['fileName'],
            'model_settings_json' => json_encode($project['modelSettings'], JSON_UNESCAPED_UNICODE | JSON_THROW_ON_ERROR),
            'scene_preset' => $project['scenePreset'],
            'ai_prompt' => $project['aiPrompt'],
            'catalog_text_json' => json_encode($project['catalogText'], JSON_UNESCAPED_UNICODE | JSON_THROW_ON_ERROR),
            'export_config_json' => json_encode($project['exportConfig'], JSON_UNESCAPED_UNICODE | JSON_THROW_ON_ERROR),
            'thumbnail' => $project['thumbnail'],
        ]);
    }

    $trim = $pdo->prepare(
        'DELETE FROM projects WHERE user_id = :user_id AND id NOT IN
         (SELECT id FROM (SELECT id FROM projects WHERE user_id = :user_id_order
          ORDER BY saved_at DESC LIMIT 30) AS recent_projects)'
    );
    $trim->execute(['user_id' => $userId, 'user_id_order' => $userId]);
    $pdo->commit();

    $statement = $pdo->prepare(
        'SELECT id, origin, catalog_id, file_name, model_settings_json, scene_preset,
                ai_prompt, catalog_text_json, export_config_json, thumbnail, saved_at
         FROM projects WHERE id = :id AND user_id = :user_id'
    );
    $statement->execute(['id' => $savedId, 'user_id' => $userId]);
    respond(200, ['ok' => true, 'project' => project_from_row($statement->fetch())]);
} catch (PDOException $error) {
    if ($pdo->inTransaction()) $pdo->rollBack();
    error_log('Operasi proyek MySQL gagal: ' . $error->getMessage());
    fail(500, 'Tidak dapat memproses riwayat proyek. Periksa koneksi dan struktur database.');
} catch (JsonException $error) {
    if ($pdo->inTransaction()) $pdo->rollBack();
    error_log('Data JSON proyek tidak valid: ' . $error->getMessage());
    fail(422, 'Data proyek tidak valid.');
}
