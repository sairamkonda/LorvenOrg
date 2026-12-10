<?php
/**
 * Lorven Organisation: contact / application form handler.
 *
 * Receives the form on index.html, saves every submission to
 * storage/applications.csv (a backup in case email fails), keeps an
 * uploaded CV in storage/cv/, and emails the details (with the CV
 * attached) to TO_EMAIL. Responds with JSON for the page's script.
 */
declare(strict_types=1);

// ------------------------------------------------------------------
// Settings
// ------------------------------------------------------------------
const TO_EMAIL     = 'info@lorvenorg.in';
const FROM_EMAIL   = 'no-reply@lorvenorg.in';   // must be on our own domain
const FROM_NAME    = 'Lorven Website';
const MAX_CV_BYTES = 5 * 1024 * 1024;           // 5 MB
const RATE_LIMIT   = 5;                         // submissions per IP ...
const RATE_WINDOW  = 600;                       // ... per 10 minutes
const STORE_DIR    = __DIR__ . '/storage';

date_default_timezone_set('Asia/Kolkata');

header('Content-Type: application/json; charset=utf-8');
header('X-Content-Type-Options: nosniff');
header('Cache-Control: no-store');

function respond(bool $ok, string $error = '', int $status = 200): void
{
    http_response_code($status);
    echo json_encode($ok ? ['ok' => true] : ['ok' => false, 'error' => $error]);
    exit;
}

function field(string $key, int $max): string
{
    $v = (string)($_POST[$key] ?? '');
    $v = preg_replace('/[\x00-\x1F\x7F]+/u', ' ', $v) ?? '';
    return trim(mb_substr($v, 0, $max));
}

function text_field(string $key, int $max): string
{
    $v = str_replace(["\r\n", "\r"], "\n", (string)($_POST[$key] ?? ''));
    $v = preg_replace('/[\x00-\x09\x0B-\x1F\x7F]+/u', ' ', $v) ?? '';
    return trim(mb_substr($v, 0, $max));
}

function ensure_dir(string $dir): bool
{
    return is_dir($dir) || @mkdir($dir, 0750, true);
}

/** Stop spreadsheet apps from treating a cell as a formula. */
function csv_safe(string $v): string
{
    return preg_match('/^[=+\-@\t]/', $v) ? "'" . $v : $v;
}

if (($_SERVER['REQUEST_METHOD'] ?? '') !== 'POST') {
    respond(false, 'Method not allowed.', 405);
}

// A request bigger than PHP's post_max_size arrives with empty $_POST.
if (empty($_POST) && (int)($_SERVER['CONTENT_LENGTH'] ?? 0) > 0) {
    respond(false, 'The upload is too large. Please send a CV under 5 MB.', 413);
}

// ------------------------------------------------------------------
// Spam protection: honeypot, minimum fill time, per-IP rate limit
// ------------------------------------------------------------------
if (field('website', 200) !== '') {
    respond(true); // a bot filled the hidden field: pretend it worked
}
$startedMs = (int)($_POST['t'] ?? 0);
if ($startedMs > 0 && (microtime(true) * 1000 - $startedMs) < 2500) {
    respond(false, 'That was very quick. Please try again.', 429);
}

ensure_dir(STORE_DIR);
$ipKey = hash('sha256', ($_SERVER['REMOTE_ADDR'] ?? 'unknown') . '|lorven');
$rateFile = STORE_DIR . '/ratelimit.json';
$fh = @fopen($rateFile, 'c+');
if ($fh && flock($fh, LOCK_EX)) {
    $data = json_decode(stream_get_contents($fh) ?: '{}', true) ?: [];
    $now = time();
    foreach ($data as $k => $times) {
        $data[$k] = array_values(array_filter((array)$times, fn($t) => $t > $now - RATE_WINDOW));
        if (!$data[$k]) unset($data[$k]);
    }
    if (count($data[$ipKey] ?? []) >= RATE_LIMIT) {
        flock($fh, LOCK_UN);
        fclose($fh);
        respond(false, 'Too many messages from your connection. Please try again in a few minutes, or call us.', 429);
    }
    $data[$ipKey][] = $now;
    ftruncate($fh, 0);
    rewind($fh);
    fwrite($fh, json_encode($data));
    flock($fh, LOCK_UN);
    fclose($fh);
}

// ------------------------------------------------------------------
// Read and validate the fields
// ------------------------------------------------------------------
$interest      = field('interest', 20) === 'business' ? 'business' : 'career';
$name          = field('name', 80);
$phone         = field('phone', 20);
$email         = field('email', 120);
$city          = field('city', 60);
$qualification = field('qualification', 40);
$company       = field('company', 100);
$message       = text_field('message', 1500);

if (mb_strlen($name) < 2) respond(false, 'Please enter your full name.', 422);
if (strlen(preg_replace('/\D/', '', $phone)) < 10) respond(false, 'Please enter a valid phone number.', 422);
if (!filter_var($email, FILTER_VALIDATE_EMAIL)) respond(false, 'Please enter a valid email address.', 422);

