/**
 * ACWS: African & Caribbean Wedding Show
 * Client Application Logic & State Management
 * Modeled after Asian Bridal Fest UK interaction architecture
 * Event Date: Sunday, 14th March 2027 · Porchester Hall, London
 */

document.addEventListener('DOMContentLoaded', () => {
  initCountdownTimer();
  initNavigation();
  initVenueMap();
  initModalDialogs();
  initHomePaymentOptionTriggers();
  initFormsAndValidation();
  syncModalPricing();
});

/* ==========================================================================
   1. LIVE COUNTDOWN TIMER (March 14, 2027, 12:00 PM GMT)
   ========================================================================== */
function initCountdownTimer() {
  const targetDate = new Date('2027-03-14T12:00:00Z').getTime();

  const daysEl = document.getElementById('timer-days');
  const hoursEl = document.getElementById('timer-hours');
  const minutesEl = document.getElementById('timer-minutes');
  const secondsEl = document.getElementById('timer-seconds');

  if (!daysEl || !hoursEl || !minutesEl || !secondsEl) return;

  function updateTimer() {
    const now = new Date().getTime();
    const distance = targetDate - now;

    if (distance <= 0) {
      daysEl.textContent = '00';
      hoursEl.textContent = '00';
      minutesEl.textContent = '00';
      secondsEl.textContent = '00';
      return;
    }

    const days = Math.floor(distance / (1000 * 60 * 60 * 24));
    const hours = Math.floor((distance % (1000 * 60 * 60 * 24)) / (1000 * 60 * 60));
    const minutes = Math.floor((distance % (1000 * 60 * 60)) / (1000 * 60));
    const seconds = Math.floor((distance % (1000 * 60)) / 1000);

    daysEl.textContent = String(days).padStart(2, '0');
    hoursEl.textContent = String(hours).padStart(2, '0');
    minutesEl.textContent = String(minutes).padStart(2, '0');
    secondsEl.textContent = String(seconds).padStart(2, '0');
  }

  updateTimer();
  setInterval(updateTimer, 1000);
}

/* ==========================================================================
   2. STICKY NAVIGATION & MOBILE DRAWER
   ========================================================================== */
function initNavigation() {
  const header = document.querySelector('.header');
  const toggleBtn = document.getElementById('navToggle');
  const nav = document.getElementById('primaryNav');

  if (header) {
    window.addEventListener('scroll', () => {
      if (window.scrollY > 40) {
        header.classList.add('scrolled');
      } else {
        header.classList.remove('scrolled');
      }
    }, { passive: true });
  }

  if (toggleBtn && nav) {
    const closeMenu = () => {
      toggleBtn.setAttribute('aria-expanded', 'false');
      nav.classList.remove('open');
      document.body.classList.remove('menu-open');
      toggleBtn.textContent = '☰';
    };

    toggleBtn.addEventListener('click', () => {
      const isExpanded = toggleBtn.getAttribute('aria-expanded') === 'true';
      toggleBtn.setAttribute('aria-expanded', String(!isExpanded));
      nav.classList.toggle('open');
      document.body.classList.toggle('menu-open', !isExpanded);
      toggleBtn.textContent = isExpanded ? '☰' : '✕';
    });

    // Close mobile drawer when clicking navigation links
    nav.querySelectorAll('a').forEach(link => {
      link.addEventListener('click', closeMenu);
    });

    // Close on Escape key
    window.addEventListener('keydown', (e) => {
      if (e.key === 'Escape' && nav.classList.contains('open')) {
        closeMenu();
      }
    });
  }
}

/* ==========================================================================
   3. CLICK-TO-LOAD VENUE MAP (Privacy & Fast Loading)
   ========================================================================== */
function initVenueMap() {
  const mapContainer = document.getElementById('venueMap');
  if (!mapContainer) return;

  mapContainer.addEventListener('click', (e) => {
    if (!e.target.closest('[data-load-map]')) return;

    const iframe = document.createElement('iframe');
    iframe.src = mapContainer.dataset.src;
    iframe.title = "Map showing Porchester Hall, Queensway, London W2 5HS";
    iframe.loading = 'lazy';
    iframe.referrerPolicy = 'no-referrer-when-downgrade';
    iframe.allowFullscreen = true;

    mapContainer.appendChild(iframe);
    mapContainer.classList.remove('is-idle');
    mapContainer.classList.add('is-loaded');
  });
}

