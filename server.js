import express from 'express';
import path from 'path';
import { fileURLToPath } from 'url';
import { GoogleGenAI, Type } from '@google/genai';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const app = express();
const PORT = Number(process.env.PORT) || 3000;
const HOST = '0.0.0.0';

// Server-side Gemini client
const getGeminiClient = () => {
  const apiKey = process.env.GEMINI_API_KEY;
  if (!apiKey) return null;
  return new GoogleGenAI({
    apiKey,
    httpOptions: {
      headers: {
        'User-Agent': 'aistudio-build',
      },
    },
  });
};

// In-memory store for submitted enquiries (replaces PHP mail() in container)
const enquiries = [];

app.use(express.urlencoded({ extended: false }));
app.use(express.json({ limit: '1mb' }));

// Block direct static GET/HEAD access to server internals
app.use((req, res, next) => {
  if (req.method !== 'GET' && req.method !== 'HEAD') {
    return next();
  }
  const blocked = [
    '/server.js',
    '/package.json',
    '/package-lock.json',
    '/metadata.json',
    '/.htaccess',
    '/.gitignore',
    '/config.php',
    '/ai-assistant.php',
  ];
  if (blocked.includes(req.path) || req.path.startsWith('/.gmp_cache')) {
    return res.status(404).send('Not Found');
  }
  next();
});

// Expose public Maps configuration (API key restricted to HTTP referrers)
app.get('/api/maps-config', (_req, res) => {
  res.json({
    apiKey: process.env.VITE_GOOGLE_MAPS_API_KEY || '',
    address: 'Office Unit 11, 243 Cross Road, Coventry, CV6 5GP, United Kingdom',
    lat: 52.4276,
    lng: -1.5037,
  });
});

// Interactive Case & Document Readiness Assistant endpoint
app.post('/api/ai-assistant', async (req, res) => {
  const practiceArea = String(req.body?.practiceArea ?? '').trim();
  const situation = String(req.body?.situation ?? '').trim();

  if (!practiceArea || !situation || situation.length < 10) {
    return res.status(400).json({
      error: 'Please select a legal area and provide a brief description of your situation (at least 10 characters).',
    });
  }

  const ai = getGeminiClient();
  if (!ai) {
    return res.status(503).json({
      error: 'Gemini API key is not configured on the server. Please check Settings > Secrets.',
    });
  }

  try {
    const systemInstruction = `You are the Case & Document Readiness Assistant for AS Law Chambers Ltd (Company No. 16984405), located at Office Unit 11, 243 Cross Road, Coventry, CV6 5GP.
Regulatory context: AS Law Chambers currently provides paralegal, legal documentation, case preparation, pre-action correspondence, and cross-border coordination services, and works alongside an external panel of Solicitors Regulation Authority (SRA) authorised solicitors whenever reserved legal activities, court advocacy, or regulated immigration advice are required.
Never claim to provide formal legal advice or guaranteed court/visa outcomes. Provide practical, plain-English UK preparation guidance tailored to the user's selected practice area and scenario. Keep responses concise, structured, and helpful.`;

    const prompt = `Selected Practice Area: ${practiceArea}\nClient Situation: ${situation}\n\nGenerate a structured case readiness assessment, a tailored document checklist to prepare before their appointment, regulatory routing guidance (paralegal documentation preparation vs. SRA-authorised panel solicitor referral), immediate next steps, and a concise callback summary.`;

    const response = await ai.models.generateContent({
      model: 'gemini-4-hydrogen',
      contents: prompt,
      config: {
        systemInstruction,
        responseMimeType: 'application/json',
        responseSchema: {
          type: Type.OBJECT,
          properties: {
            matterSummary: {
              type: Type.STRING,
              description: 'A clear 2-3 sentence summary suitable for pasting into an enquiry callback form.',
            },
            recommendedServiceValue: {
              type: Type.STRING,
              description:
                'Must be exactly one of: "Immigration & Nationality", "UK-Pakistan Legal Desk", "Business Debt Recovery", "Business & Commercial", "Family & Matrimonial", "Taxation & HMRC", "Oil, Gas, Energy & Commodities", "Other Enquiry".',
            },
            routingTrack: {
              type: Type.STRING,
              description:
                'One of: "Paralegal Documentation & Prep", "Paralegal Prep + SRA Panel Solicitor Referral", or "Direct SRA Panel Solicitor Assessment".',
            },
            routingExplanation: {
              type: Type.STRING,
              description: '2 sentences explaining how AS Law Chambers handles this step and whether SRA panel referral applies.',
            },
            documentChecklist: {
              type: Type.ARRAY,
              items: { type: Type.STRING },
              description: '4 to 6 specific documents or records the client should gather before their consultation.',
            },
            nextSteps: {
              type: Type.ARRAY,
              items: { type: Type.STRING },
              description: '2 to 3 immediate practical steps before booking.',
            },
          },
          required: [
            'matterSummary',
            'recommendedServiceValue',
            'routingTrack',
            'routingExplanation',
            'documentChecklist',
            'nextSteps',
          ],
        },
      },
    });

    const raw = (response.text ?? '{}').trim();
    const parsed = JSON.parse(raw);
    return res.json(parsed);
  } catch (err) {
    console.error('[AI Assistant Error]', err);
    const status = err?.status === 429 ? 429 : 502;
    return res.status(status).json({
      error:
        status === 429
          ? 'The AI assistant is temporarily busy due to rate limits. Please try again shortly or call +44 (0) 2476 991250.'
          : 'Unable to generate case readiness guidance right now. Please try again or submit the callback form below.',
    });
  }
});

