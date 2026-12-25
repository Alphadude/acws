/**
 * ACWS — Shared Payment Schedule Selection Modal
 * Allows attendees and exhibitors/vendors to choose between:
 *  - 70% Deposit (deposit_70)
 *  - 100% Full Payment (full_100)
 *  - 30% Remaining Balance (balance_30)
 */
(function () {
  'use strict';

  const VALID_OPTIONS = ['deposit_70', 'full_100', 'balance_30'];

  function formatPence(pence) {
    const safe = Math.max(0, Math.round(Number(pence) || 0));
    if (safe % 100 === 0) {
      return '£' + (safe / 100).toLocaleString('en-GB');
    }
    return '£' + (safe / 100).toLocaleString('en-GB', {
      minimumFractionDigits: 2,
      maximumFractionDigits: 2
    });
  }

  function computeSchedule(fullAmountPence) {
    const full = Math.max(0, Math.round(Number(fullAmountPence) || 0));
    const deposit70 = Math.round(full * 0.70);
    const balance30 = full - deposit70;
    return {
      full_100: full,
      deposit_70: deposit70,
      balance_30: balance30
    };
  }

  function describeSelection(option, fullAmountPence) {
    const normalized = VALID_OPTIONS.includes(option) ? option : 'full_100';
    const schedule = computeSchedule(fullAmountPence);
    const payablePence = schedule[normalized];
    const payableFormatted = formatPence(payablePence);
    const fullFormatted = formatPence(schedule.full_100);
    const depositFormatted = formatPence(schedule.deposit_70);
    const balanceFormatted = formatPence(schedule.balance_30);

    if (normalized === 'deposit_70') {
      return {
        option: 'deposit_70',
        percentage: 70,
        payablePence,
        payableFormatted,
        fullPence: schedule.full_100,
        fullFormatted,
        depositPence: schedule.deposit_70,
        depositFormatted,
        balancePence: schedule.balance_30,
        balanceFormatted,
        shortLabel: '70% Deposit',
        badgeText: `70% Deposit · ${payableFormatted}`,
        statusLabel: `70% Deposit Paid (${payableFormatted}) — 30% Balance (${balanceFormatted}) due by 14 Feb 2027`
      };
    }

    if (normalized === 'balance_30') {
      return {
        option: 'balance_30',
        percentage: 30,
        payablePence,
        payableFormatted,
        fullPence: schedule.full_100,
        fullFormatted,
        depositPence: schedule.deposit_70,
        depositFormatted,
        balancePence: schedule.balance_30,
        balanceFormatted,
        shortLabel: '30% Remaining Balance',
        badgeText: `30% Balance · ${payableFormatted}`,
        statusLabel: `30% Remaining Balance Paid — ${payableFormatted} (Stripe Verified)`
      };
    }

    return {
      option: 'full_100',
      percentage: 100,
      payablePence,
      payableFormatted,
      fullPence: schedule.full_100,
      fullFormatted,
      depositPence: schedule.deposit_70,
      depositFormatted,
      balancePence: schedule.balance_30,
      balanceFormatted,
      shortLabel: '100% Full Payment',
      badgeText: `100% Full · ${payableFormatted}`,
      statusLabel: `Paid in Full — ${payableFormatted} (Stripe Verified)`
    };
  }

  let dialogEl = null;
  let activeConfig = null;
  let lastFocusedEl = null;

  function ensureDialog() {
    if (dialogEl) return dialogEl;

    dialogEl = document.createElement('dialog');
    dialogEl.className = 'modal-dialog pay-opt-dialog';
    dialogEl.id = 'payment-option-modal';
    dialogEl.setAttribute('aria-labelledby', 'pay-opt-modal-title');

    dialogEl.innerHTML = `
      <div class="modal-card pay-opt-modal-card">
        <button class="modal-close-btn" type="button" id="pay-opt-close-btn" aria-label="Close payment options">&times;</button>
        <div class="modal-header pay-opt-header">
          <span class="modal-badge" id="pay-opt-context-badge">Payment Options</span>
          <h3 class="modal-title" id="pay-opt-modal-title">Choose Your Payment Plan</h3>
          <p class="modal-desc" id="pay-opt-modal-subtitle">Select whether you would like to pay a 70% deposit, 100% in full, or your 30% remaining balance.</p>
        </div>

        <form id="pay-opt-form" novalidate>
          <div class="pay-opt-list" role="radiogroup" aria-label="Payment plan selection">
            <label class="pay-opt-card" for="pay-opt-radio-70">
              <input type="radio" name="acwsPaymentOption" id="pay-opt-radio-70" value="deposit_70" />
              <div class="pay-opt-card__body">
                <div class="pay-opt-card__top">
                  <div>
                    <span class="pay-opt-card__tag">70% Deposit</span>
                    <div class="pay-opt-card__title">Pay 70% Now</div>
                  </div>
                  <div class="pay-opt-card__amount" id="pay-opt-amt-70">£0</div>
                </div>
                <p class="pay-opt-card__desc" id="pay-opt-desc-70">
                  Secures your booking today. Remaining 30% balance due by 14 February 2027.
                </p>
              </div>
            </label>

            <label class="pay-opt-card" for="pay-opt-radio-100">
              <input type="radio" name="acwsPaymentOption" id="pay-opt-radio-100" value="full_100" checked />
              <div class="pay-opt-card__body">
                <div class="pay-opt-card__top">
                  <div>
                    <span class="pay-opt-card__tag pay-opt-card__tag--gold">100% Full Payment</span>
                    <div class="pay-opt-card__title">Pay Full Amount</div>
                  </div>
                  <div class="pay-opt-card__amount" id="pay-opt-amt-100">£0</div>
                </div>
                <p class="pay-opt-card__desc" id="pay-opt-desc-100">
                  Complete one-off payment upfront. Nothing further to pay.
                </p>
              </div>
            </label>

            <label class="pay-opt-card" for="pay-opt-radio-30">
              <input type="radio" name="acwsPaymentOption" id="pay-opt-radio-30" value="balance_30" />
              <div class="pay-opt-card__body">
                <div class="pay-opt-card__top">
                  <div>
                    <span class="pay-opt-card__tag pay-opt-card__tag--neutral">30% Balance</span>
                    <div class="pay-opt-card__title">Pay Remaining 30% Balance</div>
                  </div>
                  <div class="pay-opt-card__amount" id="pay-opt-amt-30">£0</div>
                </div>
                <p class="pay-opt-card__desc" id="pay-opt-desc-30">
                  Complete payment for a booking where the 70% deposit has already been paid.
                </p>
              </div>
            </label>
          </div>

          <div class="pay-opt-balance-panel" id="pay-opt-balance-panel" hidden>
            <div class="pay-opt-balance-panel__title">Already Paid Your 70% Deposit?</div>
            <p class="pay-opt-balance-panel__hint">
              Enter your booking reference code <strong>or</strong> registered email address to jump straight to Stripe Checkout for your remaining 30% balance — no need to fill out the form again.
            </p>
            <div class="pay-opt-balance-fields">
              <div class="form-group">
                <label class="form-label" for="pay-opt-ref-input">Booking Reference Code</label>
                <input type="text" id="pay-opt-ref-input" class="form-control" placeholder="e.g. ACWS-2027-VND-ABCDE" autocomplete="off" />
              </div>
              <div class="form-group" style="margin-top:.6rem;">
                <label class="form-label" for="pay-opt-email-input">Or Registered Email Address</label>
                <input type="email" id="pay-opt-email-input" class="form-control" placeholder="e.g. bookings@yourbrand.co.uk" autocomplete="email" />
              </div>
              <span class="form-err" id="pay-opt-balance-err"></span>
            </div>
          </div>

          <div class="pay-opt-actions">
            <button type="submit" class="btn btn--gold btn--block btn--lg" id="pay-opt-confirm-btn">
              Confirm Payment Option
            </button>
            <p class="pay-opt-note">
              🔒 Secure payment processed via Stripe &middot; Full refund on cancellations on or before 14 February 2027.
            </p>
          </div>
        </form>
      </div>
    `;

    document.body.appendChild(dialogEl);

    const closeBtn = dialogEl.querySelector('#pay-opt-close-btn');
    closeBtn.addEventListener('click', () => closeModal(true));

    dialogEl.addEventListener('click', (e) => {
      if (e.target === dialogEl) {
        closeModal(true);
      }
    });

    dialogEl.addEventListener('cancel', () => {
      if (activeConfig && typeof activeConfig.onCancel === 'function') {
        activeConfig.onCancel();
      }
    });

    const radios = dialogEl.querySelectorAll('input[name="acwsPaymentOption"]');
    radios.forEach((r) => {
      r.addEventListener('change', syncModalSelectionUI);
    });

    const form = dialogEl.querySelector('#pay-opt-form');
    form.addEventListener('submit', async (e) => {
      e.preventDefault();
      if (!activeConfig) {
        closeModal(false);
        return;
      }
      const errEl = dialogEl.querySelector('#pay-opt-balance-err');
      if (errEl) errEl.textContent = '';

      const checked = dialogEl.querySelector('input[name="acwsPaymentOption"]:checked');
      const selectedOption = checked && !checked.disabled ? checked.value : 'full_100';
      const refInput = dialogEl.querySelector('#pay-opt-ref-input');
      const emailInput = dialogEl.querySelector('#pay-opt-email-input');
      const bookingRefCode = (selectedOption === 'balance_30' && refInput)
        ? refInput.value.trim().toUpperCase()
        : '';
      const lookupEmail = (selectedOption === 'balance_30' && emailInput)
        ? emailInput.value.trim().toLowerCase()
        : '';

      // Direct 30% balance Stripe Checkout via backend when reference code or registered email is provided
      if (selectedOption === 'balance_30') {
        if (!bookingRefCode && !lookupEmail) {
          if (errEl) {
            errEl.textContent = 'Please enter your Booking Reference Code or Registered Email Address to pay your 30% balance.';
          }
          if (refInput) refInput.focus();
          return;
        }

        const confirmBtn = dialogEl.querySelector('#pay-opt-confirm-btn');
        const originalText = confirmBtn ? confirmBtn.textContent : '';
        if (confirmBtn) {
          confirmBtn.disabled = true;
          confirmBtn.textContent = 'Connecting to Secure Stripe Checkout...';
        }

        const API_BASE = window.ACWS_API_BASE || 'https://acwsbackend.onrender.com/api/v1';
        const ctx = activeConfig.context === 'attendee' ? 'attendee' : 'vendor';
        const endpoint = ctx === 'attendee'
          ? `${API_BASE}/payments/attendee-balance/checkout`
          : `${API_BASE}/payments/vendor-balance/checkout`;

        try {
          const payload = {};
          if (bookingRefCode) payload.refCode = bookingRefCode;
          if (lookupEmail) payload.email = lookupEmail;

          const res = await fetch(endpoint, {
            method: 'POST',
            headers: {
              'Content-Type': 'application/json',
              'Accept': 'application/json'
            },
            body: JSON.stringify(payload)
          });
          const json = await res.json().catch(() => null);

          if (!res.ok) {
            const msg = (json && json.message)
              || (json && Array.isArray(json.errors) && json.errors.join('. '))
              || 'Could not locate an existing 70% deposit booking with those details.';
            if (errEl) errEl.textContent = msg;
            if (confirmBtn) {
              confirmBtn.disabled = false;
              confirmBtn.textContent = originalText;
            }
            return;
          }

          const resData = (json && json.data) || {};
          if (resData.checkoutUrl) {
            const totalPence = Math.round(Number(resData.totalPackageAmount || resData.totalTicketAmount || 0) * 100) || activeConfig.fullAmountPence;
            const balPence = Math.round(Number(resData.balanceAmount || 0) * 100);
            const storageKey = ctx === 'attendee' ? 'acws_pending_attendee_reg' : 'acws_pending_vendor_app';
            try {
              sessionStorage.setItem(storageKey, JSON.stringify({
                refCode: resData.refCode || bookingRefCode,
                businessName: resData.businessName || '',
                fullName: resData.fullName || '',
                email: lookupEmail,
                paymentTier: resData.paymentTier || '',
                ticketType: resData.ticketType || '',
                paymentOption: 'balance_30',
                fullPriceInPence: totalPence,
                clientPriceInPence: balPence,
                sessionId: resData.sessionId,
                checkoutUrl: resData.checkoutUrl,
                createdAt: new Date().toISOString()
              }));
            } catch (err) {
              // Storage unavailable
            }
            if (confirmBtn) {
              confirmBtn.textContent = '🔒 Redirecting to Stripe...';
            }
            window.location.href = resData.checkoutUrl;
            return;
          }
        } catch (netErr) {
          if (errEl) {
            errEl.textContent = 'Network issue connecting to payment server. Please check your connection and try again.';
          }
          if (confirmBtn) {
            confirmBtn.disabled = false;
            confirmBtn.textContent = originalText;
          }
          return;
        }
      }

      const details = describeSelection(selectedOption, activeConfig.fullAmountPence);
      details.bookingRefCode = bookingRefCode;
      details.tierKey = activeConfig.tierKey || '';
      details.title = activeConfig.title || '';
      details.context = activeConfig.context || 'vendor';

      const cb = activeConfig.onConfirm;
      closeModal(false);
      if (typeof cb === 'function') {
        cb(details);
      }
    });

    return dialogEl;
  }

  function syncModalSelectionUI() {
    if (!dialogEl || !activeConfig) return;
    const checked = dialogEl.querySelector('input[name="acwsPaymentOption"]:checked');
    const selectedOption = checked && !checked.disabled ? checked.value : 'full_100';
    const details = describeSelection(selectedOption, activeConfig.fullAmountPence);

    const balancePanel = dialogEl.querySelector('#pay-opt-balance-panel');
    if (balancePanel) {
      balancePanel.hidden = selectedOption !== 'balance_30';
    }

    const confirmBtn = dialogEl.querySelector('#pay-opt-confirm-btn');
    if (confirmBtn) {
      confirmBtn.disabled = false;
      if (selectedOption === 'balance_30') {
        confirmBtn.textContent = 'Look up existing balance & continue';
      } else {
        const actionVerb = activeConfig.confirmVerb || 'Continue with';
        confirmBtn.textContent = `${actionVerb} ${details.shortLabel} (${details.payableFormatted})`;
      }
    }
  }

  function openModal(config) {
    const dlg = ensureDialog();
    lastFocusedEl = document.activeElement;

    const fullAmountPence = Math.max(0, Math.round(Number(config && config.fullAmountPence) || 0));
    const currentOption = VALID_OPTIONS.includes(config && config.currentOption)
      ? config.currentOption
      : 'deposit_70';

    activeConfig = {
      context: (config && config.context) || 'vendor',
      tierKey: (config && config.tierKey) || '',
      title: (config && config.title) || 'Selected Package',
      vatNote: (config && config.vatNote) || '',
      fullAmountPence,
      currentOption,
      bookingRefCode: (config && config.bookingRefCode) || '',
      initialEmail: (config && config.initialEmail) || '',
      confirmVerb: (config && config.confirmVerb) || 'Select',
      onConfirm: config && config.onConfirm,
      onCancel: config && config.onCancel
    };

    const schedule = computeSchedule(fullAmountPence);
    const fullStr = formatPence(schedule.full_100);
    const depStr = formatPence(schedule.deposit_70);
    const balStr = formatPence(schedule.balance_30);

    const badgeEl = dlg.querySelector('#pay-opt-context-badge');
    if (badgeEl) {
      badgeEl.textContent = activeConfig.context === 'attendee'
        ? 'Attendee Ticket Payment'
        : 'Vendor & Exhibitor Payment';
    }

    const subtitleEl = dlg.querySelector('#pay-opt-modal-subtitle');
    if (subtitleEl) {
      const vatSuffix = activeConfig.vatNote ? ` (${activeConfig.vatNote})` : '';
      subtitleEl.innerHTML = '';
      const strongPkg = document.createElement('strong');
      strongPkg.textContent = activeConfig.title;
      const strongTotal = document.createElement('strong');
      strongTotal.textContent = config?.balanceOnly ? 'original booking' : `${fullStr}${vatSuffix}`;
      subtitleEl.appendChild(strongPkg);
      subtitleEl.appendChild(document.createTextNode(' · Total Package Fee: '));
      subtitleEl.appendChild(strongTotal);
    }

    dlg.querySelector('#pay-opt-amt-70').textContent = depStr;
    dlg.querySelector('#pay-opt-amt-100').textContent = fullStr;
    dlg.querySelector('#pay-opt-amt-30').textContent = balStr;

    dlg.querySelector('#pay-opt-desc-70').textContent =
      `Secures your booking today. Remaining 30% balance (${balStr}) is due by 14 February 2027.`;
    dlg.querySelector('#pay-opt-desc-100').textContent =
      `Pay the full ${fullStr} upfront in a single transaction. Nothing further to pay.`;
    if(config?.balanceOnly){dlg.querySelector('#pay-opt-amt-30').textContent='Calculated from booking';}
    dlg.querySelector('#pay-opt-desc-30').textContent =
      config?.balanceOnly ? 'Your remaining amount is determined by the original booking, before checkout.' : `Settle the remaining 30% (${balStr}) for an existing booking where the 70% deposit (${depStr}) was already paid.`;

    const balanceOnly = config && config.balanceOnly === true;
    ['70','100','30'].forEach(id => {
      const option = dlg.querySelector('#pay-opt-radio-' + id);
      const label = option.closest('label');
      const hide = balanceOnly ? id !== '30' : (activeConfig.context === 'attendee' && id !== '100');
      option.disabled = hide;
      label.hidden = hide;
    });
    const effectiveOption = balanceOnly ? 'balance_30' : activeConfig.context === 'attendee' ? 'full_100' : currentOption;
    const targetRadio = dlg.querySelector(`input[name="acwsPaymentOption"][value="${effectiveOption}"]`)
      || dlg.querySelector('#pay-opt-radio-70');
    if (targetRadio) {
      targetRadio.checked = true;
    }

    const refInput = dlg.querySelector('#pay-opt-ref-input');
    if (refInput) {
      refInput.value = activeConfig.bookingRefCode || '';
      refInput.placeholder = activeConfig.context === 'attendee'
        ? 'e.g. ACWS-2027-ATT-ABCD'
        : 'e.g. ACWS-2027-VND-ABCDE';
    }
    const emailInput = dlg.querySelector('#pay-opt-email-input');
    if (emailInput) {
      emailInput.value = activeConfig.initialEmail || '';
    }
    const errEl = dlg.querySelector('#pay-opt-balance-err');
    if (errEl) {
      errEl.textContent = '';
    }

    syncModalSelectionUI();

    if (!dlg.open) {
      if (typeof dlg.showModal === 'function') {
        dlg.showModal();
      } else {
        dlg.setAttribute('open', '');
      }
    }

    if (targetRadio && typeof targetRadio.focus === 'function') {
      targetRadio.focus();
    }
  }

  function closeModal(triggeredCancel) {
    if (!dialogEl) return;
    const cancelCb = triggeredCancel && activeConfig && activeConfig.onCancel;
    if (dialogEl.open) {
      if (typeof dialogEl.close === 'function') {
        dialogEl.close();
      } else {
        dialogEl.removeAttribute('open');
      }
    }
    activeConfig = null;
    if (typeof cancelCb === 'function') {
      cancelCb();
    }
    if (lastFocusedEl && typeof lastFocusedEl.focus === 'function') {
      try {
        lastFocusedEl.focus({ preventScroll: true });
      } catch (err) {
        // Ignore focus restoration error
      }
    }
  }

  window.ACWSPaymentModal = {
    VALID_OPTIONS,
    formatPence,
    computeSchedule,
    describeSelection,
    open: openModal,
    close: () => closeModal(true)
  };
})();
