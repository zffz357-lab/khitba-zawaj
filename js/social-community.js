(() => {
'use strict';
const $=id=>document.getElementById(id);
const esc=v=>String(v??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const fmt=v=>new Date(v).toLocaleString('ar-SY',{dateStyle:'medium',timeStyle:'short'});
let settings=null,isVip=false,trialActive=false,socialTestMode=false,vipFeatures={},vipTier='silver',posts=[],stories=[],profiles={},profileCosmetics={},liked=new Set(),followed=new Set(),friendStates={},mediaUrls={},profileAvatarUrls={},lastInteraction=Date.now(),heartbeat=null,busy=false,postCooldownUntil=0,stagedMedia=null,uploadingMedia=false,mediaUploadXhr=null,mediaSelectionToken=0;

/* Gentle social UI sounds and micro-interactions (Web Audio; no external audio files). */
let scAudioContext=null,scFeedVideoObserver=null,scActiveFeedVideo=null,scSoundEnabledThisVisit=false;
function updateFeedSoundButton(video,button){
 if(!button)return;
 if(scSoundEnabledThisVisit){
  button.hidden=true;button.style.setProperty('display','none','important');button.setAttribute('aria-hidden','true');return;
 }
 button.hidden=false;button.style.setProperty('display','grid','important');button.removeAttribute('aria-hidden');
 button.textContent='🔇';button.setAttribute('aria-label','تشغيل الصوت');button.setAttribute('title','تشغيل الصوت');
 button.setAttribute('aria-pressed','false');button.classList.remove('is-sound-on');
}
function pauseFeedVideo(video){
 if(!video)return;
 video.pause();
 updateFeedSoundButton(video,video.closest('.sc-feed-video')?.querySelector('[data-video-sound]'));
}
function muteAndPauseFeedVideo(video){
 if(!video)return;
 video.muted=true;video.defaultMuted=true;video.setAttribute('muted','');video.volume=0;
 video.pause();
 updateFeedSoundButton(video,video.closest('.sc-feed-video')?.querySelector('[data-video-sound]'));
}
function stopCommunityVideos(){
 if(scFeedVideoObserver){scFeedVideoObserver.disconnect();scFeedVideoObserver=null;}
 document.querySelectorAll('#socialCommunity .sc-feed-video video').forEach(muteAndPauseFeedVideo);
 scActiveFeedVideo=null;
}
function setupCommunityVideoAutoplay(){
 if(scFeedVideoObserver){scFeedVideoObserver.disconnect();scFeedVideoObserver=null;}
 const videos=[...document.querySelectorAll('#socialCommunity .sc-feed-video video')];
 videos.forEach(v=>{
  v.muted=!scSoundEnabledThisVisit;v.defaultMuted=!scSoundEnabledThisVisit;v.volume=scSoundEnabledThisVisit?1:0;
  if(scSoundEnabledThisVisit)v.removeAttribute('muted');else v.setAttribute('muted','');
  v.playsInline=true;v.setAttribute('playsinline','');v.autoplay=true;v.controls=false;v.preload='metadata';
  updateFeedSoundButton(v,v.closest('.sc-feed-video')?.querySelector('[data-video-sound]'));
 });
 document.querySelectorAll('#socialCommunity [data-video-sound]').forEach(btn=>{
  btn.type='button';
  btn.onclick=(event)=>{
   event.preventDefault();event.stopPropagation();
   const video=btn.closest('.sc-feed-video')?.querySelector('video');if(!video||scSoundEnabledThisVisit)return;
   scSoundEnabledThisVisit=true;
   document.querySelectorAll('#socialCommunity .sc-feed-video video').forEach(other=>{
    other.muted=false;other.defaultMuted=false;other.volume=1;other.removeAttribute('muted');
    updateFeedSoundButton(other,other.closest('.sc-feed-video')?.querySelector('[data-video-sound]'));
   });
   scActiveFeedVideo=video;
   if(video.paused)video.play().catch(()=>{});
  };
 });
 if(!videos.length||!('IntersectionObserver' in window))return;
 const root=$('socialCommunity');
 scFeedVideoObserver=new IntersectionObserver(entries=>{
  const visible=entries.filter(e=>e.isIntersecting&&e.intersectionRatio>=.62).sort((a,b)=>b.intersectionRatio-a.intersectionRatio)[0];
  if(visible){
   const next=visible.target;
   if(scActiveFeedVideo&&scActiveFeedVideo!==next)pauseFeedVideo(scActiveFeedVideo);
   document.querySelectorAll('#socialCommunity .sc-feed-video video').forEach(other=>{if(other!==next&&other!==scActiveFeedVideo)pauseFeedVideo(other);});
   scActiveFeedVideo=next;
   next.muted=!scSoundEnabledThisVisit;next.defaultMuted=!scSoundEnabledThisVisit;next.volume=scSoundEnabledThisVisit?1:0;
   if(scSoundEnabledThisVisit)next.removeAttribute('muted');else next.setAttribute('muted','');
   updateFeedSoundButton(next,next.closest('.sc-feed-video')?.querySelector('[data-video-sound]'));
   next.play().catch(()=>{});
  }
  entries.forEach(e=>{
   if(e.target===scActiveFeedVideo&&(!e.isIntersecting||e.intersectionRatio<.2)){
    pauseFeedVideo(e.target);scActiveFeedVideo=null;
   }
  });
 },{root,threshold:[0,.2,.4,.62,.8,1]});
 videos.forEach(v=>scFeedVideoObserver.observe(v));
}
function scSound(kind,target){
 try{
  const Audio=window.AudioContext||window.webkitAudioContext;if(!Audio)return;
  if(!scAudioContext)scAudioContext=new Audio();
  const ctx=scAudioContext;if(ctx.state==='suspended')ctx.resume().catch(()=>{});
  const patterns={
   like:[[523,0,.09],[659,.07,.11],[784,.15,.17]],unlike:[[392,0,.12],[330,.07,.13]],
   comment:[[587,0,.08],[740,.08,.12]],publish:[[523,0,.1],[659,.09,.11],[784,.18,.12],[1047,.28,.2]],
   story:[[587,0,.1],[740,.09,.1],[880,.18,.12],[1175,.29,.2]],
   follow:[[587,0,.08],[784,.09,.15]],send:[[494,0,.09],[587,.09,.09],[740,.18,.16]],
   gift:[[659,0,.1],[784,.1,.11],[988,.2,.13],[1318,.31,.22]]
  };
  (patterns[kind]||patterns.comment).forEach(([freq,delay,duration])=>{
   const start=ctx.currentTime+delay;
   [['sine',1,.035],['triangle',2,.009]].forEach(([wave,mult,volume])=>{
    const osc=ctx.createOscillator(),gain=ctx.createGain(),filter=ctx.createBiquadFilter();
    osc.type=wave;osc.frequency.setValueAtTime(freq*mult,start);
    osc.frequency.exponentialRampToValueAtTime(freq*mult*1.012,start+duration*.55);
    filter.type='lowpass';filter.frequency.setValueAtTime(2600,start);
    gain.gain.setValueAtTime(.0001,start);gain.gain.exponentialRampToValueAtTime(volume,start+.014);
    gain.gain.exponentialRampToValueAtTime(.0001,start+duration);
    osc.connect(filter);filter.connect(gain);gain.connect(ctx.destination);
    osc.start(start);osc.stop(start+duration+.03);
   });
  });
  if(target)scFx(target,'sc-tap-feedback');
 }catch(e){}
}
function scFx(target,className){
 if(!target)return;target.classList.remove(className);void target.offsetWidth;target.classList.add(className);
 window.setTimeout(()=>target.classList.remove(className),850);
}

function shell(){
 const launch=$('online-teaser');if(!launch||$('socialCommunity'))return;
 launch.classList.add('social-community-launch');
 const app=document.createElement('section');app.id='socialCommunity';app.className='social-community-section';app.hidden=true;
 app.innerHTML=[
 '<div class="sc-topline"><span class="sc-kicker"><i></i> مساحة الأعضاء</span><span class="sc-live-mark">zawajbook</span></div>',
 '<div class="sc-heading"><div><h2 class="sc-brand"><span>زواج</span> <em>بوك</em></h2><p>مساحتك الخاصة للتواصل والتعارف باحترام.</p><small class="sc-brand-en">zawajbook</small></div><div class="sc-heading-mark">✧</div></div>',
 '<div id="scGate" class="sc-gate"><div class="sc-gate-brand"><span>زواج</span> <em>بوك</em><small>zawajbook</small></div><div class="sc-gate-symbol">✧</div><b>أهلاً بك في زواج بوك</b><p>تصفّح اللحظات والمنشورات، وتعرّف إلى أعضاء المجتمع ضمن مساحة تحترم الخصوصية.</p><button class="sc-gold-btn" id="scLogin" type="button">دخول إلى زواج بوك <span>←</span></button><button class="sc-icon-btn" id="scGateBack" type="button">العودة للموقع</button><div class="sc-gate-foot">مساحة خاصة بالأعضاء</div></div>',
 '<div id="scApp" hidden><div class="sc-toolbar"><div class="sc-toolbar-copy"><b class="sc-toolbar-brand"><span>زواج</span> <em>بوك</em></b><small id="scEntitlement">عضويتك في زواج بوك</small></div><div class="sc-toolbar-actions"><button class="sc-icon-btn" id="scBack" type="button">رجوع للموقع</button><button class="sc-icon-btn" id="scNotifications" type="button">الإشعارات<i id="scUnreadDot" hidden></i></button><div class="sc-account-menu-wrap"><button class="sc-icon-btn sc-account-trigger" id="scAccountMenuToggle" type="button" aria-expanded="false" aria-controls="scAccountMenu">حسابي ▾</button><div class="sc-account-menu" id="scAccountMenu" hidden><button type="button" data-account-action="profile">ملفي الشخصي</button><button type="button" data-account-action="info">معلوماتي وخصوصيتي</button><button type="button" data-account-action="cabinet">مقتنياتي وإنجازاتي</button><button type="button" data-account-action="friends">طلبات الصداقة</button><button type="button" data-account-action="messages">الرسائل الخاصة</button><button type="button" data-account-action="wheel" id="scWomenWheelEntry">🎁 عجلة هدية VIP للنساء</button><button type="button" data-account-action="stories">القصص واللحظات</button><button type="button" data-account-action="search">البحث المتقدم · VIP</button></div></div></div></div>',
 '<div class="sc-stories-wrap"><div class="sc-subtitle"><b>اللحظات</b><small>تختفي الستوري بعد 12 ساعة</small></div><div class="sc-stories" id="scStories"></div></div>',
 '<div class="sc-composer" id="scComposer"><div class="sc-composer-head"><span class="sc-avatar sc-own-avatar" id="scOwnAvatar" title="اضغط لعرض ستوريتك">♡</span><label class="sc-avatar-upload" for="scAvatarFile">＋ أضف صورتك</label><input id="scAvatarFile" type="file" accept="image/*" hidden><div><b>شارك لحظة من يومك</b><small>كلمة جميلة قد تفتح باب تعارف محترم</small></div><span class="sc-composer-spark">✦</span></div>',
 '<textarea id="scPostBody" rows="3" maxlength="2000" placeholder="بماذا تفكر اليوم؟ اكتب شيئاً لطيفاً..."></textarea><div class="sc-composer-bottom"><div class="sc-compose-tools"><label class="sc-upload-btn" for="scMedia">＋ صورة أو فيديو'+(featureOpen('publish_media')?'':' · VIP')+'</label><input id="scMedia" type="file" accept="image/*,video/*" hidden><label class="sc-story-toggle"><input type="checkbox" id="scAsStory"><span>نشر كستوري</span></label></div><span id="scPublishHome"></span><button class="sc-gold-btn" id="scPublish" type="button">نشر ✦</button></div><div class="sc-media-preview" id="scMediaPreview" hidden></div><small class="sc-compose-hint" id="scComposeHint"></small></div>',
 '<div class="sc-feed-head"><div><span class="sc-eyebrow">من المجتمع</span><h3>آخر المنشورات</h3></div><button class="sc-refresh" id="scRefresh" type="button">↻ تحديث</button></div><div class="sc-feed" id="scFeed"><div class="sc-loading">جارٍ تجهيز المجتمع...</div></div></div>',
 '<div class="sc-footer-note">✧ الاحترام والخصوصية أساس كل تفاعل ✧</div>'
 ].join('');
 let communityClosedTimer=null;
 function showCommunityClosed(state){
  if(communityClosedTimer){clearInterval(communityClosedTimer);communityClosedTimer=null}
  const modal=document.createElement('div');modal.className='sc-dialog-backdrop sc-coming-soon-backdrop';
  const release=state?.release_at?new Date(state.release_at).getTime():0;
  modal.innerHTML='<div class="sc-dialog sc-coming-soon-card"><button class="sc-dialog-close" type="button">×</button><div class="sc-coming-soon-logo">زواج <em>بوك</em></div><span class="sc-profile-label">قريباً جداً</span><h2>نستعد لافتتاح زواج بوك</h2><p>'+esc(state?.teaser||'زواج بوك يستعد لاستقبالكم. نلتقي قريباً!')+'</p><div id="scCommunityCountdown" class="sc-coming-soon-countdown"></div><button class="sc-gold-btn" id="scCommunityReturn" type="button">العودة إلى الموقع</button></div>';
  document.body.appendChild(modal);
  const countdown=modal.querySelector('#scCommunityCountdown');
  const update=()=>{if(!release){countdown.textContent='سيتم الإعلان عن موعد الافتتاح قريباً.';return}const left=release-Date.now();if(left<=0){countdown.textContent='الافتتاح قريباً جداً';return}const days=Math.floor(left/86400000),hours=Math.floor(left%86400000/3600000),mins=Math.floor(left%3600000/60000),secs=Math.floor(left%60000/1000);countdown.textContent=(days?days+' يوم · ':'')+hours+' ساعة · '+mins+' دقيقة · '+secs+' ثانية'};
  update();if(release>Date.now())communityClosedTimer=setInterval(update,1000);
  const close=()=>{if(communityClosedTimer){clearInterval(communityClosedTimer);communityClosedTimer=null}modal.remove();closeCommunity()};
  modal.querySelector('.sc-dialog-close').onclick=close;modal.querySelector('#scCommunityReturn').onclick=close;modal.onclick=e=>{if(e.target===modal)close()};
 }
 async function openCommunity(){
  if(!await waitForApp()){toast('تعذر الاتصال بالموقع حالياً. حاول مجدداً.');return}
  const button=launch.querySelector('#scOpenCommunity'),originalButtonText=button?.dataset.defaultLabel||button?.textContent||'ادخل إلى زواج بوك';if(button){button.dataset.defaultLabel=originalButtonText;button.disabled=true;button.textContent='جارٍ التحقق...'}
  const {data:launchState,error}=await marriageDB.from('marriage_social_launch_settings').select('community_enabled,release_at,teaser').eq('id',true).maybeSingle();
  if(button){button.disabled=false;button.textContent=originalButtonText}
  if(error){toast('تعذر التحقق من حالة زواج بوك. حاول مجدداً.');return}
  const badge=launch.querySelector('.online-coming-badge');
  if(launchState&&launchState.community_enabled===false){
   launch.classList.add('is-coming-soon');if(badge)badge.textContent='قريباً';if(button)button.textContent='تابع موعد الافتتاح';
   if(location.hash==='#community')history.replaceState(null,'',location.pathname+location.search);
   showCommunityClosed(launchState);return;
  }
  launch.classList.remove('is-coming-soon');if(badge)badge.textContent='متاح للأعضاء';if(button)button.textContent=originalButtonText;
  launch.hidden=true;app.hidden=false;document.body.classList.add('sc-community-open');
  if(location.hash!=='#community')history.pushState({community:true},'',location.pathname+location.search+'#community');
  window.scrollTo(0,0);
 }
 function closeCommunity(){
  stopCommunityVideos();app.hidden=true;launch.hidden=false;document.body.classList.remove('sc-community-open');
  if(location.hash==='#community')history.replaceState(null,'',location.pathname+location.search);
  window.scrollTo(0,Math.max(0,launch.getBoundingClientRect().top+window.scrollY-24));
 }
 launch.querySelector('#scOpenCommunity')?.addEventListener('click',()=>void openCommunity());
 app.querySelector('#scBack').onclick=closeCommunity;app.querySelector('#scGateBack').onclick=closeCommunity;
 launch.after(app);
 async function syncCommunityLaunchBadge(){
  if(!await waitForApp())return;
  const {data:state,error}=await marriageDB.from('marriage_social_launch_settings').select('community_enabled,release_at,teaser').eq('id',true).maybeSingle();
  if(error||!state)return;
  const badge=launch.querySelector('.online-coming-badge'),button=launch.querySelector('#scOpenCommunity');
  if(button&&!button.dataset.defaultLabel)button.dataset.defaultLabel=button.textContent;
  if(state.community_enabled===false){launch.classList.add('is-coming-soon');if(badge)badge.textContent='قريباً';if(button)button.textContent='تابع موعد الافتتاح'}
  else{launch.classList.remove('is-coming-soon');if(badge)badge.textContent='متاح للأعضاء';if(button)button.textContent=button.dataset.defaultLabel||'دخول زواج بوك'}
 }
 void syncCommunityLaunchBadge();
 window.addEventListener('hashchange',()=>{if(location.hash==='#community'){void openCommunity()}else if(!app.hidden){stopCommunityVideos();app.hidden=true;launch.hidden=false;document.body.classList.remove('sc-community-open')}});
 if(location.hash==='#community')void openCommunity();
 $('scLogin').onclick=()=>window.openModal?.('loginModal');$('scRefresh').onclick=loadCommunity;$('scPublish').onclick=publish;$('scMedia').onchange=previewMedia;$('scAvatarFile').onchange=uploadOwnAvatar;$('scOwnAvatar').onclick=()=>{const groups=new Map();stories.forEach(x=>{if(!groups.has(x.author_id))groups.set(x.author_id,[]);groups.get(x.author_id).push(x)});const ordered=[];groups.forEach(list=>ordered.push(...list));const own=ordered.findIndex(x=>x.author_id===marriageUser?.id);if(own>=0)openStory(own);else $('scAvatarFile').click()};
 $('scNotifications').onclick=showNotifications;const accountToggle=$('scAccountMenuToggle'),accountMenu=$('scAccountMenu');accountToggle.onclick=()=>{const open=accountMenu.hidden;accountMenu.hidden=!open;accountToggle.setAttribute('aria-expanded',String(open))};accountMenu.querySelectorAll('[data-account-action]').forEach(item=>item.onclick=()=>{const action=item.dataset.accountAction;accountMenu.hidden=true;accountToggle.setAttribute('aria-expanded','false');if(action==='profile')showProfile(marriageUser.id);else if(action==='info')showMyProfileEditor();else if(action==='cabinet')showCabinet();else if(action==='stories')document.getElementById('scStories')?.scrollIntoView({behavior:'smooth',block:'center'});else if(action==='search')showAdvancedSearch();else if(action==='friends')showFriendsCenter();else if(action==='messages')showPrivateInbox();else if(action==='wheel')showWomenWheel()});document.addEventListener('click',event=>{if(!event.target.closest('.sc-account-menu-wrap')){accountMenu.hidden=true;accountToggle.setAttribute('aria-expanded','false')}});
 $('scAsStory').onchange=()=>{if($('scAsStory').checked&&!featureOpen('stories')){$('scAsStory').checked=false;vipNotice('نشر الستوري');return}$('scComposeHint').textContent=$('scAsStory').checked?'الستوري تختفي تلقائياً بعد 12 ساعة.':'المنشور يبقى ظاهراً حتى حذفه أو إخفائه.';refreshPostLimit()};
}
async function waitForApp(){let t=Date.now();while(Date.now()-t<18000){if(typeof marriageDB!=='undefined'&&marriageDB)return true;await new Promise(r=>setTimeout(r,150))}return false}
let activeUserId=null,authWatcherReady=false,socialChannel=null;
async function activateForCurrentUser(){
 if(marriageUser&&!marriageMember){const waitStart=Date.now();while(!marriageMember&&Date.now()-waitStart<5000)await new Promise(r=>setTimeout(r,150))}
 if(!marriageUser||!marriageMember||marriageMember.status!=='approved'){
  activeUserId=null;if(heartbeat){clearInterval(heartbeat);heartbeat=null}
  if(socialChannel){try{marriageDB.removeChannel(socialChannel)}catch(e){}socialChannel=null}
  showGate();return;
 }
 if(activeUserId===marriageUser.id)return;
 activeUserId=marriageUser.id;$('scGate').hidden=true;$('scApp').hidden=false;$('socialCommunity').classList.add('sc-member-view');
 await loadEntitlements();await loadCommunity();startActivity();
 if(socialChannel){try{marriageDB.removeChannel(socialChannel)}catch(e){}}
 socialChannel=marriageDB.channel('social-notifications-'+marriageUser.id).on('postgres_changes',{event:'INSERT',schema:'public',table:'marriage_social_notifications',filter:'recipient_id=eq.'+marriageUser.id},refreshUnread).on('postgres_changes',{event:'INSERT',schema:'public',table:'marriage_social_posts',filter:'post_type=eq.post'},()=>loadCommunity()).subscribe();
 refreshUnread();
}
async function init(){
 shell();window.__socialCommunityShellReady=true;window.dispatchEvent(new Event('social-community-shell-ready'));if(!await waitForApp())return;
 if(!authWatcherReady){
  authWatcherReady=true;
  marriageDB.auth.onAuthStateChange((event)=>{
   if(event==='SIGNED_OUT'){activeUserId=null;setTimeout(()=>activateForCurrentUser(),100);return}
   if(event==='SIGNED_IN'||event==='INITIAL_SESSION')setTimeout(()=>activateForCurrentUser(),400);
  });
 }
 let t=Date.now();while(Date.now()-t<12000&&!marriageUser)await new Promise(r=>setTimeout(r,200));
 await activateForCurrentUser();
}
function showGate(){
 $('socialCommunity').classList.remove('sc-member-view');$('scGate').hidden=false;$('scApp').hidden=true;
 if(marriageUser&&marriageMember?.status!=='approved'){$('scGate').querySelector('b').textContent='حسابك بانتظار اعتماد الإدارة';$('scGate').querySelector('p').textContent='يظهر المجتمع للأعضاء الذين تمت الموافقة على عضويتهم فقط.';$('scLogin').hidden=true}
}
function featureOpen(name){if(socialTestMode)return true;if(settings?.feature_flags&&Object.prototype.hasOwnProperty.call(settings.feature_flags,name)&&settings.feature_flags[name]===false)return false;const trialable=['publish_media','stories','follow'];if(trialable.includes(name))return trialActive||(isVip&&vipFeatures[name]!==false);const vipOnly=['browse_profiles','profile_visitors','vip_profile_details','view_vip_listings','advanced_search','priority_profile','exclusive_cosmetics'];if(vipOnly.includes(name))return isVip&&vipFeatures[name]!==false;if(!settings?.feature_flags?.[name])return false;return trialActive||(isVip&&vipFeatures[name]!==false)}
function vipNotice(feature){
 const modal=document.createElement('div');modal.className='sc-dialog-backdrop sc-vip-upsell-backdrop';
 modal.innerHTML='<div class="sc-dialog sc-vip-upsell"><button class="sc-dialog-close" type="button">×</button><div class="sc-vip-upsell-mark">VIP ✦</div><h3>افتح تجربة زواج بوك الكاملة</h3><p>ميزة «'+esc(feature)+'» متاحة ضمن باقات VIP. فعّل باقتك واستمتع بتصفح أوسع وميزات أكثر.</p><button class="sc-gold-btn" id="scVipExplore" type="button">استعرض باقات VIP</button><button class="sc-vip-later" type="button">لاحقاً</button></div>';
 document.body.appendChild(modal);
 const close=()=>modal.remove();modal.querySelector('.sc-dialog-close').onclick=close;modal.querySelector('.sc-vip-later').onclick=close;modal.onclick=e=>{if(e.target===modal)close()};
 modal.querySelector('#scVipExplore').onclick=()=>{close();document.querySelector('#socialCommunity #scBack')?.click();if(typeof window.openModal==='function')window.openModal('vipModal');else toast('افتح قسم باقات VIP من الصفحة الرئيسية.')};
}
async function loadEntitlements(){
 const {data:s}=await marriageDB.from('marriage_social_settings').select('*').eq('id',true).maybeSingle();settings=s||{};
 const now=Date.now();trialActive=!!settings.trial_enabled&&now>=new Date(settings.trial_started_at).getTime()&&now<new Date(settings.trial_ends_at).getTime();
 const nowIso=new Date().toISOString();
 const [{data:subs},{data:testMode}]=await Promise.all([marriageDB.from('marriage_vip_subscriptions').select('id,package_id').eq('user_id',marriageUser.id).eq('active',true).in('payment_status',['paid','waived']).lte('starts_at',nowIso).gt('ends_at',nowIso),marriageDB.rpc('marriage_social_is_test_mode')]);socialTestMode=!!testMode;
 const activeSubs=subs||[],packageIds=[...new Set(activeSubs.map(x=>x.package_id).filter(Boolean))];vipFeatures={};vipTier='silver';
 if(packageIds.length){
  const {data:plans,error:plansError}=await marriageDB.from('marriage_vip_packages').select('tier,feature_flags').in('id',packageIds);
  if(plansError||!plans?.length){vipFeatures={publish_text:false,publish_media:false,stories:false,comments:false,follow:false,browse_profiles:false,profile_visitors:false,vip_profile_details:false,view_vip_listings:false,advanced_search:false,priority_profile:false,exclusive_cosmetics:false};}
  else{const rank={silver:1,gold:2,royal:3};for(const plan of plans){if((rank[plan.tier]||0)>(rank[vipTier]||0))vipTier=plan.tier;for(const [key,value] of Object.entries(plan.feature_flags||{})){vipFeatures[key]=!!vipFeatures[key]||value===true;}}}
 }
 isVip=!!activeSubs.length;const open=featureOpen('publish_text')||featureOpen('publish_media')||featureOpen('stories');
 $('scEntitlement').textContent=socialTestMode?'صلاحيات اختبار مؤقتة لحسابك':isVip?'عضوية VIP '+({silver:'فضية',gold:'ذهبية',royal:'ملكية'}[vipTier]||'فعّالة')+' · مزايا باقتك متاحة':trialActive?'عضوية مجانية · التصفح والإعجاب متاحان، والميزات المميزة لـ VIP':'عضوية مجانية · 5 إعجابات يومياً · طلبا تعارف أسبوعياً';
 $('scComposeHint').textContent=socialTestMode?'وضع الاختبار المؤقت مفعل لحسابك.':isVip?'عضوية VIP فعّالة: '+(vipTier==='silver'?'10 تعليقات و4 طلبات صداقة يومياً.':vipTier==='gold'?'20 تعليقاً و7 طلبات صداقة يومياً، مع عرض إعجابات الرجال فقط.':'تعليقات وطلبات صداقة بلا حد، مع عرض إعجابات الرجال والنساء.'):'يمكنك التصفح والإعجاب 5 مرات يومياً وإرسال طلبَي تعارف أسبوعياً. التعليقات والصداقة والمراسلة الخاصة تتطلب VIP.';
 $('scComposer').classList.toggle('sc-locked',!open);$('scPublish').disabled=false;$('scMedia').disabled=false;document.querySelector('label[for="scMedia"]')?.classList.remove('sc-disabled');$('scAsStory').disabled=false;
 $('scOwnAvatar').textContent=marriageMember.gender==='female'?'♡':'✦';const wheelEntry=$('scWomenWheelEntry');if(wheelEntry)wheelEntry.hidden=marriageMember?.gender!=='female';
 const {data:p}=await marriageDB.from('marriage_member_profiles').select('nickname,avatar').eq('user_id',marriageUser.id).maybeSingle();
 if(p?.avatar){const ownSrc=profileAvatarUrls[marriageUser.id]||(String(p.avatar).startsWith('http')?p.avatar:'');if(ownSrc)$('scOwnAvatar').innerHTML='<img alt="صورتك الشخصية" src="'+esc(ownSrc)+'">';else $('scOwnAvatar').textContent=marriageMember.gender==='female'?'♡':'✦';}
}
async function loadCommunity(){
 if(!marriageUser||busy)return;const host=$('scFeed');host.innerHTML='<div class="sc-loading">جارٍ تحديث المجتمع...</div>';
 const [p,s]=await Promise.all([
 marriageDB.from('marriage_social_posts').select('id,author_id,body,media_path,media_type,created_at').eq('post_type','post').eq('status','published').order('created_at',{ascending:false}).limit(30),
 marriageDB.from('marriage_social_posts').select('id,author_id,body,media_path,media_type,created_at,expires_at').eq('post_type','story').eq('status','published').gt('expires_at',new Date().toISOString()).order('created_at',{ascending:false}).limit(60)
 ]);
 if(p.error){host.innerHTML='<div class="sc-error">تعذر تحميل المجتمع حالياً. '+esc(p.error.message)+'</div>';return}
 posts=p.data||[];stories=s.data||[];const ids=[...new Set([...posts,...stories].map(x=>x.author_id).concat([marriageUser.id]))];profiles={};profileCosmetics={};liked=new Set();followed=new Set();mediaUrls={};profileAvatarUrls={};
 if(ids.length){
  const [cosmetics,pr,publicProfiles,stats,fr,fs]=await Promise.all([
   marriageDB.rpc('marriage_social_get_public_cosmetics_batch',{p_user_ids:ids}),
   marriageDB.from('marriage_member_profiles').select('user_id,nickname,avatar').in('user_id',ids),
   marriageDB.rpc('marriage_social_get_public_profiles',{p_user_ids:ids}),
   marriageDB.rpc('marriage_social_get_post_stats',{p_post_ids:posts.map(x=>x.id)}),
   marriageDB.from('marriage_social_follows').select('followed_id').eq('follower_id',marriageUser.id).in('followed_id',ids),
   marriageDB.rpc('marriage_social_get_friend_states',{p_user_ids:ids})
  ]);
  profileCosmetics=cosmetics.data||{};friendStates=fs.data||{};
  (pr.data||[]).forEach(x=>profiles[x.user_id]={...x});Object.entries(publicProfiles.data||{}).forEach(([uid,m])=>profiles[uid]={...(profiles[uid]||{}),gender:m.gender,joined:m.joined});
  const statRows=stats.data||[],likeTotals={},commentTotals={};
  statRows.forEach(x=>{likeTotals[x.post_id]=Number(x.like_count||0);commentTotals[x.post_id]=Number(x.comment_count||0);if(x.liked_by_me)liked.add(x.post_id)});
  (fr.data||[]).forEach(x=>followed.add(x.followed_id));
  if(posts.length>5){const newest=posts.slice(0,5),older=posts.slice(5),tie=new Map(older.map(x=>[x.id,Math.random()]));older.sort((a,b)=>((likeTotals[b.id]||0)+2*(commentTotals[b.id]||0))-((likeTotals[a.id]||0)+2*(commentTotals[a.id]||0))||(tie.get(b.id)-tie.get(a.id)));posts=[...newest,...older];}
  const paths=[...new Set([...posts,...stories].map(x=>x.media_path).filter(Boolean))];
  if(paths.length){
   const {data,error}=await marriageDB.storage.from('marriage-social-media').createSignedUrls(paths,3600);
   if(!error)(data||[]).forEach(item=>{if(item.path&&item.signedUrl)mediaUrls[item.path]=item.signedUrl});
  }
  const avatarEntries=Object.entries(profiles).filter(([uid,x])=>x.avatar&&String(x.avatar).includes('/avatars/'));
  const avatarPaths=[...new Set(avatarEntries.map(([,x])=>x.avatar))];
  if(avatarPaths.length){
   const {data,error}=await marriageDB.storage.from('marriage-social-media').createSignedUrls(avatarPaths,3600);
   if(!error){const byPath=new Map((data||[]).filter(x=>x.path&&x.signedUrl).map(x=>[x.path,x.signedUrl]));avatarEntries.forEach(([uid,x])=>{const signed=byPath.get(x.avatar);if(signed)profileAvatarUrls[uid]=signed})}
  }
  $('scOwnAvatar').innerHTML=author(marriageUser.id).avatar;
 }
 renderStories();renderFeed();bindImageViewer(document.querySelector('#socialCommunity'));refreshPostLimit();
}
function author(id){
  const p=profiles[id]||{},name=p.nickname||'عضو المجتمع',cos=profileCosmetics[id]||[];
  const byCategory=category=>cos.find(x=>x.category===category)||null;
  const frameItem=byCategory('avatar_frame'),nameItem=byCategory('name_color'),glowItem=byCategory('glow'),crownItem=byCategory('crown'),badgeItem=byCategory('badge'),titleItem=byCategory('title');
  const toneOf=(item,fallback='')=>{
   const v=item?.visual||{},raw=String(v.tone||v.frame||v.crown||v.glow||'').toLowerCase();
   if(['royal','gold','silver','blue','emerald','rose','midnight'].includes(raw))return raw;
   const code=String(item?.code||'').toLowerCase();
   return ['royal','gold','silver','blue','emerald','rose','midnight'].find(t=>code.includes(t))||fallback;
  };
  const frameTone=toneOf(frameItem,'gold'),nameTone=toneOf(glowItem,toneOf(nameItem,'custom'));
  const rawColor=String(nameItem?.visual?.color||''),nameColor=/^#[0-9a-f]{6}$/i.test(rawColor)?rawColor:'';
  const nameGlow=!!glowItem||!!nameItem?.visual?.glow;
  const crownTone=toneOf(crownItem,'gold'),crownSymbol=crownTone==='royal'?'♛':crownTone==='silver'?'♕':'♛';
  const badgeLabel=badgeItem?.visual?.badge==='veteran'?'مخضرم':badgeItem?.name||'';
  const titleLabel=String(titleItem?.visual?.title||titleItem?.name||'');
  const avatarSrc=profileAvatarUrls[id]||(p.avatar&&String(p.avatar).startsWith('http')?p.avatar:'');
  return {name,gender:p.gender==='female'?'عضوة':'عضو',joined:p.joined,
   avatar:avatarSrc?'<img alt="" src="'+esc(avatarSrc)+'">':(p.avatar&&!String(p.avatar).includes('/')?esc(p.avatar):esc(name.charAt(0)||'♡')),
   nameColor,nameTone,nameGlow,frame:!!frameItem,frameTone,crown:!!crownItem,crownTone,crownSymbol,
   badgeLabel,titleLabel,cosmetics:cos};
 }
 function nameMarkup(a){
  const style=a.nameColor?' style="--sc-name-color:'+a.nameColor+'"':'';
  return (a.crown?'<span class="sc-crown sc-crown-'+a.crownTone+'" aria-label="تاج '+a.crownTone+'">'+a.crownSymbol+'</span>':'')+
   '<span class="sc-name-text"'+style+'>'+esc(a.name)+'</span>'+
   (a.badgeLabel?'<span class="sc-name-insignia sc-name-badge">✦ '+esc(a.badgeLabel)+'</span>':'')+
   (a.titleLabel?'<span class="sc-name-insignia sc-name-title">'+esc(a.titleLabel)+'</span>':'');
 }
 function nameAttrs(a,extraClass){
  const tone=['royal','gold','silver','blue','emerald','rose','midnight','custom'].includes(a.nameTone)?a.nameTone:'custom';
  const classes=[a.nameGlow?'sc-name-glow':'','sc-name-tone-'+tone,extraClass||''].filter(Boolean).join(' ');
  return classes?' class="'+classes+'"':'';
 }
 function frameAttrs(a){return a.frame?' sc-avatar-frame sc-frame-'+a.frameTone:''}
 function renderStories(){
 const host=$('scStories'),own=author(marriageUser.id),ownStory=stories.some(x=>x.author_id===marriageUser.id),ownAvatar=$('scOwnAvatar');if(ownAvatar){ownAvatar.classList.toggle('has-story',ownStory);ownAvatar.classList.toggle('sc-avatar-frame',own.frame);['royal','gold','silver'].forEach(t=>ownAvatar.classList.toggle('sc-frame-'+t,own.frameTone===t));ownAvatar.innerHTML=own.avatar;}let html='<button class="sc-story-add" id="scStoryAdd" type="button"><span class="sc-story-avatar'+frameAttrs(own)+(ownStory?' has-story':'')+'">'+own.avatar+'</span><b>أضف لحظتك'+(featureOpen('stories')?'':' · VIP')+'</b><small>＋</small></button>'; 
 const groups=new Map();stories.forEach(s=>{if(!groups.has(s.author_id))groups.set(s.author_id,[]);groups.get(s.author_id).push(s)});
 let start=0;for(const [uid,list] of groups){const a=author(uid);html+='<button class="sc-story-card" data-story-index="'+start+'" type="button"><span class="sc-story-avatar has-story'+frameAttrs(a)+'">'+a.avatar+'</span><b'+nameAttrs(a)+'>'+nameMarkup(a)+'</b><small>'+list.length+' لحظة</small></button>';start+=list.length}
 host.innerHTML=html;$('scStoryAdd').onclick=()=>{if(!featureOpen('stories')){vipNotice('نشر الستوري');return}$('scAsStory').checked=true;refreshPostLimit();$('scPostBody').focus();$('scComposer').scrollIntoView({behavior:'smooth',block:'center'})};
 host.querySelectorAll('[data-story-index]').forEach(b=>b.onclick=()=>openStory(Number(b.dataset.storyIndex)));
}
function renderFeed(){
 const host=$('scFeed');if(!posts.length){host.innerHTML=renderWelcomeSamples();return}
 host.innerHTML=posts.map(p=>{
  const a=author(p.author_id),mine=p.author_id===marriageUser.id,src=mediaUrls[p.media_path],media=src?(p.media_type==='video'?'<div class="sc-feed-video"><video muted autoplay playsinline loop="false" preload="metadata" src="'+esc(src)+'"></video><button class="sc-video-sound" data-video-sound type="button" aria-label="تشغيل الصوت" title="تشغيل الصوت" aria-pressed="false">🔇</button></div>':p.media_type==='audio'?'<audio controls preload="none" src="'+esc(src)+'"></audio>':'<img loading="lazy" src="'+esc(src)+'" alt="مرفق المنشور">'):'';
  return '<article class="sc-post" data-post="'+p.id+'"><div class="sc-post-head"><button class="sc-avatar sc-profile-trigger'+frameAttrs(a)+'" data-profile="'+p.author_id+'" type="button" aria-label="فتح الملف الشخصي">'+a.avatar+'</button><div class="sc-post-author"><b data-profile="'+p.author_id+'"'+nameAttrs(a,'sc-profile-trigger')+'>'+nameMarkup(a)+'</b><small>'+a.gender+' · '+fmt(p.created_at)+'</small></div><button class="sc-more" data-post-menu="'+p.id+'" type="button" aria-label="الإبلاغ عن المنشور">•••</button></div>'+(p.body?'<p class="sc-post-body">'+esc(p.body).replace(/\n/g,'<br>')+'</p>':'')+(media?'<div class="sc-post-media">'+media+'</div>':'')+'<div class="sc-post-stats"><button class="sc-likes-total" data-likes-count="'+p.id+'" type="button">♡ 0 إعجاب</button><span data-comments-count="'+p.id+'">0 تعليق</span></div><div class="sc-post-actions"><button class="sc-action-like '+(liked.has(p.id)?'is-liked':'')+'" data-like="'+p.id+'" type="button">'+(liked.has(p.id)?'♥':'♡')+' إعجاب</button><button class="sc-action-comment" data-comment="'+p.id+'" type="button">تعليق'+(featureOpen('comments')?'':' · VIP')+'</button>'+(mine?'<div class="sc-post-owner-actions"><button data-edit-post="'+p.id+'" type="button">✎ تعديل المنشور</button><button data-delete-post="'+p.id+'" type="button">حذف المنشور</button></div>':'<button data-follow="'+p.author_id+'" type="button">'+(followed.has(p.author_id)?'✓ تتابعه':'＋ متابعة')+(featureOpen('follow')?'':' · VIP')+'</button>'+friendActionMarkup(p.author_id)+'<button data-intro="'+p.author_id+'" type="button">✉ طلب التعارف</button><button data-gift="'+p.author_id+'" type="button">✧ إهداء VIP</button>')+'<button class="sc-action-report" data-report-post="'+p.id+'" type="button">⚑ إبلاغ الإدارة</button></div><div class="sc-comments" id="scComments-'+p.id+'" hidden></div></article>'
 }).join('');
 host.querySelectorAll('[data-like]').forEach(b=>b.onclick=()=>toggleLike(b.dataset.like,b));
 host.querySelectorAll('[data-comment]').forEach(b=>b.onclick=()=>toggleComments(b.dataset.comment));
 host.querySelectorAll('[data-follow]').forEach(b=>b.onclick=()=>toggleFollow(b.dataset.follow,b));
 host.querySelectorAll('[data-gift]').forEach(b=>b.onclick=()=>giftFlow(b.dataset.gift));
 host.querySelectorAll('[data-intro]').forEach(b=>b.onclick=()=>requestIntroduction(b.dataset.intro));
 host.querySelectorAll('[data-profile]').forEach(b=>b.onclick=()=>showProfile(b.dataset.profile));
 host.querySelectorAll('[data-edit-post]').forEach(b=>b.onclick=()=>editPost(b.dataset.editPost));
 host.querySelectorAll('[data-delete-post]').forEach(b=>b.onclick=()=>deletePost(b.dataset.deletePost));
 host.querySelectorAll('[data-report-post]').forEach(b=>b.onclick=()=>reportPost(b.dataset.reportPost));
 host.querySelectorAll('[data-post-menu]').forEach(b=>b.onclick=()=>reportPost(b.dataset.postMenu));
 host.querySelectorAll('[data-likes-count]').forEach(b=>b.onclick=()=>showPostLikes(b.dataset.likesCount));
 bindFriendActions(host);bindImageViewer(host);
 setupCommunityVideoAutoplay();refreshStats();
}
async function uploadOwnAvatar(){const f=$('scAvatarFile').files?.[0];if(!f)return;if(!['image/jpeg','image/png','image/webp'].includes(f.type)){toast('اختر صورة JPG أو PNG أو WebP.');return}try{let up=await compressImage(f);if(up.size>5*1024*1024)throw new Error('الصورة أكبر من 5 ميغابايت بعد الضغط.');const path=marriageUser.id+'/avatars/'+Date.now()+'.webp';const {error:uploadError}=await marriageDB.storage.from('marriage-social-media').upload(path,up,{contentType:up.type||'image/webp',upsert:false});if(uploadError)throw uploadError;const {data:old}=await marriageDB.from('marriage_member_profiles').select('user_id,avatar').eq('user_id',marriageUser.id).maybeSingle();let saveError=null;if(old){const saved=await marriageDB.from('marriage_member_profiles').update({avatar:path}).eq('user_id',marriageUser.id);saveError=saved.error}else{const saved=await marriageDB.from('marriage_member_profiles').insert({user_id:marriageUser.id,avatar:path});saveError=saved.error}if(saveError){await marriageDB.storage.from('marriage-social-media').remove([path]);throw saveError}if(old?.avatar&&String(old.avatar).startsWith(marriageUser.id+'/avatars/'))await marriageDB.storage.from('marriage-social-media').remove([old.avatar]);toast('تم تحديث صورتك الشخصية.');await loadCommunity()}catch(e){toast(e.message||'تعذر تحديث الصورة الشخصية.')}finally{$('scAvatarFile').value=''}}
function renderWelcomeSamples(){const samples=[{n:'ليان',g:'عضوة',t:'صباح الخير… أتمنى أن يحمل هذا اليوم طمأنينة صغيرة وفرحاً كبيراً لكل قلب ينتظر خبراً جميلاً.',tag:'صباحيات',mark:'☀'},{n:'يزن',g:'عضو',t:'أجمل العلاقات هي التي تشعرك أنك على طبيعتك، بلا تصنّع ولا خوف من أن تكون نفسك.',tag:'كلام من القلب',mark:'♡'},{n:'جود',g:'عضوة',t:'ليس المهم أن يكون يومك مثالياً، يكفي أن تجد فيه سبباً واحداً لتبتسم.',tag:'مساحة إيجابية',mark:'✿'},{n:'آدم',g:'عضو',t:'الحياة مشاركة… كلمة طيبة، سؤال صادق، واهتمام صغير قد يصنع فرقاً كبيراً.',tag:'خواطر',mark:'✧'}];return '<div class="sc-sample-note">منشورات ترحيبية نموذجية للتعريف بأجواء المجتمع — ليست حسابات أو منشورات لأعضاء حقيقيين.</div>'+samples.map(x=>'<article class="sc-post sc-sample-post"><div class="sc-post-head"><span class="sc-avatar sc-sample-avatar">'+x.mark+'</span><div class="sc-post-author"><b>'+x.n+'</b><small>'+x.g+' · منشور نموذجي</small></div><span class="sc-sample-tag">'+x.tag+'</span></div><p class="sc-post-body">'+x.t+'</p><div class="sc-sample-art"><span>'+x.mark+'</span><b>'+x.tag+'</b></div></article>').join('')}
async function refreshPostLimit(){if(!marriageUser)return;if(socialTestMode){postCooldownUntil=0;const hint=$('scComposeHint');if(hint)hint.textContent='وضع الاختبار المؤقت مفعل: يمكنك نشر منشورات متتالية خلال فترة الاختبار.';$('scPublish').disabled=false;return}const {data}=await marriageDB.from('marriage_social_posts').select('created_at').eq('author_id',marriageUser.id).eq('post_type','post').order('created_at',{ascending:false}).limit(1);postCooldownUntil=data?.[0]?.created_at?new Date(data[0].created_at).getTime()+3600000:0;const remain=postCooldownUntil-Date.now();const hint=$('scComposeHint');if(remain>0&&!$('scAsStory').checked){if(hint)hint.textContent='يمكنك نشر منشور جديد بعد '+Math.ceil(remain/60000)+' دقيقة. يمكنك تعديل منشوراتك السابقة خلال الانتظار.';$('scPublish').disabled=true}else{$('scPublish').disabled=false;}}
async function editPost(id){
 const post=posts.find(x=>x.id===id);if(!post||post.author_id!==marriageUser.id)return;
 const body=window.prompt('عدّل نص المنشور:',post.body||'');if(body===null)return;
 if(!body.trim()&&!post.media_path){toast('لا يمكن ترك المنشور فارغاً.');return}
 const {error}=await marriageDB.rpc('marriage_social_update_post',{p_post_id:id,p_body:body});
 if(error){toast(error.message||'تعذر تعديل المنشور.');return}
 post.body=body.trim();toast('تم تحديث المنشور.');renderFeed();
}
async function deletePost(id){
 const post=posts.find(x=>x.id===id);if(!post||post.author_id!==marriageUser.id)return;
 if(!window.confirm('هل تريد حذف هذا المنشور نهائياً؟'))return;
 const {error}=await marriageDB.rpc('marriage_social_delete_post',{p_post_id:id});
 if(error){toast(error.message||'تعذر حذف المنشور.');return}
 posts=posts.filter(x=>x.id!==id);toast('تم حذف المنشور والمرفق.');renderFeed();
}
async function refreshStats(){
 const ids=posts.map(x=>x.id);if(!ids.length)return;
 const {data:stats,error}=await marriageDB.rpc('marriage_social_get_post_stats',{p_post_ids:ids});if(error)return;
 const totals=new Map((stats||[]).map(x=>[x.post_id,x]));
 ids.forEach(id=>{const row=totals.get(id)||{},a=document.querySelector('[data-likes-count="'+id+'"]'),b=document.querySelector('[data-comments-count="'+id+'"]');if(a)a.textContent='♡ '+Number(row.like_count||0)+' إعجاب';if(b)b.textContent=Number(row.comment_count||0)+' تعليق'});
}
async function toggleLike(id,b){
 if(b.dataset.likePending==='1')return;
 const wasLiked=liked.has(id),nextLiked=!wasLiked,countEl=document.querySelector('[data-likes-count="'+id+'"]');
 const previousCount=countEl?Number((countEl.textContent.match(/\d+/)||['0'])[0]):0;
 b.dataset.likePending='1';b.disabled=true;
 if(nextLiked)liked.add(id);else liked.delete(id);
 b.classList.toggle('is-liked',nextLiked);b.textContent=(nextLiked?'♥':'♡')+' إعجاب';
 if(countEl)countEl.textContent='♡ '+Math.max(0,previousCount+(nextLiked?1:-1));
 scSound(nextLiked?'like':'unlike',b);
 const {data,error}=await marriageDB.rpc('marriage_social_toggle_like',{p_post_id:id});
 if(error){
  if(wasLiked)liked.add(id);else liked.delete(id);
  b.classList.toggle('is-liked',wasLiked);b.textContent=(wasLiked?'♥':'♡')+' إعجاب';
  if(countEl)countEl.textContent='♡ '+previousCount;
  toast(error.message||'تعذر تحديث الإعجاب. تحقق من الاتصال.');
 }else if(Boolean(data)!==nextLiked){
  if(data)liked.add(id);else liked.delete(id);
  b.classList.toggle('is-liked',Boolean(data));b.textContent=(data?'♥':'♡')+' إعجاب';
  if(countEl)countEl.textContent='♡ '+Math.max(0,previousCount+(data?1:-1));
 }
 delete b.dataset.likePending;b.disabled=false;
}
async function toggleComments(id){
 const box=$('scComments-'+id);if(!featureOpen('comments')){vipNotice('التعليق');return}if(!box.hidden){box.hidden=true;return}box.hidden=false;box.innerHTML='<small>جارٍ تحميل التعليقات...</small>';
 const {data,error}=await marriageDB.from('marriage_social_comments').select('id,author_id,body,created_at').eq('post_id',id).eq('status','published').order('created_at').limit(50);
 if(error){box.innerHTML='<small>تعذر تحميل التعليقات.</small>';return}
 const html=(data||[]).map(x=>'<div class="sc-comment"><b>'+esc(author(x.author_id).name)+'</b><span>'+esc(x.body)+'</span></div>').join('');
 box.innerHTML=html+'<div class="sc-comment-compose">' + ((featureOpen('comments'))?'<input id="scCommentInput-'+id+'" maxlength="1000" placeholder="اكتب تعليقاً محترماً..."><button id="scCommentSend-'+id+'" type="button">إرسال</button>':'<small>التعليق ميزة حصرية لأعضاء VIP. فعّل باقتك لفتح التعليقات.</small>')+'</div>';
 $('scCommentSend-'+id)?.addEventListener('click',async()=>{const input=$('scCommentInput-'+id),body=input.value.trim();if(!body)return;const btn=$('scCommentSend-'+id);btn.disabled=true;const {error}=await marriageDB.rpc('marriage_social_add_comment',{p_post_id:id,p_body:body});if(error){toast(error.message);btn.disabled=false;return}box.hidden=true;scSound('comment',btn);scFx(document.querySelector('[data-comment="'+id+'"]'),'sc-comment-success');refreshStats()});
}
async function toggleFollow(uid,b){if(!featureOpen('follow')){vipNotice('المتابعة');return}b.disabled=true;const {data,error}=await marriageDB.rpc('marriage_social_follow',{p_target_id:uid});b.disabled=false;if(error){toast(error.message);return}if(data)followed.add(uid);else followed.delete(uid);b.textContent=data?'✓ تتابعه':'＋ متابعة';if(data)scSound('follow',b)}
function mediaKind(file){
 const type=String(file.type||'').toLowerCase(),name=String(file.name||'').toLowerCase();
 const ext=(name.match(/\.([a-z0-9]+)$/)||[])[1]||'';
 if(type.startsWith('image/')||/^(jpg|jpeg|png|webp|gif|avif|heic|heif|bmp|tif|tiff)$/.test(ext))return 'image';
 if(type.startsWith('video/')||/^(mp4|m4v|mov|3gp|3gpp|3g2|webm|avi|mpeg|mpg|mkv|ogv)$/.test(ext))return 'video';
 if(type.startsWith('audio/')||/^(mp3|m4a|aac|wav|ogg|oga|opus|flac|amr|3ga)$/.test(ext))return 'audio';
 return '';
}
function mediaMime(file,kind){
 const type=String(file.type||'').toLowerCase();if(type)return type;
 const ext=(String(file.name||'').toLowerCase().match(/\.([a-z0-9]+)$/)||[])[1]||'';
 const map={jpg:'image/jpeg',jpeg:'image/jpeg',png:'image/png',webp:'image/webp',gif:'image/gif',avif:'image/avif',heic:'image/heic',heif:'image/heif',bmp:'image/bmp',tif:'image/tiff',tiff:'image/tiff',mp4:'video/mp4',m4v:'video/x-m4v',mov:'video/quicktime','3gp':'video/3gpp','3gpp':'video/3gpp','3g2':'video/3gpp2',webm:'video/webm',avi:'video/x-msvideo',mpeg:'video/mpeg',mpg:'video/mpeg',mkv:'video/x-matroska',ogv:'video/ogg',mp3:'audio/mpeg',m4a:'audio/mp4',aac:'audio/aac',wav:'audio/wav',ogg:'audio/ogg',oga:'audio/ogg',opus:'audio/opus',flac:'audio/flac',amr:'audio/amr', '3ga':'audio/3gpp'};
 return map[ext]||(kind==='image'?'image/jpeg':kind==='audio'?'audio/mpeg':'video/mp4');
}
async function previewMedia(){
 const selection=++mediaSelectionToken,input=$('scMedia'),file=input.files?.[0],box=$('scMediaPreview');
 if(mediaUploadXhr){try{mediaUploadXhr.abort()}catch(e){}mediaUploadXhr=null}
 if(stagedMedia?.path)marriageDB.storage.from('marriage-social-media').remove([stagedMedia.path]).catch(()=>{});
 stagedMedia=null;uploadingMedia=false;
 if(!file){box.hidden=true;box.innerHTML='';const b=$('scPublish');if(b){b.textContent='نشر ✦';b.style.cssText='';$('scPublishHome')?.after(b);}refreshPublishButton();return}
 if(!featureOpen('publish_media')){input.value='';box.hidden=true;box.innerHTML='';vipNotice('نشر الصور والفيديو');refreshPublishButton();return}
 if(file.size>Number(settings?.max_media_bytes||15728640)){input.value='';box.hidden=true;toast('حجم الملف أكبر من الحد المسموح به في إعدادات المجتمع.');refreshPublishButton();return}
 const kind=mediaKind(file),mime=mediaMime(file,kind);
 if(!kind){input.value='';box.hidden=true;toast('هذه الصيغة غير معروفة. جرّب صورة أو فيديو أو ملفاً صوتياً بصيغة شائعة.');refreshPublishButton();return}
 box.hidden=false;const previewUrl=URL.createObjectURL(file);
 const preview=kind==='image'?'<img class="sc-media-preview-image" src="'+previewUrl+'" alt="معاينة الصورة" onerror="this.style.display=\'none\';this.insertAdjacentHTML(\'afterend\',\'<small>تم اختيار الصورة؛ المعاينة غير مدعومة على هذا الهاتف.</small>\')">':kind==='audio'?'<audio class="sc-media-preview-audio" src="'+previewUrl+'" controls preload="metadata"></audio>':'<video class="sc-media-preview-video" src="'+previewUrl+'" controls playsinline preload="metadata"></video>';
 box.innerHTML=preview+'<div class="sc-upload-status"><span>'+(kind==='image'?'الصورة المحددة':kind==='audio'?'الملف الصوتي المحدد':'معاينة الفيديو')+'</span><button type="button" id="scRemoveMedia">إزالة</button></div>';
 box.insertAdjacentHTML('beforeend','<div class="sc-upload-progress" id="scUploadProgress" style="display:flex;flex-direction:column;gap:10px"><div class="sc-upload-progress-track"><i id="scUploadProgressBar"></i></div><small id="scUploadProgressText">حجم الملف '+scFormatBytes(file.size)+' — جارٍ تجهيز الرفع…</small></div>');
 const publishButton=$('scPublish');if(publishButton){publishButton.textContent='جارٍ تحميل الوسائط…';publishButton.disabled=true;publishButton.style.cssText='width:100%;margin:8px 0 0';$('scUploadProgress').appendChild(publishButton);}
 $('scRemoveMedia').onclick=()=>{mediaSelectionToken++;if(mediaUploadXhr)mediaUploadXhr.abort();if(stagedMedia?.path)marriageDB.storage.from('marriage-social-media').remove([stagedMedia.path]).catch(()=>{});stagedMedia=null;uploadingMedia=false;input.value='';box.hidden=true;box.innerHTML='';const b=$('scPublish');if(b){b.textContent='نشر ✦';b.style.cssText='';$('scPublishHome')?.after(b);}refreshPublishButton()};
 if(kind==='video'){const v=box.querySelector('video');const metadata=await new Promise(resolve=>{let settled=false;const done=value=>{if(settled)return;settled=true;clearTimeout(timer);resolve(value)};const timer=setTimeout(()=>done(null),3500);v.onloadedmetadata=()=>done({duration:v.duration,width:v.videoWidth,height:v.videoHeight});v.onerror=()=>done(null)});if(metadata&&(metadata.duration>Number(settings?.max_video_seconds||30)||metadata.width>1920||metadata.height>1080)){URL.revokeObjectURL(previewUrl);input.value='';box.hidden=true;box.innerHTML='';toast('الفيديو يتجاوز الحد المسموح: 30 ثانية أو دقة 1080p.');refreshPublishButton();return}if(!metadata){const status=$('scUploadProgressText');if(status)status.textContent='المعاينة غير مدعومة؛ سيتم رفع الملف الأصلي.'}}
 refreshPublishButton();
 try{
  let upload=file;if(kind==='image'&&/^image\/(jpeg|png|webp)$/.test(mime))upload=await compressImage(file);if(selection!==mediaSelectionToken)return;
  if(upload.size>Number(settings?.max_media_bytes||15728640))throw new Error('حجم الملف بعد التجهيز أكبر من الحد المسموح به.');
  const uploadMime=mediaMime(upload,kind),ext=(String(upload.name||file.name).toLowerCase().match(/\.([a-z0-9]+)$/)||[])[1]||({image:'jpg',video:'mp4',audio:'mp3'}[kind]);
  const path=marriageUser.id+'/'+Date.now()+'-'+Math.random().toString(36).slice(2,8)+'.'+ext;
  uploadingMedia=true;refreshPublishButton();await uploadMediaWithProgress(path,upload,uploadMime,kind);
  stagedMedia={path,type:kind,name:file.name};uploadingMedia=false;const status=$('scUploadProgressText');if(status)status.textContent='✓ اكتمل رفع '+(kind==='video'?'الفيديو':kind==='image'?'الصورة':'الملف')+' — '+scFormatBytes(upload.size)+' من '+scFormatBytes(upload.size);const bar=$('scUploadProgressBar');if(bar)bar.style.width='100%';refreshPublishButton();
 }catch(e){if(selection!==mediaSelectionToken)return;stagedMedia=null;uploadingMedia=false;const message=explainUploadError(e);const status=$('scUploadProgressText');if(status)status.textContent='فشل الرفع: '+message;toast(message);refreshPublishButton()}
}
function refreshPublishButton(){const btn=$('scPublish');if(!btn)return;const hasMedia=!!(stagedMedia&&stagedMedia.path);btn.disabled=busy||uploadingMedia;btn.textContent=uploadingMedia?'جارٍ تحميل الوسائط…':hasMedia?($('scAsStory')?.checked?'نشر الستوري الآن':'نشر الآن'):'نشر ✦';}
function explainUploadError(e){const msg=String(e?.message||e||'');if(/row-level security|violates.*policy|Unauthorized|403/i.test(msg))return 'تعذر رفع الملف بسبب صلاحيات التخزين. سجّل الخروج ثم الدخول، وإذا تكررت المشكلة أرسل صورة الخطأ للإدارة.';if(/Failed to fetch|NetworkError|timeout|timed out/i.test(msg))return 'انقطع الاتصال أثناء رفع الملف. تأكد من الإنترنت ثم اختر الملف مجدداً.';if(/Payload too large|413|maximum allowed size/i.test(msg))return 'حجم الملف أكبر من الحد المسموح به.';if(/Duplicate|already exists|409/i.test(msg))return 'تعذر حفظ الملف بسبب تعارض في اسمه. أعد اختيار الملف.';return msg||'تعذر رفع الملف. حاول مرة أخرى.'}
function scFormatBytes(value){if(!Number.isFinite(value)||value<0)return '—';return (value/1048576).toFixed(2)+' MB'}
function scFormatTime(seconds){if(!Number.isFinite(seconds)||seconds<0)return '—';seconds=Math.ceil(seconds);if(seconds<60)return seconds+' ث';const m=Math.floor(seconds/60),s=seconds%60;return m+' د '+(s? s+' ث':'')}
async function uploadMediaWithProgress(path,file,mime,kind){
 const {data:{session},error:sessionError}=await marriageDB.auth.getSession();if(sessionError||!session?.access_token)throw new Error('انتهت جلسة الدخول. سجّل الدخول مجدداً ثم أعد اختيار الملف.');
 const url='https://wjqconzpvuzmnmzsyebw.supabase.co/storage/v1/object/marriage-social-media/'+path.split('/').map(encodeURIComponent).join('/');
 await new Promise((resolve,reject)=>{const xhr=new XMLHttpRequest();mediaUploadXhr=xhr;xhr.open('POST',url,true);xhr.timeout=180000;xhr.setRequestHeader('apikey','sb_publishable_cvNBkrL518XOoQh_zcJIdA_iVvCpEkF');xhr.setRequestHeader('Authorization','Bearer '+session.access_token);xhr.setRequestHeader('Content-Type',mime);xhr.setRequestHeader('x-upsert','false');xhr.setRequestHeader('cache-control','3600');
 const started=Date.now();let lastLoaded=0,lastAt=started,speed=0,progressSeen=false;
 const bar=$('scUploadProgressBar'),label=$('scUploadProgressText');if(bar)bar.style.width='0%';if(label)label.textContent='جارٍ رفع '+(kind==='video'?'الفيديو':kind==='image'?'الصورة':'الملف')+': 0% · 0.00 MB من '+scFormatBytes(file.size);
 xhr.upload.onprogress=e=>{const loaded=e.loaded||0,total=e.lengthComputable&&e.total?e.total:file.size,now=Date.now(),elapsed=Math.max(.001,(now-lastAt)/1000);if(loaded>lastLoaded){const instant=(loaded-lastLoaded)/elapsed;speed=speed?speed*.65+instant*.35:instant;lastLoaded=loaded;lastAt=now}progressSeen=true;const pct=total?Math.min(100,Math.round(loaded/total*100)):0,remaining=speed>0?(total-loaded)/speed:NaN;if(bar)bar.style.width=pct+'%';if(label)label.textContent='جارٍ رفع '+(kind==='video'?'الفيديو':kind==='image'?'الصورة':'الملف')+': '+pct+'% · '+scFormatBytes(loaded)+' من '+scFormatBytes(total)+' · '+(speed>0?scFormatBytes(speed)+'/ث':'حساب السرعة…')+' · المتبقي '+scFormatTime(remaining)};
 xhr.upload.onload=()=>{if(bar)bar.style.width='100%';if(label)label.textContent='اكتمل إرسال '+(kind==='video'?'الفيديو':kind==='image'?'الصورة':'الملف')+' ('+scFormatBytes(file.size)+') — جارٍ تأكيد الحفظ…';};
 xhr.onload=()=>{mediaUploadXhr=null;if(xhr.status>=200&&xhr.status<300){if(bar)bar.style.width='100%';if(label)label.textContent='اكتمل رفع الملف بنجاح ✓ ('+scFormatBytes(file.size)+')';resolve();return}let detail='';try{const j=JSON.parse(xhr.responseText);detail=j.message||j.error||j.statusCode||''}catch(e){detail=xhr.responseText}reject(new Error(detail||('فشل الرفع (HTTP '+xhr.status+').')))};
 xhr.onerror=()=>{mediaUploadXhr=null;reject(new Error('Failed to fetch'))};xhr.ontimeout=()=>{mediaUploadXhr=null;reject(new Error('انتهت مهلة رفع الملف بعد 3 دقائق. حاول مجدداً مع اتصال أفضل.'))};xhr.onabort=()=>{mediaUploadXhr=null;reject(new Error('تم إلغاء رفع الملف.'))};xhr.send(file);
 setTimeout(()=>{if(mediaUploadXhr===xhr&&!progressSeen&&label)label.textContent='الاتصال بالخادم جارٍ… لم يبدأ انتقال البيانات بعد.'},2500);
 setTimeout(()=>{if(mediaUploadXhr===xhr&&label&&progressSeen){const age=(Date.now()-lastAt)/1000;if(age>8)label.textContent='الرفع متوقف مؤقتاً منذ '+Math.floor(age)+' ث — ننتظر عودة الاتصال…'}},10000);
 });
}
async function compressImage(f){if(f.size<650*1024)return f;try{if(typeof createImageBitmap!=='function')return f;const img=await createImageBitmap(f),scale=Math.min(1,1600/Math.max(img.width,img.height)),c=document.createElement('canvas');c.width=Math.round(img.width*scale);c.height=Math.round(img.height*scale);const ctx=c.getContext('2d');if(!ctx){img.close?.();return f}ctx.drawImage(img,0,0,c.width,c.height);img.close?.();const blob=await new Promise(resolve=>c.toBlob(resolve,'image/webp',.78));return blob&&blob.size<f.size?new File([blob],'community-'+Date.now()+'.webp',{type:'image/webp'}):f}catch(e){return f}}
async function publish(){
 if(busy||uploadingMedia)return;
 const body=$('scPostBody').value.trim(),file=$('scMedia').files?.[0],story=$('scAsStory').checked;
 const hasStagedMedia=!!(stagedMedia&&stagedMedia.path);
 if(file&&!hasStagedMedia){toast('الفيديو أو الصورة ما زال قيد الرفع. انتظر حتى تظهر رسالة «الوسائط جاهزة ضمن هذا المنشور» ثم اضغط نشر.');return}
 if(story&&!featureOpen('stories')){vipNotice('نشر الستوري');return}
 if(hasStagedMedia&&!featureOpen('publish_media')){vipNotice('نشر الصور والفيديو');return}
 if(!hasStagedMedia&&!story&&!featureOpen('publish_text')){vipNotice('نشر المنشورات');return}
 if(!body&&!hasStagedMedia){toast('أضف نصاً أو ارفع صورة أو فيديو قبل النشر.');return}
 if(!story&&!socialTestMode&&postCooldownUntil>Date.now()){toast('يمكنك نشر منشور جديد بعد '+Math.ceil((postCooldownUntil-Date.now())/60000)+' دقيقة. التعديل متاح الآن.');return}
  busy=true;refreshPublishButton();const path=hasStagedMedia?stagedMedia.path:null,type=hasStagedMedia?stagedMedia.type:null;
 try{
  let result=await marriageDB.rpc('marriage_social_create_post',{p_body:body,p_media_path:path,p_media_type:type,p_is_story:story});
  if(result.error&&/failed to fetch|networkerror|load failed|fetch failed/i.test(String(result.error.message||result.error))){
   await new Promise(resolve=>setTimeout(resolve,900));
   let check=path?await marriageDB.from('marriage_social_posts').select('id').eq('author_id',marriageUser.id).eq('media_path',path).eq('post_type',story?'story':'post').limit(1):{data:[],error:null};
   if(check.error)throw result.error;
   if(check.data?.length)result={data:check.data[0].id,error:null};
   else{
    result=await marriageDB.rpc('marriage_social_create_post',{p_body:body,p_media_path:path,p_media_type:type,p_is_story:story});
    if(result.error&&path&&/failed to fetch|networkerror|load failed|fetch failed/i.test(String(result.error.message||result.error))){
     await new Promise(resolve=>setTimeout(resolve,900));
     check=await marriageDB.from('marriage_social_posts').select('id').eq('author_id',marriageUser.id).eq('media_path',path).eq('post_type',story?'story':'post').limit(1);
     if(!check.error&&check.data?.length)result={data:check.data[0].id,error:null};
    }
   }
  }
  if(result.error)throw result.error;
  const data=result.data;
  stagedMedia=null;$('scPostBody').value='';$('scMedia').value='';$('scAsStory').checked=false;const publishButton=$('scPublish');if(publishButton){publishButton.textContent='نشر ✦';publishButton.style.cssText='';$('scPublishHome')?.after(publishButton);}$('scMediaPreview').hidden=true;$('scMediaPreview').innerHTML='';
  toast(story?'تم نشر الستوري، وستختفي بعد 12 ساعة.':'تم نشر منشورك مع الوسائط بنجاح.');scSound(story?'story':'publish',$('scPublish'));await loadCommunity();if(story)scFx($('scStories'),'sc-story-created');else scFx($('scFeed').querySelector('.sc-post'),'sc-post-enter');
 }catch(e){
  const message=String(e?.message||'');
  if(path&&/العضوية غير مفعّلة|انتهت|صلاحية|غير متاح|يمكنك نشر منشور جديد|وصلت إلى حد/i.test(message)){await marriageDB.storage.from('marriage-social-media').remove([path]).catch(()=>{});stagedMedia=null;$('scMedia').value='';$('scMediaPreview').hidden=true;$('scMediaPreview').innerHTML=''}
  toast(/failed to fetch|networkerror|load failed|fetch failed/i.test(message)?'الملف مرفوع ومحفوظ داخل صندوق المنشور، لكن تعذر إرسال أمر النشر بسبب الاتصال. لا تعِد اختيار الفيديو؛ اضغط «نشر» مرة أخرى بعد استقرار الإنترنت.':(message||'تعذر نشر المنشور. بقي الملف في صندوق النشر؛ تحقق من الاتصال وحاول مجدداً.'))
 }finally{busy=false;refreshPublishButton();refreshPostLimit()}
}
function openStory(index){
 const all=[];const groups=new Map();stories.forEach(s=>{if(!groups.has(s.author_id))groups.set(s.author_id,[]);groups.get(s.author_id).push(s)});groups.forEach(a=>all.push(...a));const s=all[index];if(!s)return;const a=author(s.author_id),src=mediaUrls[s.media_path],modal=document.createElement('div');modal.className='sc-story-viewer';if(s.author_id!==marriageUser.id)marriageDB.rpc('marriage_social_record_story_view',{p_story_id:s.id}).catch(()=>{});
 modal.innerHTML='<div class="sc-story-progress"><i></i></div><button class="sc-story-close" type="button">×</button><div class="sc-story-view-head"><span class="sc-avatar">'+a.avatar+'</span><div><b>'+esc(a.name)+'</b><small>لحظة من المجتمع</small></div></div><div class="sc-story-content">'+(src?(s.media_type==='video'?'<div class="sc-story-video"><video autoplay muted playsinline src="'+esc(src)+'"></video><button class="sc-story-sound" type="button" aria-label="تشغيل الصوت">🔇</button></div>':s.media_type==='audio'?'<audio autoplay controls src="'+esc(src)+'"></audio>':'<img src="'+esc(src)+'" alt="ستوري">'):'<div class="sc-story-text">'+esc(s.body)+'</div>')+'</div><div class="sc-story-caption">'+esc(s.body||'')+'</div>'+(s.author_id===marriageUser.id?'<button class="sc-story-viewers" type="button">👁 المشاهدات</button>':'')+'<button class="sc-story-next" type="button">التالي ←</button>';
 document.body.appendChild(modal);const storyVideo=modal.querySelector('.sc-story-video video'),storySound=modal.querySelector('.sc-story-sound');if(storyVideo&&storySound){storyVideo.play().catch(()=>{});storySound.onclick=()=>{storyVideo.muted=!storyVideo.muted;storySound.textContent=storyVideo.muted?'🔇':'🔊';storySound.setAttribute('aria-label',storyVideo.muted?'تشغيل الصوت':'كتم الصوت');};}const timer=setTimeout(()=>{if(modal.isConnected){modal.remove();openStory(index+1)}},7000);modal.querySelector('.sc-story-close').onclick=()=>{clearTimeout(timer);modal.remove()};modal.querySelector('.sc-story-next').onclick=()=>{clearTimeout(timer);modal.remove();openStory(index+1)};modal.querySelector('.sc-story-viewers')?.addEventListener('click',async()=>{const btn=modal.querySelector('.sc-story-viewers');btn.disabled=true;const {data,error}=await marriageDB.rpc('marriage_social_get_story_viewers',{p_story_id:s.id});if(error){toast(error.message||'تعذر تحميل المشاهدات.');btn.disabled=false;return}const panel=document.createElement('div');panel.className='sc-story-viewer-list';panel.innerHTML='<b>من شاهد الستوري ('+(data||[]).length+')</b>'+((data||[]).length?(data||[]).map(v=>'<div><span>'+esc(v.avatar||'♡')+'</span><b>'+esc(v.nickname||'عضو')+'</b><small>'+fmt(v.viewed_at)+'</small></div>').join(''):'<p>لم يشاهدها أحد بعد.</p>')+'<button type="button">إغلاق</button>';modal.appendChild(panel);panel.querySelector('button').onclick=()=>panel.remove();btn.disabled=false});
}
function levelNumber(hours){
 const rules=Array.isArray(settings?.level_thresholds)?settings.level_thresholds:[];
 const eligible=rules.filter(r=>Number(r.hours)<=hours).sort((a,b)=>Number(b.level)-Number(a.level));
 return eligible.length?Number(eligible[0].level):1;
}
function levelLabel(hours){return 'المستوى '+levelNumber(hours);}
async function requestIntroduction(uid){
 if(uid===marriageUser.id)return;
 const message='لفتني منشورك وأرغب بالتعرف عليك باحترام.';
 const {data,error}=await marriageDB.rpc('marriage_social_request_introduction',{p_recipient_id:uid,p_message:message});
 if(error){toast(error.message);return}
 toast('تم إرسال طلب التعارف. لا تُفتح المحادثة إلا بعد قبول الطرف الآخر وطلب المراسلة بشكل منفصل.');scSound('send',$('scNotifications'));
 refreshUnread();
}
function profileFieldLabels(){
 return {age:'العمر',city:'المدينة',occupation:'المهنة',education_level:'المستوى التعليمي',education_specialty:'الاختصاص',marital_status:'الحالة الاجتماعية',hobbies:'الهوايات',religion:'الطائفة',profile_bio:'نبذة عني',residence_country:'بلد الإقامة',residence_city:'مدينة الإقامة',origin_city:'الأصل',height_cm:'الطول',weight_kg:'الوزن',wants_children:'الرغبة بالإنجاب',has_children:'الأطفال',smoking_status:'التدخين',annual_income_range:'نطاق الدخل',annual_income_currency:'عملة الدخل',financial_level:'المستوى المادي'};
}
function profileDisplayValue(key,value){
 if(Array.isArray(value))return value.join('، ');
 const maps={
  marital_status:{single:'أعزب/عزباء',divorced:'مطلق/مطلقة',widowed:'أرمل/أرملة',married:'متزوج'},
  education_level:{primary:'ابتدائي',preparatory:'إعدادي',secondary:'ثانوي',university:'جامعي'},
  wants_children:{yes:'نعم',no:'لا',depends:'حسب الظروف',prefer_not_to_say:'أفضل عدم الإجابة'},
  has_children:{yes:'نعم',no:'لا',prefer_not_to_say:'أفضل عدم الإجابة'},
  smoking_status:{smoker:'مدخن',non_smoker:'غير مدخن',prefer_not_to_say:'أفضل عدم الإجابة'},
  annual_income_range:{prefer_not:'أفضل عدم الإجابة',under_5000:'أقل من 5 آلاف','5000_15000':'5–15 ألف','15000_30000':'15–30 ألف','30000_60000':'30–60 ألف','60000_plus':'أكثر من 60 ألف'},
  annual_income_currency:{USD:'دولار أمريكي',SYP:'ليرة سورية',EUR:'يورو',TRY:'ليرة تركية',SAR:'ريال سعودي',AED:'درهم إماراتي',other:'أخرى'}
 };
 return maps[key]?.[value]||String(value);
}
function profileDetailsMarkup(details){
 const labels=profileFieldLabels();
 const rows=Object.entries(labels).filter(([key])=>details&&details[key]!==null&&details[key]!==undefined&&details[key]!==''&&!(Array.isArray(details[key])&&!details[key].length));
 if(!rows.length)return '<p class="sc-private-note">لم يضف العضو تفاصيل ظاهرة حالياً.</p>';
 return '<div class="sc-profile-details">'+rows.map(([key,label])=>'<div class="sc-profile-detail"><small>'+esc(label)+'</small><b>'+esc(profileDisplayValue(key,details[key]))+'</b></div>').join('')+'</div>';
}
async function showAdvancedSearch(){
 if(!featureOpen('advanced_search')){vipNotice('البحث المتقدم · VIP الذهبي والملكي');return}
 const modal=document.createElement('div');modal.className='sc-dialog-backdrop';
 modal.innerHTML='<div class="sc-dialog sc-wide-dialog"><button class="sc-dialog-close" type="button">×</button><span class="sc-profile-label">بحث VIP المتقدم</span><h3>اكتشف أعضاء يناسبونك</h3><p class="sc-private-note">تظهر لك فقط المعلومات التي سمح أصحاب الملفات بمشاركتها.</p><div class="sc-advanced-search-form"><label>ابحث عن<select id="scSearchGender"><option value="">الجميع</option><option value="female">نساء</option><option value="male">رجال</option></select></label><label>العمر من<input id="scSearchAgeMin" type="number" min="18" max="100" placeholder="من"></label><label>إلى<input id="scSearchAgeMax" type="number" min="18" max="100" placeholder="إلى"></label><label class="sc-search-city">المحافظة<input id="scSearchCity" maxlength="60" placeholder="مثلاً: اللاذقية"></label></div><button class="sc-gold-btn" id="scRunAdvancedSearch" type="button">ابحث الآن ✦</button><div id="scAdvancedSearchResults" class="sc-visitors-list"><p class="sc-private-note">حدد المواصفات واضغط «ابحث الآن».</p></div></div>';
 document.body.appendChild(modal);modal.querySelector('.sc-dialog-close').onclick=()=>modal.remove();modal.onclick=e=>{if(e.target===modal)modal.remove()};
 modal.querySelector('#scRunAdvancedSearch').onclick=async()=>{
  const btn=modal.querySelector('#scRunAdvancedSearch'),host=modal.querySelector('#scAdvancedSearchResults');
  const minRaw=modal.querySelector('#scSearchAgeMin').value,maxRaw=modal.querySelector('#scSearchAgeMax').value;
  btn.disabled=true;btn.textContent='جارٍ البحث...';host.innerHTML='<p class="sc-private-note">جارٍ البحث عن الملفات المطابقة...</p>';
  const {data,error}=await marriageDB.rpc('marriage_social_search_profiles',{p_gender:modal.querySelector('#scSearchGender').value||null,p_age_min:minRaw?Number(minRaw):null,p_age_max:maxRaw?Number(maxRaw):null,p_city:modal.querySelector('#scSearchCity').value.trim()||null,p_limit:30});
  btn.disabled=false;btn.textContent='ابحث الآن ✦';
  if(error){host.innerHTML='<p class="sc-private-note">'+esc(error.message)+'</p>';return}
  const rows=data||[];
  if(!rows.length){host.innerHTML='<p class="sc-private-note">ما لقينا ملفات مطابقة حالياً. جرّب توسيع نطاق البحث.</p>';return}
  host.innerHTML=rows.map(x=>{const av=String(x.avatar||'👤'),avatar=av.startsWith('http')?'<img alt="" src="'+esc(av)+'">':esc(av.includes('/')?'👤':av);const meta=[x.age?('العمر '+x.age):'',x.city||'',x.occupation||'',x.priority?'♛ ظهور ملكي':''].filter(Boolean).join(' · ');return '<button class="sc-visitor-row sc-search-row" type="button" data-search-profile="'+esc(x.user_id)+'"><span class="sc-visitor-avatar">'+avatar+'</span><span class="sc-visitor-copy"><b>'+esc(x.nickname||'عضو زواج بوك')+'</b><small>'+esc(meta||'ملف عضو في زواج بوك')+'</small></span><span class="sc-visitor-arrow">‹</span></button>'}).join('');
  host.querySelectorAll('[data-search-profile]').forEach(row=>row.addEventListener('click',()=>{const id=row.dataset.searchProfile;modal.remove();showProfile(id)}));
 };
}
async function showProfile(uid){
 const own=uid===marriageUser.id;
 const {data:profileResult,error:profileError}=await marriageDB.rpc('marriage_social_get_profile_details',{p_user_id:uid});
 if(profileError){if(/5 ملفات|تصفح/.test(profileError.message||''))vipNotice('تصفح الملفات بلا حدود');else toast(profileError.message||'تعذر تحميل تفاصيل الملف.');return}
 const details=profileResult?.details||{};
 if(!profiles[uid]||!Object.prototype.hasOwnProperty.call(profileCosmetics,uid)){
  const [pr,pp,co]=await Promise.all([marriageDB.from('marriage_member_profiles').select('user_id,nickname,avatar').eq('user_id',uid).maybeSingle(),marriageDB.rpc('marriage_social_get_public_profiles',{p_user_ids:[uid]}),marriageDB.rpc('marriage_social_get_public_cosmetics_batch',{p_user_ids:[uid]})]);
  if(pr.data)profiles[uid]={...pr.data};const safe=pp.data?.[uid];if(safe)profiles[uid]={...(profiles[uid]||{}),gender:safe.gender,joined:safe.joined};profileCosmetics[uid]=co.data?.[uid]||[];
 }
 const a=author(uid),{data:stats}=await marriageDB.rpc('marriage_social_get_public_profile_stats',{p_user_id:uid}),level=stats?.level_label||'قيد التهيئة',joined=a.joined?new Date(a.joined).toLocaleDateString('ar-SY'):'عضو في المجتمع',cosmetics=a.cosmetics||[];
 const [{data:publicVipTier},{data:visitorCount}]=await Promise.all([
  marriageDB.rpc('marriage_social_get_public_vip_tier',{p_user_id:uid}),
  own?marriageDB.rpc('marriage_social_get_profile_visitor_count'):Promise.resolve({data:null})
 ]);
 if(!own){const {data:states}=await marriageDB.rpc('marriage_social_get_friend_states',{p_user_ids:[uid]});friendStates[uid]=states?.[uid]||'none';}
 const vipTierLabel=publicVipTier==='royal'?'<span class="sc-vip-tier-badge royal">♛ VIP ملكي</span>':publicVipTier==='gold'?'<span class="sc-vip-tier-badge gold">✦ VIP ذهبي</span>':publicVipTier==='silver'?'<span class="sc-vip-tier-badge silver">✧ VIP فضي</span>':'';
 const modal=document.createElement('div');modal.className='sc-dialog-backdrop';
 modal.innerHTML='<div class="sc-dialog sc-wide-dialog"><button class="sc-dialog-close" type="button">×</button><div class="sc-profile-cover"><span>زواج <em>بوك</em></span></div><div class="sc-profile-emblem'+(a.frame?' sc-avatar-frame sc-profile-frame sc-frame-'+a.frameTone:'')+'">'+a.avatar+'</div><span class="sc-profile-label">الملف الشخصي</span><h3'+nameAttrs(a)+'>'+nameMarkup(a)+'</h3><div class="sc-profile-pills"><span>'+esc(level)+'</span><span>' +a.gender+'</span>'+vipTierLabel+'</div><p>عضو منذ '+joined+'</p>'+(cosmetics?.length?'<div class="sc-cosmetics">'+cosmetics.map(x=>'<span>'+esc(x.name)+'</span>').join('')+'</div>':'')+'<div id="scProfileDetails">'+(profileError?'<p class="sc-private-note">تعذر تحميل التفاصيل حالياً.</p>':profileDetailsMarkup(details))+'</div>'+(own?'<button class="sc-gold-btn" id="scProfileVisitors" type="button">👁 زوار ملفي ('+Number(visitorCount||0)+')'+(featureOpen('profile_visitors')?' · عرض الأسماء':' · الأسماء VIP')+'</button><button class="sc-gold-btn" id="scProfileEdit" type="button">تعديل معلوماتي وخصوصيتي</button>':'<button class="sc-gold-btn" id="scProfileFollow" type="button">'+(followed.has(uid)?'✓ تتابعه':'＋ متابعة')+(featureOpen('follow')?'':' · VIP')+'</button><div class="sc-profile-social-actions">'+friendActionMarkup(uid)+'</div><button class="sc-outline-btn" id="scProfileIntro" type="button">✉ طلب التعارف</button><button class="sc-outline-btn" id="scProfileItemGift" type="button">✧ إهداء مقتنى</button><button class="sc-outline-btn" id="scProfileGift" type="button">✧ إهداء VIP</button><button class="sc-outline-btn sc-block-member" id="scProfileBlock" type="button">حظر هذا العضو</button>')+'</div>';
 document.body.appendChild(modal);modal.querySelector('.sc-dialog-close').onclick=()=>modal.remove();modal.onclick=e=>{if(e.target===modal)modal.remove()};
 modal.querySelector('#scProfileVisitors')?.addEventListener('click',()=>{modal.remove();showProfileVisitors()});
 modal.querySelector('#scProfileEdit')?.addEventListener('click',()=>{modal.remove();showMyProfileEditor()});
 modal.querySelector('#scProfileFollow')?.addEventListener('click',async()=>{if(!featureOpen('follow')){vipNotice('المتابعة');return}const {data,error}=await marriageDB.rpc('marriage_social_follow',{p_target_id:uid});if(error){toast(error.message);return}if(data)followed.add(uid);else followed.delete(uid);modal.querySelector('#scProfileFollow').textContent=data?'✓ تتابعه':'＋ متابعة'});
 modal.querySelector('#scProfileIntro')?.addEventListener('click',()=>{modal.remove();requestIntroduction(uid)});
 bindFriendActions(modal);
 modal.querySelector('#scProfileBlock')?.addEventListener('click',async()=>{if(!confirm('هل تريد حظر هذا العضو وإيقاف التواصل معه؟'))return;const {error}=await marriageDB.rpc('marriage_social_block_member',{p_target_id:uid});if(error){toast(error.message);return}toast('تم حظر العضو وإيقاف المحادثات معه.');modal.remove()});
 bindImageViewer(modal);
 modal.querySelector('#scProfileItemGift')?.addEventListener('click',()=>{modal.remove();giftItemFlow(uid)});
 modal.querySelector('#scProfileGift')?.addEventListener('click',()=>{modal.remove();giftFlow(uid)});
}
async function showProfileVisitors(){
 const {data,error}=await marriageDB.rpc('marriage_social_get_profile_visitors');
 if(error){vipNotice('معرفة أسماء زوار ملفك');return}
 const rows=data||[],modal=document.createElement('div');modal.className='sc-dialog-backdrop';
 const body=rows.length?rows.map(v=>{const av=String(v.avatar||'👤'),avatar=av.startsWith('http')?'<img alt="" src="'+esc(av)+'">':esc(av.includes('/')?'👤':av);return '<button class="sc-visitor-row" type="button" data-visitor-profile="'+esc(v.viewer_id)+'"><span class="sc-visitor-avatar">'+avatar+'</span><span class="sc-visitor-copy"><b>'+esc(v.nickname||'عضو زواج بوك')+'</b><small>آخر زيارة: '+fmt(v.last_viewed_at)+' · '+Number(v.view_count||1)+' زيارة</small></span><span class="sc-visitor-arrow">‹</span></button>'}).join(''):'<p class="sc-private-note">لا توجد زيارات مسجلة لملفك بعد. شارك ملفك في زواج بوك ليكتشفك الأعضاء.</p>';
 modal.innerHTML='<div class="sc-dialog sc-wide-dialog"><button class="sc-dialog-close" type="button">×</button><span class="sc-profile-label">مساحة VIP</span><h3>من زار ملفي؟</h3><p class="sc-private-note">آخر 100 زائر، مع عدد مرات الزيارة.</p><div class="sc-visitors-list">'+body+'</div></div>';
 document.body.appendChild(modal);modal.querySelector('.sc-dialog-close').onclick=()=>modal.remove();modal.onclick=e=>{if(e.target===modal)modal.remove()};
 modal.querySelectorAll('[data-visitor-profile]').forEach(btn=>btn.addEventListener('click',()=>{const id=btn.dataset.visitorProfile;modal.remove();showProfile(id)}));
}
async function showMyProfileEditor(){
 const [{data:detailResult,error:detailError},{data:profile,error:profileError}]=await Promise.all([
  marriageDB.rpc('marriage_get_my_profile_details_v2'),
  marriageDB.from('marriage_member_profiles').select('nickname,avatar').eq('user_id',marriageUser.id).maybeSingle()
 ]);
 if(detailError||profileError||!profile){toast('تعذر تحميل بيانات ملفك حالياً.');return}
 const d=detailResult||{},existingPrivacy=await marriageDB.rpc('marriage_social_get_profile_details',{p_user_id:marriageUser.id});
 const privacy=existingPrivacy.data||{},visibility=privacy.visibility||'members',fieldVisibility=privacy.field_visibility||{};
 const audiences=[['members','عام داخل زواج بوك (كل الأعضاء)'],['followers','متابعوني'],['connections','من قبلت طلب تعارفهم'],['vip','أعضاء VIP فقط'],['private','أنا فقط']];
 const audienceOptions=(selected)=>audiences.map(([v,l])=>'<option value="'+v+'" '+(selected===v?'selected':'')+'>'+l+'</option>').join('');
 const labels=profileFieldLabels();
 const privacyFields=Object.entries(labels).map(([key,label])=>'<label class="sc-privacy-row"><span>'+esc(label)+'</span><select data-profile-privacy="'+key+'">'+audienceOptions(fieldVisibility[key]||'private')+'</select></label>').join('');
 const maritalOptions=[['','لم أحدد'],['single','أعزب/عزباء'],['divorced','مطلق/مطلقة'],['widowed','أرمل/أرملة'],...(marriageMember.gender==='male'?[['married','متزوج']]:[])];
 const educationOptions=[['','لم أحدد'],['primary','ابتدائي'],['preparatory','إعدادي'],['secondary','ثانوي'],['university','جامعي'],['ابتدائي','ابتدائي (بيانات سابقة)'],['إعدادي','إعدادي (بيانات سابقة)'],['ثانوي','ثانوي (بيانات سابقة)'],['جامعي','جامعي (بيانات سابقة)']];
 const yesNoOptions=[['','لم أحدد'],['yes','نعم'],['no','لا'],['prefer_not_to_say','أفضل عدم الإجابة']];
 const childrenWantOptions=[...yesNoOptions.slice(0,3),['depends','حسب الظروف'],yesNoOptions[3]];
 const smokingOptions=[['','لم أحدد'],['smoker','مدخن'],['non_smoker','غير مدخن'],['prefer_not_to_say','أفضل عدم الإجابة']];
 const incomeOptions=[['','لم أحدد'],['prefer_not','أفضل عدم الإجابة'],['under_5000','أقل من 5 آلاف'],['5000_15000','5–15 ألف'],['15000_30000','15–30 ألف'],['30000_60000','30–60 ألف'],['60000_plus','أكثر من 60 ألف']];
 const currencyOptions=[['USD','دولار أمريكي'],['SYP','ليرة سورية'],['EUR','يورو'],['TRY','ليرة تركية'],['SAR','ريال سعودي'],['AED','درهم إماراتي'],['other','أخرى']];
 const optionHtml=(items,selected)=>items.map(([v,l])=>'<option value="'+v+'" '+((selected||'')===v?'selected':'')+'>'+l+'</option>').join('');
 const modal=document.createElement('div');modal.className='sc-dialog-backdrop';
 modal.innerHTML='<div class="sc-dialog sc-wide-dialog sc-profile-editor"><button class="sc-dialog-close" type="button">×</button><span class="sc-profile-label">إعدادات حسابك</span><h3>ملفي وخصوصيتي</h3><p class="sc-private-note">أنت تتحكم بما يظهر للآخرين. يمكنك تخصيص التفاصيل للأعضاء أو المتابعين أو من قبلت طلب تعارفهم أو لأعضاء VIP فقط. إذا اخترت «VIP فقط» ستبقى المعلومة محفوظة بملفك، لكن لا يراها إلا صاحب اشتراك VIP فعّال. الإعداد الافتراضي لكل معلومة هو «أنا فقط».</p><label class="sc-editor-field">من يستطيع رؤية ملفك بشكل عام<select id="scProfileVisibility">'+audienceOptions(visibility)+'</select></label><div class="sc-editor-grid"><label class="sc-editor-field">العمر<input id="scEditAge" type="number" min="18" max="90" value="'+esc(d.age||'')+'"></label><label class="sc-editor-field">المدينة<input id="scEditCity" maxlength="80" value="'+esc(d.city||'')+'"></label><label class="sc-editor-field">المهنة<input id="scEditOccupation" maxlength="100" value="'+esc(d.occupation||'')+'"></label><label class="sc-editor-field">التعليم<select id="scEditEducation">'+educationOptions.map(([v,l])=>'<option value="'+v+'" '+((d.education_level||'')===v?'selected':'')+'>'+l+'</option>').join('')+'</select></label><label class="sc-editor-field">الحالة الاجتماعية<select id="scEditMarital">'+maritalOptions.map(([v,l])=>'<option value="'+v+'" '+((d.marital_status||'')===v?'selected':'')+'>'+l+'</option>').join('')+'</select></label><label class="sc-editor-field">الهوايات (افصل بينها بفواصل)<input id="scEditHobbies" maxlength="300" value="'+esc(Array.isArray(d.hobbies)?d.hobbies.join('، '):'')+'"></label><label class="sc-editor-field sc-editor-full">نبذة عني<textarea id="scEditBio" maxlength="700" rows="3">'+esc(d.profile_bio||'')+'</textarea></label></div><h4>معلومات إضافية تزيد اكتمال ملفك</h4><div class="sc-editor-grid"><label class="sc-editor-field">الاختصاص التعليمي<input id="scEditSpecialty" maxlength="120" value="'+esc(d.education_specialty||'')+'"></label><label class="sc-editor-field">الطائفة / الدين<input id="scEditReligion" maxlength="80" value="'+esc(d.religion||'')+'"></label><label class="sc-editor-field">بلد الإقامة<input id="scEditCountry" maxlength="80" value="'+esc(d.residence_country||'')+'"></label><label class="sc-editor-field">مدينة الإقامة<input id="scEditResidenceCity" maxlength="80" value="'+esc(d.residence_city||'')+'"></label><label class="sc-editor-field">مدينة الأصل<input id="scEditOriginCity" maxlength="100" value="'+esc(d.origin_city||'')+'"></label><label class="sc-editor-field">الطول (سم)<input id="scEditHeight" type="number" min="100" max="250" step="0.5" value="'+esc(d.height_cm??'')+'"></label><label class="sc-editor-field">دقة الطول<select id="scEditHeightAccuracy"><option value="" '+(d.height_accuracy?'':'selected')+'>لم أحدد</option><option value="exact" '+(d.height_accuracy==='exact'?'selected':'')+'>دقيق</option><option value="approximate" '+(d.height_accuracy==='approximate'?'selected':'')+'>تقريبي</option></select></label><label class="sc-editor-field">الوزن (كغ)<input id="scEditWeight" type="number" min="30" max="300" step="0.5" value="'+esc(d.weight_kg??'')+'"></label><label class="sc-editor-field">دقة الوزن<select id="scEditWeightAccuracy"><option value="" '+(d.weight_accuracy?'':'selected')+'>لم أحدد</option><option value="exact" '+(d.weight_accuracy==='exact'?'selected':'')+'>دقيق</option><option value="approximate" '+(d.weight_accuracy==='approximate'?'selected':'')+'>تقريبي</option></select></label><label class="sc-editor-field">الرغبة بالإنجاب<select id="scEditWantsChildren">'+optionHtml(childrenWantOptions,d.wants_children)+'</select></label><label class="sc-editor-field">هل لديك أطفال؟<select id="scEditHasChildren">'+optionHtml(yesNoOptions,d.has_children)+'</select></label><label class="sc-editor-field">التدخين<select id="scEditSmoking">'+optionHtml(smokingOptions,d.smoking_status)+'</select></label><label class="sc-editor-field">نطاق الدخل<select id="scEditIncome">'+optionHtml(incomeOptions,d.annual_income_range)+'</select></label><label class="sc-editor-field">عملة الدخل<select id="scEditIncomeCurrency">'+optionHtml(currencyOptions,d.annual_income_currency||'USD')+'</select></label><label class="sc-editor-field">المستوى المادي<input id="scEditFinancial" maxlength="80" value="'+esc(d.financial_level||'')+'"></label><label class="sc-editor-field sc-editor-full"><span>السماح بعرض نطاق الدخل عند اختيار جمهور مناسب</span><input id="scEditShareIncome" type="checkbox" '+(d.share_income?'checked':'')+'></label></div><h4>مين بيشوف كل معلومة؟</h4><p class="sc-private-note">المعلومات التي تكتبها بالأعلى تُحفظ في ملفك الشخصي. من القائمة التالية اختر بجانب كل معلومة من يستطيع رؤيتها؛ مثلاً العمر، المدينة، الطائفة أو الدخل. اختيار «أنا فقط» يخفيها عن بقية الأعضاء.</p><div class="sc-privacy-list">'+privacyFields+'</div><button class="sc-gold-btn" id="scSaveProfile" type="button">حفظ الملف والخصوصية</button></div>';
 document.body.appendChild(modal);modal.querySelector('.sc-dialog-close').onclick=()=>modal.remove();modal.onclick=e=>{if(e.target===modal)modal.remove()};
 modal.querySelector('#scSaveProfile').onclick=async()=>{
  const btn=modal.querySelector('#scSaveProfile');btn.disabled=true;btn.textContent='جارٍ الحفظ...';
  const payload={...d,nickname:profile.nickname,avatar:profile.avatar,age:$('scEditAge').value,city:$('scEditCity').value.trim(),occupation:$('scEditOccupation').value.trim(),education_level:$('scEditEducation').value,education_specialty:$('scEditSpecialty').value.trim(),marital_status:$('scEditMarital').value,profile_bio:$('scEditBio').value.trim(),hobbies:$('scEditHobbies').value.split(/[،,]/).map(x=>x.trim()).filter(Boolean).slice(0,5),religion:$('scEditReligion').value.trim(),residence_country:$('scEditCountry').value.trim(),residence_city:$('scEditResidenceCity').value.trim(),origin_city:$('scEditOriginCity').value.trim(),height_cm:$('scEditHeight').value?Number($('scEditHeight').value):null,height_accuracy:$('scEditHeight').value?$('scEditHeightAccuracy').value:null,weight_kg:$('scEditWeight').value?Number($('scEditWeight').value):null,weight_accuracy:$('scEditWeight').value?$('scEditWeightAccuracy').value:null,wants_children:$('scEditWantsChildren').value,has_children:$('scEditHasChildren').value,smoking_status:$('scEditSmoking').value,annual_income_range:$('scEditIncome').value,annual_income_currency:$('scEditIncomeCurrency').value,share_income:$('scEditShareIncome').checked,financial_level:$('scEditFinancial').value.trim()};
  const field_visibility={};modal.querySelectorAll('[data-profile-privacy]').forEach(el=>field_visibility[el.dataset.profilePrivacy]=el.value);
  const {error}=await marriageDB.rpc('marriage_social_save_profile',{p_details:payload,p_visibility:$('scProfileVisibility').value,p_field_visibility:field_visibility});
  if(error){toast(error.message);btn.disabled=false;btn.textContent='حفظ الملف والخصوصية';return}
  toast('تم حفظ معلوماتك وإعدادات الخصوصية.');modal.remove();await loadCommunity();showProfile(marriageUser.id);
 };
}
async function giftItemFlow(uid){
 if(uid===marriageUser.id)return;
 const {data:items,error}=await marriageDB.from('marriage_social_inventory').select('id,expires_at,item:marriage_social_inventory_catalog(id,name,vip_only,giftable,required_vip_feature)').eq('user_id',marriageUser.id).eq('item.giftable',true);
 if(error){toast(error.message);return}
 const eligible=(items||[]).filter(x=>x.item?.giftable&&(!x.expires_at||new Date(x.expires_at)>new Date())&&(!x.item?.vip_only||isVip)&&(!x.item?.required_vip_feature||featureOpen(x.item.required_vip_feature)));
 if(!eligible.length){toast('لا تملك حالياً مقتنى قابلاً للإهداء.');return}
 const modal=document.createElement('div');modal.className='sc-dialog-backdrop';
 modal.innerHTML='<div class="sc-dialog"><button class="sc-dialog-close" type="button">×</button><div class="sc-profile-emblem">✧</div><span class="sc-profile-label">هدية من خزانتي</span><h3>إهداء مقتنى إلى '+esc(author(uid).name)+'</h3><label class="sc-select-label">اختر المقتنى<select id="scItemGiftSelect">'+eligible.map(x=>'<option value="'+x.id+'">'+esc(x.item.name)+'</option>').join('')+'</select></label><input id="scItemGiftMessage" maxlength="300" placeholder="رسالة قصيرة (اختياري)"><p class="sc-private-note">ستبقى نسختك في خزانتك، وسيحصل العضو الآخر على نسخة مستقلة.</p><button class="sc-gold-btn" id="scItemGiftSend" type="button">إرسال الهدية ✦</button></div>';
 document.body.appendChild(modal);modal.querySelector('.sc-dialog-close').onclick=()=>modal.remove();modal.onclick=e=>{if(e.target===modal)modal.remove()};
 $('scItemGiftSend').onclick=async()=>{const btn=$('scItemGiftSend');btn.disabled=true;const {error}=await marriageDB.rpc('marriage_social_gift_item',{p_inventory_id:$('scItemGiftSelect').value,p_recipient_id:uid,p_message:$('scItemGiftMessage').value.trim()});if(error){toast(error.message);btn.disabled=false;return}toast('تم إرسال الهدية، وستبقى نسختك في خزانتك.');scSound('gift',btn);modal.remove();refreshUnread()};
}
async function giftFlow(uid){
 if(uid===marriageUser.id)return;const a=author(uid),modal=document.createElement('div');modal.className='sc-dialog-backdrop';
 modal.innerHTML='<div class="sc-dialog"><button class="sc-dialog-close" type="button">×</button><div class="sc-profile-emblem">✧</div><span class="sc-profile-label">هدية من القلب</span><h3>إهداء عضوية VIP إلى '+esc(a.name)+'</h3><p class="sc-private-note">طلب الهدية لا يفعّل الاشتراك. يجب التواصل مع إدارة الموقع لإتمام الدفع والتفعيل يدوياً.</p><label class="sc-select-label">اختر مدة الهدية<select id="scGiftMonths"><option value="1">شهر واحد</option><option value="3">3 أشهر</option><option value="6">6 أشهر</option><option value="12">سنة كاملة</option></select></label><button class="sc-gold-btn" id="scGiftWhatsApp" type="button">التواصل مع الإدارة عبر واتساب ↗</button></div>';
 document.body.appendChild(modal);modal.querySelector('.sc-dialog-close').onclick=()=>modal.remove();modal.onclick=e=>{if(e.target===modal)modal.remove()};
 $('scGiftWhatsApp').onclick=async()=>{const months=Number($('scGiftMonths').value),btn=$('scGiftWhatsApp');btn.disabled=true;const {data:id,error}=await marriageDB.rpc('marriage_social_create_gift_request',{p_recipient_id:uid,p_package_months:months});if(error){btn.disabled=false;toast(error.message);return}
 const [me,him]=await Promise.all([marriageDB.from('marriage_member_profiles').select('nickname').eq('user_id',marriageUser.id).maybeSingle(),marriageDB.from('marriage_member_profiles').select('nickname').eq('user_id',uid).maybeSingle()]);
 const msg='مرحباً إدارة موقع خطبة وزواج ❤️\nأرغب بإهداء عضوية VIP.\nاسم المُهدي: '+(me.data?.nickname||'عضو')+'\nمعرّف حساب المُهدي: '+marriageUser.id+'\nاسم المستلم: '+(him.data?.nickname||a.name)+'\nمعرّف حساب المستلم: '+uid+'\nالباقة: '+months+' أشهر\nرقم طلب الهدية: '+id+'\nمصدر الطلب: إهداء من عضو\nأرجو التواصل معي لإتمام الدفع وتفعيل الهدية.';
 const wa=typeof WA_NUMBER!=='undefined'?WA_NUMBER:'';if(!wa){toast('رقم واتساب الإدارة غير متاح حالياً.');return}window.open('https://wa.me/'+wa+'?text='+encodeURIComponent(msg),'_blank','noopener');modal.remove();
 };
}

function friendActionMarkup(uid){
 const state=friendStates[uid]||'none',canFriend=isVip||socialTestMode;
 if(state==='blocked')return '<button class="sc-friend-action" type="button" disabled>التواصل محظور</button>';
 if(state==='friends')return '<button class="sc-friend-action is-done" type="button" disabled>✓ صديق</button><button class="sc-message-action" data-message-to="'+uid+'" type="button">'+(!canFriend?'✉ طلب مراسلة · VIP':vipTier==='royal'?'✉ مراسلة مباشرة':'✉ طلب مراسلة')+'</button>';
 if(state==='sent')return '<button class="sc-friend-action" type="button" disabled>⏳ طلب الصداقة مرسل</button>';
 if(state==='declined')return '<button class="sc-friend-action" type="button" disabled>تم رفض طلب الصداقة</button>';
 if(state==='received')return '<button class="sc-friend-action" data-friend-accept="'+uid+'" type="button">✓ قبول الصداقة</button><button class="sc-friend-decline" data-friend-decline="'+uid+'" type="button">رفض</button>';
 return '<button class="sc-friend-action" data-friend-add="'+uid+'" type="button">'+(canFriend?'＋ إضافة صديق':'＋ إضافة صديق · VIP')+'</button>';
}
function bindFriendActions(root){
 root.querySelectorAll('[data-friend-add]').forEach(b=>b.onclick=async()=>{if(!isVip&&!socialTestMode){vipNotice('إضافة الأصدقاء متاحة من VIP فضي (4 طلبات يومياً)، أو ذهبي (7 طلبات)، والملكي بلا حد.');return}b.disabled=true;const uid=b.dataset.friendAdd;const {error}=await marriageDB.rpc('marriage_social_send_friend_request',{p_recipient_id:uid});if(error){toast(error.message);b.disabled=false;return}friendStates[uid]='sent';scSound('follow',b);toast('تم إرسال طلب الصداقة.');refreshUnread();if(b.closest('.sc-dialog-backdrop')){b.outerHTML=friendActionMarkup(uid)}else loadCommunity()});
 root.querySelectorAll('[data-friend-accept],[data-friend-decline]').forEach(b=>b.onclick=async()=>{const uid=b.dataset.friendAccept||b.dataset.friendDecline;const {data,error}=await marriageDB.from('marriage_social_friend_requests').select('id').eq('sender_id',uid).eq('recipient_id',marriageUser.id).eq('status','pending').maybeSingle();if(error||!data){toast(error?.message||'الطلب غير موجود');return}const status=b.hasAttribute('data-friend-accept')?'accepted':'declined';const r=await marriageDB.rpc('marriage_social_respond_friend_request',{p_request_id:data.id,p_status:status});if(r.error){toast(r.error.message);return}friendStates[uid]=status==='accepted'?'friends':'none';scSound('follow',b);toast(status==='accepted'?'تم قبول طلب الصداقة.':'تم رفض طلب الصداقة.');refreshUnread();if(b.closest('.sc-dialog-backdrop')){const modal=b.closest('.sc-dialog-backdrop');modal.remove();showProfile(uid)}else loadCommunity()});
 root.querySelectorAll('[data-message-to]').forEach(b=>b.onclick=async()=>{const uid=b.dataset.messageTo;if(!isVip&&!socialTestMode){vipNotice('المراسلة الخاصة متاحة لعضوية VIP فضي وما فوق، بعد قبول الصداقة.');return}b.disabled=true;const {data,error}=await marriageDB.rpc('marriage_social_send_private_request',{p_recipient_id:uid});b.disabled=false;if(error){toast(error.message);return}const {data:chatState}=await marriageDB.from('marriage_social_private_requests').select('status').eq('id',data).maybeSingle();if(chatState?.status==='accepted'){scSound('send',b);toast(vipTier==='royal'?'تم فتح المحادثة مباشرة.':'المحادثة مفعّلة بالفعل.');openPrivateChat(data,uid)}else{scSound('send',b);toast('تم إرسال طلب المراسلة. بانتظار موافقة الطرف الآخر.');refreshUnread()}});
}
async function reportPost(postId){
 const modal=document.createElement('div');modal.className='sc-dialog-backdrop';modal.innerHTML='<div class="sc-dialog sc-report-dialog"><button class="sc-dialog-close" type="button">×</button><span class="sc-profile-label">حماية مجتمع زواج بوك</span><h3>إبلاغ عن منشور</h3><p class="sc-private-note">اختر سبب البلاغ، وسيصل إلى إدارة الموقع لمراجعته بسرية.</p><label for="scReportReason">سبب الإبلاغ</label><select id="scReportReason"><option value="محتوى مسيء أو غير لائق">محتوى مسيء أو غير لائق</option><option value="تحرش أو مضايقة">تحرش أو مضايقة</option><option value="احتيال أو طلب أموال">احتيال أو طلب أموال</option><option value="انتحال شخصية">انتحال شخصية</option><option value="معلومات مضللة">معلومات مضللة</option><option value="محتوى مخالف لقواعد الموقع">محتوى مخالف لقواعد الموقع</option><option value="أخرى">سبب آخر</option></select><textarea id="scReportDetails" rows="3" maxlength="900" placeholder="تفاصيل إضافية تساعد الإدارة (اختياري)..."></textarea><div class="sc-report-actions"><button class="sc-gold-btn" id="scSubmitReport" type="button">إرسال البلاغ للإدارة</button><button class="sc-vip-later" type="button" id="scCancelReport">إلغاء</button></div><div id="scReportStatus" class="sc-private-note" role="status"></div></div>';document.body.appendChild(modal);
 const close=()=>modal.remove();modal.querySelector('.sc-dialog-close').onclick=close;modal.querySelector('#scCancelReport').onclick=close;modal.onclick=e=>{if(e.target===modal)close()};
 modal.querySelector('#scSubmitReport').onclick=async()=>{const reason=modal.querySelector('#scReportReason').value,details=modal.querySelector('#scReportDetails').value.trim(),body=details?reason+' — '+details:reason,btn=modal.querySelector('#scSubmitReport');btn.disabled=true;const {error}=await marriageDB.rpc('marriage_social_report_post',{p_post_id:postId,p_reason:body});if(error){modal.querySelector('#scReportStatus').textContent=error.message;btn.disabled=false;return}modal.querySelector('#scReportStatus').textContent='تم إرسال البلاغ إلى الإدارة بنجاح. شكراً لمساعدتنا في حماية المجتمع.';btn.textContent='تم الإرسال ✓';scSound('send',btn);refreshUnread();setTimeout(close,1300)};
}
async function showPostLikes(postId){
 if(!isVip||vipTier==='silver'){vipNotice('عرض أسماء من أعجبوا بمنشوراتك متاح للذهبي (إعجابات الرجال) والملكي (إعجابات الجميع).');return}
 const {data,error}=await marriageDB.rpc('marriage_social_get_post_likes',{p_post_id:postId});if(error){toast(error.message);return}
 const modal=document.createElement('div');modal.className='sc-dialog-backdrop';modal.innerHTML='<div class="sc-dialog sc-wide-dialog"><button class="sc-dialog-close" type="button">×</button><span class="sc-profile-label">تفاعلات المنشور</span><h3>من أعجب بمنشورك</h3><div class="sc-private-note">'+(vipTier==='gold'?'الذهبي يعرض إعجابات الأعضاء الرجال فقط.':'الملكي يعرض إعجابات الرجال والنساء.')+'</div><div class="sc-friends-list">'+((data||[]).map(x=>'<button class="sc-friend-row" data-like-profile="'+x.user_id+'" type="button"><b>'+esc(x.nickname)+'</b><small>'+(x.gender==='male'?'عضو':'عضوة')+' · '+fmt(x.created_at)+'</small></button>').join('')||'<p class="sc-private-note">لا توجد أسماء متاحة للعرض.</p>')+'</div></div>';document.body.appendChild(modal);modal.querySelector('.sc-dialog-close').onclick=()=>modal.remove();modal.onclick=e=>{if(e.target===modal)modal.remove()};modal.querySelectorAll('[data-like-profile]').forEach(b=>b.onclick=()=>{const id=b.dataset.likeProfile;modal.remove();showProfile(id)});
}
async function showFriendsCenter(){
 const [{data:requests,error},{data:friends,friendsError}]=await Promise.all([marriageDB.rpc('marriage_social_my_friend_requests'),marriageDB.rpc('marriage_social_my_friends')]);
 if(error){toast(error.message);return}
 const incoming=(requests||[]).filter(x=>x.is_incoming),outgoing=(requests||[]).filter(x=>!x.is_incoming);
 const row=x=>'<div class="sc-friend-row"><div><b>'+esc(x.nickname||'عضو')+'</b><small>'+fmt(x.created_at)+'</small></div>'+(x.is_incoming?'<button data-accept-request="'+x.request_id+'" type="button">قبول</button><button data-decline-request="'+x.request_id+'" type="button">رفض</button>':'<span>بانتظار الرد</span>')+'</div>';
 const friendRow=x=>'<div class="sc-friend-row"><div><b>'+esc(x.nickname||'عضو')+'</b><small>صديق منذ '+fmt(x.created_at)+'</small></div><button data-friend-profile="'+x.friend_id+'" type="button">عرض الملف</button><button data-friend-message="'+x.friend_id+'" type="button">مراسلة</button></div>';
 const modal=document.createElement('div');modal.className='sc-dialog-backdrop';modal.innerHTML='<div class="sc-dialog sc-wide-dialog"><button class="sc-dialog-close" type="button">×</button><span class="sc-profile-label">دائرة أصدقائك</span><h3>أصدقائي وطلبات الصداقة</h3><h4>أصدقائي ('+(friends||[]).length+')</h4><div class="sc-friends-list">'+((friends||[]).map(friendRow).join('')||'<p class="sc-private-note">لم تقبل أي طلب صداقة بعد.</p>')+'</div><h4>طلبات واردة ('+incoming.length+')</h4><div class="sc-friends-list">'+(incoming.map(row).join('')||'<p class="sc-private-note">لا توجد طلبات واردة.</p>')+'</div><h4>طلبات أرسلتها ('+outgoing.length+')</h4><div class="sc-friends-list">'+(outgoing.map(row).join('')||'<p class="sc-private-note">لا توجد طلبات معلّقة.</p>')+'</div></div>';document.body.appendChild(modal);modal.querySelector('.sc-dialog-close').onclick=()=>modal.remove();modal.onclick=e=>{if(e.target===modal)modal.remove()};
 modal.querySelectorAll('[data-accept-request],[data-decline-request]').forEach(btn=>btn.onclick=async()=>{const status=btn.hasAttribute('data-accept-request')?'accepted':'declined',id=btn.dataset.acceptRequest||btn.dataset.declineRequest;const {error}=await marriageDB.rpc('marriage_social_respond_friend_request',{p_request_id:id,p_status:status});if(error){toast(error.message);return}toast(status==='accepted'?'تم قبول الصداقة.':'تم رفض الطلب.');modal.remove();showFriendsCenter();refreshUnread()});
 modal.querySelectorAll('[data-friend-profile]').forEach(btn=>btn.onclick=()=>{const id=btn.dataset.friendProfile;modal.remove();showProfile(id)});
 modal.querySelectorAll('[data-friend-message]').forEach(btn=>btn.onclick=async()=>{const id=btn.dataset.friendMessage;if(!isVip&&!socialTestMode){vipNotice('المراسلة الخاصة متاحة لعضوية VIP فضي وما فوق.');return}const {data,error}=await marriageDB.rpc('marriage_social_send_private_request',{p_recipient_id:id});if(error){toast(error.message);return}const {data:chatState}=await marriageDB.from('marriage_social_private_requests').select('status').eq('id',data).maybeSingle();modal.remove();if(chatState?.status==='accepted')openPrivateChat(data,id);else{toast('تم إرسال طلب المراسلة.');refreshUnread()}});
}
async function showPrivateInbox(){
 const {data,error}=await marriageDB.rpc('marriage_social_get_private_inbox');if(error){toast(error.message);return}
 const rows=data||[];
 const row=x=>'<div class="sc-private-thread"><div><b>'+esc(x.other_name||'عضو')+'</b><small>'+(x.status==='pending'?(x.is_incoming?'طلب مراسلة وارد':'بانتظار موافقتهم'):x.status==='accepted'?'محادثة مفعّلة':'غير متاحة')+' · '+fmt(x.last_at)+'</small><p>'+esc(x.last_message||'لا توجد رسائل بعد')+'</p></div>'+(x.status==='pending'&&x.is_incoming?'<button data-private-accept="'+x.request_id+'" type="button">قبول</button><button data-private-decline="'+x.request_id+'" type="button">رفض</button>':x.status==='accepted'?'<button data-open-chat="'+x.request_id+'" data-other="'+x.other_id+'" type="button">فتح المحادثة</button>':'')+'</div>';
 const modal=document.createElement('div');modal.className='sc-dialog-backdrop';modal.innerHTML='<div class="sc-dialog sc-wide-dialog"><button class="sc-dialog-close" type="button">×</button><span class="sc-profile-label">مركز الرسائل</span><h3>الرسائل الخاصة</h3><div class="sc-private-threads">'+(rows.map(row).join('')||'<p class="sc-private-note">لا توجد طلبات أو محادثات بعد. أضف صديقاً أولاً.</p>')+'</div></div>';document.body.appendChild(modal);modal.querySelector('.sc-dialog-close').onclick=()=>modal.remove();modal.onclick=e=>{if(e.target===modal)modal.remove()};
 modal.querySelectorAll('[data-private-accept],[data-private-decline]').forEach(b=>b.onclick=async()=>{const status=b.hasAttribute('data-private-accept')?'accepted':'declined',id=b.dataset.privateAccept||b.dataset.privateDecline;const {error}=await marriageDB.rpc('marriage_social_respond_private_request',{p_request_id:id,p_status:status});if(error){toast(error.message);return}modal.remove();showPrivateInbox();refreshUnread()});
 modal.querySelectorAll('[data-open-chat]').forEach(b=>b.onclick=()=>{modal.remove();openPrivateChat(b.dataset.openChat,b.dataset.other)});
}
async function openPrivateChat(requestId,otherId){
 const modal=document.createElement('div');modal.className='sc-dialog-backdrop';modal.innerHTML='<div class="sc-dialog sc-wide-dialog sc-private-chat-dialog"><button class="sc-dialog-close" type="button">×</button><span class="sc-profile-label">محادثة خاصة</span><h3>رسائلكما</h3><div id="scPrivateMessages" class="sc-private-messages">جارٍ تحميل المحادثة...</div><form id="scPrivateSendForm" class="sc-private-send"><input id="scPrivateMessageInput" maxlength="3000" placeholder="اكتب رسالتك باحترام..." autocomplete="off"><button type="submit">إرسال</button></form><button class="sc-block-member" id="scPrivateBlock" type="button">حظر هذا العضو</button></div>';document.body.appendChild(modal);modal.querySelector('.sc-dialog-close').onclick=()=>modal.remove();modal.onclick=e=>{if(e.target===modal)modal.remove()};
 const host=modal.querySelector('#scPrivateMessages');
 const load=async()=>{const {data,error}=await marriageDB.rpc('marriage_social_get_private_messages',{p_request_id:requestId});if(error){host.textContent=error.message;return}host.innerHTML=(data||[]).map(m=>'<div class="sc-private-bubble '+(m.sender_id===marriageUser.id?'mine':'theirs')+'"><p>'+esc(m.body).replace(/\n/g,'<br>')+'</p><small>'+fmt(m.created_at)+'</small></div>').join('')||'<p class="sc-private-note">ابدأوا الحديث بكلمة طيبة.</p>';host.scrollTop=host.scrollHeight};
 await load();
 modal.querySelector('#scPrivateSendForm').onsubmit=async e=>{e.preventDefault();const input=modal.querySelector('#scPrivateMessageInput'),body=input.value.trim();if(!body)return;const btn=modal.querySelector('button[type="submit"]');btn.disabled=true;const {error}=await marriageDB.rpc('marriage_social_send_private_message',{p_request_id:requestId,p_body:body});btn.disabled=false;if(error){toast(error.message);return}input.value='';scSound('send',btn);await load()};
 modal.querySelector('#scPrivateBlock').onclick=async()=>{if(!confirm('هل تريد حظر هذا العضو وإيقاف المحادثة؟'))return;const {error}=await marriageDB.rpc('marriage_social_block_member',{p_target_id:otherId});if(error){toast(error.message);return}toast('تم حظر العضو.');modal.remove()};
}
async function showWomenWheel(){
 if(marriageMember?.gender!=='female'){toast('عجلة الهدية مخصصة لحسابات النساء فقط.');return}
 const {data:claim}=await marriageDB.from('marriage_social_wheel_claims').select('tier,claimed_at,activated_at,package_id').eq('user_id',marriageUser.id).maybeSingle();
 const modal=document.createElement('div');modal.className='sc-dialog-backdrop';modal.innerHTML='<div class="sc-dialog sc-wheel-dialog"><button class="sc-dialog-close" type="button">×</button><div class="sc-wheel-logo">🎁</div><span class="sc-profile-label">هدية من صاحب الموقع</span><h3>عجلة VIP النسائية</h3><p>لأنكِ عضوة في زواج بوك، نهديك فرصة ربح باقة VIP عشوائية لمدة 3 أيام.</p><div class="sc-wheel" id="scVipWheel"><span>فضي</span><span>ذهبي</span><span>ملكي</span></div><div id="scWheelResult" class="sc-wheel-result">'+(claim?(claim.activated_at?'تم تفعيل هديتك مسبقاً.':'لديك هدية جاهزة للتفعيل.'):'اضغطي لبدء الدوران')+'</div><div id="scWheelFeatures"></div><button class="sc-gold-btn" id="scWheelSpin" type="button" '+(claim?'disabled':'')+'>ابدئي الدوران</button><button class="sc-gold-btn" id="scWheelActivate" type="button" '+(!claim||claim.activated_at?'hidden':'')+'>تفعيل هديتي لمدة 3 أيام</button></div>';document.body.appendChild(modal);modal.querySelector('.sc-dialog-close').onclick=()=>modal.remove();modal.onclick=e=>{if(e.target===modal)modal.remove()};
 const featureLabels={publish_text:'نشر النصوص',publish_media:'نشر الصور والفيديو',stories:'نشر القصص',comments:'التعليق',follow:'المتابعة',browse_profiles:'تصفح الملفات',profile_visitors:'معرفة زوار الملف',advanced_search:'البحث المتقدم',vip_profile_details:'تفاصيل الملفات',view_vip_listings:'طلبات VIP الخارجية',priority_profile:'أولوية الظهور',exclusive_cosmetics:'المقتنيات الحصرية'};
 const wheelFeatures=(tier,flags)=>{const list=Object.entries(flags||{}).filter(([,v])=>v===true).map(([k])=>featureLabels[k]||k);const extras=tier==='silver'?['10 تعليقات يومياً','4 طلبات صداقة يومياً','طلبات مراسلة بعد قبول الصداقة، ولا تفتح المحادثة إلا بموافقة الطرف الآخر','الإعجابات تظهر كعدد فقط','فتح قسم VIP الخارجي حسب جنس الحساب']:tier==='gold'?['20 تعليقاً يومياً','7 طلبات صداقة يومياً','طلبات مراسلة بعد قبول الصداقة، ولا تفتح المحادثة إلا بموافقة الطرف الآخر','عرض أسماء إعجابات الرجال فقط','فتح قسم VIP الخارجي حسب جنس الحساب']:['تعليقات بلا حد','طلبات صداقة بلا حد','مراسلة مباشرة بعد قبول الصداقة، مع حق الطرف الآخر بالحظر','عرض أسماء إعجابات الرجال والنساء','فتح قسم VIP الخارجي حسب جنس الحساب'];return [...new Set([...list,...extras])]};
 if(claim){modal.querySelector('#scWheelResult').textContent='ربحتِ باقة VIP '+({silver:'فضية',gold:'ذهبية',royal:'ملكية'}[claim.tier]||claim.tier)+'.';const {data:plan}=await marriageDB.from('marriage_vip_packages').select('feature_flags').eq('id',claim.package_id).maybeSingle();const labels={publish_text:'نشر النصوص',publish_media:'نشر الصور والفيديو',stories:'نشر القصص',comments:'التعليق',follow:'المتابعة',browse_profiles:'تصفح الملفات',profile_visitors:'معرفة زوار الملف',advanced_search:'البحث المتقدم',vip_profile_details:'تفاصيل الملفات',view_vip_listings:'طلبات VIP الخارجية',priority_profile:'أولوية الظهور',exclusive_cosmetics:'المقتنيات الحصرية'};const features=wheelFeatures(claim.tier,plan?.feature_flags);modal.querySelector('#scWheelFeatures').innerHTML='<b>ميزات الباقة التي ربحتِها:</b><ul>'+features.map(x=>'<li>'+esc(x)+'</li>').join('')+'</ul>';}
 modal.querySelector('#scWheelSpin').onclick=async()=>{const btn=modal.querySelector('#scWheelSpin');btn.disabled=true;modal.querySelector('#scVipWheel').classList.add('spinning');const {data,error}=await marriageDB.rpc('marriage_social_spin_women_vip_wheel');modal.querySelector('#scVipWheel').classList.remove('spinning');if(error){toast(error.message);btn.disabled=false;return}modal.querySelector('#scWheelResult').textContent=data.message;scSound('gift',btn);const features=wheelFeatures(data.tier,data.features);modal.querySelector('#scWheelFeatures').innerHTML='<b>ميزات الباقة التي ربحتِها:</b><ul>'+features.map(x=>'<li>'+esc(x)+'</li>').join('')+'</ul>';modal.querySelector('#scWheelActivate').hidden=false};
 modal.querySelector('#scWheelActivate').onclick=async()=>{const btn=modal.querySelector('#scWheelActivate');btn.disabled=true;const {data,error}=await marriageDB.rpc('marriage_social_activate_wheel_vip');if(error){toast(error.message);btn.disabled=false;return}scSound('gift',btn);modal.querySelector('#scWheelResult').textContent='تم تفعيل VIP '+({silver:'الفضية',gold:'الذهبية',royal:'الملكية'}[data.tier]||data.tier)+' حتى '+fmt(data.ends_at);modal.querySelector('#scWheelFeatures').insertAdjacentHTML('beforeend','<p>كل الميزات المذكورة أعلاه أصبحت مفعّلة لمدة ثلاثة أيام.</p>');modal.querySelector('#scWheelActivate').hidden=true;await loadEntitlements();await loadCommunity();refreshUnread()};
}
function openImageViewer(src,alt){
 if(!src)return;const modal=document.createElement('div');modal.className='sc-image-viewer';modal.innerHTML='<button type="button" class="sc-image-viewer-close" aria-label="إغلاق">×</button><img src="'+esc(src)+'" alt="'+esc(alt||'صورة')+'" draggable="false"><span>زواج بوك</span>';document.body.appendChild(modal);modal.querySelector('img').oncontextmenu=e=>e.preventDefault();modal.querySelector('img').ondragstart=e=>e.preventDefault();modal.querySelector('.sc-image-viewer-close').onclick=()=>modal.remove();modal.onclick=e=>{if(e.target===modal)modal.remove()};document.addEventListener('keydown',function closeOnEsc(e){if(e.key==='Escape'){modal.remove();document.removeEventListener('keydown',closeOnEsc)}});
}
function bindImageViewer(root){
 root.querySelectorAll('.sc-avatar img,.sc-profile-emblem img,.sc-post-media img').forEach(img=>{if(img.dataset.viewerBound)return;img.dataset.viewerBound='1';img.style.cursor='zoom-in';img.oncontextmenu=e=>e.preventDefault();img.ondragstart=e=>e.preventDefault();img.onclick=e=>{e.preventDefault();e.stopPropagation();openImageViewer(img.currentSrc||img.src,img.alt)}});
}
async function showNotifications(){
 const modal=document.createElement('div');modal.className='sc-dialog-backdrop';modal.innerHTML='<div class="sc-dialog sc-wide-dialog"><button class="sc-dialog-close" type="button">×</button><span class="sc-profile-label">مركز التنبيهات</span><h3>إشعاراتك</h3><div id="scNoticeList">جارٍ التحميل...</div></div>';document.body.appendChild(modal);modal.querySelector('.sc-dialog-close').onclick=()=>modal.remove();modal.onclick=e=>{if(e.target===modal)modal.remove()};
 const {data,error}=await marriageDB.rpc('marriage_social_get_notifications');
 const list=$('scNoticeList');if(error){list.textContent='تعذر تحميل الإشعارات.';return}if(!data?.length){list.innerHTML='<p class="sc-private-note">لا توجد إشعارات جديدة.</p>';return}
 const canShowLikeActor=n=>n.kind!=='like'||!!n.actor_id;
 const actionFor=n=>['friend_request','friend_response'].includes(n.kind)?'<button data-notice-action="friends" type="button">مراجعة طلب الصداقة</button>':(['private_request','private_message','private_response'].includes(n.kind)?'<button data-notice-action="messages" type="button">فتح الرسائل</button>':n.kind==='like'&&isVip&&['gold','royal'].includes(vipTier)?'<button data-notice-action="likes" data-notice-entity="'+n.entity_id+'" type="button">عرض أسماء المعجبين</button>':n.kind==='post_report'?'<span class="sc-admin-report-note">بلاغ إداري جديد</span>':'');
 list.innerHTML=data.map(n=>'<div class="sc-notice '+(n.read_at?'':'is-unread')+'"><b>'+esc(n.body||'إشعار جديد')+'</b><small>'+fmt(n.created_at)+'</small>'+(n.actor_id&&canShowLikeActor(n)?'<button type="button" class="sc-notice-profile" data-notice-profile="'+n.actor_id+'">عرض الملف الشخصي</button>':'')+actionFor(n)+'</div>').join('');
 list.querySelectorAll('[data-notice-profile]').forEach(btn=>btn.onclick=()=>{modal.remove();showProfile(btn.dataset.noticeProfile)});
 list.querySelectorAll('[data-notice-action="friends"]').forEach(btn=>btn.onclick=()=>{modal.remove();showFriendsCenter()});
 list.querySelectorAll('[data-notice-action="messages"]').forEach(btn=>btn.onclick=()=>{modal.remove();showPrivateInbox()});
 list.querySelectorAll('[data-notice-action="likes"]').forEach(btn=>btn.onclick=()=>{const id=btn.dataset.noticeEntity;modal.remove();showPostLikes(id)});
 await marriageDB.from('marriage_social_notifications').update({read_at:new Date().toISOString()}).eq('recipient_id',marriageUser.id).is('read_at',null);$('scUnreadDot').hidden=true;
}
async function refreshUnread(){const {count}=await marriageDB.from('marriage_social_notifications').select('id',{count:'exact',head:true}).eq('recipient_id',marriageUser.id).is('read_at',null);$('scUnreadDot').hidden=!(count>0)}
async function showCabinet(){
 const modal=document.createElement('div');modal.className='sc-dialog-backdrop';modal.innerHTML='<div class="sc-dialog sc-wide-dialog"><button class="sc-dialog-close" type="button">×</button><span class="sc-profile-label">مقتنياتك وإنجازاتك</span><h3>خزانتي</h3><div id="scCabinetList">جارٍ تجهيز الخزانة...</div></div>';document.body.appendChild(modal);modal.querySelector('.sc-dialog-close').onclick=()=>modal.remove();modal.onclick=e=>{if(e.target===modal)modal.remove()};
 const [{data:items},{data:act},{data:achievements},{data:itemGifts},{data:vipGifts},{data:catalog}]=await Promise.all([marriageDB.from('marriage_social_inventory').select('id,item_id,equipped,display_on_profile,expires_at,source,item:marriage_social_inventory_catalog(name,code,category,visual,vip_only,giftable,required_vip_feature)').eq('user_id',marriageUser.id).order('acquired_at',{ascending:false}),marriageDB.from('marriage_social_activity').select('total_active_seconds').eq('user_id',marriageUser.id).maybeSingle(),marriageDB.from('marriage_social_member_achievements').select('awarded_at,achievement:marriage_social_achievements(name,description)').eq('user_id',marriageUser.id).order('awarded_at',{ascending:false}),marriageDB.from('marriage_social_item_gifts').select('id,giver_id,recipient_id,created_at,item:marriage_social_inventory_catalog(name)').or('giver_id.eq.'+marriageUser.id+',recipient_id.eq.'+marriageUser.id).order('created_at',{ascending:false}).limit(30),marriageDB.from('marriage_social_vip_gift_requests').select('id,giver_id,recipient_id,package_months,source,activation_status,created_at').or('giver_id.eq.'+marriageUser.id+',recipient_id.eq.'+marriageUser.id).order('created_at',{ascending:false}).limit(30),marriageDB.from('marriage_social_inventory_catalog').select('id,code,name,category,visual,level_required,vip_only,duration_days,required_vip_feature').eq('active',true).order('level_required',{ascending:true})]);
 const hours=Math.floor((act?.total_active_seconds||0)/3600),currentLevel=levelNumber(hours),level=levelLabel(hours);
 const validItems=(items||[]).filter(i=>!i.expires_at||new Date(i.expires_at)>new Date());
 const isPurchased=i=>/purchase|purchased|store|shop|checkout|paid/i.test(String(i.source||''));
 const activeItems=validItems.filter(i=>i.equipped),vaultItems=validItems.filter(i=>!i.equipped);
 const cosmeticPreview=item=>{
  const cat=item?.category||'',v=item?.visual||{},tone=String(v.tone||v.frame||v.crown||v.glow||(['royal','gold','silver','blue'].find(t=>String(item?.code||'').toLowerCase().includes(t))||'gold'));
  const safeTone=['royal','gold','silver','blue','emerald','rose','midnight'].includes(tone)?tone:'gold';
  if(cat==='avatar_frame')return '<span class="sc-item-preview sc-item-preview-frame sc-frame-'+safeTone+'"><i>♡</i></span>';
  if(cat==='name_color')return '<span class="sc-item-preview sc-item-preview-name sc-name-tone-'+(v.glow==='royal'?'royal':safeTone)+'">اسمك</span>';
  if(cat==='glow')return '<span class="sc-item-preview sc-item-preview-name sc-name-tone-'+safeTone+'">اسمك</span>';
  if(cat==='crown')return '<span class="sc-item-preview sc-item-preview-crown sc-crown-'+safeTone+'">'+(safeTone==='silver'?'♕':'♛')+'</span>';
  if(cat==='badge'){const mark=v.badge==='veteran'?'✦':v.badge==='star'?'★':v.badge==='heart'?'♥':'✧',label=v.badge==='veteran'?'مخضرم':v.badge==='star'?'شارة النجم':v.badge==='heart'?'شارة القلب':'شارة';return '<span class="sc-item-preview sc-item-preview-badge">'+mark+' '+label+'</span>'}
  if(cat==='title')return '<span class="sc-item-preview sc-item-preview-title">'+esc(v.title||item.name||'لقب')+'</span>';
  return '<span class="sc-item-preview sc-item-preview-generic">✧</span>';
 };
 const itemRow=i=>{
  const blocked=(i.item?.vip_only&&!isVip)||(i.item?.required_vip_feature&&!featureOpen(i.item.required_vip_feature));
  const sourceLabel=i.source==='gift'?'هدية مستلمة':i.source==='vip'?'ميزة VIP':i.source==='level'?'مكافأة مستوى':isPurchased(i)?'شراء':'مقتنى';
  return '<div class="sc-inventory-item"><div class="sc-inventory-copy">'+cosmeticPreview(i.item)+'<span><b>'+esc(i.item?.name||'مقتنى')+'</b><small>'+sourceLabel+(blocked?' · يتطلب باقة أعلى':'')+(i.expires_at?' · حتى '+fmt(i.expires_at):' · دائم')+'</small></span></div><button type="button" data-equip="'+i.id+'" data-equipped="'+(i.equipped?'true':'false')+'" '+(blocked?'disabled':'')+'>'+(i.equipped?'إلغاء التفعيل':'تفعيل على ملفي')+'</button></div>';
 };
 const cabinetSection=(title,desc,list,empty)=>'<section class="sc-cabinet-section"><div class="sc-cabinet-section-head"><b>'+title+'</b><span>'+list.length+'</span></div><p>'+desc+'</p>'+(list.length?list.map(itemRow).join(''):'<div class="sc-cabinet-empty">'+empty+'</div>')+'</section>';
 $('scCabinetList').innerHTML='<div class="sc-cabinet-stats"><div><b>'+esc(level)+'</b><small>مستوى الحساب</small></div><div><b>'+hours+'</b><small>ساعة نشاط</small></div></div>'+
  cabinetSection('المفعّل حالياً','هذه المقتنيات ظاهرة على ملفك الآن.',activeItems,'ما فعّلت أي مقتنى حتى الآن.')+
  cabinetSection('الخزنة','كل ما تملكه من مقتنيات VIP أو مشتريات أو هدايا محفوظ هنا، ويمكنك تفعيل ما تريد على ملفك.',vaultItems,'خزنتك فارغة حالياً.');
 $('scCabinetList').querySelectorAll('[data-equip]').forEach(b=>b.onclick=async()=>{b.disabled=true;const next=b.dataset.equipped!=='true';const {error}=await marriageDB.rpc('marriage_social_equip_item',{p_inventory_id:b.dataset.equip,p_equipped:next,p_display:true});if(error){toast(error.message);b.disabled=false;return}modal.remove();showCabinet()});
 const ownedIds=new Set((items||[]).filter(i=>!i.expires_at||new Date(i.expires_at)>new Date()).map(i=>i.item_id));
 const categoryNames={avatar_frame:'إطار صورة',name_color:'لون الاسم',glow:'وهج',crown:'تاج',badge:'شارة',title:'لقب'};
 const storeHtml=(catalog||[]).map(item=>{
  const owned=ownedIds.has(item.id),vipBlocked=(item.vip_only&&!isVip)||(item.required_vip_feature&&!featureOpen(item.required_vip_feature)),levelBlocked=currentLevel<Number(item.level_required||1);
  const tierRequired=item.required_vip_feature==='exclusive_cosmetics'?'VIP ملكي':item.required_vip_feature==='advanced_search'?'VIP ذهبي أو ملكي':item.vip_only?'VIP':'';
  const lock=owned?(vipBlocked?'موجودة · فعّل '+tierRequired:'موجود في خزانتي'):vipBlocked?'يتطلب '+tierRequired:levelBlocked?'المستوى '+item.level_required+' مطلوب':'احصل عليه';
  return '<div class="sc-inventory-item sc-store-item"><div class="sc-inventory-copy">'+cosmeticPreview(item)+'<span><b>'+esc(item.name)+'</b><small>'+esc(categoryNames[item.category]||item.category)+' · المستوى '+Number(item.level_required||1)+(tierRequired?' · '+tierRequired:'')+(item.duration_days?' · '+item.duration_days+' يوم':' · دائم')+'</small></span></div><button type="button" data-claim-item="'+esc(item.code)+'" '+(owned||vipBlocked||levelBlocked?'disabled':'')+'>'+lock+'</button></div>';
 }).join('');
 $('scCabinetList').insertAdjacentHTML('beforeend','<h4 class="sc-achievements-title">متجر المقتنيات</h4><p class="sc-private-note">احصل على مقتنيات جديدة من المتجر أو مكافآت النشاط. كل مقتنى تضيفه سيظهر في خزنتك، ويمكنك تفعيله وقتما تريد.</p>'+(storeHtml||'<p class="sc-private-note">لا توجد مقتنيات متاحة حالياً.</p>'));
 $('scCabinetList').querySelectorAll('[data-claim-item]').forEach(b=>b.onclick=async()=>{b.disabled=true;const {error}=await marriageDB.rpc('marriage_social_claim_inventory_item',{p_code:b.dataset.claimItem});if(error){toast(error.message);b.disabled=false;return}toast('تمت إضافة المقتنى إلى خزانة حسابك. فعّله ليظهر على ملفك.');modal.remove();showCabinet()});
 $('scCabinetList').insertAdjacentHTML('beforeend','<h4 class="sc-achievements-title">سجل الإنجازات</h4>'+((achievements||[]).length?achievements.map(a=>'<div class="sc-achievement"><b>✦ '+esc(a.achievement?.name||'إنجاز')+'</b><small>'+esc(a.achievement?.description||'')+' · '+fmt(a.awarded_at)+'</small></div>').join(''):'<p class="sc-private-note">إنجازاتك الدائمة ستظهر هنا عند فتح المستويات.</p>'));
 const otherIds=[...new Set([...(itemGifts||[]).map(g=>g.giver_id===marriageUser.id?g.recipient_id:g.giver_id),...(vipGifts||[]).map(g=>g.giver_id===marriageUser.id?g.recipient_id:g.giver_id)].filter(Boolean))];
 const {data:otherProfiles}=otherIds.length?await marriageDB.from('marriage_member_profiles').select('user_id,nickname').in('user_id',otherIds):{data:[]};
 const otherNames=new Map((otherProfiles||[]).map(p=>[p.user_id,p.nickname||'عضو']));
 const itemGiftHtml=(itemGifts||[]).map(g=>'<div class="sc-achievement"><b>✧ '+(g.giver_id===marriageUser.id?'أرسلت هدية إلى ':'استلمت هدية من ')+esc(otherNames.get(g.giver_id===marriageUser.id?g.recipient_id:g.giver_id)||'عضو')+'</b><small>'+esc(g.item?.name||'مقتنى')+' · '+fmt(g.created_at)+'</small></div>').join('');
 const vipGiftHtml=(vipGifts||[]).map(g=>'<div class="sc-achievement"><b>VIP · '+(g.recipient_id===marriageUser.id?'هدية وصلتك من ':'طلب إهداء إلى ')+esc(otherNames.get(g.giver_id===marriageUser.id?g.recipient_id:g.giver_id)|| (g.source==='admin'?'إدارة الموقع':'عضو'))+'</b><small>'+g.package_months+' شهر · '+esc(g.activation_status)+' · '+fmt(g.created_at)+'</small></div>').join('');
 $('scCabinetList').insertAdjacentHTML('beforeend','<h4 class="sc-achievements-title">سجل الهدايا</h4>'+(itemGiftHtml+vipGiftHtml||'<p class="sc-private-note">لا توجد هدايا مسجلة بعد.</p>'));
}
function startActivity(){
 const mark=()=>{lastInteraction=Date.now()};['pointerdown','keydown','touchstart','scroll','click'].forEach(e=>document.addEventListener(e,mark,{passive:true}));
 if(heartbeat)clearInterval(heartbeat);heartbeat=setInterval(async()=>{if(document.visibilityState!=='visible'||Date.now()-lastInteraction>120000)return;const {error}=await marriageDB.rpc('marriage_social_heartbeat',{p_active_seconds:60});if(error)console.warn('Social activity:',error.message)},60000);
}
function toast(msg){let el=$('scToast');if(!el){el=document.createElement('div');el.id='scToast';el.className='sc-toast';document.body.appendChild(el)}el.textContent=msg;el.classList.add('show');clearTimeout(el._timer);el._timer=setTimeout(()=>el.classList.remove('show'),3000)}
if(document.readyState==='loading')document.addEventListener('DOMContentLoaded',init,{once:true});else init();
})();