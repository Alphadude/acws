/* ACWS website privacy choices. New Meta sharing requires fresh opt-in (v2). */
(()=>{
'use strict';
const KEY='acws_cookie_consent_v2', receipt=/^\/payment\/success(?:\.html|\/)?$/.test(location.pathname);
const production=location.protocol==='https:'&&['acwsevents.com','www.acwsevents.com'].includes(location.hostname);
// Existing published GTM enables automatic first-party contact collection. Do not
// load it on registration or payment pages until its account settings are reviewed.
const informationalPage=!/(?:attendee-registration|exhibitor-registration|payment[/-])/.test(location.pathname);
let saved=null;
try{const v=JSON.parse(localStorage.getItem(KEY)||'null');if(v?.version===2&&typeof v.analytics==='boolean'&&typeof v.ads==='boolean')saved=v}catch{}
let choice=saved||{version:2,analytics:false,ads:false},loadedGtm=false;
function apply(){
  window.dataLayer=window.dataLayer||[];function gtag(){window.dataLayer.push(arguments)}
  gtag('consent','default',{analytics_storage:'denied',ad_storage:'denied',ad_user_data:'denied',ad_personalization:'denied'});
  gtag('consent','update',{analytics_storage:choice.analytics?'granted':'denied',ad_storage:choice.ads?'granted':'denied',ad_user_data:choice.ads?'granted':'denied',ad_personalization:choice.ads?'granted':'denied'});
  // Existing mixed-purpose GTM is restricted to both affirmative purposes and
  // non-payment pages; no unreviewed tag on a receipt or cancellation page.
  if(production&&informationalPage&&!receipt&&choice.analytics&&choice.ads&&!loadedGtm){loadedGtm=true;window.dataLayer.push({'gtm.start':Date.now(),event:'gtm.js'});const s=document.createElement('script');s.async=true;s.src='https://www.googletagmanager.com/gtm.js?id=GTM-P2Z9WMCQ';document.head.appendChild(s)}
  window.ACWSAdMeasurement?.refresh();
}
apply();
const btn=document.createElement('button');btn.className='booking-cookie-button';btn.type='button';btn.textContent='Cookie preferences';document.body.append(btn);
const dialog=document.createElement('dialog');dialog.className='booking-cookie-dialog';dialog.setAttribute('aria-labelledby','acws-consent-title');
dialog.innerHTML='<div><h2 id="acws-consent-title">Your privacy choices</h2><p>Essential booking functions always work. With your permission, we measure website performance and use Meta advertising cookies and pixels to measure ticket or exhibitor booking ads. The advertising choice is optional and independent of email marketing. <a href="/privacy-policy#cookies">Privacy details</a>.</p><label><input type="checkbox" disabled checked> Essential service (always on)</label><label><input type="checkbox" id="cookie-analytics"> Optional analytics (Google)</label><label><input type="checkbox" id="cookie-ads"> Optional advertising measurement (Google / Meta)</label><div class="cookie-actions"><button type="button" data-cookie="reject">Reject optional</button><button type="button" data-cookie="save">Save preferences</button><button type="button" data-cookie="accept">Accept optional</button></div></div>';
document.body.append(dialog);
const a=dialog.querySelector('#cookie-analytics'),m=dialog.querySelector('#cookie-ads');
const open=()=>{a.checked=choice.analytics;m.checked=choice.ads;dialog.showModal()};btn.addEventListener('click',open);
dialog.querySelectorAll('[data-cookie]').forEach(b=>b.addEventListener('click',()=>{
  if(b.dataset.cookie==='reject'||b.dataset.cookie==='accept'){const v=b.dataset.cookie==='accept';a.checked=v;m.checked=v}
  const wasAds=choice.ads;choice={version:2,analytics:a.checked,ads:m.checked,chosenAt:new Date().toISOString()};
  try{localStorage.setItem(KEY,JSON.stringify(choice));localStorage.removeItem('acws_cookie_consent_v1')}catch{choice={version:2,analytics:false,ads:false}}
  apply();dialog.close();
  if(wasAds&&!choice.ads){
    // Remove first-party Meta measurement cookies when permission is withdrawn.
    for(const name of ['_fbp','_fbc']){document.cookie=name+'=; Max-Age=0; Path=/; SameSite=Lax';if(production)document.cookie=name+'=; Max-Age=0; Path=/; Domain=.acwsevents.com; SameSite=Lax'}
  }
  if((loadedGtm&&(!choice.analytics||!choice.ads))||(wasAds&&!choice.ads))location.reload();
}));
if(!saved&&!receipt)open();
})();
