/* ACWS 2027 - advertising measurement, separate from payment or registration.
 * Production is fail-closed until a real ACWS-owned Meta dataset ID is configured.
 * No customer names, emails, phone numbers, order references or Stripe IDs are
 * passed as event parameters. Automatic events and advanced matching must be
 * disabled in the Meta dataset before activation.
 */
(function(root,factory){
  const logic=factory();
  if(typeof module==='object'&&module.exports)module.exports=logic;
  if(root&&root.document)root.ACWSAdMeasurement=logic.makeBrowser(root);
})(typeof window==='undefined'?null:window,function(){
  'use strict';
  const CONSENT_KEY='acws_cookie_consent_v2', LIVE_HOSTS=['acwsevents.com','www.acwsevents.com'];
  const PIXEL_ID='1377871574464929'; // Verified ACWS WEBSITE 2027 dataset.
  const tickets={'General Admission':'general','Couple Ticket':'couple','VIP':'vip'};
  const vendors={catwalk:'runway',standard:'exhibitor',premium:'signature'};
  const consentValid=v=>Boolean(v&&v.version===2&&v.ads===true);
  const amountOk=n=>Number.isSafeInteger(n)&&n>0&&n<=1000000;
  function confirmedEvent(data,pending,sessionId,now=Date.now()){
    if(!data||!pending||pending.acwsAdConsent!==true||typeof sessionId!=='string'||!sessionId||pending.sessionId!==sessionId)return null;
    const age=now-Date.parse(pending.createdAt);
    if(!Number.isFinite(age)||age<0||age>24*60*60*1000)return null;
    const paid=data.amountPaidInPence,full=data.fullPriceInPence;
    if(!amountOk(paid)||!amountOk(full)||paid>full||data.paymentOption!==pending.paymentOption)return null;
    if(data.type==='attendee'){
      const tier=tickets[data.ticketType];
      if(!tier||data.paymentStatus!=='paid'||data.paymentPlan!=='full'||data.paymentOption!=='full_100'||paid!==full)return null;
      return {name:'Purchase',custom:false,params:{value:paid/100,currency:'GBP',content_ids:['acws-2027-guest-'+tier],content_type:'product',num_items:tier==='couple'?2:1,booking_type:'guest'}};
    }
    if(data.type==='vendor'){
      const tier=vendors[data.paymentTier];if(!tier)return null;
      const fullPaid=data.paymentStatus==='paid'&&data.paymentPlan==='full'&&data.paymentOption==='full_100'&&paid===full;
      const depositPaid=data.paymentStatus==='deposit_paid'&&data.paymentPlan==='deposit_70'&&data.paymentOption==='deposit_70'&&paid===Math.round(full*.7);
      if(!fullPaid&&!depositPaid)return null;
      return {name:'VendorBooking',custom:true,params:{value:paid/100,currency:'GBP',content_ids:['acws-2027-vendor-'+tier],booking_type:'vendor',payment_stage:fullPaid?'full':'deposit',num_items:1}};
    }
    return null;
  }
  function checkoutEvent(kind,tier,price,option){
    if(!amountOk(price))return null;
    if(kind==='attendee'&&tickets[tier]&&option==='full_100')return {name:'InitiateCheckout',custom:false,params:{value:price/100,currency:'GBP',content_ids:['acws-2027-guest-'+tickets[tier]],content_type:'product',num_items:tickets[tier]==='couple'?2:1,booking_type:'guest'}};
    if(kind==='vendor'&&vendors[tier]&&['deposit_70','full_100'].includes(option))return {name:'VendorCheckout',custom:true,params:{value:price/100,currency:'GBP',content_ids:['acws-2027-vendor-'+vendors[tier]],booking_type:'vendor',payment_stage:option==='deposit_70'?'deposit':'full',num_items:1}};
    return null;
  }
  function safePage(url,receipt=false){
    if(!LIVE_HOSTS.includes(url.hostname)||url.protocol!=='https:')return false;
    if(receipt)return /^\/payment\/success(?:\.html|\/)?$/.test(url.pathname)&&!url.search&&!url.hash;
    if(!/^\/(?:index\.html|attendee-registration(?:\.html|\/)?|exhibitor-registration(?:\.html|\/)?)?$/.test(url.pathname))return false;
    for(const [key,value] of url.searchParams){
      if(!['fbclid','utm_source','utm_medium','utm_campaign','utm_content','utm_term','ticket','tier','plan','balance'].includes(key)||!/^[a-zA-Z0-9_.~-]{0,180}$/.test(value))return false;
    }
    return !url.hash||/^#[a-z\d_-]{1,60}$/i.test(url.hash);
  }
  function makeBrowser(w){
    const d=w.document;
    const readConsent=()=>{try{return JSON.parse(w.localStorage.getItem(CONSENT_KEY)||'null')}catch{return null}};
    function allowed(){return consentValid(readConsent())}
    let ready=false, pageTracked=false;
    function enabled(receipt=false){
      if(!allowed()||!/^\d{10,25}$/.test(PIXEL_ID)||!safePage(new URL(w.location.href),receipt))return false;
      if(d.referrer){try{const r=new URL(d.referrer);if(r.search||r.hash){if(!safePage(r,false))return false}}catch{return false}}
      return true;
    }
    function setup(receipt=false){
      if(!enabled(receipt))return false;
      if(ready)return true;
      // Refuse to attach if another script has installed a Pixel unexpectedly.
      if(w.fbq)return false;
      const q=w.fbq=function(){q.callMethod?q.callMethod.apply(q,arguments):q.queue.push(arguments)};
      if(!w._fbq)w._fbq=q;q.push=q;q.loaded=true;q.version='2.0';q.queue=[];
      q('consent','grant');q('set','autoConfig',false,PIXEL_ID);q('init',PIXEL_ID);
      const s=d.createElement('script');s.async=true;s.referrerPolicy='no-referrer';s.src='https://connect.facebook.net/en_US/fbevents.js';d.head.append(s);
      ready=true;return true;
    }
    function refresh(){if(!allowed()){if(ready&&w.fbq)w.fbq('consent','revoke');return;}if(setup(false)&&!pageTracked){pageTracked=true;w.fbq('trackSingle',PIXEL_ID,'PageView');const p=w.location.pathname;if(p.includes('attendee-registration'))w.fbq('trackSingle',PIXEL_ID,'ViewContent',{content_ids:['acws-2027-guest'],content_type:'product',booking_type:'guest'});else if(p.includes('exhibitor-registration'))w.fbq('trackSingleCustom',PIXEL_ID,'VendorPageView',{booking_type:'vendor'});}}
    async function sendOnce(event,sessionId,receipt){
      if(!event||!enabled(receipt)||!w.crypto?.subtle||typeof sessionId!=='string'||sessionId.length<16)return false;
      try{
        const hash=await w.crypto.subtle.digest('SHA-256',new TextEncoder().encode('acws2027:'+event.name+':'+sessionId));
        const eventID='acws_'+Array.from(new Uint8Array(hash),x=>x.toString(16).padStart(2,'0')).join('');
        const key='acws_meta_sent_v2_'+eventID,now=Date.now();
        const deliver=()=>{
          if(!enabled(receipt))return false;
          if(w.localStorage.getItem(key))return false;
          if(!setup(receipt))return false;
          // Fail closed if deduplication storage unavailable; never affect payment.
          w.localStorage.setItem(key,String(now));
          // Keep measurement markers for 30 days (new checkout marker expires after 24h).
          for(let i=w.localStorage.length-1;i>=0;i--){const k=w.localStorage.key(i);if(k?.startsWith('acws_meta_sent_v2_')&&now-Number(w.localStorage.getItem(k))>30*86400000)w.localStorage.removeItem(k)}
          w.fbq(event.custom?'trackSingleCustom':'trackSingle',PIXEL_ID,event.name,event.params,{eventID});
          return true;
        };
        return w.navigator?.locks?.request?await w.navigator.locks.request(eventID,deliver):deliver();
      }catch{return false}
    }
    function startCheckout(kind,tier,price,option,sessionId){return sendOnce(checkoutEvent(kind,tier,price,option),sessionId,false);}
    function verifyPaid(data,pending,sessionId){return sendOnce(confirmedEvent(data,pending,sessionId),sessionId,true);}
    return Object.freeze({consented:allowed,refresh,startCheckout,verifyPaid});
  }
  return {confirmedEvent,checkoutEvent,consentValid,safePage,makeBrowser,CONSENT_KEY};
});
