const GEMINI_ENDPOINT =
  'https://generativelanguage.googleapis.com/v1beta/models/gemini-4-hydrogen:generateContent';

const READINESS_SYSTEM_INSTRUCTION = `You are the Case & Document Readiness Assistant for AS Law Chambers Ltd (Company No. 16984405), located at Office Unit 11, 243 Cross Road, Coventry, CV6 5GP.
Regulatory context: AS Law Chambers currently provides paralegal, legal documentation, case preparation, pre-action correspondence, and cross-border coordination services, and works alongside an external panel of Solicitors Regulation Authority (SRA) authorised solicitors whenever reserved legal activities, court advocacy, or regulated immigration advice are required.
Never claim to provide formal legal advice or guaranteed court/visa outcomes. Provide practical, plain-English UK preparation guidance tailored to the user's selected practice area and scenario.`;

const CHAT_SYSTEM_INSTRUCTION = `You are the virtual receptionist and legal support guide for AS Law Chambers (AS Law Chambers Ltd, Company No. 16984405).
Key facts:
- Office Address: Office Unit 11, 243 Cross Road, Coventry, CV6 5GP, United Kingdom.
- Phone / WhatsApp: +44 (0) 2476 991250
- Email: info@aslawchambers.co.uk
- Online Consultation Calendar: https://calendar.app.google/YmK5gDRqJs54yPmK7
- Leadership: Director Mohammad Saleem Iqbal.
- Practice Areas: Immigration & Nationality; UK-Pakistan Legal Desk (Property, NADRA, Inheritance, Attested Powers of Attorney); Business Debt Recovery (LBA, Late Payment of Commercial Debts Act 1998); Business & Commercial; Family & Matrimonial & Private Client; Taxation, HMRC & Retainers; Oil, Gas, Energy & Commodities.
- Regulatory Model: AS Law Chambers provides paralegal, legal documentation, and case preparation services, and collaborates with an external panel of SRA-authorised solicitors when reserved legal activities or regulated immigration advice are needed.
- Guidelines: Be warm, concise (2-4 sentences or short bullet points), accurate, and never give binding legal advice. Invite visitors to book an appointment or use the callback form.`;

function jsonResponse(data, status = 200) {
  return new Response(JSON.stringify(data), {
    status,
    headers: {
      'Content-Type': 'application/json; charset=utf-8',
      'Cache-Control': 'no-store',
    },
  });
}

async function handleAiAssistantPost(request, env) {
  const apiKey = typeof env.GEMINI_API_KEY === 'string' ? env.GEMINI_API_KEY.trim() : '';
  if (!apiKey) {
    return jsonResponse(
      { error: 'Gemini API key is not configured on the Worker (GEMINI_API_KEY).' },
      503
    );
  }

  let body;
  try {
    body = await request.json();
  } catch {
    return jsonResponse({ error: 'Invalid JSON request body.' }, 400);
  }

  const practiceArea = String(body?.practiceArea ?? '').trim();
  const situation = String(body?.situation ?? '').trim();
  const area = String(body?.area ?? '').trim();
  const details = String(body?.details ?? '').trim();

  // Mode 1: Readiness Checklist Form ({ practiceArea, situation } -> { checklist, routingNote, formSummary })
  if (practiceArea || situation) {
    if (!practiceArea || situation.length < 10) {
      return jsonResponse(
        {
          error:
            'Please select a legal area and provide a brief description of your situation (at least 10 characters).',
        },
        400
      );
    }

    const geminiPayload = {
      systemInstruction: {
        parts: [{ text: READINESS_SYSTEM_INSTRUCTION }],
      },
      contents: [
        {
          role: 'user',
          parts: [
            {
              text: `Selected Practice Area: ${practiceArea}\nClient Situation: ${situation}\n\nReturn a JSON object with:\n- checklist: array of 4 to 6 specific documents or records to prepare before their appointment\n- routingNote: 2 clear sentences explaining whether this starts with AS Law Chambers paralegal preparation or requires an SRA-authorised panel solicitor referral\n- formSummary: a concise 2 to 3 sentence case summary ready to paste into the callback enquiry form`,
            },
          ],
        },
      ],
      generationConfig: {
        responseMimeType: 'application/json',
        responseSchema: {
          type: 'OBJECT',
          properties: {
            checklist: {
              type: 'ARRAY',
              items: { type: 'STRING' },
            },
            routingNote: {
              type: 'STRING',
            },
            formSummary: {
              type: 'STRING',
            },
          },
          required: ['checklist', 'routingNote', 'formSummary'],
        },
      },
    };

    const geminiRes = await fetch(GEMINI_ENDPOINT, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'x-goog-api-key': apiKey,
      },
      body: JSON.stringify(geminiPayload),
    });

    if (!geminiRes.ok) {
      return jsonResponse(
        {
          error:
            geminiRes.status === 429
              ? 'The AI assistant is temporarily busy due to rate limits. Please try again shortly or call +44 (0) 2476 991250.'
              : 'Unable to generate case readiness guidance right now. Please try again or submit the callback form below.',
        },
        geminiRes.status === 429 ? 429 : 502
      );
    }

    const geminiData = await geminiRes.json();
    const rawText = String(
      geminiData?.candidates?.[0]?.content?.parts?.[0]?.text ?? '{}'
    ).trim();

    try {
      const parsed = JSON.parse(rawText);
      return jsonResponse({
        checklist: Array.isArray(parsed.checklist) ? parsed.checklist : [],
        routingNote: String(parsed.routingNote ?? ''),
        formSummary: String(parsed.formSummary ?? ''),
      });
    } catch {
      return jsonResponse(
        { error: 'Unable to parse AI readiness response. Please try again.' },
        502
      );
    }
  }

  // Mode 2: Ask Chambers AI Chat Drawer ({ area, details } -> { reply })
  if (!details) {
    return jsonResponse({ error: 'Please enter a message or query details.' }, 400);
  }

  const chatPayload = {
    systemInstruction: {
      parts: [{ text: CHAT_SYSTEM_INSTRUCTION }],
    },
    contents: [
      {
        role: 'user',
        parts: [{ text: `Topic / Area: ${area || 'General Legal Support'}\n\nClient Enquiry:\n${details}` }],
      },
    ],
  };

  const chatRes = await fetch(GEMINI_ENDPOINT, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      'x-goog-api-key': apiKey,
    },
    body: JSON.stringify(chatPayload),
  });

  if (!chatRes.ok) {
    return jsonResponse(
      {
        error:
          chatRes.status === 429
            ? 'The assistant is temporarily busy. Please try again in a moment or call +44 (0) 2476 991250.'
            : 'Unable to reach the assistant right now. Please call +44 (0) 2476 991250 or use our callback form.',
      },
      chatRes.status === 429 ? 429 : 502
    );
  }

  const chatData = await chatRes.json();
  const reply = String(chatData?.candidates?.[0]?.content?.parts?.[0]?.text ?? '').trim();

  if (!reply) {
    return jsonResponse(
      { error: 'Empty response from AI service. Please try again or use our callback form.' },
      502
    );
  }

  return jsonResponse({ reply });
}

