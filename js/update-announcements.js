(function(){
'use strict';
const URL='https://wjqconzpvuzmnmzsyebw.supabase.co';
const KEY='sb_publishable_cvNBkrL518XOoQh_zcJIdA_iVvCpEkF';
let current=null,overlay=null,launcher=null;
function addStyles(){
 if(document.getElementById('siteUpdatesStyles'))return;
 const style=document.createElement('style');style.id='siteUpdatesStyles';
 style.textContent=`
 #siteUpdatesLauncher{position:fixed;left:15px;bottom:max(16px,env(safe-area-inset-bottom));z-index:900;background:linear-gradient(120deg,#1b3158,#294b79);color:#fff;border:1px solid #d5b879;border-radius:24px;padding:9px 14px;box-shadow:0 8px 24px #172b5230;font:700 12px Tahoma,Arial,sans-serif;cursor:pointer}
 #siteUpdatesLauncher .su-dot{display:inline-block;width:7px;height:7px;border-radius:50%;background:#e8c77f;margin-left:6px;box-shadow:0 0 0 3px #e8c77f25}
 #siteUpdatesOverlay{position:fixed;inset:0;z-index:3000;background:#101b32a8;display:flex;align-items:center;justify-content:center;padding:18px;font-family:Tahoma,Arial,sans-serif}
 #siteUpdatesCard{width:min(100%,480px);max-height:min(82vh,650px);overflow:auto;background:linear-gradient(150deg,#fff,#fbf8f1);border:1px solid #d8c18f;border-radius:22px;padding:22px;box-shadow:0 22px 70px #0004;color:#253047;direction:rtl;position:relative}
 #siteUpdatesCard .su-kicker{display:inline-block;color:#96733e;background:#f4ead4;border-radius:20px;padding:5px 10px;font-size:10px;font-weight:bold}
 #siteUpdatesCard h2{font-size:21px;color:#172b52;margin:12px 0 8px}
 #siteUpdatesCard .su-message{white-space:pre-line;font-size:13px;line-height:1.9;color:#596174}
 #siteUpdatesCard ul{padding-right:20px;margin:12px 0}
 #siteUpdatesCard li{font-size:12px;line-height:1.8;margin:5px 0;color:#35415a}
 #siteUpdatesCard .su-date{font-size:10px;color:#9299a7;margin-top:12px}
 #siteUpdatesCard .su-close{width:100%;border:0;border-radius:12px;background:linear-gradient(120deg,#172b52,#315486);color:#fff;padding:11px;margin-top:15px;font:700 13px Tahoma,Arial,sans-serif}
 #siteUpdatesCard .su-x{position:absolute;left:13px;top:10px;border:0;background:transparent;color:#7a8190;font-size:25px;cursor:pointer}
 `;document.head.appendChild(style);
}
function markSeen(){if(!current)return;try{localStorage.setItem('zawaj_seen_update_announcement',current.id||current.published_at||'latest')}catch(_){}if(launcher){const dot=launcher.querySelector('.su-dot');if(dot)dot.hidden=true;}}
function close(){if(overlay){overlay.remove();overlay=null;}markSeen();}
function show(){
 if(!current)return;addStyles();if(overlay)overlay.remove();
 overlay=document.createElement('div');overlay.id='siteUpdatesOverlay';overlay.setAttribute('role','dialog');overlay.setAttribute('aria-modal','true');overlay.setAttribute('aria-label','آخر تحديثات الموقع');
 const card=document.createElement('section');card.id='siteUpdatesCard';
 const x=document.createElement('button');x.className='su-x';x.type='button';x.textContent='×';x.setAttribute('aria-label','إغلاق');x.addEventListener('click',close);
 const kicker=document.createElement('span');kicker.className='su-kicker';kicker.textContent='✦ تحديث جديد في خطبة وزواج';
 const title=document.createElement('h2');title.textContent=current.title||'تحديث جديد';
 const message=document.createElement('p');message.className='su-message';message.textContent=current.message||'أضفنا تحسينات جديدة إلى الموقع.';
 const list=document.createElement('ul');(Array.isArray(current.features)?current.features:[]).forEach(feature=>{const li=document.createElement('li');li.textContent=feature;list.appendChild(li);});
 const date=document.createElement('div');date.className='su-date';date.textContent=current.published_at?new Date(current.published_at).toLocaleDateString('ar-SY'):'';
 const ok=document.createElement('button');ok.className='su-close';ok.type='button';ok.textContent='حسناً، فهمت';ok.addEventListener('click',close);
 card.append(x,kicker,title,message);if(list.children.length)card.appendChild(list);card.append(date,ok);overlay.appendChild(card);
 overlay.addEventListener('click',e=>{if(e.target===overlay)close();});document.body.appendChild(overlay);ok.focus();
}
async function init(){
 if(!window.supabase)return;
 try{
  const db=window.supabase.createClient(URL,KEY,{auth:{persistSession:false,autoRefreshToken:false,detectSessionInUrl:false,storageKey:'zawaj-announcement-public'}});
  const {data,error}=await db.from('marriage_admin_settings').select('setting_value').eq('setting_key','latest_update_announcement').maybeSingle();
  if(error||!data?.setting_value)return;
  current=JSON.parse(data.setting_value);if(!current||!current.title)return;
  addStyles();
  launcher=document.createElement('button');launcher.id='siteUpdatesLauncher';launcher.type='button';
  const dot=document.createElement('span');dot.className='su-dot';dot.setAttribute('aria-hidden','true');
  const label=document.createElement('span');label.textContent='آخر التحديثات';
  launcher.append(dot,label);launcher.addEventListener('click',show);document.body.appendChild(launcher);
  let seen='';try{seen=localStorage.getItem('zawaj_seen_update_announcement')||''}catch(_){}
  if(seen===(current.id||current.published_at||'latest'))dot.hidden=true;else show();
 }catch(e){console.warn('تعذر تحميل رسالة التحديث:',e);}
}
window.addEventListener('load',init,{once:true});
})();