/* ==========================================================================
   4. MODAL DIALOGS (Attendee Tickets & Exhibitor Stand Application)
   ========================================================================== */
let attendeeModal, vendorModal;

function initModalDialogs() {
  attendeeModal = document.getElementById('attendee-modal');
  vendorModal = document.getElementById('vendor-modal');

  // Trigger buttons: Attendee Modal
  document.querySelectorAll('.open-attendee-modal').forEach(btn => {
    btn.addEventListener('click', (e) => {
      e.preventDefault();
      const tier = btn.getAttribute('data-tier');
      openAttendeeModal(tier);
    });
  });

  // Trigger buttons: Vendor Modal
  document.querySelectorAll('.open-vendor-modal').forEach(btn => {
    btn.addEventListener('click', (e) => {
      e.preventDefault();
      openVendorModal();
    });
  });

  // Close buttons with [data-close-modal]
  document.querySelectorAll('[data-close-modal]').forEach(btn => {
    btn.addEventListener('click', () => {
      const targetId = btn.getAttribute('data-close-modal');
      const dialog = document.getElementById(targetId);
      if (dialog && typeof dialog.close === 'function') {
        dialog.close();
      }
    });
  });

  // Click outside to close
  [attendeeModal, vendorModal].forEach(dialog => {
    if (dialog) {
      dialog.addEventListener('click', (e) => {
        if (e.target === dialog && typeof dialog.close === 'function') {
          dialog.close();
        }
      });
    }
  });
}

function openAttendeeModal(tier = null) {
  if (!attendeeModal) return;

  if (tier) {
    const tierSelect = document.getElementById('att-ticket-type');
    if (tierSelect) {
      tierSelect.value = tier;
    }
  }

  if (typeof attendeeModal.showModal === 'function') {
    attendeeModal.showModal();
  } else {
    attendeeModal.setAttribute('open', '');
  }

  const firstInput = document.getElementById('att-full-name');
  if (firstInput) firstInput.focus();
}

function openVendorModal() {
  if (!vendorModal) return;

  if (typeof vendorModal.showModal === 'function') {
    vendorModal.showModal();
  } else {
    vendorModal.setAttribute('open', '');
  }

  const firstInput = document.getElementById('vnd-business-name');
  if (firstInput) firstInput.focus();
}

/* ==========================================================================
   4B. PAYMENT SCHEDULE MODAL (70% DEPOSIT / 100% FULL / 30% BALANCE)
   ========================================================================== */
let attModalPlan = { confirmed: false, option: 'deposit_70', bookingRefCode: '' };
let vndModalPlan = { confirmed: false, option: 'deposit_70', bookingRefCode: '' };

function initHomePaymentOptionTriggers() {
  // 1. Homepage Vendor Package Amount Clicks -> Open 70% / Full / 30% Modal -> Redirect to Exhibitor Registration
  document.querySelectorAll('[data-open-home-pay-modal]').forEach(amountTrigger => {
    const activate = (e) => {
      e.preventDefault();
      if (!window.ACWSPaymentModal) return;
      const tierKey = amountTrigger.getAttribute('data-open-home-pay-modal') || 'essential';
      const card = amountTrigger.closest('.price');
      const title = (card && card.querySelector('.price__name')?.textContent.trim()) || 'Exhibitor Package';
      const fullAmountPence = Number(amountTrigger.dataset.amountPence || amountTrigger.getAttribute('data-amount-pence')) || 40000;

      window.ACWSPaymentModal.open({
        context: 'vendor',
        tierKey,
        title,
        vatNote: 'VAT included',
        fullAmountPence,
        currentOption: 'deposit_70',
        confirmVerb: 'Continue with',
        onConfirm: (details) => {
          const targetUrl = `exhibitor-registration?tier=${encodeURIComponent(tierKey)}&plan=${encodeURIComponent(details.option)}#package-selector`;
          window.location.href = targetUrl;
        }
      });
    };

    amountTrigger.addEventListener('click', activate);
    amountTrigger.addEventListener('keydown', (e) => {
      if (e.key === 'Enter' || e.key === ' ') {
        activate(e);
      }
    });
  });

  // 2. Attendee Quick Modal Select & Payment Plan Pill
  const attSelect = document.getElementById('att-ticket-type');
  const attPill = document.getElementById('att-modal-pay-pill');
  if (attSelect) {
    attSelect.addEventListener('change', () => {
      openQuickModalPaymentPlan('attendee', attSelect);
    });
  }
  if (attPill && attSelect) {
    attPill.addEventListener('click', () => {
      if (attSelect.value) openQuickModalPaymentPlan('attendee', attSelect);
    });
  }

  // 3. Vendor Quick Modal Select & Payment Plan Pill
  const vndSelect = document.getElementById('vnd-booth-pref');
  const vndPill = document.getElementById('vnd-modal-pay-pill');
  if (vndSelect) {
    vndSelect.addEventListener('change', () => {
      openQuickModalPaymentPlan('vendor', vndSelect);
    });
  }
  if (vndPill && vndSelect) {
    vndPill.addEventListener('click', () => {
      if (vndSelect.value) openQuickModalPaymentPlan('vendor', vndSelect);
    });
  }
}

