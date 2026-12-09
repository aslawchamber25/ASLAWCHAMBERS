document.addEventListener('DOMContentLoaded', () => {
  // 1. Mobile Navigation Toggle
  const menuToggle = document.getElementById('menuToggle');
  const mainNav = document.getElementById('mainNav');
  if (menuToggle && mainNav) {
    menuToggle.addEventListener('click', () => {
      const expanded = menuToggle.getAttribute('aria-expanded') === 'true';
      menuToggle.setAttribute('aria-expanded', String(!expanded));
      mainNav.classList.toggle('open');
    });
  }

  // 2. Scroll-Reveal Observer
  const revealTargets = document.querySelectorAll(
    '.service-groups article, .features > div, .testimonial-card, .pillar-item, .process-card'
  );
  if (revealTargets.length > 0 && 'IntersectionObserver' in window) {
    revealTargets.forEach((el) => el.classList.add('reveal'));
    const observer = new IntersectionObserver(
      (entries) => {
        entries.forEach((entry) => {
          if (entry.isIntersecting) {
            entry.target.classList.add('is-visible');
            observer.unobserve(entry.target);
          }
        });
      },
      { threshold: 0.1 }
    );
    revealTargets.forEach((el) => observer.observe(el));
  }

  // 3. Inline Contact Form Status Banner (replaces window.alert)
  const formBanner = document.getElementById('formStatusBanner');
  if (formBanner) {
    const params = new URLSearchParams(window.location.search);
    const status = params.get('status');
    if (status === 'sent') {
      formBanner.className = 'form-status-banner is-success';
      formBanner.textContent =
        'Enquiry received: Thank you for contacting AS Law Chambers. A member of our Coventry team will respond shortly.';
      formBanner.hidden = false;
    } else if (status === 'error') {
      formBanner.className = 'form-status-banner is-error';
      formBanner.textContent =
        'Submission issue: Please check your name, email address, and message, or call +44 (0) 2476 991250.';
      formBanner.hidden = false;
    }
  }

  // Helper: Pre-fill #contact form on the current page or navigate to contact.html
  function prefillContactForm(serviceValue, messageText) {
    const serviceEl = document.getElementById('service');
    const messageEl = document.getElementById('message');
    const contactSection = document.getElementById('contact') || document.querySelector('.contact');

    if (serviceEl && messageEl) {
      if (serviceValue) {
        const match = Array.from(serviceEl.options).find(
          (opt) => opt.value.toLowerCase() === serviceValue.toLowerCase()
        );
        if (match) serviceEl.value = match.value;
      }
      messageEl.value = messageText;
      if (contactSection) {
        contactSection.scrollIntoView({ behavior: 'smooth', block: 'start' });
      }
      setTimeout(() => {
        messageEl.focus();
      }, 450);
    } else {
      const url = new URL('/contact.html', window.location.origin);
      if (serviceValue) url.searchParams.set('prefillService', serviceValue);
      if (messageText) url.searchParams.set('prefillMsg', messageText);
      window.location.href = url.toString();
    }
  }

  // Handle query-string prefill when arriving on contact.html
  const pageParams = new URLSearchParams(window.location.search);
  if (pageParams.has('prefillMsg')) {
    const serviceEl = document.getElementById('service');
    const messageEl = document.getElementById('message');
    if (serviceEl && pageParams.get('prefillService')) {
      const targetVal = pageParams.get('prefillService');
      const match = Array.from(serviceEl.options).find(
        (opt) => opt.value.toLowerCase() === targetVal.toLowerCase()
      );
      if (match) serviceEl.value = match.value;
    }
    if (messageEl) {
      messageEl.value = pageParams.get('prefillMsg') || '';
    }
  }

  // Helper: Map Readiness Checklist practice area selection to #service option value
  function mapPracticeAreaToService(practiceArea) {
    const val = (practiceArea || '').toLowerCase();
    if (val.includes('immigration') || val.includes('visa') || val.includes('citizenship')) {
      return 'Immigration & Nationality';
    }
    if (val.includes('pakistan')) return 'UK-Pakistan Legal Desk';
    if (val.includes('debt')) return 'Business Debt Recovery';
    if (val.includes('commercial') || val.includes('contract')) return 'Business & Commercial';
    if (val.includes('family') || val.includes('wills') || val.includes('lpa')) {
      return 'Family & Matrimonial';
    }
    if (val.includes('tax') || val.includes('hmrc')) return 'Taxation & HMRC';
    if (val.includes('oil') || val.includes('gas') || val.includes('energy')) {
      return 'Oil, Gas, Energy & Commodities';
    }
    return 'Other Enquiry';
  }

  // 4. Interactive Case & Document Readiness Assistant (Gemini AI)
  const aiForm = document.getElementById('aiAssistantForm');
  const aiOutput = document.getElementById('aiAssistantResult');
  const aiError = document.getElementById('aiAssistantError');
  const aiSubmitBtn = document.getElementById('aiAssistantSubmit');
  let latestAiPayload = null;
  let latestPracticeArea = '';

  if (aiForm && aiOutput) {
    aiForm.addEventListener('submit', async (e) => {
      e.preventDefault();
      const practiceArea = document.getElementById('aiPracticeArea')?.value || '';
      const situation = document.getElementById('aiSituation')?.value.trim() || '';

      if (aiError) {
        aiError.hidden = true;
        aiError.textContent = '';
      }

      if (situation.length < 10) {
        if (aiError) {
          aiError.textContent = 'Please enter at least 10 characters describing your situation.';
          aiError.hidden = false;
        }
        return;
      }

      if (aiSubmitBtn) {
        aiSubmitBtn.disabled = true;
        aiSubmitBtn.textContent = 'Preparing Case Checklist...';
      }
      aiOutput.classList.add('is-loading');

      try {
        const res = await fetch('ai-assistant.php', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ practiceArea, situation }),
        });
        const data = await res.json();

        if (!res.ok) {
          throw new Error(data.error || 'Unable to process your request.');
        }

        latestAiPayload = data;
        latestPracticeArea = practiceArea;
        renderAiReadinessResult(data, practiceArea);
      } catch (err) {
        if (aiError) {
          aiError.textContent =
            err instanceof Error
              ? err.message
              : 'Unable to reach the AI assistant right now. Please use the callback form below.';
          aiError.hidden = false;
        }
      } finally {
        aiOutput.classList.remove('is-loading');
        if (aiSubmitBtn) {
          aiSubmitBtn.disabled = false;
          aiSubmitBtn.textContent = 'Generate Readiness Checklist';
        }
      }
    });
  }

  function renderAiReadinessResult(data, selectedPracticeArea) {
    if (!aiOutput) return;
    aiOutput.innerHTML = '';

    const checklistItems = Array.isArray(data.checklist) ? data.checklist : [];
    const routingNote = String(data.routingNote || '');
    const formSummary = String(data.formSummary || '');

    const header = document.createElement('div');
    header.className = 'ai-result-header';

    const routeLabel = document.createElement('span');
    routeLabel.className = 'ai-routing-label';
    routeLabel.textContent = `Routing Guidance · ${selectedPracticeArea || 'Initial Case Assessment'}`;

    const summaryTitle = document.createElement('h3');
    summaryTitle.textContent = 'Prepared Case & Document Brief';

    const summaryP = document.createElement('p');
    summaryP.className = 'ai-summary-text';
    summaryP.textContent = formSummary;

    const routeP = document.createElement('p');
    routeP.className = 'ai-routing-note';
    routeP.textContent = routingNote;

    header.appendChild(routeLabel);
    header.appendChild(summaryTitle);
    header.appendChild(summaryP);
    header.appendChild(routeP);
    aiOutput.appendChild(header);

    const docBox = document.createElement('div');
    docBox.className = 'ai-sub-panel';
    const docHeading = document.createElement('h4');
    docHeading.textContent = 'Document Checklist to Prepare';
    const docList = document.createElement('ul');
    docList.className = 'ai-checklist';
    checklistItems.forEach((item) => {
      const li = document.createElement('li');
      li.textContent = item;
      docList.appendChild(li);
    });
    docBox.appendChild(docHeading);
    docBox.appendChild(docList);
    aiOutput.appendChild(docBox);

    const actionRow = document.createElement('div');
    actionRow.className = 'ai-result-actions';

    const prefillBtn = document.createElement('button');
    prefillBtn.type = 'button';
    prefillBtn.className = 'button';
    prefillBtn.textContent = 'Pre-Fill Callback Form';
    prefillBtn.addEventListener('click', () => {
      if (!latestAiPayload) return;
      const docsText = checklistItems.map((d) => `- ${d}`).join('\n');
      const composed = `${formSummary}\n\nRouting Note: ${routingNote}\n\nPrepared Document Checklist:\n${docsText}`;
      prefillContactForm(mapPracticeAreaToService(latestPracticeArea), composed);
    });

    const bookLink = document.createElement('a');
    bookLink.href = 'https://calendar.app.google/YmK5gDRqJs54yPmK7';
    bookLink.target = '_blank';
    bookLink.rel = 'noopener noreferrer';
    bookLink.className = 'text-link';
    bookLink.textContent = 'Book Consultation Slot →';

    actionRow.appendChild(prefillBtn);
    actionRow.appendChild(bookLink);
    aiOutput.appendChild(actionRow);

    const disclaimer = document.createElement('p');
    disclaimer.className = 'ai-disclaimer';
    disclaimer.textContent =
      'Informational preparation guide only — not formal legal advice. Regulated matters are reviewed via our external SRA-authorised solicitor panel.';
    aiOutput.appendChild(disclaimer);

    aiOutput.hidden = false;
  }

  // 5. Interactive UK–Pakistan Document & Attestation Guide
  const ukpkData = {
    property: {
      title: 'Property Transfer, Mutation & Land Disputes',
      ukSteps: [
        'Gather UK photo ID (British/Pakistani passport & NICOP/POC) and proof of current UK address.',
        'Prepare property particulars (Mauza, Tehsil, District, Khewat/Khasra or Society plot details).',
        'Draft Special or General Power of Attorney in Coventry if appointing a trusted representative in Pakistan.',
      ],
      pkSteps: [
        'Coordinate Fard / Registry title verification with Tehsil Land Revenue office or housing society.',
        'Submit attested Power of Attorney to the relevant Sub-Registrar / Arazi Record Centre.',
        'Liaise with licensed Pakistani property advocates for mutation (Intiqal) or boundary dispute filings.',
      ],
      attestation:
        'UK Notary Public / Solicitor certification → FCDO Apostille (where applicable) → Pakistan High Commission (London / Birmingham / Bradford / Manchester) attestation.',
      docs: 'Passport, NICOP/CNIC, Previous Sale Deed (Registry) or Allotment Letter, Fard Malkiyat, 2 passport photos.',
    },
    nadra: {
      title: 'NADRA Identity, NICOP, POC & Civil Records',
      ukSteps: [
        'Confirm exact spelling alignment across UK passport, British naturalisation certificate, and Pakistani records.',
        'Prepare supporting birth, marriage (Nikah Nama), or FRC (Family Registration Certificate) documentation.',
        'Arrange certified affidavits or statutory declarations if rectifying date-of-birth or name discrepancies.',
      ],
      pkSteps: [
        'Verify Union Council computerized birth/marriage/death registration records in Pakistan.',
        'Obtain Ministry of Foreign Affairs (MOFA) Pakistan attestation where documents originate in Pakistan.',
        'Cross-verify biometrics and family tree linkage for FRC, NICOP, or Pakistan Origin Card (POC).',
      ],
      attestation:
        'Union Council registration → District Administration / MOFA Islamabad attestation (for Pakistan-issued docs) → Certified English translation for UK Home Office use.',
      docs: 'Existing CNIC/NICOP/POC, UK Passport/BRP or eVisa share code, Nikah Nama, Birth Certificates, Parents’ CNIC copies.',
    },
    inheritance: {
      title: 'Inheritance, Succession Certificates & Family Assets',
      ukSteps: [
        'Compile full schedule of deceased’s UK and Pakistani assets (bank accounts, shares, immovable property).',
        'Verify UK Probate Grant (if UK-domiciled assets exist) and prepare UK legalised affidavits for all legal heirs.',
        'Obtain certified death certificate and family relationship documentation for UK-resident heirs.',
      ],
      pkSteps: [
        'File Succession Certificate petition under NADRA Succession Facilitation Unit or Civil Court (for contested/property shares).',
        'Publish mandatory legal notices and complete biometric verification of legal heirs (or via UK High Commission / Embassy).',
        'Execute lawful distribution and mutation of inherited property titles among heirs.',
      ],
      attestation:
        'UK Death Certificate + FCDO Apostille → Pakistan High Commission attestation → NADRA Succession Facilitation Unit / Pakistani Civil Court filing.',
      docs: 'Death Certificate, Family Registration Certificate (FRC), Heirs’ Passports & NICOPs, Bank Statements, Property Deeds.',
    },
    poa: {
      title: 'Attested Powers of Attorney (Special & General)',
      ukSteps: [
        'Clearly define scope: Special POA (single property/court case) vs. General POA (broad management).',
        'Draft legally compliant English/Urdu clauses naming the Executant (Principal) and Attorney in Pakistan.',
        'Sign before a UK Notary Public/Solicitor and prepare witness CNIC/passport copies.',
      ],
      pkSteps: [
        'Receive attested original POA in Pakistan and verify stamp/seal at Ministry of Foreign Affairs (MOFA) Pakistan.',
        'Present to the local Sub-Registrar, Bank, CDA/LDA/DHA, or Court within validity window.',
        'Maintain revocation safeguards or time-bound clauses to protect UK-based owners.',
      ],
      attestation:
        'Coventry drafting & review → UK Solicitor / Notary certification → Pakistan High Commission attestation (in-person or postal appointment) → MOFA Pakistan counter-verification.',
      docs: 'Executant Passport & NICOP, Attorney CNIC copy, 2 witnesses’ IDs, Property/Case reference details, 2 passport photographs.',
    },
  };

  const ukpkTabs = document.querySelectorAll('[data-ukpk-tab]');
  const ukpkPanel = document.getElementById('ukpkGuidePanel');

  function renderUkPkGuide(key) {
    const entry = ukpkData[key];
    if (!entry || !ukpkPanel) return;

    ukpkTabs.forEach((btn) => {
      const active = btn.getAttribute('data-ukpk-tab') === key;
      btn.classList.toggle('is-active', active);
      btn.setAttribute('aria-selected', String(active));
    });

    ukpkPanel.innerHTML = '';

    const heading = document.createElement('h3');
    heading.textContent = entry.title;
    ukpkPanel.appendChild(heading);

    const grid = document.createElement('div');
    grid.className = 'ukpk-steps-grid';

    const ukCol = document.createElement('div');
    ukCol.className = 'ukpk-col';
    const ukH4 = document.createElement('h4');
    ukH4.textContent = '1. United Kingdom Steps';
    const ukUl = document.createElement('ul');
    entry.ukSteps.forEach((s) => {
      const li = document.createElement('li');
      li.textContent = s;
      ukUl.appendChild(li);
    });
    ukCol.appendChild(ukH4);
    ukCol.appendChild(ukUl);

    const pkCol = document.createElement('div');
    pkCol.className = 'ukpk-col';
    const pkH4 = document.createElement('h4');
    pkH4.textContent = '2. Pakistan Steps';
    const pkUl = document.createElement('ul');
    entry.pkSteps.forEach((s) => {
      const li = document.createElement('li');
      li.textContent = s;
      pkUl.appendChild(li);
    });
    pkCol.appendChild(pkH4);
    pkCol.appendChild(pkUl);

    grid.appendChild(ukCol);
    grid.appendChild(pkCol);
    ukpkPanel.appendChild(grid);

    const metaGrid = document.createElement('div');
    metaGrid.className = 'ukpk-meta-grid';

    const attBox = document.createElement('div');
    attBox.className = 'ukpk-meta-item';
    const attStrong = document.createElement('strong');
    attStrong.textContent = 'Attestation & Legalisation Chain';
    const attP = document.createElement('p');
    attP.textContent = entry.attestation;
    attBox.appendChild(attStrong);
    attBox.appendChild(attP);

    const docBox = document.createElement('div');
    docBox.className = 'ukpk-meta-item';
    const docStrong = document.createElement('strong');
    docStrong.textContent = 'Core Identification & Records Required';
    const docP = document.createElement('p');
    docP.textContent = entry.docs;
    docBox.appendChild(docStrong);
    docBox.appendChild(docP);

    metaGrid.appendChild(attBox);
    metaGrid.appendChild(docBox);
    ukpkPanel.appendChild(metaGrid);

    const btnRow = document.createElement('div');
    btnRow.className = 'tool-actions-row';
    const prefillBtn = document.createElement('button');
    prefillBtn.type = 'button';
    prefillBtn.className = 'button';
    prefillBtn.textContent = 'Enquire About This Cross-Border Matter';
    prefillBtn.addEventListener('click', () => {
      prefillContactForm(
        'UK-Pakistan Legal Desk',
        `UK–Pakistan Legal Desk Enquiry: ${entry.title}\n\nDocuments I currently have available:\n- `
      );
    });
    btnRow.appendChild(prefillBtn);
    ukpkPanel.appendChild(btnRow);
  }

  if (ukpkTabs.length > 0 && ukpkPanel) {
    ukpkTabs.forEach((btn) => {
      btn.addEventListener('click', () => {
        const key = btn.getAttribute('data-ukpk-tab');
        if (key) renderUkPkGuide(key);
      });
    });
    renderUkPkGuide('property');
  }

  // 6. Commercial Debt Recovery / LBA Timeline & Statutory Interest Estimator
  const debtForm = document.getElementById('debtEstimatorForm');
  const debtPrincipalEl = document.getElementById('debtPrincipal');
  const debtDaysEl = document.getElementById('debtDays');
  const debtTypeEl = document.getElementById('debtType');

  const resInterestEl = document.getElementById('estInterest');
  const resCompEl = document.getElementById('estCompensation');
  const resTotalEl = document.getElementById('estTotal');
  const resWindowEl = document.getElementById('estProtocolWindow');
  const resRateNoteEl = document.getElementById('estRateNote');
  const debtDraftBtn = document.getElementById('debtDraftBtn');

  function formatGBP(val) {
    return new Intl.NumberFormat('en-GB', {
      style: 'currency',
      currency: 'GBP',
      minimumFractionDigits: 2,
      maximumFractionDigits: 2,
    }).format(val);
  }

  function updateDebtEstimator() {
    if (!debtPrincipalEl || !debtDaysEl || !debtTypeEl) return;
    const principal = Math.max(0, Number(debtPrincipalEl.value) || 0);
    const days = Math.max(0, Math.round(Number(debtDaysEl.value) || 0));
    const debtorType = debtTypeEl.value;

    // Late Payment of Commercial Debts (Interest) Act 1998: 8% + BoE base rate (illustrative 4.50% = 12.50% p.a.)
    // Non-B2B / Sole trader PAP Debt: standard 8% statutory claim interest (County Courts Act s.69 illustrative)
    const isB2B = debtorType === 'b2b';
    const annualRate = isB2B ? 0.125 : 0.08;
    const interest = principal * annualRate * (days / 365);

    let compensation = 0;
    if (isB2B && principal > 0 && days > 0) {
      if (principal < 1000) compensation = 40;
      else if (principal < 10000) compensation = 70;
      else compensation = 100;
    }

    const total = principal + interest + compensation;

    if (resInterestEl) resInterestEl.textContent = formatGBP(interest);
    if (resCompEl) resCompEl.textContent = formatGBP(compensation);
    if (resTotalEl) resTotalEl.textContent = formatGBP(total);
    if (resWindowEl) {
      resWindowEl.textContent = isB2B ? '14 Days (Commercial LBA)' : '30 Days (Pre-Action Protocol)';
    }
    if (resRateNoteEl) {
      resRateNoteEl.textContent = isB2B
        ? 'Illustrative 12.50% p.a. (8% statutory + 4.50% BoE reference rate) plus fixed late-payment compensation under the 1998 Act.'
        : 'Illustrative 8.00% p.a. claim interest; Pre-Action Protocol for Debt Claims grants individual/sole trader debtors a mandatory 30-day response period.';
    }

    return { principal, days, debtorType, interest, compensation, total, isB2B };
  }

  if (debtForm) {
    [debtPrincipalEl, debtDaysEl, debtTypeEl].forEach((input) => {
      if (input) input.addEventListener('input', updateDebtEstimator);
      if (input) input.addEventListener('change', updateDebtEstimator);
    });
    updateDebtEstimator();

    if (debtDraftBtn) {
      debtDraftBtn.addEventListener('click', () => {
        const calc = updateDebtEstimator();
        if (!calc) return;
        const msg = `Commercial Debt Recovery / LBA Enquiry:\n- Principal Invoice Amount: ${formatGBP(calc.principal)}\n- Days Overdue: ${calc.days} days\n- Debtor Category: ${calc.isB2B ? 'Limited Company / B2B' : 'Sole Trader / Individual'}\n- Estimated Statutory Interest & Compensation: ${formatGBP(calc.interest + calc.compensation)}\n- Total Indicative Claim: ${formatGBP(calc.total)}\n\nPlease advise on issuing a formal Letter Before Action (LBA).`;
        prefillContactForm('Business Debt Recovery', msg);
      });
    }
  }

  // 7. Embedded Google Map (Coventry Office)
  const mapContainer = document.getElementById('coventryMapContainer');
  const mapModeBtns = document.querySelectorAll('[data-maptype]');
  let activeMapType = 'roadmap';
  let cachedMapsConfig = null;

  function renderGoogleMapIframe(config, mapType) {
    if (!mapContainer) return;
    if (!config || !config.apiKey) {
      mapContainer.innerHTML = '';
      const fallback = document.createElement('div');
      fallback.className = 'map-fallback-box';
      const title = document.createElement('strong');
      title.textContent = 'AS Law Chambers — Coventry Office';
      const addr = document.createElement('p');
      addr.textContent = 'Office Unit 11, 243 Cross Road, Coventry, CV6 5GP, United Kingdom';
      const link = document.createElement('a');
      link.href = 'https://maps.google.com/?q=Office+Unit+11,+243+Cross+Road,+Coventry,+CV6+5GP';
      link.target = '_blank';
      link.rel = 'noopener noreferrer';
      link.className = 'button';
      link.textContent = 'Open in Google Maps →';
      fallback.appendChild(title);
      fallback.appendChild(addr);
      fallback.appendChild(link);
      mapContainer.appendChild(fallback);
      return;
    }

    const baseUrl = 'https://www.google.com/maps/embed/v1/place';
    const params = new URLSearchParams({
      key: config.apiKey,
      q: config.address || 'Office Unit 11, 243 Cross Road, Coventry, CV6 5GP, United Kingdom',
      zoom: '16',
      maptype: mapType || 'roadmap',
      language: 'en',
      region: 'GB',
      solution_id: 'gmp_mcp_codeassist_v1_aistudio',
    });

    const iframe = document.createElement('iframe');
    iframe.className = 'map-iframe';
    iframe.title = 'AS Law Chambers Coventry Office Location Map';
    iframe.width = '600';
    iframe.height = '300';
    iframe.style.border = '0';
    iframe.setAttribute('frameborder', '0');
    iframe.setAttribute('referrerpolicy', 'strict-origin-when-cross-origin');
    iframe.setAttribute('allowfullscreen', '');
    iframe.setAttribute('loading', 'lazy');
    iframe.src = `${baseUrl}?${params.toString()}`;

    mapContainer.innerHTML = '';
    mapContainer.appendChild(iframe);
  }

  if (mapContainer) {
    fetch('/api/maps-config')
      .then((r) => r.json())
      .then((cfg) => {
        cachedMapsConfig = cfg;
        renderGoogleMapIframe(cfg, activeMapType);
      })
      .catch(() => {
        renderGoogleMapIframe(null, activeMapType);
      });

    mapModeBtns.forEach((btn) => {
      btn.addEventListener('click', () => {
        const nextType = btn.getAttribute('data-maptype') || 'roadmap';
        activeMapType = nextType;
        mapModeBtns.forEach((b) => b.classList.toggle('is-active', b === btn));
        if (cachedMapsConfig) renderGoogleMapIframe(cachedMapsConfig, activeMapType);
      });
    });
  }

  // 8. Built-in AI Legal Support Chatbot Widget (Available on all pages)
  initAiChatbot(prefillContactForm);
});

