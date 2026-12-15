(() => {
  const URL='https://wjqconzpvuzmnmzsyebw.supabase.co';
  const KEY='sb_publishable_cvNBkrL518XOoQh_zcJIdA_iVvCpEkF';
  const db=window.supabase.createClient(URL,KEY);
  let supportUser=null;
  window.openSupportCenter=async function(){
    const modal=document.getElementById('supportCenterModal');
    const form=document.getElementById('supportCenterForm');
    const feedback=document.getElementById('supportCenterFeedback');
    if(!modal||!form)return;
    feedback.hidden=true;form.reset();
    const {data}=await db.auth.getUser();supportUser=data?.user||null;
    if(supportUser){
      const {data:profile}=await db.from('marriage_member_profiles').select('nickname').eq('user_id',supportUser.id).maybeSingle();
      if(profile?.nickname)form.elements.sender_name.value=profile.nickname;
    }
    modal.classList.add('show');
  };
  window.closeSupportCenter=function(){document.getElementById('supportCenterModal')?.classList.remove('show')};
  window.submitSupportMessage=async function(event){
    event.preventDefault();
    const form=event.currentTarget,button=document.getElementById('supportCenterSubmit'),feedback=document.getElementById('supportCenterFeedback');
    const values=Object.fromEntries(new FormData(form).entries());
    const payload={user_id:supportUser?.id||null,sender_name:String(values.sender_name||'').trim(),contact:String(values.contact||'').trim(),subject:String(values.subject||'').trim(),message:String(values.message||'').trim()};
    if(payload.sender_name.length<2||payload.contact.length<3||payload.subject.length<3||payload.message.length<10){feedback.textContent='يرجى إكمال الحقول وكتابة رسالة واضحة.';feedback.hidden=false;return}
    button.disabled=true;button.textContent='جارٍ إرسال الرسالة...';
    const {error}=await db.from('marriage_support_messages').insert(payload);
    if(error){feedback.textContent='تعذر إرسال الرسالة حالياً: '+error.message;feedback.hidden=false;button.disabled=false;button.textContent='إرسال إلى الدعم الفني';return}
    feedback.textContent='وصلت رسالتك إلى إدارة التطبيق بنجاح. شكراً لتواصلك معنا.';feedback.hidden=false;feedback.classList.add('support-success');
    form.reset();button.textContent='تم الإرسال';
    setTimeout(()=>{window.closeSupportCenter();button.disabled=false;button.textContent='إرسال إلى الدعم الفني'},2200);
  };
  document.getElementById('supportCenterModal')?.addEventListener('click',e=>{if(e.target.id==='supportCenterModal')window.closeSupportCenter()});
})();