function openQuickModalPaymentPlan(context, selectEl, onAfterConfirm) {
  if (!selectEl || !selectEl.value || !window.ACWSPaymentModal) return;
  const opt = selectEl.options[selectEl.selectedIndex];
  const fullAmountPence = Number(opt.dataset.amountPence || opt.getAttribute('data-amount-pence')) || 0;
  const cleanTitle = opt.textContent.replace(/\s*\(.*\)\s*$/, '').trim();
  const stateObj = context === 'attendee' ? attModalPlan : vndModalPlan;

  window.ACWSPaymentModal.open({
    context,
    tierKey: opt.dataset.ticketKey || opt.dataset.packageKey || selectEl.value,
    title: cleanTitle,
    vatNote: context === 'vendor' ? 'VAT included' : '',
    fullAmountPence,
    currentOption: stateObj.option,
    bookingRefCode: stateObj.bookingRefCode,
    confirmVerb: 'Confirm',
    onConfirm: (details) => {
      if (context === 'attendee') {
        attModalPlan = { confirmed: true, option: details.option, bookingRefCode: details.bookingRefCode || '' };
      } else {
        vndModalPlan = { confirmed: true, option: details.option, bookingRefCode: details.bookingRefCode || '' };
      }
      syncQuickModalPlanPill(context, selectEl);
      if (typeof onAfterConfirm === 'function') {
        onAfterConfirm(details);
      }
    }
  });
}

function syncQuickModalPlanPill(context, selectEl) {
  const isAtt = context === 'attendee';
  const pill = document.getElementById(isAtt ? 'att-modal-pay-pill' : 'vnd-modal-pay-pill');
  const pillLabel = document.getElementById(isAtt ? 'att-modal-pay-pill-label' : 'vnd-modal-pay-pill-label');
  const submitBtn = document.getElementById(isAtt ? 'att-submit-btn' : 'vnd-submit-btn');
  const stateObj = isAtt ? attModalPlan : vndModalPlan;

  if (!selectEl || !selectEl.value || !window.ACWSPaymentModal) {
    if (pill) pill.hidden = true;
    return;
  }

  const opt = selectEl.options[selectEl.selectedIndex];
  const fullPence = Number(opt.dataset.amountPence || opt.getAttribute('data-amount-pence')) || 0;
  const details = window.ACWSPaymentModal.describeSelection(stateObj.option, fullPence);

  if (pill && pillLabel) {
    pill.hidden = false;
    if (stateObj.confirmed) {
      pill.classList.add('is-confirmed');
      pillLabel.textContent = `✓ ${details.badgeText}`;
    } else {
      pill.classList.remove('is-confirmed');
      pillLabel.textContent = 'Click to choose: 70% · Full · 30%';
    }
  }

  if (submitBtn && stateObj.confirmed) {
    submitBtn.textContent = isAtt
      ? `Continue to Pay ${details.shortLabel} (${details.payableFormatted})`
      : `Continue with ${details.shortLabel} (${details.payableFormatted})`;
  }
}

/* ==========================================================================
   5. FORM VALIDATION & CONFIRMATION
   ========================================================================== */
