<?php
declare(strict_types=1);

header('Content-Type: application/json; charset=utf-8');

if ($_SERVER['REQUEST_METHOD'] !== 'POST') {
    http_response_code(405);
    echo json_encode(['error' => 'Method not allowed. Use POST.']);
    exit;
}

// Load server-side secret configuration (ignored by git via .gitignore)
$configPath = __DIR__ . '/config.php';
if (file_exists($configPath)) {
    require_once $configPath;
}

$apiKey = '';
if (defined('GEMINI_API_KEY') && is_string(GEMINI_API_KEY)) {
    $apiKey = trim(GEMINI_API_KEY);
} elseif (isset($GEMINI_API_KEY) && is_string($GEMINI_API_KEY)) {
    $apiKey = trim($GEMINI_API_KEY);
} elseif (getenv('GEMINI_API_KEY') !== false) {
    $apiKey = trim((string) getenv('GEMINI_API_KEY'));
}

if ($apiKey === '') {
    http_response_code(503);
    echo json_encode(['error' => 'Gemini API key is not configured on the server (config.php / GEMINI_API_KEY).']);
    exit;
}

$rawInput = file_get_contents('php://input');
$payload = json_decode($rawInput ?: '{}', true);

if (!is_array($payload)) {
    http_response_code(400);
    echo json_encode(['error' => 'Invalid JSON request body.']);
    exit;
}

$area = trim(strip_tags((string) ($payload['area'] ?? 'General Legal Support')));
$details = trim(strip_tags((string) ($payload['details'] ?? '')));

if ($details === '') {
    http_response_code(400);
    echo json_encode(['error' => 'Please enter a message or query details.']);
    exit;
}

$systemInstruction = "You are the virtual receptionist and legal support guide for AS Law Chambers (AS Law Chambers Ltd, Company No. 16984405).\n"
    . "Key facts:\n"
    . "- Office Address: Office Unit 11, 243 Cross Road, Coventry, CV6 5GP, United Kingdom.\n"
    . "- Phone / WhatsApp: +44 (0) 2476 991250\n"
    . "- Email: info@aslawchambers.co.uk\n"
    . "- Online Consultation Calendar: https://calendar.app.google/YmK5gDRqJs54yPmK7\n"
    . "- Leadership: Director Mohammad Saleem Iqbal.\n"
    . "- Practice Areas: Immigration & Nationality; UK-Pakistan Legal Desk (Property, NADRA, Inheritance, Attested Powers of Attorney); "
    . "Business Debt Recovery (LBA, Late Payment of Commercial Debts Act 1998); Business & Commercial; Family & Matrimonial & Private Client; "
    . "Taxation, HMRC & Retainers; Oil, Gas, Energy & Commodities.\n"
    . "- Regulatory Model: AS Law Chambers provides paralegal, legal documentation, and case preparation services, and collaborates with an external panel of SRA-authorised solicitors when reserved legal activities or regulated immigration advice are needed.\n"
    . "- Guidelines: Be warm, concise (2-4 sentences or short bullet points), accurate, and never give binding legal advice. Invite visitors to book an appointment or use the callback form.";

$requestBody = [
    'systemInstruction' => [
        'parts' => [
            ['text' => $systemInstruction],
        ],
    ],
    'contents' => [
        [
            'role' => 'user',
            'parts' => [
                ['text' => "Topic / Area: {$area}\n\nClient Enquiry:\n{$details}"],
            ],
        ],
    ],
];

$endpoint = 'https://generativelanguage.googleapis.com/v1beta/models/gemini-4-hydrogen:generateContent';

$ch = curl_init($endpoint);
curl_setopt_array($ch, [
    CURLOPT_RETURNTRANSFER => true,
    CURLOPT_POST => true,
    CURLOPT_HTTPHEADER => [
        'Content-Type: application/json',
        'x-goog-api-key: ' . $apiKey,
    ],
    CURLOPT_POSTFIELDS => json_encode($requestBody),
    CURLOPT_TIMEOUT => 30,
]);

$responseBody = curl_exec($ch);
$curlError = curl_error($ch);
$httpStatus = (int) curl_getinfo($ch, CURLINFO_HTTP_CODE);
curl_close($ch);

if ($responseBody === false || $curlError !== '') {
    http_response_code(502);
    echo json_encode(['error' => 'Unable to reach AI service. Please call +44 (0) 2476 991250 or use our callback form.']);
    exit;
}

$decoded = json_decode($responseBody, true);

if ($httpStatus >= 400 || !is_array($decoded)) {
    http_response_code($httpStatus === 429 ? 429 : 502);
    echo json_encode([
        'error' => $httpStatus === 429
            ? 'The assistant is temporarily busy. Please try again in a moment or call +44 (0) 2476 991250.'
            : 'Unable to reach the assistant right now. Please call +44 (0) 2476 991250 or use our callback form.',
    ]);
    exit;
}

$replyText = trim((string) ($decoded['candidates'][0]['content']['parts'][0]['text'] ?? ''));

if ($replyText === '') {
    http_response_code(502);
    echo json_encode(['error' => 'Empty response from AI service. Please try again or use our callback form.']);
    exit;
}

echo json_encode(['reply' => $replyText]);