function initAiChatbot(prefillContactForm) {
  // Inject launcher & drawer so every page gets the AI Receptionist without duplicating HTML
  const floatingRoot = document.querySelector('.floating-actions');
  const launcher = document.createElement('button');
  launcher.type = 'button';
  launcher.id = 'aiChatLauncher';
  launcher.className = 'float-btn float-ai';
  launcher.setAttribute('aria-label', 'Open AS Law Chambers AI Assistant');
  launcher.setAttribute('aria-expanded', 'false');
  launcher.innerHTML =
    '<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" aria-hidden="true"><path d="M21 15a2 2 0 0 1-2 2H7l-4 4V5a2 2 0 0 1 2-2h14a2 2 0 0 1 2 2z"/></svg><span>Ask Chambers AI</span>';

  if (floatingRoot) {
    floatingRoot.prepend(launcher);
  } else {
    const wrap = document.createElement('div');
    wrap.className = 'floating-actions';
    wrap.appendChild(launcher);
    document.body.appendChild(wrap);
  }

  const drawer = document.createElement('aside');
  drawer.id = 'aiChatDrawer';
  drawer.className = 'chat-drawer';
  drawer.setAttribute('aria-label', 'AS Law Chambers AI Legal Support Assistant');
  drawer.hidden = true;

  drawer.innerHTML = `
    <div class="chat-header">
      <div>
        <strong>AS Law Chambers Assistant</strong>
        <small>Coventry Legal Support Desk · General Guidance</small>
      </div>
      <button type="button" class="chat-close" id="aiChatClose" aria-label="Close Assistant">&times;</button>
    </div>
    <div class="chat-messages" id="aiChatMessages" aria-live="polite">
      <div class="chat-msg chat-msg-model">
        Welcome to AS Law Chambers. Ask about our UK immigration preparation, UK–Pakistan Legal Desk, business debt recovery, or how to book a Coventry or online appointment.
      </div>
    </div>
    <div class="chat-quick-prompts" id="aiChatPrompts">
      <button type="button" data-prompt="How do UK–Pakistan Powers of Attorney work?">UK–Pakistan POA</button>
      <button type="button" data-prompt="What do I need for a Spouse Visa document review?">Spouse Visa Prep</button>
      <button type="button" data-prompt="How can you help recover an overdue business invoice?">Debt Recovery / LBA</button>
    </div>
    <form class="chat-input-row" id="aiChatForm">
      <input type="text" id="aiChatInput" placeholder="Ask a question..." autocomplete="off" required />
      <button type="submit" class="chat-send-btn" id="aiChatSend">Send</button>
    </form>
    <div class="chat-footer-bar">
      <a href="https://calendar.app.google/YmK5gDRqJs54yPmK7" target="_blank" rel="noopener noreferrer">Book Calendar</a>
      <button type="button" id="aiChatToForm">Pre-Fill Callback Form</button>
    </div>
  `;

  document.body.appendChild(drawer);

  const closeBtn = document.getElementById('aiChatClose');
  const chatForm = document.getElementById('aiChatForm');
  const chatInput = document.getElementById('aiChatInput');
  const chatSend = document.getElementById('aiChatSend');
  const chatMessages = document.getElementById('aiChatMessages');
  const promptBtns = drawer.querySelectorAll('#aiChatPrompts button');
  const toFormBtn = document.getElementById('aiChatToForm');

  const history = [];

  function toggleDrawer(forceState) {
    const nextOpen = typeof forceState === 'boolean' ? forceState : drawer.hidden;
    drawer.hidden = !nextOpen;
    launcher.setAttribute('aria-expanded', String(nextOpen));
    if (nextOpen && chatInput) {
      setTimeout(() => chatInput.focus(), 50);
    }
  }

  launcher.addEventListener('click', () => toggleDrawer());
  if (closeBtn) closeBtn.addEventListener('click', () => toggleDrawer(false));

  if (toFormBtn) {
    toFormBtn.addEventListener('click', () => {
      const userTranscript = history
        .filter((m) => m.role === 'user')
        .map((m) => m.text)
        .join('\n- ');
      toggleDrawer(false);
      prefillContactForm(
        'Other Enquiry',
        userTranscript
          ? `Questions discussed with website assistant:\n- ${userTranscript}`
          : 'I would like to arrange a consultation regarding my matter.'
      );
    });
  }

  function appendChatBubble(role, text, isError = false) {
    if (!chatMessages) return null;
    const bubble = document.createElement('div');
    bubble.className = `chat-msg ${role === 'user' ? 'chat-msg-user' : 'chat-msg-model'}${isError ? ' is-error' : ''}`;
    bubble.textContent = text;
    chatMessages.appendChild(bubble);
    chatMessages.scrollTop = chatMessages.scrollHeight;
    return bubble;
  }

  async function sendChatMessage(text) {
    const trimmed = text.trim();
    if (!trimmed) return;

    appendChatBubble('user', trimmed);
    history.push({ role: 'user', text: trimmed });

    if (chatInput) chatInput.value = '';
    if (chatSend) chatSend.disabled = true;

    const loadingBubble = appendChatBubble('model', 'Reviewing your query...');

    const conversationDetails =
      history.length > 1
        ? history
            .slice(-6)
            .map((m) => `${m.role === 'user' ? 'Client' : 'Assistant'}: ${m.text}`)
            .join('\n')
        : trimmed;

    try {
      const res = await fetch('ai-assistant.php', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          area: 'Ask Chambers AI',
          details: conversationDetails,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        throw new Error(data.error || 'Unable to respond right now.');
      }
      if (loadingBubble) loadingBubble.remove();
      const reply = data.reply || 'Please contact our Coventry office on +44 (0) 2476 991250.';
      appendChatBubble('model', reply);
      history.push({ role: 'model', text: reply });
    } catch (err) {
      if (loadingBubble) loadingBubble.remove();
      appendChatBubble(
        'model',
        err instanceof Error ? err.message : 'Unable to reach assistant. Please call +44 (0) 2476 991250.',
        true
      );
    } finally {
      if (chatSend) chatSend.disabled = false;
    }
  }

  if (chatForm) {
    chatForm.addEventListener('submit', (e) => {
      e.preventDefault();
      if (chatInput) sendChatMessage(chatInput.value);
    });
  }

  promptBtns.forEach((btn) => {
    btn.addEventListener('click', () => {
      const q = btn.getAttribute('data-prompt');
      if (q) sendChatMessage(q);
    });
  });
}