function initFormsAndValidation() {
  const attendeeForm = document.getElementById('attendee-form');
  if (attendeeForm) {
    attendeeForm.addEventListener('submit', handleAttendeeSubmit);
  }

  const vendorForm = document.getElementById('vendor-form');
  if (vendorForm) {
    vendorForm.addEventListener('submit', handleVendorSubmit);
  }
}

function handleAttendeeSubmit(e) {
  e.preventDefault();
  const form = e.target;
  let isValid = true;

  clearErrors(['att-full-name', 'att-email', 'att-phone', 'att-ticket-type', 'att-faq-terms']);

  const nameInput = document.getElementById('att-full-name');
  const emailInput = document.getElementById('att-email');
  const phoneInput = document.getElementById('att-phone');
  const ticketInput = document.getElementById('att-ticket-type');
  const attFaqTermsInput = document.getElementById('att-faq-terms');

  if (!nameInput.value.trim()) {
    showFieldError('att-full-name', 'Please provide your full name');
    isValid = false;
  }

  if (!isValidEmail(emailInput.value.trim())) {
    showFieldError('att-email', 'Please enter a valid email address');
    isValid = false;
  }

  if (!phoneInput.value.trim() || phoneInput.value.trim().length < 7) {
    showFieldError('att-phone', 'Please enter a valid contact phone number');
    isValid = false;
  }

  if (!ticketInput.value) {
    showFieldError('att-ticket-type', 'Please select your ticket package');
    isValid = false;
  }

  if (attFaqTermsInput && !attFaqTermsInput.checked) {
    showFieldError('att-faq-terms', 'Please accept the terms on the ACWS FAQ page to continue');
    isValid = false;
  }

  if (!isValid) return;

  if (!attModalPlan.confirmed && window.ACWSPaymentModal) {
    openQuickModalPaymentPlan('attendee', ticketInput, () => {
      if (typeof form.requestSubmit === 'function') {
        form.requestSubmit();
      } else {
        form.dispatchEvent(new Event('submit', { cancelable: true, bubbles: true }));
      }
    });
    return;
  }

  const selectedOpt = ticketInput.options[ticketInput.selectedIndex];
  const ticketKey = selectedOpt.dataset.ticketKey || ticketInput.value;
  const fullPence = Number(selectedOpt.dataset.amountPence || 2000);
  const planDetails = window.ACWSPaymentModal
    ? window.ACWSPaymentModal.describeSelection(attModalPlan.option, fullPence)
    : null;

  const registrantName = nameInput.value.trim();
  const ticketChoice = selectedOpt.text;
  const registrantEmail = emailInput.value.trim();

  // Capture user location snapshot
  const locationData = window.ACWSLocationService ? window.ACWSLocationService.getCurrentCached() : null;
  // Capture user device diagnostics
  const deviceInfo = window.ACWSDeviceDetector ? window.ACWSDeviceDetector.getDeviceInfo() : null;

  try {
    const existing = JSON.parse(localStorage.getItem('acws_attendee_modal_registrations') || '[]');
    existing.push({
      fullName: registrantName,
      email: registrantEmail,
      phone: phoneInput.value.trim(),
      ticketType: ticketChoice,
      paymentOption: planDetails ? planDetails.option : 'full_100',
      payableAmountPence: planDetails ? planDetails.payablePence : fullPence,
      locationData: locationData && locationData.latitude != null ? {
        latitude: locationData.latitude,
        longitude: locationData.longitude,
        city: locationData.city || '',
        country: locationData.country || '',
        source: locationData.source || 'ip'
      } : null,
      deviceInfo: deviceInfo || null,
      submittedAt: new Date().toISOString()
    });
    localStorage.setItem('acws_attendee_modal_registrations', JSON.stringify(existing));
    sessionStorage.setItem('acws_prefill_attendee', JSON.stringify({
      fullName: registrantName,
      email: registrantEmail,
      phone: phoneInput.value.trim()
    }));
  } catch (err) {
    // Storage unavailable
  }

  const chosenPlan = attModalPlan.option;
  form.reset();
  attModalPlan = { confirmed: false, option: 'deposit_70', bookingRefCode: '' };
  if (attendeeModal && typeof attendeeModal.close === 'function') {
    attendeeModal.close();
  }

  window.location.href = `attendee-registration?ticket=${encodeURIComponent(ticketKey)}&plan=${encodeURIComponent(chosenPlan)}#ticket-selector`;
}

