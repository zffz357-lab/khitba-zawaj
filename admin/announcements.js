(function(){
'use strict';
const SUPABASE_URL='https://wjqconzpvuzmnmzsyebw.supabase.co';
const SUPABASE_KEY='sb_publishable_cvNBkrL518XOoQh_zcJIdA_iVvCpEkF';
let started=false,starting=false,db,root;
const $=(id)=>root&&root.querySelector('#'+id);
function setStatus(message,error=false){const n=$('uaStatus');if(n){n.textContent=message;n.style.color=error?'#ffb2b2':'#a7ebc3';}}
async function readSetting(key){
 const {data,error}=await db.from('marriage_admin_settings').select('setting_value').eq('setting_key',key).maybeSingle();
 if(error)throw error;return data?.setting_value??null;
}
async function writeSetting(key,value){
 const {error}=await db.from('marriage_admin_settings').upsert({setting_key:key,setting_value:JSON.stringify(value),updated_at:new Date().toISOString()},{onConflict:'setting_key'});
 if(error)throw error;
}
async function removeSetting(key){
 const {error}=await db.from('marriage_admin_settings').delete().eq('setting_key',key);
 if(error)throw error;
}
function build(){
 if(document.getElementById('updateAnnouncementsAdmin'))return;
 const style=document.createElement('style');
 style.textContent=`
 #updateAnnouncementsAdmin{direction:rtl;text-align:right;background:#171421;color:#fff;border:1px solid #55436b;border-radius:18px;padding:18px;margin:20px 0;font-family:inherit}
 #updateAnnouncementsAdmin *{box-sizing:border-box}
 #updateAnnouncementsAdmin h2,#updateAnnouncementsAdmin h3{margin:5px 0 12px}
 #updateAnnouncementsAdmin p{font-size:12px;color:#c6b9d1;line-height:1.8}
 #updateAnnouncementsAdmin label{display:block;font-size:12px;color:#e5ddec;margin:10px 0 5px}
 #updateAnnouncementsAdmin input,#updateAnnouncementsAdmin textarea{display:block;width:100%;border:1px solid #554b62;background:#241e30;color:#fff;border-radius:10px;padding:11px;font:inherit;font-size:13px}
 #updateAnnouncementsAdmin textarea{resize:vertical;min-height:88px}
 #updateAnnouncementsAdmin .ua-actions{display:flex;flex-wrap:wrap;gap:8px;margin-top:12px}
 #updateAnnouncementsAdmin button{border:0;border-radius:10px;padding:10px 14px;font:inherit;font-size:12px;font-weight:bold;cursor:pointer}
 #updateAnnouncementsAdmin .ua-save{background:#3979c9;color:#fff}
 #updateAnnouncementsAdmin .ua-publish{background:linear-gradient(120deg,#d9bd82,#a77b3f);color:#241b0d}
 #updateAnnouncementsAdmin .ua-clear{background:#42374e;color:#fff}
 #updateAnnouncementsAdmin .ua-status{padding:10px;border-radius:9px;background:#30283b;margin:10px 0;font-size:12px}
 #updateAnnouncementsAdmin .ua-item{background:#241e30;border:1px solid #51445f;border-radius:12px;padding:12px;margin:9px 0}
 #updateAnnouncementsAdmin .ua-item b{display:block;color:#f1d9a8;font-size:13px}
 #updateAnnouncementsAdmin .ua-item small{display:block;color:#c6b9d1;font-size:10px;margin-top:4px}
 #updateAnnouncementsAdmin .ua-preview{white-space:pre-wrap;color:#eee;font-size:12px;line-height:1.8}
 `;
 document.head.appendChild(style);
 root=document.createElement('section');root.id='updateAnnouncementsAdmin';
 root.innerHTML=`
 <h2>📣 رسائل التحديثات والميزات الجديدة</h2>
 <p>اكتب هنا ما سيشاهده المستخدمون بعد التحديث. احفظه كمسودة أولاً، وراجع النص. لا يظهر شيء للعامة إلا بعد ضغط «نشر بعد الموافقة» وتأكيدك.</p>
 <div id="uaStatus" class="ua-status">جاري تجهيز قسم التحديثات...</div>
 <label for="uaTitle">عنوان رسالة التحديث</label><input id="uaTitle" maxlength="100" placeholder="مثلاً: تحديث جديد في خطبة وزواج">
 <label for="uaMessage">الرسالة المختصرة</label><textarea id="uaMessage" maxlength="1200" placeholder="اكتب مقدمة بسيطة للمستخدمين..."></textarea>
 <label for="uaFeatures">الميزات والتحسينات (كل ميزة في سطر مستقل)</label><textarea id="uaFeatures" maxlength="1200" placeholder="تحسين تجربة الاستخدام\nإضافة ميزة جديدة..."></textarea>
 <div class="ua-actions"><button type="button" class="ua-save" id="uaSave">حفظ كمسودة</button><button type="button" class="ua-publish" id="uaPublish">نشر بعد الموافقة</button><button type="button" class="ua-clear" id="uaClear">تفريغ الحقول</button></div>
 <h3 style="margin-top:22px">معاينة النص قبل النشر</h3><div class="ua-item"><b id="uaPreviewTitle">عنوان التحديث سيظهر هنا</b><div class="ua-preview" id="uaPreviewMessage">نص الرسالة سيظهر هنا</div><ul id="uaPreviewFeatures"></ul></div>
 <h3 style="margin-top:22px">سجل الرسائل المنشورة</h3><div id="uaHistory">جاري تحميل السجل...</div>
 `;
 document.getElementById('dashboard').appendChild(root);
 ['uaTitle','uaMessage','uaFeatures'].forEach(id=>$(id).addEventListener('input',preview));
 $('uaSave').addEventListener('click',saveDraft);
 $('uaPublish').addEventListener('click',publish);
 $('uaClear').addEventListener('click',()=>{['uaTitle','uaMessage','uaFeatures'].forEach(id=>$(id).value='');preview();});
 preview();
}
function parse(value,fallback){if(!value)return fallback;try{return JSON.parse(value)}catch(_){return fallback}}
function values(){
 const title=$('uaTitle').value.trim(),message=$('uaMessage').value.trim();
 const features=$('uaFeatures').value.split('\n').map(x=>x.trim()).filter(Boolean).slice(0,12);
 if(!title||!message)return {error:'اكتب عنوان التحديث والرسالة أولاً.'};
 if(title.length>100||message.length>1200||features.some(x=>x.length>180))return {error:'تجاوز أحد الحقول الحد المسموح.'};
 return {title,message,features};
}
function preview(){
 if(!$('uaTitle'))return;
 $('uaPreviewTitle').textContent=$('uaTitle').value.trim()||'عنوان التحديث سيظهر هنا';
 $('uaPreviewMessage').textContent=$('uaMessage').value.trim()||'نص الرسالة سيظهر هنا';
 const list=$('uaPreviewFeatures');list.replaceChildren();
 $('uaFeatures').value.split('\n').map(x=>x.trim()).filter(Boolean).slice(0,12).forEach(x=>{const li=document.createElement('li');li.textContent=x;list.appendChild(li);});
}
async function saveDraft(){
 const v=values();if(v.error)return setStatus(v.error,true);
 try{const draft={...v,id:'draft-'+Date.now(),updated_at:new Date().toISOString()};await writeSetting('update_announcement_draft',draft);setStatus('تم حفظ المسودة. لم تظهر للمستخدمين.');}
 catch(e){setStatus('تعذر حفظ المسودة: '+e.message,true);}
}
async function loadHistory(){
 const raw=await readSetting('update_announcement_history');
 const history=parse(raw,[]);
 const box=$('uaHistory');box.replaceChildren();
 if(!Array.isArray(history)||!history.length){box.textContent='لا توجد رسائل تحديث منشورة بعد.';return;}
 history.slice(0,15).forEach(item=>{const card=document.createElement('div');card.className='ua-item';const title=document.createElement('b');title.textContent=item.title||'تحديث';const date=document.createElement('small');date.textContent=item.published_at?new Date(item.published_at).toLocaleString('ar-SY'):'—';const body=document.createElement('div');body.className='ua-preview';body.textContent=item.message||'';card.append(title,date,body);box.appendChild(card);});
}
async function publish(){
 const v=values();if(v.error)return setStatus(v.error,true);
 if(!confirm('هل راجعت نص الرسالة ووافقت على نشرها لجميع زوار الموقع؟ لن تظهر قبل تأكيدك.'))return;
 try{
  const item={...v,id:'update-'+Date.now(),published_at:new Date().toISOString()};
  const history=parse(await readSetting('update_announcement_history'),[]);
  const next=[item,...(Array.isArray(history)?history:[])].slice(0,15);
  await writeSetting('update_announcement_history',next);
  await writeSetting('latest_update_announcement',item);
  await removeSetting('update_announcement_draft');
  setStatus('تم نشر رسالة التحديث. ستظهر للزوار عند فتح الموقع.');
  await loadHistory();
 }catch(e){setStatus('تعذر نشر الرسالة بالكامل: '+e.message,true);}
}
async function start(){
 if(started||starting||!window.supabase)return;
 const dashboard=document.getElementById('dashboard');
 if(!dashboard||dashboard.classList.contains('hidden'))return;
 starting=true;
 try{
  const client=window.supabase.createClient(SUPABASE_URL,SUPABASE_KEY,{auth:{persistSession:true,autoRefreshToken:true,detectSessionInUrl:true,storageKey:'khitba-admin-auth'}});
  const {data:{session}}=await client.auth.getSession();if(!session?.user)return;
  const {data:admin,error}=await client.from('marriage_admins').select('user_id').eq('user_id',session.user.id).maybeSingle();
  if(error||!admin)return;
  db=client;build();started=true;
  const draft=parse(await readSetting('update_announcement_draft'),null);
  if(draft){$('uaTitle').value=draft.title||'';$('uaMessage').value=draft.message||'';$('uaFeatures').value=(draft.features||[]).join('\n');preview();}
  await loadHistory();setStatus('جاهز. المسودة لا تُنشر إلا بعد موافقتك.');
 }catch(e){if(root)setStatus('تعذر تحميل التحديثات: '+e.message,true);}
 finally{starting=false;}
}
const dashboard=document.getElementById('dashboard');
if(dashboard){new MutationObserver(()=>{if(!dashboard.classList.contains('hidden'))start();}).observe(dashboard,{attributes:true,attributeFilter:['class']});}
start();
})();