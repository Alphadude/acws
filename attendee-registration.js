/**
 * ACWS — Attendee & Couple Registration Logic
 * Handles interactive ticket selection, conditional validation for intending couples,
 * multi-select pills, UK GDPR consent compliance, dynamic attendee pass badge generation,
 * QR code embedding, and one-click pass receipt image download.
 */

document.addEventListener('DOMContentLoaded', () => {
  const form = document.getElementById('attendee-registration-form');
  if (!form) return;

  const nameInput = document.getElementById('att-full-name');
  const emailInput = document.getElementById('att-email');
  const phoneInput = document.getElementById('att-phone');
  const instagramInput = document.getElementById('att-instagram');
  const attendeeTypeSelect = document.getElementById('att-type');
  const timeframeSelect = document.getElementById('att-timeframe');
  const locationSelect = document.getElementById('att-location');
  const discoverySelect = document.getElementById('att-discovery');
  const consentPrivacy = document.getElementById('reg-consent-privacy');
  const consentFaqTerms = document.getElementById('reg-consent-faq-terms');

  // Preload clean pass badge background template
  const passTemplateImg = new Image();
  passTemplateImg.crossOrigin = 'anonymous';
  passTemplateImg.src = 'assets/img/attendee-pass-clean.png';

  let currentAttendeePassData = null;

  // Authoritative API base
  const API_BASE = window.ACWS_API_BASE || 'https://acwsbackend.onrender.com/api/v1';

  // --- Payment Option State (70% Deposit / 100% Full / 30% Balance) ---
  let selectedPaymentPlan = {
    confirmed: false,
    option: 'full_100',
    bookingRefCode: ''
  };

  function getTicketRadioFullPence(radio) {
    if (!radio) return 2000;
    return Number(radio.dataset.amountPence || radio.getAttribute('data-amount-pence')) || 2000;
  }

  function getTicketRadioTitle(radio) {
    if (!radio) return 'Attendee Ticket';
    const titleEl = radio.closest('.pkg-card')?.querySelector('.pkg-card__title');
    return (titleEl && titleEl.textContent.trim()) || radio.value || 'Attendee Ticket';
  }

  function updateAttendeePlanUI() {
    const checkedRadio = document.querySelector('input[name="ticketType"]:checked');
    const allRadios = document.querySelectorAll('input[name="ticketType"]');

    allRadios.forEach(radio => {
      const key = radio.dataset.ticketKey;
      const pill = key ? document.querySelector(`[data-plan-pill="${key}"]`) : null;
      if (!pill) return;
      const labelSpan = pill.querySelector('.pkg-plan-pill__label');
      const actionSpan = pill.querySelector('.pkg-plan-pill__action');

      if (radio.checked && selectedPaymentPlan.confirmed && window.ACWSPaymentModal) {
        const details = window.ACWSPaymentModal.describeSelection(
          selectedPaymentPlan.option,
          getTicketRadioFullPence(radio)
        );
        pill.classList.add('is-confirmed');
        if (labelSpan) labelSpan.textContent = `✓ ${details.badgeText}`;
        if (actionSpan) actionSpan.textContent = 'Change';
      } else {
        pill.classList.remove('is-confirmed');
        if (labelSpan) labelSpan.textContent = 'Click amount: 70% · Full · 30%';
        if (actionSpan) actionSpan.textContent = 'Choose';
      }
    });

    const summaryBox = document.getElementById('active-attendee-pay-summary');
    const summaryText = document.getElementById('attendee-pay-summary-text');
    const submitBtn = document.getElementById('btn-submit-attendee');

    if (checkedRadio && selectedPaymentPlan.confirmed && window.ACWSPaymentModal) {
      const details = window.ACWSPaymentModal.describeSelection(
        selectedPaymentPlan.option,
        getTicketRadioFullPence(checkedRadio)
      );
      const tTitle = getTicketRadioTitle(checkedRadio);
      if (summaryBox && summaryText) {
        const refNote = selectedPaymentPlan.bookingRefCode ? ` · Ref: ${selectedPaymentPlan.bookingRefCode}` : '';
        summaryText.textContent = `${tTitle} — ${details.shortLabel}: ${details.payableFormatted} (Total ${details.fullFormatted})${refNote}`;
        summaryBox.hidden = false;
      }
      if (submitBtn && !submitBtn.disabled) {
        submitBtn.textContent = `Complete & Pay ${details.shortLabel} (${details.payableFormatted})`;
      }
    } else {
      if (summaryBox) summaryBox.hidden = true;
      if (submitBtn && !submitBtn.disabled) {
        submitBtn.textContent = 'Complete Registration & Confirm Passes';
      }
    }
  }

  function openAttendeePaymentModal(radio, onAfterConfirm) {
    if (!radio || !window.ACWSPaymentModal) return;
    const currentEmail = emailInput ? emailInput.value.trim() : '';
    window.ACWSPaymentModal.open({
      context: 'attendee',
      tierKey: radio.dataset.ticketKey || '',
      title: getTicketRadioTitle(radio),
      fullAmountPence: getTicketRadioFullPence(radio),
      currentOption: selectedPaymentPlan.confirmed ? selectedPaymentPlan.option : 'deposit_70',
      bookingRefCode: selectedPaymentPlan.bookingRefCode,
      initialEmail: currentEmail,
      confirmVerb: 'Confirm',
      onConfirm: (details) => {
        selectedPaymentPlan = {
          confirmed: true,
          option: details.option,
          bookingRefCode: details.bookingRefCode || ''
        };
        updateAttendeePlanUI();
        if (typeof onAfterConfirm === 'function') {
          onAfterConfirm(details);
        }
      }
    });
  }

  // --- Dynamic Ticket Pricing Sync ---
  async function loadTicketPrices() {
    try {
      const res = await fetch(`${API_BASE}/tickets/prices`);
      if (!res.ok) return;
      const json = await res.json();
      const attendeePrices = json?.data?.attendee;
      if (!attendeePrices) return;

      Object.keys(attendeePrices).forEach(key => {
        const item = attendeePrices[key];
        const priceSpan = document.getElementById(`price-val-${key}`);
        if (priceSpan) {
          priceSpan.textContent = `£${item.priceInPounds}`;
        }
        const radio = document.querySelector(`input[name="ticketType"][data-ticket-key="${key}"]`);
        if (radio) {
          radio.dataset.amountPence = item.amountInPence;
          radio.dataset.price = `£${item.priceInPounds}`;
          radio.setAttribute('data-amount-pence', item.amountInPence);
          radio.setAttribute('data-price', `£${item.priceInPounds}`);
        }
      });
      updateAttendeePlanUI();
    } catch (err) {
      console.warn('Could not load dynamic ticket prices, using cached defaults:', err);
    }
  }

  loadTicketPrices();

  // --- Return from Stripe Checkout Handler ---
  const urlParams = new URLSearchParams(window.location.search);
  const returnSessionId = urlParams.get('session_id') || urlParams.get('sessionId');
  const returnRefCode = urlParams.get('refCode');

  if (returnSessionId) {
    handleReturningPayment(returnSessionId, returnRefCode);
  }

  // --- 1. Helper: Determine if selected attendee is an intending couple ---
  function isIntendingCouple(type) {
    if (!type) return false;
    const coupleRoles = ['Bride', 'Groom', 'Engaged Couple', 'Partner/Fiancé(e)'];
    return coupleRoles.includes(type);
  }

  function updateCoupleConditionalState() {
    const isCouple = isIntendingCouple(attendeeTypeSelect.value);
    const timeframeTag = document.getElementById('req-timeframe-tag');
    const locationTag = document.getElementById('req-location-tag');
    const servicesTag = document.getElementById('req-services-tag');
    const timeframeStar = document.getElementById('req-timeframe-star');
    const locationStar = document.getElementById('req-location-star');
    const servicesStar = document.getElementById('req-services-star');

    if (isCouple) {
      if (timeframeTag) timeframeTag.style.display = 'inline';
      if (locationTag) locationTag.style.display = 'inline';
      if (servicesTag) servicesTag.style.display = 'inline';
      if (timeframeStar) timeframeStar.style.display = 'inline';
      if (locationStar) locationStar.style.display = 'inline';
      if (servicesStar) servicesStar.style.display = 'inline';
    } else {
      if (timeframeTag) timeframeTag.style.display = 'none';
      if (locationTag) locationTag.style.display = 'none';
      if (servicesTag) servicesTag.style.display = 'none';
      if (timeframeStar) timeframeStar.style.display = 'none';
      if (locationStar) locationStar.style.display = 'none';
      if (servicesStar) servicesStar.style.display = 'none';
      clearError('err-timeframe');
      clearError('err-location');
      clearError('err-services');
    }
  }

  if (attendeeTypeSelect) {
    attendeeTypeSelect.addEventListener('change', () => {
      clearError('err-attendee-type');
      updateCoupleConditionalState();
    });
    updateCoupleConditionalState();
  }

  // --- Location Service Integration ---
  const locStatusEl = document.getElementById('att-location-status');
  const locDetectBtn = document.getElementById('btn-detect-att-location');

  if (window.ACWSLocationService) {
    window.ACWSLocationService.init();

    window.ACWSLocationService.getLocation(3000).then(loc => {
      if (loc && loc.latitude != null && locStatusEl) {
        const place = loc.city ? `${loc.city}, ${loc.country || ''}` : `${loc.latitude.toFixed(4)}, ${loc.longitude.toFixed(4)}`;
        locStatusEl.textContent = `✓ ${place} (approx. IP)`;
        locStatusEl.style.color = '#0E6251';
      } else if (locStatusEl) {
        locStatusEl.textContent = 'Approximate region will be recorded on submission';
      }
    });

    if (locDetectBtn) {
      window.ACWSLocationService.attachLocationButton(locDetectBtn, locStatusEl, () => {});
    }
  }

  // --- 2. Live error clearing on inputs ---
  function setError(id, message) {
    const el = document.getElementById(id);
    if (el) el.textContent = message;
  }

  function clearError(id) {
    const el = document.getElementById(id);
    if (el) el.textContent = '';
  }

  function clearAllErrors() {
    document.querySelectorAll('.form-err').forEach(el => el.textContent = '');
  }

  if (nameInput) {
    nameInput.addEventListener('input', () => clearError('err-full-name'));
  }

  if (emailInput) {
    emailInput.addEventListener('input', () => clearError('err-email'));
  }

  if (phoneInput) {
    phoneInput.addEventListener('input', () => clearError('err-phone'));
  }

  if (instagramInput) {
    instagramInput.addEventListener('input', () => clearError('err-instagram'));
  }

  if (timeframeSelect) {
    timeframeSelect.addEventListener('change', () => clearError('err-timeframe'));
  }

  if (locationSelect) {
    locationSelect.addEventListener('change', () => clearError('err-location'));
  }

  if (discoverySelect) {
    discoverySelect.addEventListener('change', () => clearError('err-discovery'));
  }

  if (consentPrivacy) {
    consentPrivacy.addEventListener('change', () => clearError('err-consent-privacy'));
  }

  if (consentFaqTerms) {
    consentFaqTerms.addEventListener('change', () => clearError('err-consent-faq-terms'));
  }

  const serviceCheckboxes = document.querySelectorAll('input[name="servicesNeeded"]');
  serviceCheckboxes.forEach(cb => {
    cb.addEventListener('change', () => clearError('err-services'));
  });

  const ticketRadios = document.querySelectorAll('input[name="ticketType"]');
  ticketRadios.forEach(radio => {
    radio.addEventListener('change', () => {
      clearError('err-ticket-type');
      updateAttendeePlanUI();
    });
  });

  document.querySelectorAll('#ticket-selector .pkg-card').forEach(card => {
    card.addEventListener('click', (e) => {
      if (e.target && e.target.tagName === 'INPUT') return;
      const radio = card.querySelector('input[name="ticketType"]');
      if (!radio) return;
      radio.checked = true;
      clearError('err-ticket-type');
      openAttendeePaymentModal(radio);
    });
  });

  const changeAttendeePlanBtn = document.getElementById('btn-change-attendee-pay-plan');
  if (changeAttendeePlanBtn) {
    changeAttendeePlanBtn.addEventListener('click', () => {
      const checked = document.querySelector('input[name="ticketType"]:checked');
      if (checked) openAttendeePaymentModal(checked);
    });
  }

  // Pre-select ticket & payment plan if navigated with query params (?ticket=...&plan=...)
  const preselectTicket = urlParams.get('ticket') || urlParams.get('tier');
  const preselectPlan = urlParams.get('plan');
  if (preselectTicket) {
    const matchingTicket = document.querySelector(
      `input[name="ticketType"][data-ticket-key="${CSS.escape(preselectTicket)}"], input[name="ticketType"][value="${CSS.escape(preselectTicket)}"]`
    );
    if (matchingTicket) {
      matchingTicket.checked = true;
    }
  }
  if (preselectPlan && window.ACWSPaymentModal && window.ACWSPaymentModal.VALID_OPTIONS.includes(preselectPlan)) {
    selectedPaymentPlan.confirmed = true;
    selectedPaymentPlan.option = preselectPlan;
  }
  try {
    const prefillRaw = sessionStorage.getItem('acws_prefill_attendee');
    if (prefillRaw) {
      const prefill = JSON.parse(prefillRaw);
      sessionStorage.removeItem('acws_prefill_attendee');
      if (prefill.fullName && nameInput) nameInput.value = prefill.fullName;
      if (prefill.email && emailInput) emailInput.value = prefill.email;
      if (prefill.phone && phoneInput) phoneInput.value = prefill.phone;
    }
  } catch (err) {
    // Ignore storage error
  }
  updateAttendeePlanUI();

  // --- 3. Toast Notifications ---
  function showToast(title, message, isError = false) {
    const stack = document.getElementById('toast-stack');
    if (!stack) return;

    const toast = document.createElement('div');
    toast.className = 'toast';
    toast.setAttribute('role', 'alert');
    toast.innerHTML = `
      <div class="toast-icon" style="${isError ? 'background:#FEECEB; color:#B83226;' : 'background:#E8F8F5; color:#0E6251;'}">
        ${isError ? '⚠️' : '✓'}
      </div>
      <div class="toast-content">
        <h4>${escapeHtml(title)}</h4>
        <p>${escapeHtml(message)}</p>
      </div>
    `;

    stack.appendChild(toast);
    setTimeout(() => {
      toast.style.opacity = '0';
      toast.style.transform = 'translateY(8px)';
      toast.style.transition = 'all .3s ease';
      setTimeout(() => toast.remove(), 300);
    }, 4500);
  }

  function escapeHtml(str) {
    if (!str) return '';
    return str.replace(/[&<>"']/g, m => ({
      '&': '&amp;',
      '<': '&lt;',
      '>': '&gt;',
      '"': '&quot;',
      "'": '&#39;'
    }[m]));
  }

  // --- 4. Pass Canvas Rendering & Generation Logic ---
  async function renderPassToCanvas(canvas, data) {
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    const width = 576;
    const height = 864;
    canvas.width = width;
    canvas.height = height;

    // Ensure template image is loaded
    if (!passTemplateImg.complete || passTemplateImg.naturalWidth === 0) {
      await new Promise(resolve => {
        passTemplateImg.onload = resolve;
        passTemplateImg.onerror = resolve;
        setTimeout(resolve, 1500);
      });
    }

    if (passTemplateImg.naturalWidth > 0) {
      ctx.drawImage(passTemplateImg, 0, 0, width, height);
    } else {
      // Fallback background rendering
      ctx.fillStyle = '#262525';
      ctx.fillRect(0, 0, width, height);

      // Title
      ctx.fillStyle = '#FFFFFF';
      ctx.font = '800 44px -apple-system, BlinkMacSystemFont, "SF Pro Display", "Space Grotesk", sans-serif';
      ctx.fillText('ACWS 2027', 34, 120);

      // Vertical ATTENDEE text
      ctx.save();
      ctx.translate(515, 432);
      ctx.rotate(Math.PI / 2);
      ctx.font = '900 68px -apple-system, BlinkMacSystemFont, "SF Pro Display", sans-serif';
      ctx.textAlign = 'center';
      ctx.fillText('ATTENDEE', 0, 0);
      ctx.restore();
    }

    // Always cleanly wipe the dynamic contact area to the exact card background (#262525)
    ctx.fillStyle = '#262525';
    ctx.fillRect(30, 137, 415, 243);

    // 1. Draw Full Name
    const fullName = (data.fullName || 'Attendee').trim();
    ctx.fillStyle = '#FFFFFF';
    ctx.textAlign = 'left';
    ctx.textBaseline = 'middle';

    let nameFontSize = 42;
    ctx.font = `800 ${nameFontSize}px -apple-system, BlinkMacSystemFont, "SF Pro Display", "Space Grotesk", sans-serif`;
    while (ctx.measureText(fullName).width > 380 && nameFontSize > 20) {
      nameFontSize -= 2;
      ctx.font = `800 ${nameFontSize}px -apple-system, BlinkMacSystemFont, "SF Pro Display", "Space Grotesk", sans-serif`;
    }
    ctx.fillText(fullName, 36, 172);

    // 2. Draw Email
    const email = (data.email || '').trim();
    ctx.fillStyle = '#F5F5F5';
    let emailFontSize = 24;
    ctx.font = `400 ${emailFontSize}px "Playfair Display", "Cormorant Garamond", Georgia, serif`;
    while (ctx.measureText(email).width > 380 && emailFontSize > 14) {
      emailFontSize -= 1;
      ctx.font = `400 ${emailFontSize}px "Playfair Display", "Cormorant Garamond", Georgia, serif`;
    }
    ctx.fillText(email, 36, 235);

    // 3. Draw Phone Number
    const phone = (data.phone || '').trim();
    ctx.fillStyle = '#F5F5F5';
    ctx.font = '400 24px "Playfair Display", "Cormorant Garamond", Georgia, serif';
    ctx.fillText(phone, 36, 281);

    // 4. Draw Instagram Handle
    let instagram = (data.instagram || '').trim();
    if (instagram && !instagram.startsWith('@') && !instagram.startsWith('http')) {
      instagram = '@' + instagram;
    }
    ctx.fillStyle = '#F5F5F5';
    ctx.font = '400 24px "Playfair Display", "Cormorant Garamond", Georgia, serif';
    ctx.fillText(instagram, 36, 334);

    // 5. Solid White Container Box (x: 48, y: 392, w: 368, h: 448)
    ctx.fillStyle = '#FFFFFF';
    ctx.fillRect(48, 392, 368, 448);

    // 6. Generate and Draw QR Code inside white box
    const refCode = data.refCode || 'ACWS-2027-ATT';
    const qrData = `https://africancaribbeanweddingshow.co.uk/verify?ref=${encodeURIComponent(refCode)}&name=${encodeURIComponent(fullName)}`;

    if (window.QRCode) {
      try {
        const qr = new window.QRCode(null, {
          text: qrData,
          typeNumber: 0,
          correctLevel: window.QRCode.CorrectLevel.M,
          colorDark: '#1E1E1E',
          colorLight: '#FFFFFF'
        });

        const qrSize = 290;
        const qrX = Math.round(48 + (368 - qrSize) / 2); // 87
        const qrY = 412;
        qr.drawToCanvas(ctx, qrX, qrY, qrSize, qrSize);
      } catch (qrErr) {
        console.warn('QR code generation error:', qrErr);
      }
    }

    // 7. Verification details underneath QR code in white box
    ctx.textAlign = 'center';
    ctx.textBaseline = 'alphabetic';

    ctx.fillStyle = '#1E1E1E';
    ctx.font = '700 15px "SF Mono", Menlo, Consolas, monospace';
    ctx.fillText(refCode, 48 + 368 / 2, 735);

    ctx.fillStyle = '#8A6A1C';
    ctx.font = '700 12px -apple-system, BlinkMacSystemFont, "SF Pro Display", sans-serif';
    const ticketTypeStr = ((data.ticketType || 'General Admission').toUpperCase()) + ' PASS';
    ctx.fillText(ticketTypeStr, 48 + 368 / 2, 762);

    ctx.fillStyle = '#777777';
    ctx.font = '500 11px -apple-system, BlinkMacSystemFont, sans-serif';
    ctx.fillText('Official Entry Pass · Present at Gate', 48 + 368 / 2, 786);
  }

  function downloadCanvasAsImage(canvas, filename) {
    if (!canvas) return;
    if (canvas.toBlob) {
      canvas.toBlob(blob => {
        if (!blob) {
          fallbackDownload();
          return;
        }
        const url = URL.createObjectURL(blob);
        const a = document.createElement('a');
        a.href = url;
        a.download = filename;
        document.body.appendChild(a);
        a.click();
        setTimeout(() => {
          a.remove();
          URL.revokeObjectURL(url);
        }, 1000);
      }, 'image/png');
    } else {
      fallbackDownload();
    }

    function fallbackDownload() {
      const dataUrl = canvas.toDataURL('image/png');
      const a = document.createElement('a');
      a.href = dataUrl;
      a.download = filename;
      document.body.appendChild(a);
      a.click();
      a.remove();
    }
  }

  // --- 5. Form Submission Handler ---
  form.addEventListener('submit', async (e) => {
    e.preventDefault();
    clearAllErrors();

    let isValid = true;
    let firstErrorElement = null;

    function markError(id, elementId, message) {
      isValid = false;
      setError(id, message);
      if (!firstErrorElement) {
        firstErrorElement = document.getElementById(elementId);
      }
    }

    // 1. Full Name
    const fullName = nameInput ? nameInput.value.trim() : '';
    if (!fullName || fullName.length < 2) {
      markError('err-full-name', 'att-full-name', 'Please provide your full name.');
    }

    // 2. Email Address
    const email = emailInput ? emailInput.value.trim() : '';
    const emailPattern = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
    if (!email || !emailPattern.test(email)) {
      markError('err-email', 'att-email', 'Please provide a valid email address.');
    }

    // 3. Phone Number (Required)
    const phone = phoneInput ? phoneInput.value.trim() : '';
    if (!phone || phone.length < 7) {
      markError('err-phone', 'att-phone', 'Please provide a valid phone or WhatsApp number.');
    }

    // 4. Instagram Handle (Optional)
    let instagram = instagramInput ? instagramInput.value.trim() : '';
    if (instagram && !instagram.startsWith('@') && !instagram.startsWith('http')) {
      instagram = '@' + instagram;
    }

    // 5. Attendee Type
    const attendeeType = attendeeTypeSelect.value;
    if (!attendeeType) {
      markError('err-attendee-type', 'att-type', 'Please select what best describes you.');
    }

    const isCouple = isIntendingCouple(attendeeType);

    // 6. Planned Wedding Timeframe (Required for couples)
    const weddingTimeframe = timeframeSelect.value;
    if (isCouple && !weddingTimeframe) {
      markError('err-timeframe', 'att-timeframe', 'Please select your planned wedding timeframe.');
    }

    // 7. Planned Wedding Location (Required for couples)
    const weddingLocation = locationSelect.value;
    if (isCouple && !weddingLocation) {
      markError('err-location', 'att-location', 'Where are you planning to hold your wedding? Please select a location.');
    }

    // 8. Optional: Wedding Budget
    const weddingBudget = document.getElementById('att-budget')?.value || 'Not specified';

    // 9. Services Needed (Required for couples)
    const servicesNeeded = Array.from(document.querySelectorAll('input[name="servicesNeeded"]:checked')).map(el => el.value);
    if (isCouple && servicesNeeded.length === 0) {
      isValid = false;
      setError('err-services', 'Please select at least one wedding service you are looking for.');
      if (!firstErrorElement) firstErrorElement = document.getElementById('services-group');
    }

    // 10. How You Heard About ACWS (Required)
    const discoveryChannel = discoverySelect.value;
    if (!discoveryChannel) {
      markError('err-discovery', 'att-discovery', 'Please tell us how you heard about ACWS.');
    }

    // 11. Ticket Type (Required)
    const ticketChecked = document.querySelector('input[name="ticketType"]:checked');
    if (!ticketChecked) {
      isValid = false;
      setError('err-ticket-type', 'Please select a ticket type.');
      if (!firstErrorElement) firstErrorElement = document.getElementById('ticket-selector');
    }

    // 12. Required UK GDPR Privacy Consent
    if (!consentPrivacy.checked) {
      isValid = false;
      setError('err-consent-privacy', 'You must read and acknowledge the ACWS Privacy Notice to register.');
      if (!firstErrorElement) firstErrorElement = consentPrivacy;
    }

    // 13. Required FAQ Terms & Conditions Acceptance
    if (consentFaqTerms && !consentFaqTerms.checked) {
      isValid = false;
      setError('err-consent-faq-terms', 'You must read and accept the terms on the ACWS FAQ page before submitting.');
      if (!firstErrorElement) firstErrorElement = consentFaqTerms;
    }

    // Scroll to first error if invalid
    if (!isValid) {
      if (firstErrorElement) {
        firstErrorElement.scrollIntoView({ behavior: 'smooth', block: 'center' });
        if (typeof firstErrorElement.focus === 'function') {
          firstErrorElement.focus();
        }
      }
      showToast('Incomplete Form', 'Please review the highlighted fields to continue.', true);
      return;
    }

    // Prompt user to select 70% Deposit / 100% Full / 30% Balance if not yet confirmed
    if (!selectedPaymentPlan.confirmed && window.ACWSPaymentModal) {
      openAttendeePaymentModal(ticketChecked, () => {
        if (typeof form.requestSubmit === 'function') {
          form.requestSubmit();
        } else {
          form.dispatchEvent(new Event('submit', { cancelable: true, bubbles: true }));
        }
      });
      return;
    }

    // --- 6. Form Submission with Backend Integration ---
    const submitBtn = document.getElementById('btn-submit-attendee');
    const originalBtnText = submitBtn.innerHTML;
    submitBtn.disabled = true;
    submitBtn.textContent = 'Reserving Your Passes...';

    const marketingConsent = document.getElementById('reg-consent-marketing').checked;
    const partnerConsent = document.getElementById('reg-consent-partners').checked;
    const ticketType = ticketChecked.value;
    const fullPriceInPence = getTicketRadioFullPence(ticketChecked);
    const planDetails = window.ACWSPaymentModal
      ? window.ACWSPaymentModal.describeSelection(selectedPaymentPlan.option, fullPriceInPence)
      : {
          option: 'full_100',
          percentage: 100,
          payablePence: fullPriceInPence,
          payableFormatted: ticketChecked.getAttribute('data-price') || '£20',
          shortLabel: '100% Full Payment',
          statusLabel: 'Paid in Full'
        };
    const ticketPrice = planDetails.payableFormatted || ticketChecked.getAttribute('data-price') || '£20';
    const clientPriceInPence = planDetails.payablePence || undefined;

    // Capture user location snapshot
    let locationData = null;
    if (window.ACWSLocationService) {
      locationData = await window.ACWSLocationService.getLocation(1500).catch(() => null);
    }

    // Capture user device diagnostics
    const deviceInfo = window.ACWSDeviceDetector ? window.ACWSDeviceDetector.getDeviceInfo() : null;

    const submissionPayload = {
      fullName,
      email,
      phone,
      instagram: instagram || 'None provided',
      locationData: (locationData && locationData.latitude != null) ? {
        latitude: locationData.latitude,
        longitude: locationData.longitude,
        accuracy: locationData.accuracy || null,
        city: locationData.city || '',
        region: locationData.region || '',
        country: locationData.country || '',
        countryCode: locationData.countryCode || '',
        source: locationData.source || 'ip',
        capturedAt: new Date().toISOString()
      } : null,
      deviceInfo: deviceInfo || null,
      attendeeType,
      weddingTimeframe: weddingTimeframe || '',
      weddingLocation: weddingLocation || '',
      weddingBudget: weddingBudget || 'Not specified',
      guestCount: 'Not specified',
      servicesNeeded,
      culturalInfluences: [],
      discoveryChannel: discoveryChannel || 'Instagram',
      ticketType,
      ticketPrice,
      clientPriceInPence,
      fullPriceInPence,
      paymentOption: planDetails.option,
      paymentPercentage: planDetails.percentage,
      ...(selectedPaymentPlan.bookingRefCode ? { bookingRefCode: selectedPaymentPlan.bookingRefCode } : {}),
      privacyAcknowledged: true,
      marketingConsent,
      partnerConsent
    };

    // Configurable API base already initialized

    try {
      let response = await fetch(`${API_BASE}/attendees`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'Accept': 'application/json'
        },
        body: JSON.stringify(submissionPayload)
      });

      // Defensive handling: if backend strict validator rejects extra contact, location, device, or payment fields, retry cleanly
      if (!response.ok) {
        const testJson = await response.clone().json().catch(() => null);
        const errMsg = testJson && (testJson.message || JSON.stringify(testJson.errors || ''));
        const optionalKeys = ['phone', 'instagram', 'locationData', 'deviceInfo', 'fullPriceInPence', 'paymentOption', 'paymentPercentage', 'bookingRefCode'];
        const rejectedKeys = optionalKeys.filter(k => errMsg && errMsg.includes(k));
        if (rejectedKeys.length > 0) {
          const fallbackPayload = { ...submissionPayload };
          rejectedKeys.forEach(k => { delete fallbackPayload[k]; });
          response = await fetch(`${API_BASE}/attendees`, {
            method: 'POST',
            headers: {
              'Content-Type': 'application/json',
              'Accept': 'application/json'
            },
            body: JSON.stringify(fallbackPayload)
          });
        }
      }

      const resJson = await response.json().catch(() => null);

      if (!response.ok) {
        let errorMsg = 'Failed to confirm ticket reservation. Please review your details and try again.';
        if (resJson && resJson.message) {
          errorMsg = resJson.message;
        } else if (resJson && Array.isArray(resJson.errors) && resJson.errors.length) {
          errorMsg = resJson.errors.map(e => e.message || e).join('. ');
        }
        throw new Error(errorMsg);
      }

      const responseData = (resJson && resJson.data) || {};
      const checkoutUrl = responseData.checkoutUrl;
      const sessionId = responseData.sessionId;
      const refCode = responseData.refCode || ('ACWS-2027-ATT-' + Math.floor(1000 + Math.random() * 9000));

      // 1. If paid ticket requiring Stripe payment: redirect directly to Stripe Checkout
      if (checkoutUrl) {
        const pendingRecord = {
          ...submissionPayload,
          refCode,
          sessionId,
          checkoutUrl,
          createdAt: new Date().toISOString()
        };
        try {
          sessionStorage.setItem('acws_pending_attendee_reg', JSON.stringify(pendingRecord));
          const existingPending = JSON.parse(localStorage.getItem('acws_pending_attendee_registrations') || '[]');
          existingPending.push(pendingRecord);
          localStorage.setItem('acws_pending_attendee_registrations', JSON.stringify(existingPending));
        } catch (storageErr) {
          console.warn('Storage unavailable', storageErr);
        }

        submitBtn.innerHTML = '<span>🔒</span> Redirecting to Secure Stripe Checkout...';
        showToast('Redirecting to Stripe', 'Forwarding to secure checkout to complete your reservation...');
        setTimeout(() => {
          window.location.href = checkoutUrl;
        }, 600);
        return;
      }

      // 2. If complimentary or free pass: finalize immediately inline
      const attendeeRecord = responseData.attendee || responseData;
      const submissionDate = attendeeRecord.registeredAt
        ? new Date(attendeeRecord.registeredAt).toLocaleString('en-GB', { dateStyle: 'medium', timeStyle: 'short' })
        : new Date().toLocaleString('en-GB', { dateStyle: 'medium', timeStyle: 'short' });

      // Save to localStorage as a client-side backup
      try {
        const existing = JSON.parse(localStorage.getItem('acws_attendee_registrations') || '[]');
        existing.push({
          ...submissionPayload,
          refCode,
          id: attendeeRecord._id || null,
          registeredAt: submissionDate
        });
        localStorage.setItem('acws_attendee_registrations', JSON.stringify(existing));
      } catch (storageErr) {
        console.warn('Storage unavailable', storageErr);
      }

      // Populate summary receipt with live data
      document.getElementById('receipt-ref').textContent = refCode;
      document.getElementById('rec-full-name').textContent = fullName;
      document.getElementById('rec-email').textContent = email;
      if (document.getElementById('rec-phone')) {
        document.getElementById('rec-phone').textContent = phone;
      }
      if (document.getElementById('rec-instagram')) {
        document.getElementById('rec-instagram').textContent = instagram || 'None provided';
      }
      document.getElementById('rec-type').textContent = attendeeType;
      document.getElementById('rec-ticket-type').textContent = `${ticketType} (${planDetails.fullFormatted || ticketPrice})`;
      const recPlanEl = document.getElementById('rec-payment-plan');
      if (recPlanEl) {
        recPlanEl.textContent = `${planDetails.shortLabel} (${planDetails.payableFormatted})`;
      }
      document.getElementById('rec-timeframe').textContent = weddingTimeframe || 'Not applicable';
      document.getElementById('rec-location').textContent = weddingLocation || 'Not applicable';
      document.getElementById('rec-budget').textContent = weddingBudget;
      document.getElementById('rec-services').textContent = servicesNeeded.length ? servicesNeeded.join(', ') : 'None selected';
      document.getElementById('rec-marketing').textContent = marketingConsent ? 'Granted (Email updates)' : 'Declined';
      document.getElementById('rec-partners').textContent = partnerConsent ? 'Granted (Partner offers)' : 'Declined';
      document.getElementById('rec-timestamp').textContent = submissionDate;

      const recGeoOrigin = document.getElementById('rec-geo-origin');
      if (recGeoOrigin) {
        if (locationData && locationData.latitude != null) {
          const place = locationData.city ? `${locationData.city}, ${locationData.country || ''}` : `${locationData.latitude.toFixed(4)}, ${locationData.longitude.toFixed(4)}`;
          const badge = (locationData.source || 'ip').toUpperCase();
          recGeoOrigin.textContent = `${place} (Lat: ${locationData.latitude.toFixed(4)}, Long: ${locationData.longitude.toFixed(4)}) [${badge}]`;
        } else {
          recGeoOrigin.textContent = 'Not specified';
        }
      }

      const recDeviceEl = document.getElementById('rec-device-info');
      if (recDeviceEl) {
        recDeviceEl.textContent = deviceInfo ? deviceInfo.summary : 'Desktop';
      }

      // Store pass data and render pass onto canvas
      currentAttendeePassData = {
        fullName,
        email,
        phone,
        instagram,
        attendeeType,
        ticketType,
        refCode,
        registeredAt: submissionDate
      };

      const passCanvas = document.getElementById('attendee-pass-canvas');
      if (passCanvas) {
        await renderPassToCanvas(passCanvas, currentAttendeePassData);
      }

      // Transition to success receipt view
      form.style.display = 'none';
      const successCard = document.getElementById('submission-success');
      successCard.style.display = 'block';
      successCard.scrollIntoView({ behavior: 'smooth', block: 'start' });

      showToast('Registration Confirmed!', `Pass Reference: ${refCode}`);
    } catch (err) {
      console.error('Registration error:', err);
      submitBtn.disabled = false;
      submitBtn.innerHTML = originalBtnText;
      showToast('Registration Issue', err.message || 'Unable to connect to the server. Please check your internet connection.', true);
    }
  });

  // --- 7. Save Pass Receipt (Download Badge) Button Listener ---
  const savePassBtn = document.getElementById('btn-save-pass-receipt');
  if (savePassBtn) {
    savePassBtn.addEventListener('click', async () => {
      if (!currentAttendeePassData) {
        // Fallback to reading DOM values if currentAttendeePassData is unset
        currentAttendeePassData = {
          fullName: document.getElementById('rec-full-name')?.textContent || 'Attendee',
          email: document.getElementById('rec-email')?.textContent || '',
          phone: document.getElementById('rec-phone')?.textContent || '',
          instagram: document.getElementById('rec-instagram')?.textContent === 'None provided' ? '' : (document.getElementById('rec-instagram')?.textContent || ''),
          refCode: document.getElementById('receipt-ref')?.textContent || 'ACWS-2027-ATT-PASS',
          ticketType: document.getElementById('rec-ticket-type')?.textContent?.split(' ')[0] || 'General Admission'
        };
      }

      const passCanvas = document.getElementById('attendee-pass-canvas');
      if (!passCanvas) return;

      const origText = savePassBtn.innerHTML;
      savePassBtn.disabled = true;
      savePassBtn.innerHTML = '<span>⏳</span> <strong>Generating Pass...</strong>';

      try {
        await renderPassToCanvas(passCanvas, currentAttendeePassData);
        const safeRef = (currentAttendeePassData.refCode || 'PASS').replace(/[^a-zA-Z0-9_-]/g, '_');
        const filename = `ACWS-2027-Pass-${safeRef}.png`;
        downloadCanvasAsImage(passCanvas, filename);
        showToast('Pass Downloaded', `Saved your pass receipt: ${filename}`);
      } catch (err) {
        console.error('Download pass error:', err);
        showToast('Download Error', 'Could not save pass receipt image. Please try again.', true);
      } finally {
        savePassBtn.disabled = false;
        savePassBtn.innerHTML = origText;
      }
    });
  }

  // --- 8. Handle Returning from Stripe Checkout ---
  async function handleReturningPayment(sessionId, fallbackRef) {
    if (form) form.style.display = 'none';
    const successCard = document.getElementById('submission-success');
    if (successCard) {
      successCard.style.display = 'block';
      const refEl = document.getElementById('receipt-ref');
      if (refEl) refEl.textContent = fallbackRef || 'Verifying Payment...';
    }

    // Try reading cached form inputs from session storage
    let cached = {};
    try {
      const raw = sessionStorage.getItem('acws_pending_attendee_reg');
      if (raw) cached = JSON.parse(raw);
    } catch (e) {
      // Ignore
    }

    const API_BASE = window.ACWS_API_BASE || 'https://acwsbackend.onrender.com/api/v1';
    showToast('Verifying Pass', 'Connecting with Stripe to confirm your ticket payment...');

    let attempts = 0;
    const maxAttempts = 6;

    async function pollVerification() {
      attempts++;
      try {
        const res = await fetch(`${API_BASE}/payments/verify-session/${encodeURIComponent(sessionId)}`);
        const json = await res.json().catch(() => null);

        if (res.ok && json && json.data) {
          const verified = json.data;
          const refCode = verified.refCode || fallbackRef || cached.refCode || 'ACWS-2027-ATT';
          const fullName = verified.fullName || cached.fullName || 'Attendee';
          const email = verified.email || cached.email || '';
          const phone = cached.phone || '';
          const instagram = cached.instagram || '';
          const ticketType = verified.ticketType || cached.ticketType || 'General Admission';
          const ticketPrice = verified.pricePaid ? `£${verified.pricePaid}` : (cached.ticketPrice || '£20');
          const submissionDate = new Date().toLocaleString('en-GB', { dateStyle: 'medium', timeStyle: 'short' });

          // Populate receipt UI
          const refEl = document.getElementById('receipt-ref');
          if (refEl) refEl.textContent = refCode;
          const nameEl = document.getElementById('rec-full-name');
          if (nameEl) nameEl.textContent = fullName;
          const emailEl = document.getElementById('rec-email');
          if (emailEl) emailEl.textContent = email;
          const phoneEl = document.getElementById('rec-phone');
          if (phoneEl) phoneEl.textContent = phone || '—';
          const igEl = document.getElementById('rec-instagram');
          if (igEl) igEl.textContent = instagram || 'None provided';
          const typeEl = document.getElementById('rec-type');
          if (typeEl) typeEl.textContent = cached.attendeeType || 'Guest';
          const ticketEl = document.getElementById('rec-ticket-type');
          if (ticketEl) ticketEl.textContent = `${ticketType} (${ticketPrice})`;
          const planEl = document.getElementById('rec-payment-plan');
          if (planEl) {
            const resolvedOption = verified.paymentOption || cached.paymentOption || 'full_100';
            const baseFullPence = Number(verified.fullPriceInPence || cached.fullPriceInPence || cached.clientPriceInPence) || 0;
            if (window.ACWSPaymentModal && baseFullPence > 0) {
              const d = window.ACWSPaymentModal.describeSelection(resolvedOption, baseFullPence);
              planEl.textContent = d.statusLabel;
            } else {
              planEl.textContent = resolvedOption === 'deposit_70'
                ? '70% Deposit Paid'
                : resolvedOption === 'balance_30'
                  ? '30% Remaining Balance Paid'
                  : 'Paid in Full (100%)';
            }
          }
          const timeEl = document.getElementById('rec-timeframe');
          if (timeEl) timeEl.textContent = cached.weddingTimeframe || 'Not applicable';
          const locEl = document.getElementById('rec-location');
          if (locEl) locEl.textContent = cached.weddingLocation || 'Not applicable';
          const budgetEl = document.getElementById('rec-budget');
          if (budgetEl) budgetEl.textContent = cached.weddingBudget || 'Not specified';
          const srvEl = document.getElementById('rec-services');
          if (srvEl) srvEl.textContent = Array.isArray(cached.servicesNeeded) && cached.servicesNeeded.length ? cached.servicesNeeded.join(', ') : 'None specified';
          const mktEl = document.getElementById('rec-marketing');
          if (mktEl) mktEl.textContent = cached.marketingConsent ? 'Granted (Email updates)' : 'Declined';
          const partEl = document.getElementById('rec-partners');
          if (partEl) partEl.textContent = cached.partnerConsent ? 'Granted (Partner offers)' : 'Declined';
          const timeStampEl = document.getElementById('rec-timestamp');
          if (timeStampEl) timeStampEl.textContent = submissionDate;

          currentAttendeePassData = {
            fullName,
            email,
            phone,
            instagram,
            attendeeType: cached.attendeeType || 'Guest',
            ticketType,
            refCode,
            registeredAt: submissionDate
          };

          const passCanvas = document.getElementById('attendee-pass-canvas');
          if (passCanvas) {
            await renderPassToCanvas(passCanvas, currentAttendeePassData);
          }

          showToast('Payment Verified! 🎉', `Your admission pass is confirmed (Ref: ${refCode})`);
          return;
        }

        if (attempts < maxAttempts) {
          setTimeout(pollVerification, 1800);
        } else {
          showToast('Payment Received', 'Your payment is being confirmed. Please refresh if your pass does not appear shortly.', false);
        }
      } catch (pollErr) {
        if (attempts < maxAttempts) {
          setTimeout(pollVerification, 1800);
        }
      }
    }

    pollVerification();
  }
});