function handleVendorSubmit(e) {
  e.preventDefault();
  const form = e.target;
  let isValid = true;

  clearErrors(['vnd-business-name', 'vnd-category', 'vnd-contact-name', 'vnd-email', 'vnd-phone', 'vnd-booth-pref', 'vnd-faq-terms']);

  const businessInput = document.getElementById('vnd-business-name');
  const categoryInput = document.getElementById('vnd-category');
  const contactInput = document.getElementById('vnd-contact-name');
  const emailInput = document.getElementById('vnd-email');
  const phoneInput = document.getElementById('vnd-phone');
  const boothInput = document.getElementById('vnd-booth-pref');
  const vndFaqTermsInput = document.getElementById('vnd-faq-terms');

  if (!businessInput.value.trim()) {
    showFieldError('vnd-business-name', 'Please enter your brand or business name');
    isValid = false;
  }

  if (!categoryInput.value) {
    showFieldError('vnd-category', 'Please select your vendor category');
    isValid = false;
  }

  if (!contactInput.value.trim()) {
    showFieldError('vnd-contact-name', 'Please provide a primary contact name');
    isValid = false;
  }

  if (!isValidEmail(emailInput.value.trim())) {
    showFieldError('vnd-email', 'Please enter a valid business email');
    isValid = false;
  }

  if (!phoneInput.value.trim() || phoneInput.value.trim().length < 7) {
    showFieldError('vnd-phone', 'Please enter a phone number');
    isValid = false;
  }

  if (!boothInput.value) {
    showFieldError('vnd-booth-pref', 'Please select your preferred package');
    isValid = false;
  }

  if (vndFaqTermsInput && !vndFaqTermsInput.checked) {
    showFieldError('vnd-faq-terms', 'Please accept the terms on the ACWS FAQ page to continue');
    isValid = false;
  }

  if (!isValid) return;

  if (!vndModalPlan.confirmed && window.ACWSPaymentModal) {
    openQuickModalPaymentPlan('vendor', boothInput, () => {
      if (typeof form.requestSubmit === 'function') {
        form.requestSubmit();
      } else {
        form.dispatchEvent(new Event('submit', { cancelable: true, bubbles: true }));
      }
    });
    return;
  }

  const selectedOpt = boothInput.options[boothInput.selectedIndex];
  const pkgKey = selectedOpt.dataset.packageKey || boothInput.value;
  const fullPence = Number(selectedOpt.dataset.amountPence || 40000);
  const planDetails = window.ACWSPaymentModal
    ? window.ACWSPaymentModal.describeSelection(vndModalPlan.option, fullPence)
    : null;

  const brandName = businessInput.value.trim();

  // Capture user location snapshot
  const locationData = window.ACWSLocationService ? window.ACWSLocationService.getCurrentCached() : null;
  // Capture user device diagnostics
  const deviceInfo = window.ACWSDeviceDetector ? window.ACWSDeviceDetector.getDeviceInfo() : null;

  try {
    const existing = JSON.parse(localStorage.getItem('acws_vendor_modal_applications') || '[]');
    existing.push({
      businessName: brandName,
      contactName: contactInput.value.trim(),
      email: emailInput.value.trim(),
      phone: phoneInput.value.trim(),
      category: categoryInput.value,
      package: selectedOpt.text,
      paymentOption: planDetails ? planDetails.option : 'deposit_70',
      payableAmountPence: planDetails ? planDetails.payablePence : fullPence,
      locationData: locationData && locationData.latitude != null ? {
        latitude: locationData.latitude,
        longitude: locationData.longitude,
        city: locationData.city || '',
        country: locationData.country || '',
        source: locationData.source || 'ip'
      } : null,
      deviceInfo: deviceInfo || null,
      submittedAt: new Date().toISOString()
    });
    localStorage.setItem('acws_vendor_modal_applications', JSON.stringify(existing));
    sessionStorage.setItem('acws_prefill_vendor', JSON.stringify({
      businessName: brandName,
      contactPerson: contactInput.value.trim(),
      email: emailInput.value.trim(),
      phone: phoneInput.value.trim()
    }));
  } catch (err) {
    // Storage unavailable
  }

  const chosenPlan = vndModalPlan.option;
  form.reset();
  vndModalPlan = { confirmed: false, option: 'deposit_70', bookingRefCode: '' };
  if (vendorModal && typeof vendorModal.close === 'function') {
    vendorModal.close();
  }

  window.location.href = `exhibitor-registration?tier=${encodeURIComponent(pkgKey)}&plan=${encodeURIComponent(chosenPlan)}#package-selector`;
}