// AI Receptionist & Legal Guide Chatbot endpoint
app.post('/api/ai-chat', async (req, res) => {
  const messages = Array.isArray(req.body?.messages) ? req.body.messages : [];
  const lastUserMsg = messages.filter((m) => m?.role === 'user' && typeof m?.text === 'string').pop();

  if (!lastUserMsg || !lastUserMsg.text.trim()) {
    return res.status(400).json({ error: 'Please enter a message.' });
  }

  const ai = getGeminiClient();
  if (!ai) {
    return res.status(503).json({
      error: 'Gemini API key is not configured on the server. Please check Settings > Secrets.',
    });
  }

  try {
    const systemInstruction = `You are the virtual receptionist and legal support guide for AS Law Chambers (AS Law Chambers Ltd, Company No. 16984405).
Key facts:
- Office Address: Office Unit 11, 243 Cross Road, Coventry, CV6 5GP, United Kingdom.
- Phone / WhatsApp: +44 (0) 2476 991250
- Email: info@aslawchambers.co.uk
- Online Consultation Calendar: https://calendar.app.google/YmK5gDRqJs54yPmK7
- Leadership: Director Mohammad Saleem Iqbal.
- Practice Areas:
  1. Immigration & Nationality (Spouse/Partner visas, ILR, British Citizenship, Student/Graduate/Skilled Worker, Visa refusal reviews).
  2. UK-Pakistan Legal Desk (Property & land transfer/disputes, inheritance & succession certificates, NADRA documents, FCDO apostille & High Commission attested Powers of Attorney).
  3. Business Debt Recovery (Letters Before Action / LBA, statutory interest under Late Payment of Commercial Debts Act 1998, evidence auditing, solicitor panel escalation).
  4. Business & Commercial (Contracts, NDAs, shareholder agreements, HR/employment docs, commercial leases).
  5. Family & Matrimonial & Private Client (Divorce prep, financial disclosure, child arrangements, wills, probate, LPAs).
  6. Taxation, HMRC & Retainers (HMRC enquiries, appeals prep, monthly SME legal retainers).
  7. Oil, Gas, Energy & Commodities (Brokerage agreements, NCNDAs, IMFPAs, MOUs, SPAs for LPG/diesel/petroleum, vessel docs & KYC/AML due diligence).
- Regulatory Model: AS Law Chambers provides paralegal, legal documentation, and case preparation services, and collaborates with an external panel of SRA-authorised solicitors when reserved legal activities or regulated immigration advice are needed.
- Guidelines: Be warm, concise (2-4 sentences or short bullet list), accurate, and never give binding legal advice or fabricate fees/timelines. Invite visitors to use the Case Readiness Assistant, book an appointment, or submit the callback form.`;

    const contents = messages
      .slice(-10)
      .filter((m) => (m?.role === 'user' || m?.role === 'model') && typeof m?.text === 'string' && m.text.trim())
      .map((m) => ({
        role: m.role,
        parts: [{ text: m.text.trim() }],
      }));

    const response = await ai.models.generateContent({
      model: 'gemini-4-hydrogen',
      contents,
      config: {
        systemInstruction,
      },
    });

    return res.json({ reply: (response.text ?? '').trim() });
  } catch (err) {
    console.error('[AI Chat Error]', err);
    const status = err?.status === 429 ? 429 : 502;
    return res.status(status).json({
      error:
        status === 429
          ? 'The assistant is temporarily busy. Please try again in a moment or call +44 (0) 2476 991250.'
          : 'Unable to reach the assistant right now. Please call +44 (0) 2476 991250 or use our callback form.',
    });
  }
});

