(() => {
  const db=window.supabase.createClient('https://wjqconzpvuzmnmzsyebw.supabase.co','sb_publishable_cvNBkrL518XOoQh_zcJIdA_iVvCpEkF');
  let channel=null,started=false;
  const esc=v=>String(v??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
  function ensurePanel(){
    let panel=document.getElementById('supportAdminPanel');if(panel)return panel;
    const dashboard=document.getElementById('dashboard');if(!dashboard)return null;
    panel=document.createElement('section');panel.id='supportAdminPanel';panel.className='panel';
    panel.innerHTML='<div class="row" style="align-items:center"><div><h2 style="margin:0">الدعم الفني والشكاوى <span id="supportNewCount" style="display:inline-block;padding:3px 9px;border-radius:20px;background:#fff1d5;color:#946b22;font-size:12px">0 جديدة</span></h2><p class="muted">رسائل الزوار والأعضاء الواردة مباشرة من الموقع</p></div><button class="primary" id="supportRefresh">تحديث الرسائل</button></div><div id="supportAdminList" style="margin-top:14px">جارٍ التحميل...</div>';
    dashboard.appendChild(panel);panel.querySelector('#supportRefresh').onclick=load;return panel;
  }
  function notify(name){
    let toast=document.getElementById('supportAdminToast');
    if(!toast){toast=document.createElement('div');toast.id='supportAdminToast';toast.style.cssText='position:fixed;z-index:99999;bottom:18px;left:18px;max-width:340px;padding:14px 18px;border-radius:14px;background:#172b52;color:white;box-shadow:0 12px 35px #172b5260;font:13px Tahoma,Arial';document.body.appendChild(toast)}
    toast.textContent='وصلت رسالة جديدة إلى الدعم الفني من '+(name||'زائر');toast.hidden=false;setTimeout(()=>toast.hidden=true,6500);
  }
  async function load(){
    const panel=ensurePanel();if(!panel)return;const box=panel.querySelector('#supportAdminList');box.textContent='جارٍ تحميل الرسائل...';
    const {data,error}=await db.from('marriage_support_messages').select('id,sender_name,contact,subject,message,status,admin_reply,created_at,updated_at').order('created_at',{ascending:false}).limit(100);
    if(error){box.textContent='تعذر تحميل رسائل الدعم: '+error.message;return}
    const rows=data||[];panel.querySelector('#supportNewCount').textContent=rows.filter(x=>x.status==='new').length+' جديدة';
    box.innerHTML=rows.length?rows.map(x=>'<article class="member" style="border-right:5px solid '+(x.status==='new'?'#c79b4a':'#b8c3d3')+'"><div style="display:flex;justify-content:space-between;gap:10px;flex-wrap:wrap"><strong>'+esc(x.subject)+'</strong><small class="muted">'+new Date(x.created_at).toLocaleString('ar')+'</small></div><p class="muted">من: '+esc(x.sender_name)+' · للتواصل: '+esc(x.contact)+'</p><div style="padding:12px;border-radius:11px;background:#f6f8fb;white-space:pre-wrap;overflow-wrap:anywhere">'+esc(x.message)+'</div><label class="muted">حالة الطلب<select data-status="'+x.id+'"><option value="new" '+(x.status==='new'?'selected':'')+'>جديد</option><option value="in_progress" '+(x.status==='in_progress'?'selected':'')+'>قيد المتابعة</option><option value="resolved" '+(x.status==='resolved'?'selected':'')+'>تم الحل</option><option value="closed" '+(x.status==='closed'?'selected':'')+'>مغلق</option></select></label><label class="muted">ملاحظات الإدارة<textarea data-reply="'+x.id+'" rows="2" maxlength="3000" placeholder="دوّن ملاحظات المتابعة الداخلية...">'+esc(x.admin_reply||'')+'</textarea></label><button class="green" data-save="'+x.id+'">حفظ التحديث</button></article>').join(''):'<div class="message">لا توجد رسائل دعم فني حتى الآن.</div>';
    box.querySelectorAll('[data-save]').forEach(button=>button.onclick=async()=>{
      const id=button.dataset.save,status=box.querySelector('[data-status="'+id+'"]').value,admin_reply=box.querySelector('[data-reply="'+id+'"]').value.trim();
      button.disabled=true;const {error}=await db.from('marriage_support_messages').update({status,admin_reply,updated_at:new Date().toISOString()}).eq('id',id);button.disabled=false;
      if(error){alert('تعذر حفظ التحديث: '+error.message);return}await load();
    });
  }
  window.loadSupportAdmin=async function(){
    const dashboard=document.getElementById('dashboard');
    if(started||!dashboard||dashboard.classList.contains('hidden'))return;
    started=true;
    try{
      ensurePanel();await load();
      if(!channel)channel=db.channel('marriage-support-admin')
        .on('postgres_changes',{event:'INSERT',schema:'public',table:'marriage_support_messages'},payload=>{notify(payload.new?.sender_name);load()})
        .subscribe();
    }catch(error){
      started=false;
      const panel=ensurePanel();
      if(panel)panel.querySelector('#supportAdminList').textContent='تعذر تشغيل الدعم الفني: '+(error.message||error);
    }
  };
  const dashboard=document.getElementById('dashboard');
  if(dashboard){
    const observer=new MutationObserver(()=>{
      if(!started&&!dashboard.classList.contains('hidden'))window.loadSupportAdmin().catch(console.error);
    });
    observer.observe(dashboard,{attributes:true,attributeFilter:['class']});
    if(!dashboard.classList.contains('hidden'))window.loadSupportAdmin().catch(console.error);
  }
})();