/* Helpers */
function isValidEmail(email) {
  return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email);
}

function showFieldError(fieldId, errorMsg) {
  const field = document.getElementById(fieldId);
  const errContainer = document.getElementById(`err-${fieldId}`);
  if (field) field.style.borderColor = '#E8A08F';
  if (errContainer) errContainer.textContent = errorMsg;
}

function clearErrors(fieldIds) {
  fieldIds.forEach(id => {
    const field = document.getElementById(id);
    const errContainer = document.getElementById(`err-${id}`);
    if (field) field.style.borderColor = '';
    if (errContainer) errContainer.textContent = '';
  });
}

/* ==========================================================================
   6. TOAST NOTIFICATION SYSTEM
   ========================================================================== */
function showToast(title, message) {
  const container = document.getElementById('toast-stack');
  if (!container) return;

  const toast = document.createElement('div');
  toast.className = 'toast-message';
  toast.setAttribute('role', 'alert');

  toast.innerHTML = `
    <div class="toast-icon">✦</div>
    <div class="toast-content">
      <strong>${title}</strong>
      <p>${message}</p>
    </div>
  `;

  container.appendChild(toast);

  setTimeout(() => {
    toast.style.transition = 'all 0.35s ease-out';
    toast.style.opacity = '0';
    toast.style.transform = 'translateY(10px)';
    setTimeout(() => {
      if (toast.parentNode === container) {
        container.removeChild(toast);
      }
    }, 350);
  }, 5000);
}


/* ==========================================================================
   PRICING SYNC FOR MODALS
   ========================================================================== */
async function syncModalPricing() {
  const API_BASE = window.ACWS_API_BASE || 'https://acwsbackend.onrender.com/api/v1';
  try {
    const res = await fetch(`${API_BASE}/tickets/prices`);
    if (!res.ok) return;
    const json = await res.json();
    const pricing = json?.data;
    if (!pricing) return;

    // 1. Sync attendee modal ticket select
    const attSelect = document.getElementById('att-ticket-type');
    if (attSelect && pricing.attendee) {
      Array.from(attSelect.options).forEach(opt => {
        const key = opt.dataset.ticketKey;
        if (key && pricing.attendee[key]) {
          const item = pricing.attendee[key];
          opt.textContent = `${item.label} (£${item.priceInPounds})`;
          opt.dataset.price = `£${item.priceInPounds}`;
          opt.dataset.amountPence = item.amountInPence;
        }
      });
    }

    // 2. Sync vendor modal package select
    const vndSelect = document.getElementById('vnd-booth-pref');
    if (vndSelect && pricing.vendor) {
      Array.from(vndSelect.options).forEach(opt => {
        const key = opt.dataset.packageKey;
        if (key && pricing.vendor[key]) {
          const item = pricing.vendor[key];
          opt.textContent = `${item.label} (£${item.priceInPounds.toLocaleString()} VAT included)`;
          opt.dataset.price = `£${item.priceInPounds.toLocaleString()}`;
          opt.dataset.amountPence = item.amountInPence;
        }
      });
    }

    // 3. Sync homepage vendor pricing grid cards
    if (pricing.vendor) {
      document.querySelectorAll('.price[data-home-package-key]').forEach(card => {
        const key = card.getAttribute('data-home-package-key');
        const item = key && pricing.vendor[key];
        if (!item) return;
        const nameEl = card.querySelector('.price__name');
        const amountEl = card.querySelector('.price__amount');
        if (nameEl && item.label) {
          nameEl.textContent = item.label;
        }
        if (amountEl) {
          amountEl.dataset.amountPence = item.amountInPence;
          amountEl.setAttribute('data-amount-pence', item.amountInPence);
          amountEl.innerHTML = `&pound;${item.priceInPounds.toLocaleString()}<small>VAT included</small><span class="price__plan-hint">Click amount: 70% &middot; Full &middot; 30% &rarr;</span>`;
        }
      });
    }
  } catch (err) {
    console.warn('Could not sync modal pricing, using defaults:', err);
  }
}
