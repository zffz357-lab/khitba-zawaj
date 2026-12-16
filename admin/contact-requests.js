(() => {
  const URL='https://wjqconzpvuzmnmzsyebw.supabase.co';
  const KEY='sb_publishable_cvNBkrL518XOoQh_zcJIdA_iVvCpEkF';
  let db=null,started=false,starting=false,activeChat=null,chatChannel=null;
  const esc=v=>String(v??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
  async function start(){
    if(started||starting||!window.supabase)return;
    const dash=document.getElementById('dashboard');
    if(!dash||dash.classList.contains('hidden'))return;
    starting=true;
    try{
      db=window.supabase.createClient(URL,KEY);
      const {data:{session}}=await db.auth.getSession();
      if(!session)return;
      const {data:admin,error}=await db.from('marriage_admins').select('user_id').eq('user_id',session.user.id).maybeSingle();
      if(error||!admin)return;
      if(document.getElementById('marriageContactAdmin')){started=true;return;}
      // Set the guard before adding DOM: the old body-wide observer could
      // launch several concurrent start() calls while these awaits resolved.
      started=true;
      const root=document.createElement('section');root.id='marriageContactAdmin';root.className='panel';
      root.innerHTML='<h2>مراقبة المحادثات الخاصة</h2><p class="muted">تظهر هنا طلبات التواصل والمحادثات بعد قبولها. يمكن للإدارة مراجعة الرسائل وإغلاق المحادثة أو إيقاف الحساب عند وجود مخالفة.</p><div class="stats"><div class="stat"><b id="mcaPending">0</b>بانتظار الرد</div><div class="stat"><b id="mcaAccepted">0</b>محادثات مفتوحة</div><div class="stat"><b id="mcaClosed">0</b>مغلقة / مرفوضة</div></div><div id="mcaList">جارٍ التحميل...</div><div id="mcaChat" style="margin-top:16px"></div>';
      dash.appendChild(root);
      await load();
      chatChannel=db.channel('admin-private-chat-monitor')
        .on('postgres_changes',{event:'INSERT',schema:'public',table:'marriage_chat_messages',select:['id','contact_request_id','body','created_at']},payload=>{
          if(activeChat&&payload.new?.contact_request_id===activeChat)loadChat(activeChat);
        }).subscribe();
    }catch(error){
      started=false;
      console.error('تعذر تشغيل مراقبة المحادثات:',error);
    }finally{starting=false;}
  }
  async function load(){
    const box=document.getElementById('mcaList');
    const {data,error}=await db.rpc('marriage_admin_contact_requests');
    if(error){box.textContent='تعذر تحميل طلبات التواصل: '+error.message;return}
    const rows=data||[];
    document.getElementById('mcaPending').textContent=rows.filter(x=>x.status==='pending').length;
    document.getElementById('mcaAccepted').textContent=rows.filter(x=>x.status==='accepted').length;
    document.getElementById('mcaClosed').textContent=rows.filter(x=>['declined','closed'].includes(x.status)).length;
    box.innerHTML=rows.length?rows.map(x=>{
      const state={pending:'بانتظار الرد',accepted:'محادثة مفتوحة',declined:'مرفوض',closed:'مغلقة'}[x.status]||x.status;
      return '<article class="member" style="margin:12px 0"><strong>'+esc(x.sender_name)+' ← '+esc(x.recipient_name)+'</strong><p class="muted">صاحب الرسالة: '+esc(x.sender_phone||'—')+' · صاحب الإعلان: '+esc(x.recipient_phone||'—')+'</p><p class="muted">هوية المرسل: '+(x.identity_revealed?'مكشوفة للطرف الآخر':'مخفية عن الطرف الآخر')+' · '+new Date(x.created_at).toLocaleString('ar')+'</p><p>'+esc(x.message)+'</p><p class="muted">الحالة: '+esc(state)+'</p><div class="actions">'+
        (x.status==='pending'?'<button class="green" data-state="accepted" data-id="'+x.id+'">قبول وفتح المحادثة</button><button class="red" data-state="declined" data-id="'+x.id+'">رفض الطلب</button>':'')+
        (x.status==='accepted'?'<button class="blue" data-chat="'+x.id+'">مراجعة المحادثة</button><button class="black" data-state="closed" data-id="'+x.id+'">إغلاق المحادثة</button>':'')+
        '<button class="red" data-suspend="'+x.sender_id+'" data-name="'+esc(x.sender_name)+'">إيقاف حساب المرسل</button><button class="red" data-suspend="'+x.recipient_id+'" data-name="'+esc(x.recipient_name)+'">إيقاف حساب صاحب الإعلان</button>'+
        '</div></article>';
    }).join(''):'لا توجد طلبات تواصل حتى الآن.';
    box.querySelectorAll('[data-state]').forEach(b=>b.onclick=async()=>{
      b.disabled=true;
      const {data:ok,error}=await db.rpc('marriage_admin_set_contact_status',{p_contact_request_id:b.dataset.id,p_status:b.dataset.state});
      if(error||!ok){alert('تعذر تعديل الحالة: '+(error?.message||'لم يتم التعديل'));b.disabled=false;return}
      if(b.dataset.state!=='accepted'&&activeChat===b.dataset.id){activeChat=null;document.getElementById('mcaChat').innerHTML=''}
      await load();
    });
    box.querySelectorAll('[data-chat]').forEach(b=>b.onclick=()=>loadChat(b.dataset.chat));
    box.querySelectorAll('[data-suspend]').forEach(b=>b.onclick=async()=>{
      const name=b.dataset.name||'هذا الحساب';
      if(!confirm('هل تريد إيقاف حساب '+name+'؟ سيُمنع من إرسال رسائل جديدة واستخدام خدمات الأعضاء حتى تعيد الإدارة تفعيله.'))return;
      b.disabled=true;
      const {error}=await db.from('marriage_members').update({status:'suspended'}).eq('user_id',b.dataset.suspend);
      if(error){alert('تعذر إيقاف الحساب: '+error.message);b.disabled=false;return}
      alert('تم إيقاف الحساب.');await load();
    });
  }
  async function loadChat(id){
    activeChat=id;
    const box=document.getElementById('mcaChat');
    box.innerHTML='<div class="member">جارٍ تحميل المحادثة...</div>';
    const {data,error}=await db.rpc('marriage_admin_chat_messages',{p_contact_request_id:id});
    if(error){box.textContent='تعذر تحميل المحادثة: '+error.message;return}
    const rows=data||[];
    box.innerHTML='<div class="member"><h3>مراجعة المحادثة</h3><p class="muted">هذه الرسائل متاحة للإدارة للمراجعة عند الحاجة.</p>'+
      (rows.length?rows.map(m=>'<div style="padding:10px;margin:8px 0;border:1px solid #e6e9ed;border-radius:12px;background:#fff"><b>'+esc(m.sender_name)+' · '+esc(m.sender_phone||'—')+'</b><p style="white-space:pre-wrap">'+esc(m.body)+'</p><small class="muted">'+new Date(m.created_at).toLocaleString('ar')+'</small></div>').join(''):'لا توجد رسائل بعد.')+
      '<button class="black" id="mcaCloseChatView">إخفاء سجل المحادثة</button></div>';
    document.getElementById('mcaCloseChatView').onclick=()=>{activeChat=null;box.innerHTML=''};
  }
  window.loadContactAdmin=async function(){
    const dash=document.getElementById('dashboard');
    if(!dash||dash.classList.contains('hidden'))return false;
    await start();
    return !!document.getElementById('marriageContactAdmin');
  };
  const dash=document.getElementById('dashboard');
  if(dash){
    const watch=new MutationObserver(()=>{if(!dash.classList.contains('hidden'))start();});
    watch.observe(dash,{attributes:true,attributeFilter:['class']});
  }
  start();
})();