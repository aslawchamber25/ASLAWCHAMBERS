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

$practiceArea = trim(strip_tags((string) ($payload['practiceArea'] ?? '')));
$situation = trim(strip_tags((string) ($payload['situation'] ?? '')));
$area = trim(strip_tags((string) ($payload['area'] ?? 'General Legal Support')));
$details = trim(strip_tags((string) ($payload['details'] ?? '')));

$endpoint = 'https://generativelanguage.googleapis.com/v1beta/models/gemini-4-hydrogen:generateContent';

function callGemini(string $endpoint, string $apiKey, array $requestBody): array {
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

    return [$responseBody, $curlError, $httpStatus];
}

// Mode 1: Case & Document Readiness Assistant ({ practiceArea, situation } -> { checklist, routingNote, formSummary })
if ($practiceArea !== '' || $situation !== '') {
    if ($practiceArea === '' || mb_strlen($situation) < 10) {
        http_response_code(400);
        echo json_encode([
            'error' => 'Please select a legal area and provide a brief description of your situation (at least 10 characters).',
        ]);
        exit;
    }

    $readinessInstruction = "You are the Case & Document Readiness Assistant for AS Law Chambers Ltd (Company No. 16984405), located at Office Unit 11, 243 Cross Road, Coventry, CV6 5GP.\n"
        . "Regulatory context: AS Law Chambers currently provides paralegal, legal documentation, case preparation, pre-action correspondence, and cross-border coordination services, and works alongside an external panel of Solicitors Regulation Authority (SRA) authorised solicitors whenever reserved legal activities, court advocacy, or regulated immigration advice are required.\n"
        . "Never claim to provide formal legal advice or guaranteed court/visa outcomes. Provide practical, plain-English UK preparation guidance tailored to the user's selected practice area and scenario.";

    $readinessPrompt = "Selected Practice Area: {$practiceArea}\nClient Situation: {$situation}\n\n"
        . "Return a JSON object with:\n"
        . "- checklist: array of 4 to 6 specific documents or records to prepare before their appointment\n"
        . "- routingNote: 2 clear sentences explaining whether this starts with AS Law Chambers paralegal preparation or requires an SRA-authorised panel solicitor referral\n"
        . "- formSummary: a concise 2 to 3 sentence case summary ready to paste into the callback enquiry form";

    $requestBody = [
        'systemInstruction' => [
            'parts' => [
                ['text' => $readinessInstruction],
            ],
        ],
        'contents' => [
            [
                'role' => 'user',
                'parts' => [
                    ['text' => $readinessPrompt],
                ],
            ],
        ],
        'generationConfig' => [
            'responseMimeType' => 'application/json',
            'responseSchema' => [
                'type' => 'OBJECT',
                'properties' => [
                    'checklist' => [
                        'type' => 'ARRAY',
                        'items' => ['type' => 'STRING'],
                    ],
                    'routingNote' => [
                        'type' => 'STRING',
                    ],
                    'formSummary' => [
                        'type' => 'STRING',
                    ],
                ],
                'required' => ['checklist', 'routingNote', 'formSummary'],
            ],
        ],
    ];

    [$responseBody, $curlError, $httpStatus] = callGemini($endpoint, $apiKey, $requestBody);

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
                ? 'The AI assistant is temporarily busy due to rate limits. Please try again shortly or call +44 (0) 2476 991250.'
                : 'Unable to generate case readiness guidance right now. Please try again or submit the callback form below.',
        ]);
        exit;
    }

    $rawJson = trim((string) ($decoded['candidates'][0]['content']['parts'][0]['text'] ?? '{}'));
    $parsed = json_decode($rawJson, true);
    if (!is_array($parsed)) {
        http_response_code(502);
        echo json_encode(['error' => 'Unable to parse AI readiness response. Please try again.']);
        exit;
    }

    echo json_encode([
        'checklist' => isset($parsed['checklist']) && is_array($parsed['checklist']) ? array_values($parsed['checklist']) : [],
        'routingNote' => (string) ($parsed['routingNote'] ?? ''),
        'formSummary' => (string) ($parsed['formSummary'] ?? ''),
    ]);
    exit;
}

// Mode 2: Ask Chambers AI Chat Drawer ({ area, details } -> { reply })
if ($details === '') {
    http_response_code(400);
    echo json_encode(['error' => 'Please enter a message or query details.']);
    exit;
}

$chatInstruction = "You are the virtual receptionist and legal support guide for AS Law Chambers (AS Law Chambers Ltd, Company No. 16984405).\n"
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
            ['text' => $chatInstruction],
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

[$responseBody, $curlError, $httpStatus] = callGemini($endpoint, $apiKey, $requestBody);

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
