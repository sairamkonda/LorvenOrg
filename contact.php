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

/** Reject one field; the page shows the message under that field. */
function fail(string $field, string $error, string $fix = ''): void
{
    http_response_code(422);
    $out = ['ok' => false, 'field' => $field, 'error' => $error];
    if ($fix !== '') $out['fix'] = $fix;
    echo json_encode($out);
    exit;
}

// The same checks as in assets/js/main.js: keep the two in step.
const NAME_RE = '/^[\p{L}\p{M}][\p{L}\p{M} .\'’-]*$/u';
const QUALIFICATIONS = ['Graduate', 'Post-graduate', 'Final-year student', 'Working professional', 'Other'];
// Mail services whose name only exists at one address (gmail is only gmail.com)
const MAIL_ONLY = ['gmail' => 'gmail.com', 'googlemail' => 'googlemail.com', 'rediffmail' => 'rediffmail.com', 'icloud' => 'icloud.com', 'protonmail' => 'protonmail.com'];
const MAIL_KNOWN = ['gmail.com', 'googlemail.com', 'yahoo.com', 'yahoo.co.in', 'yahoo.in', 'yahoo.co.uk', 'ymail.com', 'rocketmail.com',
    'hotmail.com', 'hotmail.co.in', 'hotmail.co.uk', 'outlook.com', 'outlook.in', 'live.com', 'live.in', 'msn.com', 'rediffmail.com',
    'icloud.com', 'me.com', 'mac.com', 'protonmail.com', 'proton.me', 'zoho.com', 'zohomail.in', 'aol.com', 'mail.com', 'email.com', 'gmx.com'];
const MAIL_POPULAR = ['gmail.com', 'yahoo.com', 'yahoo.co.in', 'hotmail.com', 'outlook.com', 'rediffmail.com', 'icloud.com', 'live.com', 'ymail.com'];
const TLD_TYPOS = ['cm' => 'com', 'con' => 'com', 'cmo' => 'com', 'comm' => 'com', 'coom' => 'com', 'cpm' => 'com', 'cim' => 'com', 'xom' => 'com', 'vom' => 'com',
    'ocm' => 'com', 'ccom' => 'com', 'clm' => 'com', 'cmm' => 'com', 'comn' => 'com', 'om' => 'com', 'c0m' => 'com', 'inn' => 'in', 'ni' => 'in', 'iin' => 'in'];

function letters(string $v): int
{
    return (int)preg_match_all('/\p{L}/u', $v);
}

/** Indian mobile number as "+91 98480 72070", or '' if it is not one. */
function indian_mobile(string $v): string
{
    if ($v === '' || preg_match('/[^\d\s()+\-]/', $v)) return '';
    $d = preg_replace('/\D/', '', $v) ?? '';
    if (strlen($d) === 12 && str_starts_with($d, '91')) $d = substr($d, 2);
    elseif (strlen($d) === 11 && $d[0] === '0') $d = substr($d, 1);
    if (!preg_match('/^[6-9]\d{9}$/', $d) || preg_match('/^(\d)\1{9}$/', $d)) return '';
    return '+91 ' . substr($d, 0, 5) . ' ' . substr($d, 5);
}

/** [the domain someone probably meant, whether we are sure it is a typo] */
function domain_suggestion(string $d): array
{
    if (in_array($d, MAIL_KNOWN, true)) return ['', false];
    $first = explode('.', $d)[0];
    if (isset(MAIL_ONLY[$first])) return [MAIL_ONLY[$first], true];
    $best = '';
    $dist = 3;
    foreach (MAIL_POPULAR as $p) {
        $n = levenshtein($d, $p);
        if ($n < $dist) { $best = $p; $dist = $n; }
    }
    if ($best !== '' && $dist <= (strlen($d) < 8 ? 1 : 2)) return [$best, false];
    $parts = explode('.', $d);
    $tld = end($parts);
    if (count($parts) > 1 && isset(TLD_TYPOS[$tld])) {
        $parts[count($parts) - 1] = TLD_TYPOS[$tld];
        return [implode('.', $parts), false];
    }
    return ['', false];
}

/** true: the domain receives email. false: it cannot. null: could not check. */
function domain_takes_mail(string $domain): ?bool
{
    if (!function_exists('dns_get_record')) return null;
    $mx = @dns_get_record($domain . '.', DNS_MX);
    if (is_array($mx) && $mx) {
        foreach ($mx as $r) {
            if (trim((string)($r['target'] ?? ''), '.') !== '') return true;
        }
        return false; // only a "null MX": the domain says it takes no email (gmail.cm does this)
    }
    // No mail server found. Only trust that if DNS lookups work on this server at all.
    $probe = @dns_get_record('gmail.com.', DNS_MX);
    return (is_array($probe) && $probe) ? false : null;
}

if (($_SERVER['REQUEST_METHOD'] ?? '') !== 'POST') {
    respond(false, 'Method not allowed.', 405);
}

// A request bigger than PHP's post_max_size arrives with empty $_POST.
if (empty($_POST) && (int)($_SERVER['CONTENT_LENGTH'] ?? 0) > 0) {
    respond(false, 'The upload is too large. Please send a CV under 5 MB.', 413);
}

