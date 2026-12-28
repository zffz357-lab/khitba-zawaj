(() => {
'use strict';
const $=id=>document.getElementById(id);
const esc=v=>String(v??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
let loaded=false,results=[];
function panel(){
 const dashboard=$('dashboard');if(!dashboard||$('socialAdminPanel'))return;
 const nav=$('adminQuickNav');if(nav&&!nav.querySelector('[data-social-nav]')){const b=document.createElement('button');b.type='button';b.dataset.socialNav='1';b.textContent='المجتمع والهدايا';b.onclick=()=>window.scrollAdminTo?.('socialAdminPanel');nav.appendChild(b)}
 dashboard.insertAdjacentHTML('beforeend',`
 <section class="panel" id="socialAdminPanel">
  <h2>إدارة المجتمع الاجتماعي</h2><p class="muted">التحكم بالتجربة المجانية والميزات والوسائط وحدود الاستخدام.</p>
  <div class="row"><label>تفعيل الأسبوع التجريبي<select id="saTrialEnabled"><option value="true">مفعّل</option><option value="false">متوقف</option></select></label><label>بداية التجربة<input id="saTrialStart" type="datetime-local"></label><label>نهاية التجربة<input id="saTrialEnd" type="datetime-local"></label></div>
  <div class="row"><label>حالة زواج بوك<select id="saCommunityEnabled"><option value="true">مفتوح للاختبار</option><option value="false">مغلق مؤقتاً</option></select></label><label>موعد فتح زواج بوك<input id="saCommunityReleaseAt" type="datetime-local"></label><label style="flex:2">رسالة التشويق<textarea id="saCommunityTeaser" rows="2" placeholder="زواج بوك يستعد لاستقبالكم..."></textarea></label><button class="blue" id="saSaveCommunityLaunch" type="button">حفظ حالة زواج بوك</button></div>
  <div class="row"><label>حد الستوري اليومي<input id="saStoryLimit" type="number" min="1" max="20"></label><label>أقصى مدة فيديو بالثواني<input id="saVideoSeconds" type="number" min="5" max="90"></label><label>الحجم الأقصى للملف بالميغابايت<input id="saMediaMb" type="number" min="1" max="15"></label><label>عدد الرفعات يومياً لكل عضو<input id="saDailyUploads" type="number" min="1" max="30"></label><label>السعة الإجمالية لكل عضو (MB)<input id="saMemberStorageMb" type="number" min="10" max="1024"></label></div>
  <div class="row sa-feature-grid"><label><input type="checkbox" id="saComments"> التعليقات</label><label><input type="checkbox" id="saFollow"> المتابعة</label><label><input type="checkbox" id="saText"> نشر النصوص</label><label><input type="checkbox" id="saMedia"> نشر الصور والفيديو</label><label><input type="checkbox" id="saStories"> الستوري</label></div>
  <button class="primary" id="saSaveSettings" type="button">حفظ إعدادات المجتمع</button><div id="saSettingsMsg" class="message hidden"></div><div id="saStorageStats" class="muted" style="margin-top:10px">جارٍ قراءة استهلاك التخزين...</div>
  <div class="panel" style="margin-top:18px;background:#fbfaf7"><h2>سلم مستويات الحساب</h2><p class="muted">اعتمدنا سلماً مبدئياً للنشاط يبدأ من المستوى الأول، ويمكنك تعديله متى شئت من هنا.</p><div class="row"><input id="saLevelRules" placeholder="مثال: 1:0, 2:10, 3:25, 4:50"><button class="blue" id="saSaveLevels" type="button">حفظ سلم المستويات</button></div><small class="muted">الصيغة: المستوى:ساعات النشاط، وافصل بين المستويات بفواصل.</small></div>
 <div class="panel" style="margin-top:18px;background:#fbfaf7"><h2>كتالوج المقتنيات</h2><p class="muted">أضف ألوان الأسماء والتيجان والإطارات والوهج والألقاب والشارات. المقتنى يبقى محفوظاً حتى لو انتهت VIP.</p><div class="row"><input id="saItemCode" placeholder="معرّف فريد مثل gold-name"><input id="saItemName" placeholder="اسم المقتنى"><select id="saItemCategory"><option value="name_color">لون الاسم</option><option value="crown">تاج</option><option value="avatar_frame">إطار صورة</option><option value="glow">وهج</option><option value="title">لقب</option><option value="badge">شارة</option></select></div><div class="row"><input id="saItemLevel" type="number" min="1" value="1" placeholder="المستوى المطلوب"><input id="saItemDays" type="number" min="1" placeholder="مدة الصلاحية بالأيام (اتركه فارغاً للدائم)"><select id="saItemTier"><option value="">أي VIP عند تفعيل الحصرية</option><option value="advanced_search">ذهبي أو ملكي</option><option value="exclusive_cosmetics">ملكي فقط</option></select><label><input id="saItemVip" type="checkbox"> حصري VIP</label><label><input id="saItemGiftable" type="checkbox"> قابل للإهداء</label></div><button class="blue" id="saAddItem" type="button">إضافة مقتنى</button><div id="saCatalogList">جارٍ تحميل المقتنيات...</div></div>
 </section>
 <section class="panel" id="socialGiftAdminPanel">
  <h2>إدارة إهداءات VIP</h2><p class="muted">طلب العضو لا يفعّل الاشتراك. بعد تأكيد الدفع من الإدارة يتم التفعيل مع حفظ مصدر الهدية وإشعار المستلم.</p>
  <div class="row"><input id="saGiftSearch" placeholder="ابحث باسم العضو أو رقم هاتفه أو معرّف الحساب"><button class="blue" id="saGiftSearchBtn" type="button">بحث عن المستلم</button></div>
  <select id="saGiftRecipient"><option value="">اختر المستلم بعد البحث</option></select>
  <div class="row"><select id="saGiftMonths"><option value="1">شهر</option><option value="3">3 أشهر</option><option value="6">6 أشهر</option><option value="12">سنة</option></select><input id="saGiftGiver" placeholder="اسم المُهدي (اختياري)"><input id="saGiftNote" placeholder="رسالة أو سبب الهدية"></div>
  <button class="green" id="saAdminGiftCreate" type="button">إهداء VIP من إدارة الموقع وتفعيله</button><div id="saGiftCreateMsg" class="message hidden"></div>
  <h3 style="color:#172b52;font-size:15px;margin-top:22px">طلبات الهدايا الواردة من الأعضاء</h3><div id="saGiftRequests">جارٍ تحميل الإهداءات...</div>
 </section>`);
 dashboard.insertAdjacentHTML('beforeend','<section class="panel" id="saReportsPanel"><h2>بلاغات منشورات زواج بوك</h2><p class="muted">تصل إلى هنا البلاغات التي يرسلها الأعضاء، ويمكنك مراجعتها أو إخفاء المنشور المخالف.</p><div id="saSocialReports">جارٍ تحميل البلاغات...</div></section>');
 $('saSaveSettings').onclick=saveSettings;$('saSaveCommunityLaunch').onclick=saveCommunityLaunch;$('saSaveLevels').onclick=saveLevels;$('saGiftSearchBtn').onclick=searchRecipients;$('saAdminGiftCreate').onclick=createAdminGift;$('saAddItem').onclick=createCatalogItem;
}
function msg(id,text,error=false){const e=$(id);if(!e)return;e.textContent=text;e.classList.remove('hidden');e.style.background=error?'#fff0f0':'#eef2f8';e.style.color=error?'#9b3038':''}
function dt(v){if(!v)return '';const d=new Date(v);return new Date(d.getTime()-d.getTimezoneOffset()*60000).toISOString().slice(0,16)}
async function load(){
 if(loaded||!window.adminSupabase)return;loaded=true;panel();const db=window.adminSupabase;
 const {data:s,error}=await db.from('marriage_social_settings').select('*').eq('id',true).maybeSingle();
 if(error){msg('saSettingsMsg','تعذر قراءة الإعدادات: '+error.message,true);return}if(!s)return;
 $('saTrialEnabled').value=String(s.trial_enabled);$('saTrialStart').value=dt(s.trial_started_at);$('saTrialEnd').value=dt(s.trial_ends_at);
 $('saStoryLimit').value=s.daily_story_limit;$('saVideoSeconds').value=s.max_video_seconds;$('saMediaMb').value=Math.round(s.max_media_bytes/1048576);$('saDailyUploads').value=s.daily_media_upload_limit||5;$('saMemberStorageMb').value=Math.round((s.max_member_media_bytes||104857600)/1048576);
 const f=s.feature_flags||{};$('saComments').checked=!!f.comments;$('saFollow').checked=!!f.follow;$('saText').checked=!!f.publish_text;$('saMedia').checked=!!f.publish_media;$('saStories').checked=!!f.stories;
 const {data:launch}=await db.from('marriage_social_launch_settings').select('*').eq('id',true).maybeSingle();$('saCommunityEnabled').value=String(launch?.community_enabled??true);$('saCommunityReleaseAt').value=dt(launch?.release_at);$('saCommunityTeaser').value=launch?.teaser||'زواج بوك يستعد لاستقبالكم. نلتقي قريباً!';
 const rules=Array.isArray(s.level_thresholds)?s.level_thresholds:[];$('saLevelRules').value=rules.map(x=>x.level+':'+x.hours).join(', ');await loadGifts();await loadCatalog();await loadStorageStats();await loadReports();
}
async function saveCommunityLaunch(){
 const enabled=$('saCommunityEnabled').value==='true',raw=$('saCommunityReleaseAt').value,teaser=$('saCommunityTeaser').value.trim()||'زواج بوك يستعد لاستقبالكم. نلتقي قريباً!';
 const release=raw?new Date(raw):null;
 if(release&&!Number.isFinite(release.getTime()))return msg('saSettingsMsg','موعد فتح زواج بوك غير صحيح.',true);
 const {error}=await window.adminSupabase.from('marriage_social_launch_settings').update({community_enabled:enabled,release_at:release?release.toISOString():null,teaser,updated_at:new Date().toISOString()}).eq('id',true);
 msg('saSettingsMsg',error?'تعذر حفظ حالة زواج بوك: '+error.message:(enabled?'تم فتح زواج بوك للأعضاء.':'تم إغلاق زواج بوك مؤقتاً مع حفظ رسالة التشويق.'),!!error);
}
async function saveSettings(){
 const db=window.adminSupabase,features={comments:$('saComments').checked,follow:$('saFollow').checked,publish_text:$('saText').checked,publish_media:$('saMedia').checked,stories:$('saStories').checked};
 const start=new Date($('saTrialStart').value),end=new Date($('saTrialEnd').value);if(!Number.isFinite(start.getTime())||!Number.isFinite(end.getTime())||end<=start)return msg('saSettingsMsg','تأكد من تاريخ البداية والنهاية.',true);
 const storyLimit=Number($('saStoryLimit').value),videoSeconds=Number($('saVideoSeconds').value),mediaMb=Number($('saMediaMb').value),dailyUploads=Number($('saDailyUploads').value),memberStorageMb=Number($('saMemberStorageMb').value);if(storyLimit<1||storyLimit>20||videoSeconds<5||videoSeconds>90||mediaMb<1||mediaMb>15||dailyUploads<1||dailyUploads>30||memberStorageMb<10||memberStorageMb>1024)return msg('saSettingsMsg','تحقق من الحدود: ستوري 1–20، فيديو 5–90 ثانية، ملف 1–15MB، رفعات 1–30 يومياً، وسعة عضو 10–1024MB.',true);const payload={trial_enabled:$('saTrialEnabled').value==='true',trial_started_at:start.toISOString(),trial_ends_at:end.toISOString(),daily_story_limit:storyLimit,max_video_seconds:videoSeconds,max_media_bytes:mediaMb*1048576,daily_media_upload_limit:dailyUploads,max_member_media_bytes:memberStorageMb*1048576,feature_flags:features,updated_at:new Date().toISOString()};
 const {error}=await db.from('marriage_social_settings').update(payload).eq('id',true);msg('saSettingsMsg',error?'تعذر حفظ الإعدادات: '+error.message:'تم حفظ إعدادات المجتمع بنجاح.',!!error);
}
async function saveLevels(){
 const raw=$('saLevelRules').value.trim(),rules=[];try{raw.split(',').filter(Boolean).forEach(part=>{const [level,hours]=part.split(':').map(Number);if(!Number.isInteger(level)||level<1||!Number.isFinite(hours)||hours<0)throw Error('صيغة غير صحيحة');rules.push({level,hours})});if(!rules.length)throw Error('أدخل مستوى واحداً على الأقل');rules.sort((a,b)=>a.level-b.level);if(new Set(rules.map(x=>x.level)).size!==rules.length)throw Error('المستويات مكررة')}catch(e){return msg('saSettingsMsg','سلم المستويات: '+e.message,true)}
 const {error}=await window.adminSupabase.from('marriage_social_settings').update({level_thresholds:rules,updated_at:new Date().toISOString()}).eq('id',true);msg('saSettingsMsg',error?'تعذر حفظ سلم المستويات: '+error.message:'تم حفظ سلم المستويات.',!!error);
}
async function loadStorageStats(){
 const host=$('saStorageStats');if(!host)return;const {data,error}=await window.adminSupabase.rpc('marriage_social_admin_storage_stats');
 if(error){host.textContent='تعذر قراءة استهلاك التخزين: '+error.message;return}
 const mb=(Number(data.bytes||0)/1048576).toFixed(2);
 host.textContent='استهلاك المجتمع: '+mb+' MB · '+data.files+' ملف · ستوريات نشطة: '+data.active_stories+' · بانتظار الحذف: '+data.expired_pending_cleanup;
}
async function loadCatalog(){
 const host=$('saCatalogList');if(!host)return;const {data,error}=await window.adminSupabase.from('marriage_social_inventory_catalog').select('id,code,name,category,level_required,vip_only,required_vip_feature,duration_days,active').order('level_required');
 if(error){host.textContent='تعذر تحميل المقتنيات: '+error.message;return}
 host.innerHTML=(data||[]).map(x=>'<div class="member sa-gift-row"><strong>'+esc(x.name)+'</strong><div class="muted">'+esc(x.code)+' · '+esc(x.category)+' · المستوى '+x.level_required+' · '+(x.required_vip_feature==='exclusive_cosmetics'?'VIP ملكي':x.required_vip_feature==='advanced_search'?'VIP ذهبي أو ملكي':x.vip_only?'حصري VIP':'متاح حسب المستوى')+(x.giftable?' · قابل للإهداء':'')+' · '+(x.duration_days?x.duration_days+' يوم':'دائم')+'</div><button class="blue" type="button" data-item-toggle="'+x.id+'" data-active="'+x.active+'">'+(x.active?'إيقاف الظهور':'تفعيل')+'</button></div>').join('')||'<p class="muted">لا توجد مقتنيات.</p>';
 host.querySelectorAll('[data-item-toggle]').forEach(b=>b.onclick=async()=>{b.disabled=true;const {error}=await window.adminSupabase.from('marriage_social_inventory_catalog').update({active:b.dataset.active!=='true'}).eq('id',b.dataset.itemToggle);if(error){b.disabled=false;msg('saSettingsMsg',error.message,true)}else await loadCatalog()});
}
async function createCatalogItem(){
 const code=$('saItemCode').value.trim(),name=$('saItemName').value.trim();if(!code||!name)return msg('saSettingsMsg','أدخل معرّفاً واسم المقتنى.',true);
 const days=$('saItemDays').value.trim();
 const payload={code,name,category:$('saItemCategory').value,level_required:Number($('saItemLevel').value),vip_only:$('saItemVip').checked,required_vip_feature:$('saItemTier').value||null,giftable:$('saItemGiftable').checked,duration_days:days?Number(days):null,visual:{},active:true};
 const {error}=await window.adminSupabase.from('marriage_social_inventory_catalog').insert(payload);
 if(error)return msg('saSettingsMsg','تعذر إضافة المقتنى: '+error.message,true);
 $('saItemCode').value='';$('saItemName').value='';$('saItemDays').value='';$('saItemVip').checked=false;$('saItemGiftable').checked=false;$('saItemTier').value='';msg('saSettingsMsg','تمت إضافة المقتنى إلى الكتالوج.');await loadCatalog();
}
async function searchRecipients(){
 const term=$('saGiftSearch').value.trim();if(!term)return msg('saGiftCreateMsg','اكتب اسماً أو رقم هاتف أو معرّف حساب للبحث.',true);
 const db=window.adminSupabase;let ids=[];
 if(/^[0-9a-f-]{30,}$/i.test(term))ids=[term];else{const {data:p}=await db.from('marriage_member_profiles').select('user_id,nickname').ilike('nickname','%'+term+'%').limit(20);ids=(p||[]).map(x=>x.user_id);if(!ids.length){const {data:m}=await db.from('marriage_members').select('user_id').ilike('phone','%'+term+'%').limit(20);ids=(m||[]).map(x=>x.user_id)}}
 if(!ids.length){$('saGiftRecipient').innerHTML='<option value="">لا توجد نتائج</option>';return}
 const {data:members}=await db.from('marriage_members').select('user_id,gender,status').in('user_id',ids).eq('status','approved');
 const {data:profiles}=await db.from('marriage_member_profiles').select('user_id,nickname').in('user_id',ids);const names=new Map((profiles||[]).map(x=>[x.user_id,x.nickname||'عضو']));
 results=members||[];$('saGiftRecipient').innerHTML='<option value="">اختر المستلم</option>'+results.map(m=>'<option value="'+esc(m.user_id)+'">'+esc(names.get(m.user_id)||'عضو')+' · '+(m.gender==='female'?'أنثى':'ذكر')+' · '+m.user_id.slice(0,8)+'</option>').join('');
 if(!results.length)msg('saGiftCreateMsg','لم نجد عضواً معتمداً بهذا البحث.',true);
}
async function createAdminGift(){
 const recipient=$('saGiftRecipient').value;if(!recipient)return msg('saGiftCreateMsg','اختر المستلم أولاً.',true);
 const months=Number($('saGiftMonths').value),giver=$('saGiftGiver').value.trim(),note=$('saGiftNote').value.trim(),db=window.adminSupabase;
 const {data:id,error}=await db.rpc('marriage_social_admin_create_gift',{p_recipient_id:recipient,p_package_months:months,p_giver_label:giver||null,p_note:note||null});
 if(error)return msg('saGiftCreateMsg','تعذر إنشاء الهدية: '+error.message,true);
 const {error:activateError}=await db.rpc('marriage_social_admin_activate_gift',{p_gift_id:id});
 if(activateError)return msg('saGiftCreateMsg','تم إنشاء الهدية لكن تعذر التفعيل: '+activateError.message,true);
 msg('saGiftCreateMsg','تم إهداء VIP وتفعيله، وأُرسل إشعار للمستلم.');$('saGiftNote').value='';await loadGifts();
}
async function loadGifts(){
 const db=window.adminSupabase,host=$('saGiftRequests');if(!host)return;host.innerHTML='جارٍ تحميل الإهداءات...';
 const {data,error}=await db.from('marriage_social_vip_gift_requests').select('id,giver_id,recipient_id,package_months,source,payment_status,activation_status,giver_label,created_at').order('created_at',{ascending:false}).limit(100);
 if(error){host.textContent='تعذر تحميل الإهداءات: '+error.message;return}if(!data?.length){host.innerHTML='<p class="muted">لا توجد طلبات إهداء حتى الآن.</p>';return}
 const ids=[...new Set(data.flatMap(x=>[x.giver_id,x.recipient_id]).filter(Boolean))], [p,m]=await Promise.all([db.from('marriage_member_profiles').select('user_id,nickname').in('user_id',ids),db.from('marriage_members').select('user_id,gender').in('user_id',ids)]);
 const names=new Map((p.data||[]).map(x=>[x.user_id,x.nickname||'عضو'])),genders=new Map((m.data||[]).map(x=>[x.user_id,x.gender]));
 host.innerHTML=data.map(g=>'<div class="member sa-gift-row"><strong>'+(g.source==='admin'?'هدية من الإدارة':'هدية من عضو')+' · '+g.package_months+' شهر</strong><div class="muted">المُهدي: '+esc(g.giver_label||names.get(g.giver_id)||'—')+' · المستلم: '+esc(names.get(g.recipient_id)||g.recipient_id.slice(0,8))+' ('+(genders.get(g.recipient_id)==='female'?'أنثى':'ذكر')+')</div><div class="muted">الدفع: '+esc(g.payment_status)+' · التفعيل: '+esc(g.activation_status)+' · '+new Date(g.created_at).toLocaleString('ar-SY')+'</div>'+(g.activation_status==='activated'?'':'<div class="actions"><button class="green" data-activate="'+g.id+'">تأكيد الدفع وتفعيل VIP</button><button class="blue" data-confirm="'+g.id+'">تأكيد الدفع فقط</button></div>')+'</div>').join('');
 host.querySelectorAll('[data-confirm]').forEach(b=>b.onclick=async()=>{b.disabled=true;const {error}=await db.from('marriage_social_vip_gift_requests').update({payment_status:'confirmed'}).eq('id',b.dataset.confirm);if(error){b.disabled=false;msg('saGiftCreateMsg',error.message,true)}else await loadGifts()});
 host.querySelectorAll('[data-activate]').forEach(b=>b.onclick=async()=>{b.disabled=true;const {error}=await db.from('marriage_social_vip_gift_requests').update({payment_status:'confirmed'}).eq('id',b.dataset.activate);if(error){b.disabled=false;msg('saGiftCreateMsg',error.message,true);return}const {error:e}=await db.rpc('marriage_social_admin_activate_gift',{p_gift_id:b.dataset.activate});if(e)msg('saGiftCreateMsg','تأكد الدفع لكن التفعيل تعذر: '+e.message,true);await loadGifts()});
}

async function loadReports(){
 const db=window.adminSupabase,host=$('saSocialReports');if(!host)return;host.innerHTML='جارٍ تحميل البلاغات...';
 const {data:reports,error}=await db.from('marriage_social_post_reports').select('id,post_id,reporter_id,reason,status,created_at').order('created_at',{ascending:false}).limit(150);
 if(error){host.textContent='تعذر تحميل البلاغات: '+error.message;return}
 if(!reports?.length){host.innerHTML='<p class="muted">لا توجد بلاغات حالياً. المجتمع هادئ ❤️</p>';return}
 const postIds=[...new Set(reports.map(x=>x.post_id))],userIds=[...new Set(reports.map(x=>x.reporter_id))];
 const [posts,profiles]=await Promise.all([db.from('marriage_social_posts').select('id,author_id,body,status,created_at').in('id',postIds),db.from('marriage_member_profiles').select('user_id,nickname').in('user_id',userIds)]);
 const postMap=new Map((posts.data||[]).map(x=>[x.id,x])),nameMap=new Map((profiles.data||[]).map(x=>[x.user_id,x.nickname||'عضو']));
 host.innerHTML=reports.map(r=>{const p=postMap.get(r.post_id)||{};return '<div class="member sa-gift-row"><strong>بلاغ · '+esc(r.status)+'</strong><div class="muted">المبلّغ: '+esc(nameMap.get(r.reporter_id)||r.reporter_id.slice(0,8))+' · '+new Date(r.created_at).toLocaleString('ar-SY')+'</div><div style="padding:10px;background:#fff;border-radius:10px;margin:8px 0;color:#25344c"><b>سبب البلاغ:</b> '+esc(r.reason)+'</div><div class="muted"><b>المنشور:</b> '+esc(p.body||'منشور بصورة أو فيديو')+' · حالة المنشور: '+esc(p.status||'غير متاح')+'</div><div class="actions"><button class="blue" data-report-review="'+r.id+'">قيد المراجعة</button><button class="red" data-report-remove="'+r.id+'">إخفاء المنشور وإنهاء البلاغ</button><button data-report-dismiss="'+r.id+'">رفض البلاغ</button></div></div>'}).join('');
 host.querySelectorAll('[data-report-review],[data-report-remove],[data-report-dismiss]').forEach(b=>b.onclick=async()=>{const id=b.dataset.reportReview||b.dataset.reportRemove||b.dataset.reportDismiss;const hide=b.hasAttribute('data-report-remove'),status=b.hasAttribute('data-report-review')?'reviewing':hide?'resolved':'dismissed';if(hide&&!confirm('سيتم إزالة المنشور من المجتمع. هل تريد المتابعة؟'))return;b.disabled=true;const {error}=await db.rpc('marriage_social_admin_update_post_report',{p_report_id:id,p_status:status,p_hide_post:hide});if(error){b.disabled=false;host.insertAdjacentHTML('afterbegin','<p class="message" style="color:#a00">'+esc(error.message)+'</p>');return}await loadReports()});
}
function watch(){const dash=$('dashboard');if(!dash)return;const obs=new MutationObserver(()=>{if(!dash.classList.contains('hidden'))load()});obs.observe(dash,{attributes:true,attributeFilter:['class']});if(!dash.classList.contains('hidden'))load()}
document.addEventListener('DOMContentLoaded',()=>{panel();watch()},{once:true});
})();