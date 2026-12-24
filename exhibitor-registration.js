/**
 * ACWS — Exhibitor & Vendor Registration Logic
 * Handles interactive pill groups, max-3 limits, validation,
 * UK GDPR consent compliance, and confirmation receipt generation.
 */

document.addEventListener('DOMContentLoaded', () => {
  const form = document.getElementById('vendor-registration-form');
  if (!form) return;

  // --- Return from Stripe Checkout Handler ---
  const urlParams = new URLSearchParams(window.location.search);
  const returnSessionId = urlParams.get('session_id') || urlParams.get('sessionId');
  const returnRefCode = urlParams.get('refCode');

  if (returnSessionId) {
    handleReturningVendorPayment(returnSessionId, returnRefCode);
  }

  const API_BASE = window.ACWS_API_BASE || 'https://acwsbackend.onrender.com/api/v1';

  // --- Payment Option State (70% Deposit / 100% Full / 30% Balance) ---
  let selectedPaymentPlan = {
    confirmed: false,
    option: 'deposit_70',
    bookingRefCode: ''
  };

  function getVendorRadioFullPence(radio) {
    if (!radio) return 40000;
    return Number(radio.dataset.amountPence || radio.getAttribute('data-amount-pence')) || 40000;
  }

  function getVendorRadioTitle(radio) {
    if (!radio) return 'Exhibitor Package';
    const titleEl = radio.closest('.pkg-card')?.querySelector('.pkg-card__title');
    return (titleEl && titleEl.textContent.trim()) || radio.value || 'Exhibitor Package';
  }

  function updateVendorPlanUI() {
    const checkedRadio = document.querySelector('input[name="paymentTier"]:checked');
    const allRadios = document.querySelectorAll('input[name="paymentTier"]');

    allRadios.forEach(radio => {
      const key = radio.dataset.tierKey;
      const pill = key ? document.querySelector(`[data-plan-pill="${key}"]`) : null;
      if (!pill) return;
      const labelSpan = pill.querySelector('.pkg-plan-pill__label');
      const actionSpan = pill.querySelector('.pkg-plan-pill__action');

      if (radio.checked && selectedPaymentPlan.confirmed && window.ACWSPaymentModal) {
        const details = window.ACWSPaymentModal.describeSelection(
          selectedPaymentPlan.option,
          getVendorRadioFullPence(radio)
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

    const summaryBox = document.getElementById('active-vendor-pay-summary');
    const summaryText = document.getElementById('vendor-pay-summary-text');
    const submitBtn = document.getElementById('btn-submit-registration');

    if (checkedRadio && selectedPaymentPlan.confirmed && window.ACWSPaymentModal) {
      const details = window.ACWSPaymentModal.describeSelection(
        selectedPaymentPlan.option,
        getVendorRadioFullPence(checkedRadio)
      );
      const pkgTitle = getVendorRadioTitle(checkedRadio);
      if (summaryBox && summaryText) {
        const refNote = selectedPaymentPlan.bookingRefCode ? ` · Ref: ${selectedPaymentPlan.bookingRefCode}` : '';
        summaryText.textContent = `${pkgTitle} — ${details.shortLabel}: ${details.payableFormatted} (Total fee ${details.fullFormatted})${refNote}`;
        summaryBox.hidden = false;
      }
      if (submitBtn && !submitBtn.disabled) {
        submitBtn.textContent = `Submit & Pay ${details.shortLabel} (${details.payableFormatted})`;
      }
    } else {
      if (summaryBox) summaryBox.hidden = true;
      if (submitBtn && !submitBtn.disabled) {
        submitBtn.textContent = 'Submit Vendor Registration Application';
      }
    }
  }

  function openVendorPaymentModal(radio, onAfterConfirm) {
    if (!radio || !window.ACWSPaymentModal) return;
    const currentEmail = document.getElementById('reg-email')?.value?.trim() || '';
    window.ACWSPaymentModal.open({
      context: 'vendor',
      tierKey: radio.dataset.tierKey || '',
      title: getVendorRadioTitle(radio),
      vatNote: 'VAT included',
      fullAmountPence: getVendorRadioFullPence(radio),
      currentOption: selectedPaymentPlan.option,
      bookingRefCode: selectedPaymentPlan.bookingRefCode,
      initialEmail: currentEmail,
      confirmVerb: 'Confirm',
      onConfirm: (details) => {
        selectedPaymentPlan = {
          confirmed: true,
          option: details.option,
          bookingRefCode: details.bookingRefCode || ''
        };
        updateVendorPlanUI();
        if (typeof onAfterConfirm === 'function') {
          onAfterConfirm(details);
        }
      }
    });
  }

  async function loadVendorPricing() {
    try {
      const res = await fetch(`${API_BASE}/tickets/prices`);
      if (!res.ok) return;
      const json = await res.json();
      const vendorPrices = json?.data?.vendor;
      if (!vendorPrices) return;

      Object.keys(vendorPrices).forEach(key => {
        const item = vendorPrices[key];
        const formattedPrice = `£${item.priceInPounds.toLocaleString()}`;
        const priceSpan = document.getElementById(`price-val-${key}`);
        if (priceSpan) {
          priceSpan.textContent = formattedPrice;
        }
        const radio = document.querySelector(`input[name="paymentTier"][data-tier-key="${key}"]`);
        if (radio) {
          radio.dataset.amountPence = item.amountInPence;
          radio.dataset.price = formattedPrice;
          radio.setAttribute('data-amount-pence', item.amountInPence);
          radio.setAttribute('data-price', formattedPrice);
          if (item.label) {
            const displayStr = `${item.label} — ${formattedPrice} (VAT included)`;
            radio.dataset.display = displayStr;
            radio.setAttribute('data-display', displayStr);
            const titleEl = radio.closest('.pkg-card')?.querySelector('.pkg-card__title');
            if (titleEl) {
              titleEl.textContent = item.label;
            }
          }
        }
      });
      updateVendorPlanUI();
    } catch (err) {
      console.warn('Could not load dynamic vendor pricing, using cached defaults:', err);
    }
  }

  loadVendorPricing();

  // --- 1. Selection Limit Manager (Max 3 for Objectives & Discovery) ---
  function setupSelectionLimiter(groupSelector, counterId, maxCount = 3) {
    const container = document.querySelector(groupSelector);
    const counter = document.getElementById(counterId);
    if (!container || !counter) return;

    const checkboxes = container.querySelectorAll('input[type="checkbox"]');

    function update() {
      const checkedBoxes = Array.from(checkboxes).filter(cb => cb.checked);
      const count = checkedBoxes.length;

      counter.textContent = `${count} / ${maxCount} selected${count >= maxCount ? ' (Max)' : ''}`;
      if (count >= maxCount) {
        counter.style.background = 'rgba(212, 167, 60, .35)';
        counter.style.color = '#120B0F';
      } else {
        counter.style.background = 'rgba(212, 167, 60, .14)';
        counter.style.color = 'var(--gold-700)';
      }

      checkboxes.forEach(cb => {
        const label = cb.closest('.pill-choice');
        if (!cb.checked && count >= maxCount) {
          cb.disabled = true;
          if (label) label.classList.add('is-disabled');
        } else {
          cb.disabled = false;
          if (label) label.classList.remove('is-disabled');
        }
      });
    }

    checkboxes.forEach(cb => {
      cb.addEventListener('change', update);
    });

    update();
  }

  setupSelectionLimiter('#objectives-group', 'obj-counter', 3);
  setupSelectionLimiter('#discovery-group', 'disc-counter', 3);

  // --- 2. Interactive Package Card Styling & Amount Payment Modal ---
  const packageRadios = document.querySelectorAll('input[name="paymentTier"]');
  packageRadios.forEach(radio => {
    radio.addEventListener('change', () => {
      clearError('err-package');
      updateVendorPlanUI();
    });
  });

  document.querySelectorAll('#package-selector .pkg-card').forEach(card => {
    card.addEventListener('click', (e) => {
      if (e.target && e.target.tagName === 'INPUT') return;
      const radio = card.querySelector('input[name="paymentTier"]');
      if (!radio) return;
      radio.checked = true;
      clearError('err-package');
      openVendorPaymentModal(radio);
    });
  });

  const changeVendorPlanBtn = document.getElementById('btn-change-vendor-pay-plan');
  if (changeVendorPlanBtn) {
    changeVendorPlanBtn.addEventListener('click', () => {
      const checked = document.querySelector('input[name="paymentTier"]:checked');
      if (checked) openVendorPaymentModal(checked);
    });
  }

  // Pre-select package & payment plan if navigated from Homepage pricing cards (?tier=...&plan=...)
  const preselectTier = urlParams.get('tier');
  const preselectPlan = urlParams.get('plan');
  if (preselectTier) {
    const matchingRadio = document.querySelector(
      `input[name="paymentTier"][data-tier-key="${CSS.escape(preselectTier)}"], input[name="paymentTier"][value="${CSS.escape(preselectTier)}"]`
    );
    if (matchingRadio) {
      matchingRadio.checked = true;
    }
  }
  if (preselectPlan && window.ACWSPaymentModal && window.ACWSPaymentModal.VALID_OPTIONS.includes(preselectPlan)) {
    selectedPaymentPlan.confirmed = true;
    selectedPaymentPlan.option = preselectPlan;
  }
  try {
    const prefillRaw = sessionStorage.getItem('acws_prefill_vendor');
    if (prefillRaw) {
      const prefill = JSON.parse(prefillRaw);
      sessionStorage.removeItem('acws_prefill_vendor');
      if (prefill.businessName && document.getElementById('reg-business-name')) {
        document.getElementById('reg-business-name').value = prefill.businessName;
      }
      if (prefill.contactPerson && document.getElementById('reg-contact-name')) {
        document.getElementById('reg-contact-name').value = prefill.contactPerson;
      }
      if (prefill.email && document.getElementById('reg-email')) {
        document.getElementById('reg-email').value = prefill.email;
      }
      if (prefill.phone && document.getElementById('reg-phone')) {
        document.getElementById('reg-phone').value = prefill.phone;
      }
    }
  } catch (err) {
    // Ignore storage error
  }
  updateVendorPlanUI();

  // --- 3. Toast Notification Helper ---
  function showToast(title, message, isError = false) {
    const stack = document.getElementById('toast-stack');
    if (!stack) return;

    const toast = document.createElement('div');
    toast.className = 'toast';
    toast.setAttribute('role', 'alert');
    toast.innerHTML = `
      <div class="toast-icon" style="${isError ? 'background:#FEECEB; color:#B83226;' : ''}">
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

  // --- 4. Validation Helpers ---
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

  // Live input error clear
  ['reg-business-name', 'reg-contact-name', 'reg-email', 'reg-phone', 'reg-instagram', 'reg-location'].forEach(id => {
    const input = document.getElementById(id);
    if (input) {
      input.addEventListener('input', () => {
        clearError('err-' + id.replace('reg-', ''));
      });
    }
  });

  const categorySelect = document.getElementById('reg-category');
  if (categorySelect) {
    categorySelect.addEventListener('change', () => clearError('err-category'));
  }

  const consentAdmin = document.getElementById('reg-consent-admin');
  if (consentAdmin) {
    consentAdmin.addEventListener('change', () => clearError('err-consent-admin'));
  }

  const consentFaqTerms = document.getElementById('reg-consent-faq-terms');
  if (consentFaqTerms) {
    consentFaqTerms.addEventListener('change', () => clearError('err-consent-faq-terms'));
  }

  // --- Location Service Integration ---
  const vndLocStatus = document.getElementById('vnd-location-status');
  const vndLocBtn = document.getElementById('btn-detect-vnd-location');
  const locationInput = document.getElementById('reg-location');

  if (window.ACWSLocationService) {
    window.ACWSLocationService.init();

    window.ACWSLocationService.getLocation(3000).then(loc => {
      if (loc && loc.latitude != null && vndLocStatus) {
        const place = loc.city ? `${loc.city}, ${loc.country || ''}` : `${loc.latitude.toFixed(4)}, ${loc.longitude.toFixed(4)}`;
        vndLocStatus.textContent = `✓ Detected origin: ${place} (approx. IP)`;
        vndLocStatus.style.color = '#0E6251';
      }
    });

    if (vndLocBtn) {
      window.ACWSLocationService.attachLocationButton(vndLocBtn, vndLocStatus, (loc) => {
        if (loc && locationInput && (!locationInput.value.trim() || locationInput.value.trim().length < 4)) {
          const formatted = loc.city ? (loc.country ? `${loc.city}, ${loc.country}` : loc.city) : '';
          if (formatted) {
            locationInput.value = formatted;
            clearError('err-location');
          }
        }
      });
    }
  }

  // --- 5. Form Submit Handler ---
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

    // 1. Business Name
    const businessName = document.getElementById('reg-business-name').value.trim();
    if (!businessName) {
      markError('err-business-name', 'reg-business-name', 'Please provide your business or brand name.');
    }

    // 2. Contact Person
    const contactPerson = document.getElementById('reg-contact-name').value.trim();
    if (!contactPerson) {
      markError('err-contact-name', 'reg-contact-name', 'Please provide the primary contact person.');
    }

    // 3. Business Email
    const email = document.getElementById('reg-email').value.trim();
    const emailPattern = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
    if (!email || !emailPattern.test(email)) {
      markError('err-email', 'reg-email', 'Please provide a valid business email address.');
    }

    // 4. Phone
    const phone = document.getElementById('reg-phone').value.trim();
    if (!phone || phone.replace(/\D/g, '').length < 7) {
      markError('err-phone', 'reg-phone', 'Please provide a valid phone or WhatsApp number.');
    }

    // 5. Instagram
    const instagram = document.getElementById('reg-instagram').value.trim();
    if (!instagram) {
      markError('err-instagram', 'reg-instagram', 'Please provide your Instagram or main social handle.');
    }

    // 6. Base Location
    const baseLocation = document.getElementById('reg-location').value.trim();
    if (!baseLocation) {
      markError('err-location', 'reg-location', 'Please state your base city/town and country.');
    }

    // 7. Service Area
    const serviceAreas = Array.from(document.querySelectorAll('input[name="serviceArea"]:checked')).map(el => el.value);
    if (serviceAreas.length === 0) {
      isValid = false;
      setError('err-service-area', 'Please select at least one service area.');
      if (!firstErrorElement) firstErrorElement = document.getElementById('service-area-group');
    }

    // 8. Category
    const category = categorySelect.value;
    if (!category) {
      markError('err-category', 'reg-category', 'Please select your primary wedding category.');
    }

    // 9. Cultural Markets Served
    const marketsServed = Array.from(document.querySelectorAll('input[name="marketsServed"]:checked')).map(el => el.value);
    if (marketsServed.length === 0) {
      isValid = false;
      setError('err-markets', 'Please select at least one cultural wedding market you serve.');
      if (!firstErrorElement) firstErrorElement = document.getElementById('markets-group');
    }

    // 10. Objectives
    const objectives = Array.from(document.querySelectorAll('input[name="objectives"]:checked')).map(el => el.value);
    if (objectives.length === 0) {
      isValid = false;
      setError('err-objectives', 'Please select 1 to 3 primary participation objectives.');
      if (!firstErrorElement) firstErrorElement = document.getElementById('objectives-group');
    }

    // 11. Discovery Channels
    const discoveryChannels = Array.from(document.querySelectorAll('input[name="discoveryChannels"]:checked')).map(el => el.value);
    if (discoveryChannels.length === 0) {
      isValid = false;
      setError('err-discovery', 'Please select 1 to 3 customer discovery channels.');
      if (!firstErrorElement) firstErrorElement = document.getElementById('discovery-group');
    }

    // 12. Package
    const packageChecked = document.querySelector('input[name="paymentTier"]:checked');
    if (!packageChecked) {
      isValid = false;
      setError('err-package', 'Please select your preferred payment tier package.');
      if (!firstErrorElement) firstErrorElement = document.getElementById('package-selector');
    }

    // 13. Required UK GDPR Privacy Consent
    if (!consentAdmin.checked) {
      isValid = false;
      setError('err-consent-admin', 'You must read and acknowledge the ACWS Privacy Notice to submit your application.');
      if (!firstErrorElement) firstErrorElement = consentAdmin;
    }

    // 14. Required FAQ Terms & Conditions Acceptance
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
      openVendorPaymentModal(packageChecked, () => {
        if (typeof form.requestSubmit === 'function') {
          form.requestSubmit();
        } else {
          form.dispatchEvent(new Event('submit', { cancelable: true, bubbles: true }));
        }
      });
      return;
    }

    // --- 6. Form Submission with Live Backend Integration ---
    const submitBtn = document.getElementById('btn-submit-registration');
    const originalBtnText = submitBtn.innerHTML;
    submitBtn.disabled = true;
    submitBtn.textContent = 'Submitting Application...';

    const marketingConsent = document.getElementById('reg-consent-marketing').checked;
    const website = document.getElementById('reg-website').value.trim();
    const weddingVolume = document.getElementById('reg-wedding-volume').value;
    const typicalSpend = document.getElementById('reg-typical-spend').value;
    
    // Normalize payment tier to match backend validation enum: ['standard', 'premium', 'catwalk', 'executive']
    const rawTier = (packageChecked.value || '').trim();
    const tierDisplay = packageChecked.getAttribute('data-display') || rawTier;
    const fullPriceInPence = getVendorRadioFullPence(packageChecked);
    const planDetails = window.ACWSPaymentModal
      ? window.ACWSPaymentModal.describeSelection(selectedPaymentPlan.option, fullPriceInPence)
      : {
          option: 'full_100',
          percentage: 100,
          payablePence: fullPriceInPence,
          payableFormatted: packageChecked.getAttribute('data-price') || '',
          shortLabel: '100% Full Payment',
          statusLabel: 'Paid in Full'
        };
    const clientPriceInPence = planDetails.payablePence || undefined;
    let paymentTier = 'standard';
    const lowerTier = rawTier.toLowerCase();
    if (lowerTier === 'premium' || lowerTier.includes('designer') || lowerTier.includes('signature') || (lowerTier.includes('catwalk') && lowerTier.includes('stand'))) {
      paymentTier = 'premium';
    } else if (lowerTier === 'catwalk' || lowerTier.includes('runway') || lowerTier.includes('catwalk')) {
      paymentTier = 'catwalk';
    } else if (lowerTier === 'executive' || lowerTier.includes('executive')) {
      paymentTier = 'executive';
    } else {
      paymentTier = 'standard';
    }

    // Configurable API base already initialized

    // Capture user location snapshot
    let locationData = null;
    if (window.ACWSLocationService) {
      locationData = await window.ACWSLocationService.getLocation(1500).catch(() => null);
    }

    // Capture user device diagnostics
    const deviceInfo = window.ACWSDeviceDetector ? window.ACWSDeviceDetector.getDeviceInfo() : null;

    const submissionPayload = {
      businessName,
      contactPerson,
      email,
      phone,
      instagram,
      website: website || 'N/A',
      baseLocation,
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
      serviceAreas,
      category,
      marketsServed,
      weddingVolume: weddingVolume || 'Not specified',
      typicalSpend: typicalSpend || 'Not specified',
      objectives,
      discoveryChannels,
      paymentTier,
      clientPriceInPence,
      fullPriceInPence,
      paymentOption: planDetails.option,
      paymentPercentage: planDetails.percentage,
      ...(selectedPaymentPlan.bookingRefCode ? { bookingRefCode: selectedPaymentPlan.bookingRefCode } : {}),
      privacyAcknowledged: true,
      marketingConsent
    };

    try {
      let response = await fetch(`${API_BASE}/vendors`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'Accept': 'application/json'
        },
        body: JSON.stringify(submissionPayload)
      });

      // Defensive handling: if backend rejects extra fields, retry without rejected optional metadata
      if (!response.ok) {
        const testJson = await response.clone().json().catch(() => null);
        const errMsg = testJson && (testJson.message || JSON.stringify(testJson.errors || ''));
        const optionalKeys = ['locationData', 'deviceInfo', 'fullPriceInPence', 'paymentOption', 'paymentPercentage', 'bookingRefCode'];
        const rejectedKeys = optionalKeys.filter(k => errMsg && errMsg.includes(k));
        if (rejectedKeys.length > 0) {
          const fallbackPayload = { ...submissionPayload };
          rejectedKeys.forEach(k => { delete fallbackPayload[k]; });
          response = await fetch(`${API_BASE}/vendors`, {
            method: 'POST',
            headers: {
              'Content-Type': 'application/json',
              'Accept': 'application/json'
            },
            body: JSON.stringify(fallbackPayload)
          });
        }
      }

      const result = await response.json().catch(() => null);

      if (!response.ok) {
        let errorMsg = 'Failed to submit application. Please review your details and try again.';
        if (response.status === 409) {
          errorMsg = (result && result.message) || `A vendor application with the email "${email}" already exists.`;
          markError('err-email', 'reg-email', errorMsg);
          const emailInput = document.getElementById('reg-email');
          if (emailInput) {
            emailInput.scrollIntoView({ behavior: 'smooth', block: 'center' });
            emailInput.focus();
          }
        } else if (result && result.message) {
          errorMsg = result.message;
        } else if (result && Array.isArray(result.errors) && result.errors.length) {
          errorMsg = result.errors.map(e => e.message || e).join('. ');
        }
        throw new Error(errorMsg);
      }

      // Extract server-provided confirmation details
      const responseData = (result && result.data) || {};
      const checkoutUrl = responseData.checkoutUrl;
      const sessionId = responseData.sessionId;
      const refCode = responseData.refCode || ('ACWS-2027-VND-' + Math.floor(10000 + Math.random() * 90000));

      // 1. If paid exhibitor tier requiring Stripe payment: redirect to Stripe Checkout
      if (checkoutUrl) {
        const pendingRecord = {
          ...submissionPayload,
          refCode,
          sessionId,
          checkoutUrl,
          createdAt: new Date().toISOString()
        };
        try {
          sessionStorage.setItem('acws_pending_vendor_app', JSON.stringify(pendingRecord));
          const existingPending = JSON.parse(localStorage.getItem('acws_pending_vendor_submissions') || '[]');
          existingPending.push(pendingRecord);
          localStorage.setItem('acws_pending_vendor_submissions', JSON.stringify(existingPending));
        } catch (storageErr) {
          console.warn('Storage unavailable', storageErr);
        }

        submitBtn.innerHTML = '<span>🔒</span> Redirecting to Secure Stripe Checkout...';
        showToast('Redirecting to Stripe', 'Forwarding to secure checkout to complete stand booking...');
        setTimeout(() => {
          window.location.href = checkoutUrl;
        }, 600);
        return;
      }

      // 2. If already confirmed or complimentary: show receipt inline
      const vendorData = responseData.vendor || responseData;
      const submissionDate = vendorData.createdAt
        ? new Date(vendorData.createdAt).toLocaleString('en-GB', { dateStyle: 'medium', timeStyle: 'short' })
        : new Date().toLocaleString('en-GB', { dateStyle: 'medium', timeStyle: 'short' });

      // Save to localStorage as a client-side backup
      try {
        const existing = JSON.parse(localStorage.getItem('acws_vendor_submissions') || '[]');
        existing.push({
          ...submissionPayload,
          refCode,
          submittedAt: submissionDate,
          id: vendorData._id || null
        });
        localStorage.setItem('acws_vendor_submissions', JSON.stringify(existing));
      } catch (storageErr) {
        console.warn('Storage unavailable', storageErr);
      }

      // Populate confirmation receipt with live server data
      document.getElementById('receipt-ref').textContent = refCode;
      document.getElementById('rec-business-name').textContent = businessName;
      document.getElementById('rec-contact-name').textContent = contactPerson;
      document.getElementById('rec-email').textContent = email;
      document.getElementById('rec-phone').textContent = phone;
      document.getElementById('rec-instagram').textContent = instagram;
      document.getElementById('rec-category').textContent = category;
      document.getElementById('rec-package').textContent = tierDisplay;
      const recPlanEl = document.getElementById('rec-payment-plan');
      if (recPlanEl) {
        recPlanEl.textContent = `${planDetails.shortLabel} (${planDetails.payableFormatted})`;
      }
      document.getElementById('rec-marketing').textContent = marketingConsent
        ? 'Granted (Email/SMS updates)'
        : 'Declined (Administrative only)';
      document.getElementById('rec-timestamp').textContent = submissionDate;

      const recGeoOrigin = document.getElementById('rec-geo-origin');
      if (recGeoOrigin) {
        if (locationData && locationData.latitude != null) {
          const place = locationData.city ? `${locationData.city}, ${locationData.country || ''}` : `${locationData.latitude.toFixed(4)}, ${locationData.longitude.toFixed(4)}`;
          const badge = (locationData.source || 'ip').toUpperCase();
          recGeoOrigin.textContent = `${place} (Lat: ${locationData.latitude.toFixed(4)}, Long: ${locationData.longitude.toFixed(4)}) [${badge}]`;
        } else {
          recGeoOrigin.textContent = 'Standard submission';
        }
      }

      const recDeviceEl = document.getElementById('rec-device-info');
      if (recDeviceEl) {
        recDeviceEl.textContent = deviceInfo ? deviceInfo.summary : 'Desktop';
      }

      // Transition to success receipt view
      form.style.display = 'none';
      const successCard = document.getElementById('submission-success');
      successCard.style.display = 'block';
      successCard.scrollIntoView({ behavior: 'smooth', block: 'start' });

      showToast('Application Submitted!', `Reference: ${refCode}. Our curation team will review within 48 hours.`);
    } catch (err) {
      console.error('Vendor submission error:', err);
      submitBtn.disabled = false;
      submitBtn.innerHTML = originalBtnText;
      showToast('Submission Issue', err.message || 'Network error connecting to the server. Please check your internet connection.', true);
    }
  });

  // --- 8. Handle Returning from Stripe Checkout ---
  async function handleReturningVendorPayment(sessionId, fallbackRef) {
    if (form) form.style.display = 'none';
    const successCard = document.getElementById('submission-success');
    if (successCard) {
      successCard.style.display = 'block';
      const refEl = document.getElementById('receipt-ref');
      if (refEl) refEl.textContent = fallbackRef || 'Verifying Stand Payment...';
    }

    let cached = {};
    try {
      const raw = sessionStorage.getItem('acws_pending_vendor_app');
      if (raw) cached = JSON.parse(raw);
    } catch (e) {
      // Ignore
    }

    const API_BASE = window.ACWS_API_BASE || 'https://acwsbackend.onrender.com/api/v1';
    showToast('Verifying Booking', 'Confirming your exhibitor stand payment with Stripe...');

    let attempts = 0;
    const maxAttempts = 6;

    async function pollVerification() {
      attempts++;
      try {
        const res = await fetch(`${API_BASE}/payments/verify-session/${encodeURIComponent(sessionId)}`);
        const json = await res.json().catch(() => null);

        if (res.ok && json && json.data) {
          const verified = json.data;
          const refCode = verified.refCode || fallbackRef || cached.refCode || 'ACWS-2027-VND';
          const businessName = verified.businessName || cached.businessName || 'Exhibitor';
          const contactPerson = cached.contactPerson || cached.contactName || 'Primary Contact';
          const email = verified.email || cached.email || '';
          const phone = cached.phone || '';
          const instagram = cached.instagram || '';
          const category = cached.category || 'Wedding Professional';
          const tierLabelMap = {
            catwalk: 'Fashion Runway',
            standard: 'Exhibitor Stand',
            premium: 'Designer Catwalk & Stand',
            executive: 'Executive Feature Stand'
          };
          const tierName = verified.paymentTier ? (tierLabelMap[verified.paymentTier.toLowerCase()] || verified.paymentTier.toUpperCase()) : null;
          const tierDisplay = tierName ? `${tierName} (Paid)` : (cached.paymentTier || 'Stand Booking');
          const submissionDate = new Date().toLocaleString('en-GB', { dateStyle: 'medium', timeStyle: 'short' });

          const refEl = document.getElementById('receipt-ref');
          if (refEl) refEl.textContent = refCode;
          const bizEl = document.getElementById('rec-business-name');
          if (bizEl) bizEl.textContent = businessName;
          const contactEl = document.getElementById('rec-contact-name');
          if (contactEl) contactEl.textContent = contactPerson;
          const emailEl = document.getElementById('rec-email');
          if (emailEl) emailEl.textContent = email;
          const phoneEl = document.getElementById('rec-phone');
          if (phoneEl) phoneEl.textContent = phone || '—';
          const igEl = document.getElementById('rec-instagram');
          if (igEl) igEl.textContent = instagram || '—';
          const catEl = document.getElementById('rec-category');
          if (catEl) catEl.textContent = category;
          const pkgEl = document.getElementById('rec-package');
          if (pkgEl) pkgEl.textContent = tierDisplay;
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
          const timeEl = document.getElementById('rec-timestamp');
          if (timeEl) timeEl.textContent = submissionDate;

          showToast('Payment Verified! 🎉', `Exhibitor stand booking confirmed (Ref: ${refCode})`);
          return;
        }

        if (attempts < maxAttempts) {
          setTimeout(pollVerification, 1800);
        } else {
          showToast('Payment Received', 'Your payment is being processed. Please refresh if details do not appear shortly.', false);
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