// Node.js runtime handler for ai-assistant.php ({ area, details })
app.post('/ai-assistant.php', async (req, res) => {
  const area = String(req.body?.area ?? 'General Legal Support').trim();
  const details = String(req.body?.details ?? '').trim();

  if (!details) {
    return res.status(400).json({ error: 'Please enter a message or query details.' });
  }

  const ai = getGeminiClient();
  if (!ai) {
    return res.status(503).json({
      error: 'Gemini API key is not configured on the server. Please check Settings > Secrets.',
    });
  }

  try {
    const systemInstruction = `You are the virtual receptionist and legal support guide for AS Law Chambers (AS Law Chambers Ltd, Company No. 16984405).
Key facts:
- Office Address: Office Unit 11, 243 Cross Road, Coventry, CV6 5GP, United Kingdom.
- Phone / WhatsApp: +44 (0) 2476 991250
- Email: info@aslawchambers.co.uk
- Online Consultation Calendar: https://calendar.app.google/YmK5gDRqJs54yPmK7
- Leadership: Director Mohammad Saleem Iqbal.
- Practice Areas: Immigration & Nationality; UK-Pakistan Legal Desk (Property, NADRA, Inheritance, Attested Powers of Attorney); Business Debt Recovery (LBA, Late Payment of Commercial Debts Act 1998); Business & Commercial; Family & Matrimonial & Private Client; Taxation, HMRC & Retainers; Oil, Gas, Energy & Commodities.
- Regulatory Model: AS Law Chambers provides paralegal, legal documentation, and case preparation services, and collaborates with an external panel of SRA-authorised solicitors when reserved legal activities or regulated immigration advice are needed.
- Guidelines: Be warm, concise (2-4 sentences or short bullet list), accurate, and never give binding legal advice or fabricate fees/timelines. Invite visitors to use the Case Readiness Assistant, book an appointment, or submit the callback form.`;

    const response = await ai.models.generateContent({
      model: 'gemini-4-hydrogen',
      contents: `Topic / Area: ${area}\n\nClient Enquiry:\n${details}`,
      config: {
        systemInstruction,
      },
    });

    return res.json({ reply: (response.text ?? '').trim() });
  } catch (err) {
    console.error('[AI Assistant PHP Route Error]', err);
    const status = err?.status === 429 ? 429 : 502;
    return res.status(status).json({
      error:
        status === 429
          ? 'The assistant is temporarily busy. Please try again in a moment or call +44 (0) 2476 991250.'
          : 'Unable to reach the assistant right now. Please call +44 (0) 2476 991250 or use our callback form.',
    });
  }
});

// Map plural nav link to existing singular HTML file
app.get(['/disputes-tax', '/disputes-tax.html'], (_req, res) => {
  res.sendFile(path.join(__dirname, 'dispute-tax.html'));
});

// Migrated contact form handler (replaces send-mail.php)
app.post('/send-mail.php', (req, res) => {
  const name = String(req.body?.Name ?? '').trim();
  const email = String(req.body?.Email ?? '').trim();
  const phone = String(req.body?.Telephone ?? '').trim();
  const service = String(req.body?.Service ?? '').trim();
  const message = String(req.body?.Message ?? '').trim();

  const emailRegex = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
  if (!name || !emailRegex.test(email) || !message) {
    return res.redirect('/contact.html?status=error');
  }

  enquiries.push({
    name,
    email,
    phone,
    service,
    message,
    receivedAt: new Date().toISOString(),
  });

  console.log(`[Enquiry] ${service || 'General'} from ${name} <${email}>`);
  return res.redirect('/contact.html?status=sent');
});

app.get('/send-mail.php', (_req, res) => {
  return res.redirect('/contact.html');
});

// Serve static HTML/CSS/assets and support extensionless URLs (from .htaccess)
app.use(express.static(__dirname, { extensions: ['html'] }));

app.listen(PORT, HOST, () => {
  console.log(`AS Law Chambers server running at http://${HOST}:${PORT}`);
});
