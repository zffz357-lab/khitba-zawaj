(() => {
  const URL='https://wjqconzpvuzmnmzsyebw.supabase.co';
  const KEY='sb_publishable_cvNBkrL518XOoQh_zcJIdA_iVvCpEkF';
  let dbPromise=null,supportUser=null;
  async function getSupportDb(){
    if(dbPromise)return dbPromise;
    dbPromise=(async()=>{
      const started=Date.now();
      while(!window.supabase&&Date.now()-started<12000)await new Promise(r=>setTimeout(r,100));
      if(!window.supabase)throw new Error('تعذر تحميل خدمة الاتصال. تحقق من الإنترنت ثم أعد المحاولة.');
      return window.supabase.createClient(URL,KEY);
    })();
    try{return await dbPromise}catch(e){dbPromise=null;throw e}
  }
  window.openSupportCenter=async function(){
    const modal=document.getElementById('supportCenterModal'),form=document.getElementById('supportCenterForm'),feedback=document.getElementById('supportCenterFeedback');
    if(!modal||!form)return;
    feedback.hidden=true;feedback.textContent='';form.reset();modal.classList.add('show');
    try{
      const db=await getSupportDb(),{data}=await db.auth.getUser();supportUser=data?.user||null;
      if(supportUser){const {data:profile}=await db.from('marriage_member_profiles').select('nickname').eq('user_id',supportUser.id).maybeSingle();if(profile?.nickname)form.elements.sender_name.value=profile.nickname;}
    }catch(e){feedback.textContent=e.message||'تعذر تهيئة الدعم الفني حالياً.';feedback.hidden=false;}
  };
  window.closeSupportCenter=()=>document.getElementById('supportCenterModal')?.classList.remove('show');
  window.submitSupportMessage=async function(event){
    event.preventDefault();
    const form=event.currentTarget,button=document.getElementById('supportCenterSubmit'),feedback=document.getElementById('supportCenterFeedback'),values=Object.fromEntries(new FormData(form).entries());
    const payload={user_id:supportUser?.id||null,sender_name:String(values.sender_name||'').trim(),contact:String(values.contact||'').trim(),subject:String(values.subject||'').trim(),message:String(values.message||'').trim()};
    if(payload.sender_name.length<2||payload.contact.length<3||payload.subject.length<3||payload.message.length<10){feedback.textContent='يرجى إكمال الحقول وكتابة رسالة واضحة.';feedback.hidden=false;return;}
    button.disabled=true;button.textContent='جارٍ إرسال الرسالة...';
    try{
      const db=await getSupportDb(),{error}=await db.from('marriage_support_messages').insert(payload);if(error)throw error;
      feedback.textContent='وصلت رسالتك إلى إدارة التطبيق بنجاح. شكراً لتواصلك معنا.';feedback.hidden=false;feedback.classList.add('support-success');form.reset();button.textContent='تم الإرسال';
      setTimeout(()=>{window.closeSupportCenter();button.disabled=false;button.textContent='إرسال إلى الدعم الفني'},1800);
    }catch(e){feedback.textContent='تعذر إرسال الرسالة حالياً: '+(e.message||'تحقق من الاتصال وحاول مجدداً.');feedback.hidden=false;button.disabled=false;button.textContent='إرسال إلى الدعم الفني';}
  };
  document.getElementById('supportCenterModal')?.addEventListener('click',e=>{if(e.target.id==='supportCenterModal')window.closeSupportCenter()});
})();