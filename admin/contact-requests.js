(() => {
  const URL='https://wjqconzpvuzmnmzsyebw.supabase.co';
  const KEY='sb_publishable_cvNBkrL518XOoQh_zcJIdA_iVvCpEkF';
  let db=null,started=false;
  const esc=v=>String(v??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
  async function start(){
    if(started||!window.supabase)return;
    const dash=document.getElementById('dashboard');if(!dash||dash.classList.contains('hidden'))return;
    db=window.supabase.createClient(URL,KEY);
    const {data:{session}}=await db.auth.getSession();if(!session)return;
    const {data:admin,error}=await db.from('marriage_admins').select('user_id').eq('user_id',session.user.id).maybeSingle();
    if(error||!admin)return;
    started=true;
    const root=document.createElement('section');root.id='marriageContactAdmin';root.className='panel';
    root.innerHTML='<h2>طلبات التواصل الواردة</h2><p class="muted">مراجعة طلبات التواصل بين الأعضاء ومتابعة الحالات. لا تُعرض أرقام الهواتف في حسابات الأعضاء.</p><div class="stats"><div class="stat"><b id="mcaPending">0</b>بانتظار الرد</div><div class="stat"><b id="mcaAccepted">0</b>مقبولة</div><div class="stat"><b id="mcaClosed">0</b>مغلقة / مرفوضة</div></div><div id="mcaList">جارٍ التحميل...</div>';
    dash.appendChild(root);
    await load();
  }
  async function load(){
    const box=document.getElementById('mcaList');
    const {data,error}=await db.from('marriage_contact_requests').select('*').order('created_at',{ascending:false});
    if(error){box.textContent='تعذر تحميل طلبات التواصل: '+error.message;return}
    const rows=data||[];
    document.getElementById('mcaPending').textContent=rows.filter(x=>x.status==='pending').length;
    document.getElementById('mcaAccepted').textContent=rows.filter(x=>x.status==='accepted').length;
    document.getElementById('mcaClosed').textContent=rows.filter(x=>['declined','closed'].includes(x.status)).length;
    const ids=[...new Set(rows.flatMap(x=>[x.sender_id,x.recipient_id]))];
    const [{data:profiles},{data:members}]=await Promise.all([
      ids.length?db.from('marriage_member_profiles').select('user_id,nickname,avatar').in('user_id',ids):Promise.resolve({data:[]}),
      ids.length?db.from('marriage_members').select('user_id,phone').in('user_id',ids):Promise.resolve({data:[]})
    ]);
    const names=Object.fromEntries((profiles||[]).map(x=>[x.user_id,x]));
    const phones=Object.fromEntries((members||[]).map(x=>[x.user_id,x.phone]));
    box.innerHTML=rows.length?rows.map(x=>{
      const from=names[x.sender_id]?.nickname||'عضو';const to=names[x.recipient_id]?.nickname||'عضو';
      return '<article class="member"><strong>'+esc(from)+' ← '+esc(to)+'</strong><p class="muted">صاحب الإعلان: '+esc(phones[x.recipient_id]||'—')+' · صاحب الرسالة: '+esc(phones[x.sender_id]||'—')+'</p><p class="muted">رقم الإعلان: '+esc(x.request_id)+' · '+new Date(x.created_at).toLocaleString('ar')+'</p><p>'+esc(x.message)+'</p><p class="muted">الحالة: '+esc(x.status)+'</p><div class="actions">'+
        (x.status!=='accepted'?'<button class="green" data-state="accepted" data-id="'+x.id+'">اعتماد التواصل</button>':'')+
        (x.status!=='declined'?'<button class="red" data-state="declined" data-id="'+x.id+'">رفض الطلب</button>':'')+
        (x.status!=='closed'?'<button class="black" data-state="closed" data-id="'+x.id+'">إغلاق</button>':'')+
        '</div></article>';
    }).join(''):'لا توجد طلبات تواصل حتى الآن.';
    box.querySelectorAll('[data-state]').forEach(b=>b.onclick=async()=>{
      b.disabled=true;const {error}=await db.from('marriage_contact_requests').update({status:b.dataset.state,updated_at:new Date().toISOString()}).eq('id',b.dataset.id);
      if(error){alert('تعذر تحديث الحالة: '+error.message);b.disabled=false;return}await load();
    });
  }
  const watch=new MutationObserver(()=>start().catch(e=>console.error('Contact admin:',e)));
  watch.observe(document.body,{childList:true,subtree:true,attributes:true});
  start().catch(e=>console.error('Contact admin:',e));
})();