// ------------------------------------------------------------------
// Optional CV upload (careers only)
// ------------------------------------------------------------------
$cvPath = null;
$cvName = null;
$cvMime = null;
$file = $_FILES['cv'] ?? null;
if ($interest === 'career' && $file && ($file['error'] ?? UPLOAD_ERR_NO_FILE) !== UPLOAD_ERR_NO_FILE) {
    if ($file['error'] === UPLOAD_ERR_INI_SIZE || $file['error'] === UPLOAD_ERR_FORM_SIZE || $file['size'] > MAX_CV_BYTES) {
        respond(false, 'Your CV must be under 5 MB.', 422);
    }
    if ($file['error'] !== UPLOAD_ERR_OK || !is_uploaded_file($file['tmp_name'])) {
        respond(false, 'The CV could not be uploaded. Please try again, or email it to ' . TO_EMAIL . '.', 400);
    }
    $ext = strtolower(pathinfo((string)$file['name'], PATHINFO_EXTENSION));
    $allowed = [
        'pdf'  => ['application/pdf'],
        'doc'  => ['application/msword', 'application/vnd.ms-office', 'application/x-ole-storage', 'application/CDFV2', 'application/octet-stream'],
        'docx' => ['application/vnd.openxmlformats-officedocument.wordprocessingml.document', 'application/zip', 'application/octet-stream'],
    ];
    $detected = (new finfo(FILEINFO_MIME_TYPE))->file($file['tmp_name']) ?: '';
    if (!isset($allowed[$ext]) || !in_array($detected, $allowed[$ext], true)) {
        respond(false, 'Please upload your CV as a PDF or Word file.', 422);
    }
    $cvDir = STORE_DIR . '/cv';
    if (ensure_dir($cvDir)) {
        $safeBase = preg_replace('/[^A-Za-z0-9]+/', '-', $name) ?: 'cv';
        $stored = date('Ymd-His') . '-' . bin2hex(random_bytes(4)) . '-' . substr(trim($safeBase, '-'), 0, 40) . '.' . $ext;
        if (move_uploaded_file($file['tmp_name'], $cvDir . '/' . $stored)) {
            $cvPath = $cvDir . '/' . $stored;
            $cvName = 'CV-' . substr(trim($safeBase, '-'), 0, 40) . '.' . $ext;
            $cvMime = $ext === 'pdf' ? 'application/pdf'
                : ($ext === 'doc' ? 'application/msword' : 'application/vnd.openxmlformats-officedocument.wordprocessingml.document');
        }
    }
}

// ------------------------------------------------------------------
// 1) Save a backup copy of the submission
// ------------------------------------------------------------------
$saved = false;
$when = date('Y-m-d H:i:s');
$csv = STORE_DIR . '/applications.csv';
$isNew = !file_exists($csv);
if ($out = @fopen($csv, 'a')) {
    if (flock($out, LOCK_EX)) {
        if ($isNew) fputcsv($out, ['Received', 'Type', 'Name', 'Phone', 'Email', 'City', 'Qualification', 'Company', 'Message', 'CV file'], ',', '"', '\\');
        $row = [$when, $interest, $name, $phone, $email, $city, $qualification, $company, $message, $cvPath ? basename($cvPath) : ''];
        $saved = fputcsv($out, array_map('csv_safe', $row), ',', '"', '\\') !== false;
        flock($out, LOCK_UN);
    }
    fclose($out);
}

// ------------------------------------------------------------------
// 2) Email it
// ------------------------------------------------------------------
$label = $interest === 'business' ? 'New business enquiry' : 'New career application';
$subject = $label . ': ' . $name;
$lines = [
    $label . ' from the Lorven website',
    str_repeat('-', 40),
    'Name:          ' . $name,
    'Phone:         ' . $phone,
    'Email:         ' . $email,
    'City:          ' . ($city ?: '-'),
];
if ($interest === 'career') $lines[] = 'Qualification: ' . ($qualification ?: '-');
if ($interest === 'business') $lines[] = 'Company:       ' . ($company ?: '-');
$lines[] = '';
$lines[] = 'Message:';
$lines[] = $message ?: '-';
$lines[] = '';
$lines[] = $cvPath ? 'CV attached (' . $cvName . ').' : ($interest === 'career' ? 'No CV uploaded.' : '');
$lines[] = 'Received: ' . $when . ' (server time)';
$body = implode("\r\n", $lines);

$encodedSubject = mb_encode_mimeheader($subject, 'UTF-8', 'B', "\r\n");
$headers = [
    'From: ' . mb_encode_mimeheader(FROM_NAME, 'UTF-8') . ' <' . FROM_EMAIL . '>',
    'Reply-To: ' . $email,
    'MIME-Version: 1.0',
    'X-Mailer: Lorven website',
];

if ($cvPath) {
    $boundary = 'lorven_' . bin2hex(random_bytes(12));
    $headers[] = 'Content-Type: multipart/mixed; boundary="' . $boundary . '"';
    $mailBody = "--{$boundary}\r\n"
        . "Content-Type: text/plain; charset=UTF-8\r\n"
        . "Content-Transfer-Encoding: 8bit\r\n\r\n"
        . $body . "\r\n\r\n"
        . "--{$boundary}\r\n"
        . "Content-Type: {$cvMime}; name=\"{$cvName}\"\r\n"
        . "Content-Transfer-Encoding: base64\r\n"
        . "Content-Disposition: attachment; filename=\"{$cvName}\"\r\n\r\n"
        . chunk_split(base64_encode((string)file_get_contents($cvPath))) . "\r\n"
        . "--{$boundary}--";
} else {
    $headers[] = 'Content-Type: text/plain; charset=UTF-8';
    $headers[] = 'Content-Transfer-Encoding: 8bit';
    $mailBody = $body;
}

$headerStr = implode("\r\n", $headers);
$sent = @mail(TO_EMAIL, $encodedSubject, $mailBody, $headerStr, '-f' . FROM_EMAIL);
if (!$sent) {
    $sent = @mail(TO_EMAIL, $encodedSubject, $mailBody, $headerStr);
}
if (!$sent) {
    @file_put_contents(STORE_DIR . '/mail-errors.log', $when . " mail() failed for {$email}\n", FILE_APPEND | LOCK_EX);
}

if ($sent || $saved) {
    respond(true);
}
respond(false, 'Sorry, something went wrong. Please call or WhatsApp us on +91 98480 72070, or email ' . TO_EMAIL . '.', 500);
