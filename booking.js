/* ACWS booking navigation and consent preferences. Checkout uses the existing registration API. */
(() => {
'use strict';
const $=(s,r=document)=>r.querySelector(s), $$=(s,r=document)=>[...r.querySelectorAll(s)];
const money=p=>new Intl.NumberFormat('en-GB',{style:'currency',currency:'GBP',maximumFractionDigits:p%100?2:0}).format(p/100);
const nav=$('#primaryNav');let toggle=$('#navToggle');
if(nav&&!toggle){toggle=document.createElement('button');toggle.className='nav-toggle';toggle.id='navToggle';toggle.type='button';toggle.textContent='☰';toggle.setAttribute('aria-label','Open menu');toggle.setAttribute('aria-expanded','false');nav.parentNode.append(toggle)}
if(toggle&&nav){toggle.addEventListener('click',()=>{let open=nav.classList.toggle('open');toggle.setAttribute('aria-expanded',String(open));toggle.textContent=open?'✕':'☰';document.body.classList.toggle('menu-open',open)});$$('a',nav).forEach(a=>a.addEventListener('click',()=>{nav.classList.remove('open');document.body.classList.remove('menu-open');toggle.setAttribute('aria-expanded','false');toggle.textContent='☰'}))}
for(const b of $$('button[aria-expanded]')){if(b===toggle||b.closest('form'))continue;const panel=document.getElementById(b.getAttribute('aria-controls'));if(panel)b.addEventListener('click',()=>{const open=b.getAttribute('aria-expanded')==='true';b.setAttribute('aria-expanded',String(!open));panel.hidden=open;panel.classList.toggle('open',!open)})}
const count=()=>{let n=Math.max(0,Math.floor((new Date('2027-03-14T12:00:00Z')-Date.now())/1000));for(const [id,v] of [['days',Math.floor(n/86400)],['hours',Math.floor(n/3600)%24],['minutes',Math.floor(n/60)%60],['seconds',n%60]]){let el=$('#timer-'+id);if(el)el.textContent=String(v).padStart(2,'0')}};if($('#timer-days')){count();setInterval(count,1000)}
// The GTM container is not loaded until both optional purposes have affirmative consent.
// Its individual tags also require a separate configuration audit before finer-grained loading.
let consentChoice={analytics:false,ads:false};
try{const v=JSON.parse(localStorage.getItem('acws_cookie_consent_v1')||'null');if(v&&typeof v.analytics==='boolean'&&typeof v.ads==='boolean')consentChoice=v}catch{}
let loadedTags=false;
function applyConsent(){window.dataLayer=window.dataLayer||[];function gtag(){window.dataLayer.push(arguments)}
  gtag('consent','default',{analytics_storage:'denied',ad_storage:'denied',ad_user_data:'denied',ad_personalization:'denied'});
  gtag('consent','update',{analytics_storage:consentChoice.analytics?'granted':'denied',ad_storage:consentChoice.ads?'granted':'denied',ad_user_data:consentChoice.ads?'granted':'denied',ad_personalization:consentChoice.ads?'granted':'denied'});
  // Existing GTM may combine analytics and advertising. Only enable it when both purposes are accepted.
  if(consentChoice.analytics&&consentChoice.ads&&!loadedTags){loadedTags=true;window.dataLayer.push({'gtm.start':Date.now(),event:'gtm.js'});const tag=document.createElement('script');tag.async=true;tag.src='https://www.googletagmanager.com/gtm.js?id=GTM-P2Z9WMCQ';document.head.appendChild(tag);}
  else if(loadedTags&&(!consentChoice.analytics||!consentChoice.ads)){location.reload();}

}
applyConsent();
let cookieBtn=document.createElement('button');cookieBtn.className='booking-cookie-button';cookieBtn.type='button';cookieBtn.textContent='Cookie preferences';document.body.append(cookieBtn);
let consent=document.createElement('dialog');consent.className='booking-cookie-dialog';consent.innerHTML='<div><h2>Your privacy choices</h2><p>Essential booking functions only by default. Our current analytics and advertising tags run only if you consent to both purposes. You can change your choices at any time. Your choices will not affect booking.</p><label><input type="checkbox" disabled checked> Essential service (always on)</label><label><input type="checkbox" id="cookie-analytics"> Optional analytics</label><label><input type="checkbox" id="cookie-ads"> Optional marketing / advertising</label><div class="cookie-actions"><button type="button" data-cookie="reject">Reject optional</button><button type="button" data-cookie="save">Save preferences</button><button type="button" data-cookie="accept">Accept optional</button></div></div>';document.body.append(consent);
cookieBtn.addEventListener('click',()=>{$('#cookie-analytics').checked=consentChoice.analytics;$('#cookie-ads').checked=consentChoice.ads;consent.showModal()});
$$('[data-cookie]',consent).forEach(b=>b.addEventListener('click',()=>{if(b.dataset.cookie==='reject'||b.dataset.cookie==='accept'){const val=b.dataset.cookie==='accept';$('#cookie-analytics').checked=val;$('#cookie-ads').checked=val}consentChoice={analytics:$('#cookie-analytics').checked,ads:$('#cookie-ads').checked};try{localStorage.setItem('acws_cookie_consent_v1',JSON.stringify(consentChoice))}catch{}applyConsent();consent.close()}));
const form=$('#attendee-registration-form')||$('#vendor-registration-form');if(!form)return;
const att=form.id.startsWith('attendee'), steps=$$('[data-step]',form), params=new URLSearchParams(location.search), chosen=params.get(att?'ticket':'tier'), type=att?'ticketType':'paymentTier';
const next=$(att?'#btn-submit-attendee':'#btn-submit-registration'),radios=$$('input[name="'+type+'"]',form);let step=0;
if(chosen){let r=radios.find(x=>x.dataset.ticketKey===chosen||x.dataset.tierKey===chosen||x.value===chosen);if(r)r.checked=true}
if(!att&&['full_100','full'].includes(params.get('plan'))) $('input[name=bookingPlan][value=full]',form).checked=true;
const selection=()=>{const r=radios.find(x=>x.checked)||radios[0],full=Number(r.dataset.amountPence);return {name:$('.pkg-card__title',r.closest('label')).textContent.trim(),full,deposit:Math.round(full*.7),balance:full-Math.round(full*.7),plan:att?'full':$('input[name=bookingPlan]:checked',form).value}};
function update(){let v=selection();$('[data-full]').textContent=money(v.full);if(!att)$('[data-deposit]').textContent=money(v.deposit);$('#due-now').textContent=money(v.plan==='full'?v.full:v.deposit);$('#remaining').textContent=v.plan==='full'?'Total price · nothing further due':money(v.balance)+' balance due 14 Feb 2027';$('#review-selection').textContent=v.name+' · '+money(v.full)+' total';$('#review-balance').textContent=v.plan==='full'?'Full payment: '+money(v.full):'Deposit: '+money(v.deposit)+' now; '+money(v.balance)+' due 14 February 2027';const n=$(att?'#att-full-name':'#reg-business-name').value.trim();$('#review-contact').textContent=n?'Booking for '+n:'Your booking details';
if(att){const role=$('#att-type').value;const couple=['Bride','Groom','Engaged Couple','Partner/Fiancé(e)'].includes(role);for(const id of ['section-timeframe','section-location','section-services']){const el=document.getElementById(id);if(el)el.hidden=!couple}const budget=$('#att-budget')?.closest('fieldset');if(budget)budget.hidden=!couple;}
}
function goto(i,scroll=true){step=i;steps.forEach((s,j)=>s.hidden=j!==i);$$('[data-step-indicator]').forEach((x,j)=>{x.classList.toggle('active',j===i);if(j===i)x.setAttribute('aria-current','step');else x.removeAttribute('aria-current')});$('#progress-fill').style.width=((i+1)/3*100)+'%';$('#back-step').hidden=i===0;next.textContent=i===2?'Continue to secure payment':'Continue';$('#wizard-error').textContent='';update();if(scroll)form.scrollIntoView({behavior:'smooth',block:'start'})}
function valid(){for(const el of $$('input,select,textarea',steps[step])){el.removeAttribute('aria-invalid');if(el.disabled||!el.required)continue;if(!el.checkValidity()){el.setAttribute('aria-invalid','true');$('#wizard-error').textContent=el.type==='checkbox'?'Please acknowledge the required booking terms to continue.':'Please complete the required fields before continuing.';el.reportValidity();el.focus();return false}}
const phone=$(att?'#att-phone':'#reg-phone');if(step===1&&phone.value.replace(/\D/g,'').length<7){phone.setAttribute('aria-invalid','true');$('#wizard-error').textContent='Please enter a valid phone or WhatsApp number.';phone.focus();return false}return true}
window.ACWSRevealBookingField=el=>{const i=steps.findIndex(s=>s.contains(el));if(i!==-1){goto(i,false);const det=el.closest('details');if(det)det.open=true}}
form.addEventListener('input',update);form.addEventListener('change',update);document.addEventListener('acws-prices-updated',update);
next.addEventListener('click',()=>{if(!valid())return;if(step<2)goto(step+1);else if(!next.disabled)form.requestSubmit()});
form.addEventListener('submit',e=>{if(next.disabled){e.preventDefault();e.stopImmediatePropagation();return}if(step!==2||!valid()){e.preventDefault();e.stopImmediatePropagation();if(step<2&&valid())goto(step+1)}},true);
$('#back-step').addEventListener('click',()=>{if(!next.disabled)goto(step-1)});
const openBalance=()=>{if(!window.ACWSPaymentModal){$('#wizard-error').textContent='Payment service unavailable. Please refresh or contact ACWS.';return}const v=selection();window.ACWSPaymentModal.open({context:att?'attendee':'vendor',title:'Existing booking balance',fullAmountPence:v.full,currentOption:'balance_30',balanceOnly:true,confirmVerb:'Continue',initialEmail:$(att?'#att-email':'#reg-email').value.trim()})};
$(att?'#open-legacy-balance':'#open-balance')?.addEventListener('click',openBalance);
goto(0,false);if(params.has('balance')||(!att&&params.get('plan')==='balance_30'))openBalance();
})();