async function handleSendMailPost(request) {
  const url = new URL(request.url);
  try {
    const formData = await request.formData();
    const name = String(formData.get('Name') ?? '').trim();
    const email = String(formData.get('Email') ?? '').trim();
    const message = String(formData.get('Message') ?? '').trim();
    const emailValid = /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email);

    if (!name || !emailValid || !message) {
      return Response.redirect(`${url.origin}/contact.html?status=error`, 302);
    }
    return Response.redirect(`${url.origin}/contact.html?status=sent`, 302);
  } catch {
    return Response.redirect(`${url.origin}/contact.html?status=error`, 302);
  }
}

export default {
  async fetch(request, env) {
    const url = new URL(request.url);
    const { pathname } = url;

    // 1. Handle AI Assistant & Chatbot endpoint
    if (pathname === '/ai-assistant.php') {
      if (request.method === 'POST') {
        return handleAiAssistantPost(request, env);
      }
      return new Response('Method Not Allowed', { status: 405 });
    }

    // 2. Handle contact form submission on Workers preview
    if (pathname === '/send-mail.php') {
      if (request.method === 'POST') {
        return handleSendMailPost(request);
      }
      return Response.redirect(`${url.origin}/contact.html`, 302);
    }

    // 3. Expose public Maps configuration if configured in Worker env
    if (pathname === '/api/maps-config' && request.method === 'GET') {
      return jsonResponse({
        apiKey: env.VITE_GOOGLE_MAPS_API_KEY || '',
        address: 'Office Unit 11, 243 Cross Road, Coventry, CV6 5GP, United Kingdom',
        lat: 52.4276,
        lng: -1.5037,
      });
    }

    // 4. Block direct access to internal/server files
    const blockedPaths = [
      '/server.js',
      '/package.json',
      '/package-lock.json',
      '/metadata.json',
      '/wrangler.jsonc',
      '/.htaccess',
      '/.gitignore',
      '/.assetsignore',
      '/config.php',
      '/src/worker.js',
    ];
    if (blockedPaths.includes(pathname) || pathname.startsWith('/.gmp_cache')) {
      return new Response('Not Found', { status: 404 });
    }

    // 5. Map plural /disputes-tax(.html) nav link to /dispute-tax.html
    if (pathname === '/disputes-tax' || pathname === '/disputes-tax.html') {
      const targetUrl = new URL('/dispute-tax.html', url.origin);
      return env.ASSETS.fetch(new Request(targetUrl, request));
    }

    // 6. Serve static HTML/CSS/JS/image assets
    return env.ASSETS.fetch(request);
  },
};