// ------------------------------------------------------------------
// Spam protection: honeypot and minimum fill time
// (the per-IP rate limit comes after validation, so typos don't count)
// ------------------------------------------------------------------
if (field('website', 200) !== '') {
    respond(true); // a bot filled the hidden field: pretend it worked
}
$startedMs = (int)($_POST['t'] ?? 0);
if ($startedMs > 0 && (microtime(true) * 1000 - $startedMs) < 2500) {
    respond(false, 'That was very quick. Please try again.', 429);
}

// ------------------------------------------------------------------
// Read and validate the fields
// ------------------------------------------------------------------
$interest      = field('interest', 20) === 'business' ? 'business' : 'career';
$name          = preg_replace('/\s+/u', ' ', field('name', 80)) ?? '';
$phoneRaw      = field('phone', 20);
$email         = strtolower(preg_replace('/\s+/u', '', field('email', 120)) ?? '');
$city          = preg_replace('/\s+/u', ' ', field('city', 60)) ?? '';
$qualification = field('qualification', 40);
$company       = preg_replace('/\s+/u', ' ', field('company', 100)) ?? '';
$message       = text_field('message', 1500);

if ($name === '') fail('name', 'Please enter your full name.');
if (!preg_match(NAME_RE, $name) || letters($name) < 2) fail('name', 'Please use letters only, like “Ravi Kumar”.');

if ($phoneRaw === '') fail('phone', 'Please enter your mobile number.');
$phone = indian_mobile($phoneRaw);
if ($phone === '') fail('phone', 'Please enter a valid 10-digit mobile number.');

if ($email === '') fail('email', 'Please enter your email address.');
$at = strrpos($email, '@');
$local = $at === false ? '' : substr($email, 0, $at);
$domain = $at === false ? '' : substr($email, $at + 1);
[$fixDomain, $sure] = ($local !== '' && $domain !== '') ? domain_suggestion($domain) : ['', false];
$fix = $fixDomain !== '' ? $local . '@' . $fixDomain : '';
if (substr_count($email, '@') !== 1 || !filter_var($email, FILTER_VALIDATE_EMAIL)
    || !preg_match('/^(?:[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?\.)+[a-z]{2,}$/', $domain)) {
    fail('email', $fix !== '' ? 'Please check your email address.' : 'Please enter a valid email, like name@gmail.com.', $fix);
}
if ($sure) fail('email', 'Please check your email address.', $fix);
if (!in_array($domain, MAIL_KNOWN, true) && domain_takes_mail($domain) === false) {
    fail('email', 'Email cannot be delivered to “' . $domain . '”. Please check the spelling.', $fix);
}

if ($city === '') fail('city', 'Please enter your city.');
if (!preg_match(NAME_RE, $city) || letters($city) < 2) fail('city', 'Please enter a valid city name.');

if ($interest === 'career') {
    if (!in_array($qualification, QUALIFICATIONS, true)) fail('qualification', 'Please choose your qualification.');
    $company = '';
} else {
    if (mb_strlen($company) < 2 || !preg_match('/[\p{L}\p{N}]/u', $company)) fail('company', 'Please enter your company or brand name.');
    $qualification = '';
}

if (preg_match_all('~https?://|www\.~i', $message) > 2) fail('message', 'Please remove the links from your message.');

// ------------------------------------------------------------------
// Optional CV upload (careers only): check it now, keep it later
// ------------------------------------------------------------------
$file = $_FILES['cv'] ?? null;
$hasCv = $interest === 'career' && $file && ($file['error'] ?? UPLOAD_ERR_NO_FILE) !== UPLOAD_ERR_NO_FILE;
$ext = '';
if ($hasCv) {
    if ($file['error'] === UPLOAD_ERR_INI_SIZE || $file['error'] === UPLOAD_ERR_FORM_SIZE || $file['size'] > MAX_CV_BYTES) {
        fail('cv', 'Your CV must be under 5 MB.');
    }
    if ($file['error'] !== UPLOAD_ERR_OK || !is_uploaded_file($file['tmp_name'])) {
        fail('cv', 'The CV could not be uploaded. Please try again, or email it to ' . TO_EMAIL . '.');
    }
    if ((int)$file['size'] === 0) fail('cv', 'This file is empty. Please choose another one.');
    $ext = strtolower(pathinfo((string)$file['name'], PATHINFO_EXTENSION));
    $allowed = [
        'pdf'  => ['application/pdf'],
        'doc'  => ['application/msword', 'application/vnd.ms-office', 'application/x-ole-storage', 'application/CDFV2', 'application/octet-stream'],
        'docx' => ['application/vnd.openxmlformats-officedocument.wordprocessingml.document', 'application/zip', 'application/octet-stream'],
    ];
    $detected = (new finfo(FILEINFO_MIME_TYPE))->file($file['tmp_name']) ?: '';
    if (!isset($allowed[$ext]) || !in_array($detected, $allowed[$ext], true)) {
        fail('cv', 'Please upload a PDF or Word file.');
    }
}

// ------------------------------------------------------------------
// Per-IP rate limit (only valid submissions count)
// ------------------------------------------------------------------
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

$cvPath = null;
$cvName = null;
$cvMime = null;
if ($hasCv) {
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
        // phone without "+91 ", so spreadsheet apps don't read it as a formula
        $row = [$when, $interest, $name, substr($phone, 4), $email, $city, $qualification, $company, $message, $cvPath ? basename($cvPath) : ''];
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
