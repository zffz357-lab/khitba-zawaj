(() => {
  const $=id=>document.getElementById(id);
  const esc=v=>String(v??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
  let activeChannel=null,activeConversation=null;
  const css=document.createElement('style');
  css.textContent=`
    .pc-shell{width:min(100%,620px);height:min(88vh,760px);display:flex;flex-direction:column;overflow:hidden;padding:0;border:1px solid #e1e6ed;border-radius:23px;background:#f4f6f9;box-shadow:0 24px 70px #152b4930}
    .pc-head{padding:15px 18px;background:linear-gradient(120deg,#24476e,#38658d);color:#fff;display:flex;align-items:center;gap:12px}
    .pc-head .pc-avatar{width:42px;height:42px;border-radius:50%;display:grid;place-items:center;background:#ffffff25;font-size:23px}
    .pc-head h2{margin:0;font-size:15px}.pc-head small{display:block;margin-top:3px;color:#dce7f3;font-size:10px}
    .pc-head button{margin-right:auto;border:0;border-radius:50%;width:30px;height:30px;background:#ffffff25;color:#fff;font-size:19px}
    .pc-list{overflow:auto;padding:14px;flex:1}
    .pc-row{display:flex;align-items:center;gap:11px;padding:13px;margin:8px 0;border:1px solid #e2e7ee;border-radius:15px;background:#fff}
    .pc-row .pc-avatar{width:43px;height:43px;border-radius:50%;display:grid;place-items:center;background:#edf3fa;font-size:23px}
    .pc-row .pc-info{min-width:0;flex:1}.pc-row b{display:block;color:#2c4361;font-size:12px}.pc-row small{display:block;margin-top:4px;color:#87909d;font-size:10px}
    .pc-open{border:0;border-radius:10px;padding:9px 11px;background:#294f78;color:#fff;font:inherit;font-size:10px;font-weight:900}
    .pc-messages{flex:1;overflow:auto;padding:15px;display:flex;flex-direction:column;gap:9px;background-color:#f1f3f5;background-image:radial-gradient(#dce2e8 0.6px,transparent 0.6px);background-size:14px 14px}
    .pc-bubble{max-width:83%;padding:10px 12px;border-radius:15px;background:#fff;box-shadow:0 2px 6px #24364b12;align-self:flex-start;overflow-wrap:anywhere}
    .pc-bubble.mine{align-self:flex-end;background:#e1f3e7;border-bottom-right-radius:4px}
    .pc-bubble.theirs{border-bottom-left-radius:4px}
    .pc-bubble p{margin:0;color:#344257;font-size:12px;line-height:1.75;white-space:pre-wrap}
    .pc-bubble small{display:block;margin-top:4px;text-align:left;color:#89929d;font-size:9px}
    .pc-composer{display:flex;gap:8px;align-items:flex-end;padding:11px;background:#fff;border-top:1px solid #e3e7ec}
    .pc-composer textarea{min-height:42px;max-height:100px;flex:1;resize:none;padding:11px;border:1px solid #dfe4eb;border-radius:14px;font:inherit;font-size:12px;outline:none}
    .pc-send{height:42px;padding:0 15px;border:0;border-radius:13px;background:#2d5a82;color:#fff;font:inherit;font-size:11px;font-weight:900}
    .pc-note{padding:8px 12px;text-align:center;background:#fff9e9;color:#856d3b;font-size:9px;line-height:1.7}
    .pc-empty{margin:22px 4px;padding:24px;text-align:center;border-radius:15px;background:#fff;color:#808a98;font-size:12px;line-height:1.8}
    .pc-back{border:0;border-radius:10px;padding:8px 11px;background:#fff;color:#315b84;font:inherit;font-size:10px;font-weight:900}
    @media(max-width:520px){.pc-shell{height:90vh;border-radius:19px}.pc-head{padding:12px}.pc-messages{padding:10px}}
  `;
  document.head.appendChild(css);
  function modal(id){
    let el=$(id);if(el)return el;
    el=document.createElement('div');el.id=id;el.className='modal-backdrop';
    el.innerHTML='<section class="modal pc-shell"><div class="pc-head"><div class="pc-avatar">♡</div><div><h2>محادثاتي الخاصة</h2><small>رسائلك تبقى داخل التطبيق وتحت إشراف الإدارة</small></div><button type="button" aria-label="إغلاق">×</button></div><div class="pc-list"></div></section>';
    el.querySelector('.pc-head button').onclick=close;
    el.addEventListener('click',e=>{if(e.target===el)close()});
    document.body.appendChild(el);return el;
  }
  function close(){
    const el=$('privateChatModal');if(el)el.classList.remove('show');
    if(activeChannel){marriageDB.removeChannel(activeChannel);activeChannel=null}
    activeConversation=null;
  }
  function setList(el,html){el.querySelector('.pc-list').innerHTML=html}
  async function openPrivateChats(){
    if(!marriageUser||!marriageMember||marriageMember.status!=='approved')return;
    if(activeChannel){marriageDB.removeChannel(activeChannel);activeChannel=null}
    activeConversation=null;
    const el=modal('privateChatModal');el.classList.add('show');
    const head=el.querySelector('.pc-head');
    head.querySelector('h2').textContent='محادثاتي الخاصة';
    head.querySelector('small').textContent='المحادثات التي تم قبول طلب التواصل فيها';
    head.querySelector('.pc-avatar').textContent='♡';
    setList(el,'<div class="pc-empty">جارٍ تحميل محادثاتك...</div>');
    const {data,error}=await marriageDB.rpc('marriage_my_contact_requests');
    if(error){setList(el,'<div class="pc-empty">تعذر تحميل المحادثات: '+esc(error.message)+'</div>');return}
    const rows=(data||[]).filter(x=>x.status==='accepted');
    if(!rows.length){setList(el,'<div class="pc-empty">لا توجد محادثات مفتوحة بعد.<br>عندما يقبل الطرف الآخر طلب التواصل، ستظهر المحادثة هنا.</div>');return}
    setList(el,rows.map(x=>'<article class="pc-row"><span class="pc-avatar">'+esc(x.other_avatar||'👤')+'</span><div class="pc-info"><b>'+esc(x.other_label||'عضو مسجل')+'</b><small>محادثة خاصة · '+new Date(x.created_at).toLocaleDateString('ar')+'</small></div><button class="pc-open" data-open="'+x.id+'" data-title="'+esc(x.other_label||'محادثة خاصة')+'" data-avatar="'+esc(x.other_avatar||'👤')+'">فتح</button></article>').join(''));
    el.querySelectorAll('[data-open]').forEach(b=>b.onclick=()=>openChat(b.dataset.open,b.dataset.title,b.dataset.avatar));
  }
  async function openChat(id,title,avatar){
    const el=modal('privateChatModal');
    if(activeChannel){marriageDB.removeChannel(activeChannel);activeChannel=null}
    activeConversation=id;el.classList.add('show');
    const head=el.querySelector('.pc-head');
    head.querySelector('h2').textContent=title||'محادثة خاصة';
    head.querySelector('small').textContent='محادثة خاصة · الرسائل تخضع لمراجعة الإدارة عند الحاجة';
    head.querySelector('.pc-avatar').textContent=avatar||'♡';
    const list=el.querySelector('.pc-list');
    list.innerHTML='<div class="pc-messages"><div class="pc-empty">جارٍ تحميل الرسائل...</div></div><div class="pc-note" id="pcIdentityNotice">احرص على الاحترام وعدم مشاركة معلومات حساسة أو مالية. يمكنك الإبلاغ للإدارة عند وجود إساءة.</div><form class="pc-composer"><textarea maxlength="2000" rows="1" placeholder="اكتب رسالتك..." required></textarea><button class="pc-send" type="submit">إرسال</button></form><div style="padding:0 10px 8px;background:#fff"><button type="button" class="pc-back">‹ العودة إلى محادثاتي</button></div>';
    const messagesBox=list.querySelector('.pc-messages');
    async function loadMessages(){
      const {data,error}=await marriageDB.rpc('marriage_my_chat_messages',{p_contact_request_id:id});
      if(error){messagesBox.innerHTML='<div class="pc-empty">تعذر تحميل الرسائل: '+esc(error.message)+'</div>';return}
      const rows=data||[];
      messagesBox.innerHTML=rows.length?rows.map(m=>'<div class="pc-bubble '+(m.sender_is_me?'mine':'theirs')+'"><p>'+esc(m.body)+'</p><small>'+esc(m.sender_is_me?'أنت':m.sender_label)+' · '+new Date(m.created_at).toLocaleTimeString('ar',{hour:'2-digit',minute:'2-digit'})+'</small></div>').join(''):'<div class="pc-empty">بدأت المحادثة. اكتب أول رسالة لك.</div>';
      messagesBox.scrollTop=messagesBox.scrollHeight;
    }
    await loadMessages();
    const {data:myContacts}=await marriageDB.rpc('marriage_my_contact_requests');
    const myContact=(myContacts||[]).find(x=>x.id===id);
    const identityNotice=list.querySelector('#pcIdentityNotice');
    if(myContact&&!myContact.is_incoming&&!myContact.identity_revealed){
      identityNotice.innerHTML='هويتك مخفية حالياً عن الطرف الآخر. <button type="button" class="pc-open" id="pcRevealIdentity">كشف هويتي</button>';
      identityNotice.querySelector('#pcRevealIdentity').onclick=async()=>{
        if(!confirm('بعد كشف هويتك سيظهر اسمك ورمزك الشخصي للطرف الآخر، ولا يمكن إخفاؤهما مجدداً. هل تريد المتابعة؟'))return;
        const {data:ok,error}=await marriageDB.rpc('marriage_reveal_my_contact_identity',{p_contact_request_id:id});
        if(error||!ok){alert('تعذر كشف الهوية: '+(error?.message||'لم يتم التحديث'));return}
        await marriageDB.from('marriage_chat_messages').insert({contact_request_id:id,sender_id:marriageUser.id,body:'تم كشف هويتي لك. يسعدني متابعة الحديث معك.'});
        identityNotice.textContent='تم كشف هويتك للطرف الآخر.';
        await loadMessages();
      };
    }else if(myContact?.identity_revealed&& !myContact.is_incoming){
      identityNotice.textContent='هويتك مكشوفة للطرف الآخر.';
    }else if(myContact?.is_incoming&&!myContact.identity_revealed){
      identityNotice.textContent='الطرف الآخر يتواصل معك دون كشف هويته. احترم خصوصيته.';
    }
    activeChannel=marriageDB.channel('private-chat-'+id)
      .on('postgres_changes',{event:'INSERT',schema:'public',table:'marriage_chat_messages',filter:'contact_request_id=eq.'+id,select:['id','contact_request_id','body','created_at']},()=>loadMessages())
      .subscribe();
    list.querySelector('.pc-back').onclick=()=>openPrivateChats();
    list.querySelector('form').onsubmit=async e=>{
      e.preventDefault();const form=e.currentTarget,area=form.querySelector('textarea'),btn=form.querySelector('button'),body=area.value.trim();
      if(!body)return;btn.disabled=true;
      const {error}=await marriageDB.from('marriage_chat_messages').insert({contact_request_id:id,sender_id:marriageUser.id,body});
      if(error){alert('تعذر إرسال الرسالة: '+error.message);btn.disabled=false;return}
      area.value='';btn.disabled=false;await loadMessages();
    };
  }
  window.openPrivateChats=openPrivateChats;
  window.addEventListener('marriage:open-chat',e=>{
    if(e.detail?.id)openChat(e.detail.id,e.detail.title,'♡');
  });
  const oldUpdate=window.updateLoginButton;
  if(typeof oldUpdate==='function'){
    window.updateLoginButton=function(){
      oldUpdate();
      const menu=$('marriageAccountMenu');if(!menu||menu.querySelector('[data-action="private-chats"]'))return;
      const b=document.createElement('button');b.type='button';b.className='member-menu-item';b.dataset.action='private-chats';
      b.innerHTML='<span>💬</span><b>محادثاتي الخاصة</b><i>›</i>';
      const contact=menu.querySelector('[data-action="contacts"]');
      if(contact)contact.after(b);else menu.appendChild(b);
      b.addEventListener('click',e=>{e.preventDefault();e.stopPropagation();if(typeof closeMarriageAccountMenu==='function')closeMarriageAccountMenu();openPrivateChats()});
    };
  }
  if(document.readyState==='loading')document.addEventListener('DOMContentLoaded',()=>window.updateLoginButton?.());else window.updateLoginButton?.();
})();