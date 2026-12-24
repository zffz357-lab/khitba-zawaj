(() => {
  const $ = (id) => document.getElementById(id);
  let unreadChannel = null;
  let senderStatusChannel = null;
  let chatRequestChannel = null;
  const esc = (v) => String(v ?? '').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
  const compatibilityWeights = {age:25,marital:20,religion:15,children:15,hobbies:15,location:10};
  function compatibilityCoverage(factors){
    if(!factors||typeof factors!=='object')return null;
    const available=Object.entries(compatibilityWeights).reduce((sum,[key,weight])=>{
      const score=factors[key]?.score;
      return sum+(score!==null&&score!==undefined?weight:0);
    },0);
    return available>0?available:null;
  }
  const compatibilityLabels={age:'العمر',marital:'الحالة الاجتماعية',religion:'الدين',children:'تفضيلات الإنجاب',hobbies:'الهوايات',location:'المدينة ومكان الإقامة'};
  function compatibilityExplanation(factors){
    const entries=Object.entries(factors||{}).filter(([,v])=>v&&v.score!==null&&v.score!==undefined);
    const names=items=>items.map(([key])=>compatibilityLabels[key]||key).join('، ');
    const strong=entries.filter(([,v])=>Number(v.score)>=80);
    const partial=entries.filter(([,v])=>Number(v.score)>0&&Number(v.score)<80);
    const different=entries.filter(([,v])=>Number(v.score)===0);
    const reasons=[];
    if(strong.length)reasons.push('توافق واضح في '+names(strong));
    if(partial.length)reasons.push('توافق جزئي في '+names(partial));
    if(different.length)reasons.push('اختلاف في '+names(different));
    return reasons.length?reasons.join(' · '):'لا تتوفر بيانات كافية لشرح نقاط التوافق بعد.';
  }
  function compatibilityMarkup(score,factors){
    const coverage=compatibilityCoverage(factors);
    const coverageNote=coverage===null?'':' توفرت بيانات '+coverage+'% من عوامل المقارنة.';
    if(score===null||score===undefined)return '<div class="ac-compat"><b>التوافق المبدئي يحتاج معلومات أكثر</b><small>'+esc(coverageNote.trim())+'</small></div>';
    const chips=Object.entries(factors||{}).filter(([,v])=>v&&v.score!==null&&v.score!==undefined)
      .map(([key,v])=>'<span>'+esc(compatibilityLabels[key]||key)+': '+Number(v.score)+'%</span>').join('');
    return '<div class="ac-compat"><b>نسبة التوافق المبدئي: '+Number(score)+'%</b><small>'+esc(compatibilityExplanation(factors))+' · مقارنة حسب البيانات المتاحة من الطرفين.'+esc(coverageNote)+'</small></div>'+(chips?'<div class="ac-compat-factors">'+chips+'</div>':'');
  }
  const statusLabel = {pending:'بانتظار رد التعارف',accepted:'تم قبول التعارف',declined:'تم رفض التعارف',closed:'مغلق من الإدارة'};
  const style = document.createElement('style');
  style.textContent = `
    .ac-shell{width:min(100%,650px);max-height:92vh;overflow:auto;padding:22px;border:1px solid #e5dfd3;border-radius:24px;background:linear-gradient(150deg,#fff,#fbfaf7);box-shadow:0 24px 70px #172b5230}
    .ac-title{margin:0 0 5px;color:#243b60;font-size:21px}.ac-sub{margin:0 0 16px;color:#7e8795;font-size:11px;line-height:1.8}
    .ac-stats{display:grid;grid-template-columns:repeat(3,1fr);gap:8px;margin:12px 0}
    .ac-stat{padding:12px 7px;border:1px solid #e8e4dc;border-radius:14px;background:#fff;text-align:center}
    .ac-stat b{display:block;color:#294c79;font-size:22px}.ac-stat span{color:#858b97;font-size:10px}
    .ac-request{padding:14px;margin:10px 0;border:1px solid #e7e5e0;border-radius:16px;background:#fff}
    .ac-request-head{display:flex;align-items:flex-start;justify-content:space-between;gap:8px}
    .ac-request h3{margin:0;color:#263c5e;font-size:14px}.ac-request p{margin:5px 0;color:#7d8490;font-size:11px;line-height:1.7}
    .ac-pill{flex:none;padding:6px 9px;border-radius:20px;background:#f1eee8;color:#6e6658;font-size:9px;font-weight:900}
    .ac-pill.published{background:#e8f5ed;color:#26714a}.ac-pill.pending{background:#fff3dc;color:#8b6723}.ac-pill.archived{background:#f0eff2;color:#696875}
    .ac-actions{display:flex;gap:7px;flex-wrap:wrap;margin-top:10px}
    .ac-btn{border:0;border-radius:10px;padding:9px 12px;background:#254b78;color:#fff;font:inherit;font-size:10px;font-weight:900;cursor:pointer}
    .ac-btn.light{background:#edf3fa;color:#315b88}.ac-btn.good{background:#e8f5ed;color:#26714a}.ac-btn.bad{background:#fff0f0;color:#a3434b}
    .ac-empty{padding:20px;text-align:center;border-radius:14px;background:#f7f6f3;color:#7c8290;font-size:12px}
    .ac-contact-msg{padding:10px;margin:9px 0;border-radius:12px;background:#f7f7f5;color:#46536a;font-size:12px;line-height:1.8;white-space:pre-wrap}
    .ac-tabs{display:flex;gap:7px;margin:10px 0 15px}.ac-tabs button{flex:1;padding:10px;border:1px solid #e4e6eb;border-radius:11px;background:#fff;color:#5e6879;font:inherit;font-size:11px;font-weight:900}
    .ac-tabs button.active{border-color:#9bb8d7;background:#edf5ff;color:#285d91}
    .ac-field{display:block;margin:10px 0;color:#46536a;font-size:11px;font-weight:900}.ac-field textarea{width:100%;margin-top:6px;padding:12px;border:1px solid #dfe4eb;border-radius:12px;font:inherit;font-size:12px;resize:vertical}
    .ac-notice{margin:10px 0;padding:10px;border-radius:11px;background:#f6f1e7;color:#79643c;font-size:10px;line-height:1.8}
    .ac-close{float:left;border:0;background:#f0f1f3;border-radius:50%;width:30px;height:30px;color:#687386;font-size:20px}
    .ac-menu-badge{margin-right:auto;min-width:20px;padding:3px 6px;border-radius:20px;background:#dcecff;color:#245b91;font-size:9px;text-align:center}
    .ac-profile-grid{display:grid;grid-template-columns:1fr 1fr;gap:8px;margin:10px 0;padding:12px;border:1px solid #e7e5e0;border-radius:14px;background:#fbfaf7}
    .ac-profile-grid>div{padding:8px;border-radius:10px;background:#fff}
    .ac-profile-grid small{display:block;color:#89909b;font-size:9px}
    .ac-profile-grid b{display:block;margin-top:4px;color:#31445f;font-size:11px;line-height:1.7;overflow-wrap:anywhere}
    .ac-compat{display:inline-flex;flex-direction:column;gap:3px;margin:7px 0;padding:7px 10px;border-radius:9px;background:#eef5f0;color:#426a4d;font-size:10px;font-weight:800}
    .ac-compat small{display:block;color:#718174;font-size:9px;font-weight:500;line-height:1.6}
    @media(max-width:420px){.ac-profile-grid{grid-template-columns:1fr}}
    .gender-female .ac-stat b{color:#b24f7d}.gender-female .ac-tabs button.active{border-color:#e6b4ca;background:#fff0f6;color:#a94776}
    @media(max-width:520px){.ac-shell{padding:16px;border-radius:20px}.ac-stats{gap:5px}.ac-stat{padding:10px 4px}.ac-stat b{font-size:19px}}
  `;
  style.textContent += `\n    .ac-toast{position:fixed;z-index:100000;right:50%;bottom:18px;transform:translateX(50%);width:min(92vw,440px);display:flex;align-items:center;gap:10px;padding:12px 14px;border:1px solid #d9e2ee;border-radius:15px;background:#fff;box-shadow:0 14px 42px #172b5230;color:#30445f;font-size:12px;line-height:1.7}\n    .ac-toast span{flex:1}.ac-toast button{border:0;border-radius:9px;padding:8px 10px;background:#244b78;color:#fff;font:inherit;font-size:10px;font-weight:900;white-space:nowrap}.ac-toast .ac-toast-close{background:#eef1f5;color:#657186;padding:5px 8px}`;
  style.textContent += `
    /* Premium account centre and introduction request controls */
    .ac-request{border-color:#e4d7b8;background:linear-gradient(145deg,#fff 0%,#fffdf8 100%);box-shadow:0 7px 20px #1b2d4c0b;transition:transform .22s,box-shadow .22s,border-color .22s}
    .ac-request:hover{transform:translateY(-2px);border-color:#c8aa70;box-shadow:0 12px 26px #1b2d4c14,0 0 0 2px #d8bd7a18}
    .ac-actions{gap:9px}
    .ac-btn{position:relative;isolation:isolate;overflow:hidden;min-height:39px;padding:10px 17px;border:1px solid #c6a45e;border-radius:999px;background:linear-gradient(115deg,#182e50 0%,#31577e 52%,#172b4c 100%);color:#fffdf5;box-shadow:0 6px 15px #1b355329,inset 0 1px 0 #ffffff45;transition:transform .2s,box-shadow .25s,filter .2s}
    .ac-btn:before{content:"";position:absolute;z-index:-1;inset:0;pointer-events:none;background:linear-gradient(105deg,transparent 20%,#ffffff88 49%,transparent 72%);background-size:230% 100%;background-position:140% 0;opacity:.65}
    .ac-btn:hover{transform:translateY(-2px);filter:brightness(1.08);box-shadow:0 9px 22px #1b35533d,0 0 13px #d5b66c45,inset 0 1px 0 #ffffff66}
    .ac-btn:hover:before{animation:acRoyalShine .9s ease}
    .ac-btn:active{transform:translateY(1px) scale(.98)}
    .ac-btn.light{border-color:#d6bb7c;background:linear-gradient(120deg,#fff9e9,#efe0bd);color:#705528;box-shadow:0 5px 13px #a8843b20,inset 0 1px 0 #fff}
    .ac-btn.good{border-color:#9fcab4;background:linear-gradient(120deg,#17694f,#24956d);color:#fff;box-shadow:0 6px 16px #16765330,inset 0 1px 0 #ffffff55}
    .ac-btn.bad{border-color:#e4b7c1;background:linear-gradient(120deg,#8f3853,#c45b75);color:#fff;box-shadow:0 6px 16px #a63e5d28,inset 0 1px 0 #ffffff55}
    .ac-tabs{padding:5px;border:1px solid #e6dcc8;border-radius:999px;background:linear-gradient(145deg,#f8f5ed,#fff);box-shadow:inset 0 1px 3px #1b2d4c0c}
    .ac-tabs button{min-height:39px;border:1px solid transparent;border-radius:999px;background:transparent;color:#697487;transition:all .22s}
    .ac-tabs button.active{border-color:#d5b66e;background:linear-gradient(115deg,#1d3558,#345b82 55%,#1b3152);color:#fff8e9;box-shadow:0 5px 14px #1b355333,0 0 12px #d2b36a32,inset 0 1px 0 #ffffff55}
    .ac-compat{display:flex;width:100%;box-sizing:border-box;border:1px solid #e3d1a6;border-radius:14px;background:linear-gradient(120deg,#fffaf0,#f6edd9);color:#755b2d;box-shadow:0 4px 12px #9b793019}
    .ac-compat small{color:#85775d}
    .ac-compat-factors{display:flex;flex-wrap:wrap;gap:6px;margin:4px 0 8px}
    .ac-compat-factors span{padding:5px 9px;border:1px solid #e5d7b7;border-radius:999px;background:linear-gradient(120deg,#fff,#fbf5e8);color:#6e5a36;font-size:9px;font-weight:800}
    .ac-load-error{padding:18px;border:1px solid #e6c6c6;border-radius:16px;background:linear-gradient(145deg,#fffafa,#fff);color:#91414a;text-align:center;box-shadow:0 7px 20px #7f34400c}
    .ac-load-error b,.ac-load-error small{display:block}
    .ac-load-error small{margin:6px 0 12px;color:#8a7378;font-size:10px}
    .ac-field input,.ac-field textarea{border:1px solid #e1d5bc;border-radius:14px;background:linear-gradient(180deg,#fff,#fcfaf5);box-shadow:0 3px 9px #1b2d4c08;transition:border-color .2s,box-shadow .2s}
    .ac-field input:focus,.ac-field textarea:focus{outline:none;border-color:#c7a45e;box-shadow:0 0 0 3px #d5b66d2b,0 7px 16px #1b2d4c10}
    @keyframes acRoyalShine{from{background-position:140% 0}to{background-position:-140% 0}}
    @media(prefers-reduced-motion:reduce){.ac-request,.ac-btn,.ac-tabs button{transition:none!important}.ac-btn:hover:before{animation:none!important}}
`;
  document.head.appendChild(style);

  function ensureModal(id,title,subtitle){
    let modal=$(id);
    if(modal)return modal;
    modal=document.createElement('div');modal.id=id;modal.className='modal-backdrop';
    modal.innerHTML='<section class="modal ac-shell"><button class="ac-close" type="button" aria-label="إغلاق">×</button><h2 class="ac-title">'+title+'</h2><p class="ac-sub">'+subtitle+'</p><div class="ac-body"></div></section>';
    modal.querySelector('.ac-close').onclick=()=>modal.classList.remove('show');
    modal.addEventListener('click',e=>{if(e.target===modal)modal.classList.remove('show')});
    document.body.appendChild(modal);return modal;
  }
  function activateAccountModal(modal){
    if(!modal)return;
    document.querySelectorAll('.modal-backdrop.show').forEach(open=>{
      if(open!==modal)open.classList.remove('show');
    });
    modal.classList.add('show');
  }
  function showMessage(box,text,isError=false){box.textContent=text;box.style.color=isError?'#a3434b':'#26714a';}
  function showContactToast(message,actionLabel,action){
    $('marriageContactToast')?.remove();
    const toast=document.createElement('div');toast.id='marriageContactToast';toast.className='ac-toast';
    const textNode=document.createElement('span');textNode.textContent=message;toast.appendChild(textNode);
    if(actionLabel&&typeof action==='function'){
      const button=document.createElement('button');button.type='button';button.textContent=actionLabel;
      button.onclick=()=>{toast.remove();action();};toast.appendChild(button);
    }
    const close=document.createElement('button');close.type='button';close.className='ac-toast-close';close.textContent='×';close.setAttribute('aria-label','إغلاق التنبيه');close.onclick=()=>toast.remove();toast.appendChild(close);
    document.body.appendChild(toast);
    window.setTimeout(()=>{if(toast.isConnected)toast.remove();},7500);
  }
  async function loadProfileNames(ids){
    const unique=[...new Set(ids.filter(Boolean))];if(!unique.length)return {};
    const {data,error}=await marriageDB.from('marriage_member_profiles').select('user_id,nickname,avatar').in('user_id',unique);
    if(error)throw error;
    return Object.fromEntries((data||[]).map(x=>[x.user_id,x]));
  }

  async function openAccountCenter(){
    if(!marriageUser||!marriageMember||marriageMember.status!=='approved')return;
    const modal=ensureModal('marriageAccountCenterModal','طلباتي','تابع حالة طلباتك وأرقام التفاعل على كل طلب منشور.');
    activateAccountModal(modal);
    const box=modal.querySelector('.ac-body');box.innerHTML='<div class="ac-empty">جارٍ تحميل طلباتك وإحصائياتها...</div>';
    const {data,error}=await marriageDB.from('marriage_requests')
      .select('id,age,city,job,request_type,is_published,created_at,archived_at')
      .eq('member_id',marriageUser.id).order('created_at',{ascending:false});
    if(error){box.textContent='تعذر تحميل طلباتك: '+error.message;return}
    if(!data?.length){box.innerHTML='<div class="ac-empty">ما عندك طلبات حتى الآن. فيك تضيف طلب زواج جديد من القائمة.</div>';return}
    const stats=await Promise.all(data.map(async r=>{
      const {data:s,error:e}=await marriageDB.rpc('marriage_request_owner_stats',{p_request_id:r.id});
      if(e)throw e;return Array.isArray(s)?s[0]:s;
    }).map(p=>p.catch(error=>({error}))));
    let likes=0,views=0,contacts=0;
    const cards=data.map((r,i)=>{
      const s=stats[i]||{};if(!s.error){likes+=Number(s.likes_count||0);views+=Number(s.views_count||0);contacts+=Number(s.contact_requests_count||0)}
      const status=r.archived_at?'مؤرشف':r.is_published?'منشور ومعتمد':'بانتظار مراجعة الإدارة';
      const cls=r.archived_at?'archived':r.is_published?'published':'pending';
      return '<article class="ac-request"><div class="ac-request-head"><div><h3>'+esc(r.request_type)+' · '+esc(r.age)+' سنة</h3><p>'+esc(r.city)+' · '+esc(r.job)+'</p></div><span class="ac-pill '+cls+'">'+status+'</span></div>'+
        '<div class="ac-stats"><div class="ac-stat"><b>'+(s.error?'—':Number(s.views_count||0))+'</b><span>مشاهدة</span></div><div class="ac-stat"><b>'+(s.error?'—':Number(s.likes_count||0))+'</b><span>إعجاب</span></div><div class="ac-stat"><b>'+(s.error?'—':Number(s.contact_requests_count||0))+'</b><span>طلبات تواصل</span></div></div>'+
        (s.error?'<p style="color:#a3434b">تعذر تحميل الإحصائيات: '+esc(s.error.message)+'</p>':'')+
        '<p>تاريخ الإرسال: '+new Date(r.created_at).toLocaleDateString('ar')+'</p></article>';
    }).join('');
    box.innerHTML='<div class="ac-stats"><div class="ac-stat"><b>'+data.length+'</b><span>كل الطلبات</span></div><div class="ac-stat"><b>'+likes+'</b><span>الإعجابات</span></div><div class="ac-stat"><b>'+views+'</b><span>المشاهدات</span></div></div>'+cards+
      '<div class="ac-notice">نُظهر لك الأعداد فقط، ولا نكشف أسماء أو أرقام الأشخاص الذين شاهدوا طلبك أو أعجبوا به. طلبات التواصل الواردة تجدها في قسم «طلبات التواصل».</div>';
    modal.querySelector('.ac-shell').classList.toggle('gender-female',marriageMember.gender==='female');
  }

  function profileValueLabel(value){
    const labels={
      single:'أعزب / عزباء',divorced:'مطلق / مطلقة',widowed:'أرمل / أرملة',married:'متزوج',
      primary:'ابتدائي',preparatory:'إعدادي',secondary:'ثانوي',university:'جامعي',
      any:'الكل',yes:'نعم',no:'لا',depends:'حسب الظروف',prefer_not_to_say:'أفضل عدم الإفصاح',
      smoker:'مدخن',non_smoker:'غير مدخن',exact:'دقيق',approximate:'تقريبي',
      under_5000:'أقل من 5,000','5000_15000':'5,000 – 15,000','15000_30000':'15,000 – 30,000',
      '30000_60000':'30,000 – 60,000','60000_plus':'أكثر من 60,000',prefer_not:'أفضل عدم الإفصاح'
    };
    return labels[value]||value||'غير مضاف';
  }
  function profileDetailsHtml(p){
    const rows=[
      ['الجنس',p.gender==='male'?'رجل':p.gender==='female'?'امرأة':null],
      ['العمر',p.age?String(p.age)+' سنة':null],
      ['المدينة',p.city],['بلد الإقامة',p.residence_country],['مدينة الإقامة',p.residence_city],
      ['الأصل والمنشأ',p.origin_city],['المهنة',p.occupation],['الحالة الاجتماعية',p.marital_status?profileValueLabel(p.marital_status):null],
      ['التعليم',p.education_level?profileValueLabel(p.education_level):null],['الاختصاص',p.education_specialty],
      ['الطول',p.height_cm?(p.height_cm+' سم · '+profileValueLabel(p.height_accuracy)):null],
      ['الوزن',p.weight_kg?(p.weight_kg+' كغ · '+profileValueLabel(p.weight_accuracy)):null],
      ['المدخول السنوي',p.annual_income_range?(profileValueLabel(p.annual_income_range)+' '+(p.annual_income_currency||'')):null],
      ['الأطفال مستقبلاً',p.wants_children?profileValueLabel(p.wants_children):null],['أطفال حالياً',p.has_children?profileValueLabel(p.has_children):null],
      ['التدخين',p.smoking_status?profileValueLabel(p.smoking_status):null],['الدين / المذهب',p.religion],
      ['المستوى المادي',p.financial_level],['الهوايات',Array.isArray(p.hobbies)?p.hobbies.join('، '):null],
      ['عمر الشريك المناسب',(p.preferred_age_min||p.preferred_age_max)?((p.preferred_age_min||'—')+' إلى '+(p.preferred_age_max||'—')+' سنة'):null],
      ['الحالات الاجتماعية المقبولة',Array.isArray(p.preferred_partner_statuses)&&p.preferred_partner_statuses.length?p.preferred_partner_statuses.map(profileValueLabel).join('، '):null],
      ['الدين المفضل',p.preferred_religion],
      ['هوايات الشريك المفضلة',Array.isArray(p.preferred_hobbies)?p.preferred_hobbies.join('، '):null],
      ['قبول التعدد',p.gender==='female'?(p.accepts_polygamy?'نعم':'لا'):null],
      ['التوافق المبدئي',p.compatibility_score!==null&&p.compatibility_score!==undefined?(p.compatibility_score+'%'):null],
      ['اكتمال بيانات التوافق',compatibilityCoverage(p.compatibility_factors)!==null?(compatibilityCoverage(p.compatibility_factors)+'% من عوامل المقارنة متوفرة'):null],
      ['أسباب التوافق',p.compatibility_factors?compatibilityExplanation(p.compatibility_factors):null],
      ['نبذة شخصية',p.profile_bio]
    ].filter(([,v])=>v!==null&&v!==undefined&&String(v).trim()!=='');
    return '<div class="ac-profile-grid">'+rows.map(([k,v])=>'<div><small>'+esc(k)+'</small><b>'+esc(v)+'</b></div>').join('')+
      (rows.length?'':'<p class="ac-empty">لم يضف العضو تفاصيل إضافية بعد.</p>')+
      '</div><p class="ac-notice">نسبة التوافق مبدئية وتعتمد على المعلومات المتاحة، وليست حكماً نهائياً. رقم الهاتف ومعلومات الاتصال الخاصة لا تظهر ضمن الملف التعريفي.</p>';
  }

  function subscribeUnreadUpdates(){
    if(!marriageDB||!marriageUser||!marriageMember||marriageMember.status!=='approved'){
      if(unreadChannel){marriageDB?.removeChannel(unreadChannel);unreadChannel=null;}
      if(senderStatusChannel){marriageDB?.removeChannel(senderStatusChannel);senderStatusChannel=null;}
      if(chatRequestChannel){marriageDB?.removeChannel(chatRequestChannel);chatRequestChannel=null;}
      return;
    }
    if(unreadChannel){marriageDB.removeChannel(unreadChannel);unreadChannel=null;}
    if(senderStatusChannel){marriageDB.removeChannel(senderStatusChannel);senderStatusChannel=null;}
    if(chatRequestChannel){marriageDB.removeChannel(chatRequestChannel);chatRequestChannel=null;}
    unreadChannel=marriageDB.channel('contact-unread-'+marriageUser.id)
      .on('postgres_changes',{event:'INSERT',schema:'public',table:'marriage_contact_requests',filter:'recipient_id=eq.'+marriageUser.id},payload=>{
        refreshUnreadBadge();
        showContactToast('وصلك طلب تعارف جديد. يمكنك مراجعة الملف قبل الرد.','عرض الطلبات',()=>openContactCenter());
      })
      .subscribe();
    senderStatusChannel=marriageDB.channel('contact-status-'+marriageUser.id)
      .on('postgres_changes',{event:'UPDATE',schema:'public',table:'marriage_contact_requests',filter:'sender_id=eq.'+marriageUser.id},payload=>{
        const previous=payload.old?.status,next=payload.new?.status;
        if(previous===next)return;
        if(next==='accepted')showContactToast('تم قبول طلب التعارف. أصبحت التفاصيل الإضافية متاحة، ويمكنك الآن طلب المراسلة.','عرض التفاصيل',()=>openContactCenter());
        else if(next==='declined')showContactToast('تم الاعتذار عن طلب التعارف. يمكنك متابعة طلباتك الأخرى.','عرض الطلبات',()=>openContactCenter());
        else if(next==='closed')showContactToast('تم إغلاق طلب التعارف من الإدارة.','عرض الطلبات',()=>openContactCenter());
        if($('marriageContactCenterModal')?.classList.contains('show'))openContactCenter();
      })
      .subscribe();
    chatRequestChannel=marriageDB.channel('private-chat-requests-'+marriageUser.id)
      .on('postgres_changes',{event:'INSERT',schema:'public',table:'marriage_private_chat_requests',filter:'recipient_id=eq.'+marriageUser.id},()=>{
        refreshUnreadBadge();
        showContactToast('وصلك طلب بدء محادثة خاصة بعد قبول التعارف.','مراجعة الطلب',()=>openContactCenter());
        if($('marriageContactCenterModal')?.classList.contains('show'))openContactCenter();
      })
      .on('postgres_changes',{event:'UPDATE',schema:'public',table:'marriage_private_chat_requests',filter:'requester_id=eq.'+marriageUser.id},payload=>{
        const next=payload.new?.status;
        if(next==='accepted')showContactToast('تمت الموافقة على طلب المراسلة. المحادثة الخاصة أصبحت مفتوحة.','فتح المحادثات',()=>window.openPrivateChats?.());
        else if(next==='declined')showContactToast('تم رفض طلب المراسلة. يبقى التعارف مقبولاً دون فتح محادثة.','عرض الطلبات',()=>openContactCenter());
        if($('marriageContactCenterModal')?.classList.contains('show'))openContactCenter();
      })
      .subscribe();
  }

  async function refreshUnreadBadge(){
    if(!marriageUser||!marriageMember||marriageMember.status!=='approved')return;
    const {data,error}=await marriageDB.rpc('marriage_my_contact_unread_count');
    if(error)return;
    const menu=$('marriageAccountMenu');
    const badge=menu?.querySelector('[data-unread]');
    if(!badge)return;
    const count=Number(data||0);
    badge.textContent=count>99?'99+':String(count);
    badge.hidden=count===0;
  }

  async function openContactCenter(){
    if(!marriageUser||!marriageMember||marriageMember.status!=='approved')return;
    const modal=ensureModal('marriageContactCenterModal','طلبات التعارف','راجع الملفات التعريفية قبل قبول أي طلب. أرقام الهواتف تبقى خاصة.');
    activateAccountModal(modal);
    const box=modal.querySelector('.ac-body');box.innerHTML='<div class="ac-empty">جارٍ تحميل طلبات التعارف...</div>';
    let data=null,error=null;
    try{
      const response=await marriageDB.rpc('marriage_my_contact_requests_v3');
      data=response.data;error=response.error;
    }catch(loadError){
      error=loadError;
    }
    if(error){
      console.error('تعذر تحميل طلبات التعارف:',error);
      box.innerHTML='<div class="ac-load-error"><b>ما قدرنا نحمّل طلبات التعارف حالياً.</b><small>تأكد من اتصال الإنترنت وحاول مرة ثانية.</small><button type="button" class="ac-btn" data-retry-contacts>إعادة المحاولة</button></div>';
      box.querySelector('[data-retry-contacts]')?.addEventListener('click',()=>openContactCenter());
      return;
    }
    const rows=Array.isArray(data)?data:[];
    const chatResponse=await marriageDB.rpc('marriage_my_private_chat_requests');
    if(chatResponse.error){
      console.error('تعذر تحميل حالات طلبات المراسلة:',chatResponse.error);
      box.innerHTML='<div class="ac-load-error"><b>تعذر تحميل حالات المراسلة.</b><small>يجب تحديث قاعدة البيانات قبل استخدام النظام الجديد.</small></div>';
      return;
    }
    const chatById=Object.fromEntries((chatResponse.data||[]).map(x=>[x.contact_request_id,x]));
    rows.forEach(x=>{const chat=chatById[x.id];if(chat){x.chat_status=chat.status;x.chat_created_at=chat.created_at;x.chat_updated_at=chat.updated_at;x.chat_is_incoming=chat.is_incoming;}});
    refreshUnreadBadge();
    if(!rows.length){box.innerHTML='<div class="ac-empty">لا توجد طلبات تعارف حتى الآن.</div>';return}
    let tab='incoming';
    const render=()=>{
      const list=rows.filter(x=>tab==='incoming'?x.is_incoming:!x.is_incoming);
      box.innerHTML='<div class="ac-tabs"><button type="button" data-tab="incoming" class="'+(tab==='incoming'?'active':'')+'">الواردة ('+rows.filter(x=>x.is_incoming).length+')</button><button type="button" data-tab="sent" class="'+(tab==='sent'?'active':'')+'">المرسلة ('+rows.filter(x=>!x.is_incoming).length+')</button></div>'+
      (list.length?list.map(x=>{
        const state=statusLabel[x.status]||x.status;
        const preview=[x.other_age?('العمر '+x.other_age):'',x.other_city||'',x.other_job||''].filter(Boolean).join(' · ');
        const compatibility=compatibilityMarkup(x.compatibility_score,x.compatibility_factors);
        const profileButton=x.status==='pending'&&x.is_incoming
          ? '<div class="ac-actions"><button class="ac-btn light" data-profile="'+x.id+'">'+(x.profile_viewed_at?'تمت مراجعة الملف الأساسي':'مراجعة الملف الأساسي قبل الرد')+'</button></div>'
          : (x.status==='accepted'&&!x.profileData?'<div class="ac-actions"><button class="ac-btn light" data-extra-profile="'+x.id+'">عرض التفاصيل الإضافية</button></div>':'');
        const responseActions=x.status==='pending'&&x.is_incoming
          ? (x.profile_viewed_at
            ? '<div class="ac-actions"><button class="ac-btn good" data-answer="accepted" data-id="'+x.id+'">قبول التعارف</button><button class="ac-btn bad" data-answer="declined" data-id="'+x.id+'">رفض التعارف</button></div>'
            : '<p class="ac-notice">راجع المعلومات الأساسية أولاً، وبعدها قرر قبول التعارف أو رفضه.</p>')
          : '';
        let chatActions='';
        if(x.status==='accepted'){
          if(x.chat_status==='accepted') chatActions='<div class="ac-actions"><button class="ac-btn good" data-chat="'+x.id+'" data-title="'+esc(x.other_label||'محادثة خاصة')+'">فتح المحادثة الخاصة</button></div>';
          else if(x.chat_status==='pending'&&x.chat_is_incoming) chatActions='<p class="ac-notice">هذا العضو يطلب بدء محادثة خاصة معك. وافق أو ارفض؛ لن تُفتح المحادثة قبل موافقتك.</p><div class="ac-actions"><button class="ac-btn good" data-chat-answer="accepted" data-id="'+x.id+'">قبول المراسلة وفتح المحادثة</button><button class="ac-btn bad" data-chat-answer="declined" data-id="'+x.id+'">رفض المراسلة</button></div>';
          else if(x.chat_status==='pending') chatActions='<p class="ac-notice">طلب المراسلة مرسل، بانتظار موافقة الطرف الآخر.</p>';
          else if(x.chat_status==='declined') chatActions='<p class="ac-notice">تم رفض طلب المراسلة. يبقى طلب التعارف مقبولاً، لكن المحادثة غير مفتوحة.</p>';
          else if(!x.is_incoming) chatActions='<div class="ac-actions"><button class="ac-btn" data-chat-request="'+x.id+'">طلب بدء مراسلة خاصة</button></div>';
          else chatActions='<p class="ac-notice">التعارف مقبول. ستظهر هنا إمكانية المراسلة عندما يرسل الطرف الآخر طلباً.</p>';
        }
        return '<article class="ac-request"><div class="ac-request-head"><div style="display:flex;align-items:center;gap:9px"><span style="font-size:23px">'+esc(x.other_avatar||'👤')+'</span><div><h3>'+esc(x.other_label||'عضو مسجل')+'</h3><p>'+esc(preview||'ملف تعريفي')+'</p></div></div><span class="ac-pill '+(x.status==='pending'?'pending':'published')+'">'+esc(state)+'</span></div>'+
          '<div class="ac-contact-msg">'+esc(x.message)+'</div>'+compatibility+'<p>'+new Date(x.created_at).toLocaleString('ar')+'</p>'+
          profileButton+(x.profileData?profileDetailsHtml(x.profileData):'')+responseActions+chatActions+
          '</article>';
      }).join(''):'<div class="ac-empty">لا توجد طلبات في هذا القسم.</div>');
      box.querySelectorAll('[data-tab]').forEach(b=>b.onclick=()=>{tab=b.dataset.tab;render()});
      box.querySelectorAll('[data-profile]').forEach(b=>b.onclick=async()=>{
        const row=rows.find(x=>x.id===b.dataset.profile);if(!row)return;
        b.disabled=true;b.textContent='جارٍ تحميل الملف...';
        const {data:ok,error:profileError}=await marriageDB.rpc('marriage_mark_contact_profile_reviewed',{p_contact_request_id:row.id});
        if(profileError||!ok){alert('تعذرت مراجعة الملف الأساسي: '+(profileError?.message||'الطلب لم يعد متاحاً'));b.disabled=false;b.textContent='إعادة المحاولة';return}
        row.profile_viewed_at=row.profile_viewed_at||new Date().toISOString();render();
      });
      box.querySelectorAll('[data-answer]').forEach(b=>b.onclick=async()=>{
        b.disabled=true;
        const {data:ok,error:answerError}=await marriageDB.rpc('marriage_respond_contact_request',{p_contact_request_id:b.dataset.id,p_status:b.dataset.answer});
        if(answerError||!ok){alert('تعذر تحديث طلب التعارف: '+(answerError?.message||'لم يعد الطلب بانتظار الرد'));b.disabled=false;return}
        const row=rows.find(x=>x.id===b.dataset.id);if(row)row.status=b.dataset.answer;
        render();refreshUnreadBadge();
        if(b.dataset.answer==='accepted'&&row){
          showContactToast('تم قبول التعارف. أصبحت التفاصيل الإضافية متاحة، ويمكن الآن طلب المراسلة.','عرض التفاصيل',()=>openContactCenter());
        }
      });
      box.querySelectorAll('[data-extra-profile]').forEach(b=>b.onclick=async()=>{
        const row=rows.find(x=>x.id===b.dataset.extraProfile);if(!row)return;
        b.disabled=true;b.textContent='جارٍ تحميل التفاصيل...';
        const {data:profile,error:profileError}=await marriageDB.rpc('marriage_get_contact_other_profile',{p_contact_request_id:row.id});
        if(profileError){alert('تعذر تحميل التفاصيل الإضافية: '+profileError.message);b.disabled=false;b.textContent='إعادة المحاولة';return}
        row.profileData={...(profile||{}),compatibility_score:row.compatibility_score,compatibility_factors:row.compatibility_factors};render();
      });
      box.querySelectorAll('[data-chat-request]').forEach(b=>b.onclick=async()=>{
        b.disabled=true;b.textContent='جارٍ إرسال الطلب...';
        const {data:ok,error:requestError}=await marriageDB.rpc('marriage_request_private_chat',{p_contact_request_id:b.dataset.chatRequest});
        if(requestError||!ok){alert('تعذر إرسال طلب المراسلة: '+(requestError?.message||'يوجد طلب مراسلة سابق أو أن التعارف غير مقبول'));b.disabled=false;b.textContent='طلب بدء مراسلة خاصة';return}
        const row=rows.find(x=>x.id===b.dataset.chatRequest);if(row){row.chat_status='pending';row.chat_is_incoming=false;}render();
      });
      box.querySelectorAll('[data-chat-answer]').forEach(b=>b.onclick=async()=>{
        b.disabled=true;
        const {data:ok,error:answerError}=await marriageDB.rpc('marriage_respond_private_chat_request',{p_contact_request_id:b.dataset.id,p_status:b.dataset.chatAnswer});
        if(answerError||!ok){alert('تعذر تحديث طلب المراسلة: '+(answerError?.message||'لم يعد الطلب بانتظار الرد'));b.disabled=false;return}
        const row=rows.find(x=>x.id===b.dataset.id);if(row)row.chat_status=b.dataset.chatAnswer;render();refreshUnreadBadge();
        if(b.dataset.chatAnswer==='accepted')showContactToast('وافقت على طلب المراسلة. أصبحت المحادثة الخاصة متاحة للطرفين.','فتح المحادثة',()=>window.dispatchEvent(new CustomEvent('marriage:open-chat',{detail:{id:b.dataset.id,title:row?.other_label||'محادثة خاصة'}})));
      });
      box.querySelectorAll('[data-chat]').forEach(b=>b.onclick=()=>window.dispatchEvent(new CustomEvent('marriage:open-chat',{detail:{id:b.dataset.chat,title:b.dataset.title}})));
    };
    render();
  }

  function ensureSendModal(){
    const modal=ensureModal('marriageSendContactModal','طلب التعارف','أرسل رسالة تعريف قصيرة. قبول التعارف يتيح الاطلاع على التفاصيل الإضافية، أما المحادثة فتحتاج موافقة مستقلة.');
    const box=modal.querySelector('.ac-body');
    if(!box.dataset.ready){
      box.dataset.ready='1';
      box.innerHTML='<form id="marriageSendContactForm"><label class="ac-field">رسالتك<textarea name="message" minlength="5" maxlength="600" rows="4" required placeholder="مرحباً، أرغب بالتعرف عليك إذا كان لديك قبول مبدئي..."></textarea></label><p class="ac-notice">يرى الطرف الآخر رسالتك وملفك الأساسي. لا يظهر رقم هاتفك.</p><p class="ac-notice" id="marriageSendContactStatus">بعد قبول التعارف، يمكنك طلب بدء محادثة خاصة. لا تفتح المحادثة إلا بعد موافقة الطرف الآخر.</p><button class="ac-btn" type="submit">إرسال طلب التعارف</button></form>';
      box.querySelector('form').onsubmit=async e=>{
        e.preventDefault();const form=e.currentTarget;const btn=form.querySelector('button');const message=form.elements.message.value.trim();
        if(!window._marriageContactTarget||!message)return;
        btn.disabled=true;btn.textContent='جارٍ الإرسال...';
        const {error}=await marriageDB.from('marriage_contact_requests').insert({
          request_id:window._marriageContactTarget.id,
          sender_id:marriageUser.id,
          recipient_id:window._marriageContactTarget.member_id,
          message,
          identity_revealed:false
        });
        if(error){
          showMessage($('marriageSendContactStatus'),error.code==='23505'?'سبق وأرسلت طلب تعارف لهذا الإعلان.':'تعذر إرسال الطلب: '+error.message,true);
          btn.disabled=false;btn.textContent='إرسال طلب التعارف';return;
        }
        showMessage($('marriageSendContactStatus'),'تم إرسال طلب التعارف بنجاح. سيظهر لصاحب الإعلان في حسابه.');
        form.reset();btn.textContent='تم الإرسال';
        setTimeout(()=>{modal.classList.remove('show');btn.disabled=false;btn.textContent='إرسال طلب التعارف'},900);
      };
    }
    return modal;
  }

  const originalOpenDetails=window.openRequestDetails;
  if(typeof originalOpenDetails==='function'){
    window.openRequestDetails=function(id){
      originalOpenDetails(id);
      const request=(currentRequests||[]).find(x=>String(x.id)===String(id));
      const modal=$('requestDetailsModal');
      const card=modal?.querySelector('.request-details-modal');
      if(!card)return;
      card.querySelector('[data-contact-owner]')?.remove();
      if(!request||!marriageUser||!marriageMember||
         marriageMember.status!=='approved'||request.member_id===marriageUser.id)return;

      const close=card.querySelector('.primary-btn');
      const btn=document.createElement('button');
      btn.type='button';
      btn.className='primary-btn full';
      btn.dataset.contactOwner='1';
      btn.style.marginBottom='9px';
      btn.disabled=true;
      btn.textContent='جارٍ التحقق من صلاحية التواصل...';
      close?.before(btn);

      marriageDB.rpc('marriage_can_contact_request',{
        p_request_id:request.id,
        p_recipient_id:request.member_id
      }).then(({data:allowed,error})=>{
        if(!btn.isConnected)return;
        if(error){
          btn.textContent='تعذر التحقق من صلاحية التواصل';
          btn.disabled=true;
          return;
        }
        if(allowed===true){
          btn.disabled=false;
          btn.textContent='✉ طلب التواصل مع صاحب الطلب';
          btn.onclick=()=>{
            window._marriageContactTarget=request;
            const send=ensureSendModal();
            send.querySelector('textarea').value='';
            send.querySelector('textarea').value='';
            activateAccountModal(send);
          };
          return;
        }
        if(marriageMember.gender==='male'&&request.gender==='female'){
          btn.disabled=false;
          btn.textContent='⭐ فعّل VIP للتواصل مع صاحبات الطلبات';
          btn.onclick=()=>window.openModal?.('vipModal');
        }else{
          btn.textContent='التواصل غير متاح لهذا الطلب';
          btn.disabled=true;
        }
      }).catch(()=>{
        if(btn.isConnected){
          btn.textContent='تعذر التحقق من صلاحية التواصل';
          btn.disabled=true;
        }
      });
    };
  }

  const originalMyRequests=window.openMyRequests;
  window.openMyRequests=openAccountCenter;
  const originalUpdate=window.updateLoginButton;
  if(typeof originalUpdate==='function'){
    window.updateLoginButton=function(){
      originalUpdate();
      const menu=$('marriageAccountMenu');if(!menu)return;
      let item=menu.querySelector('[data-action="contacts"]');
      if(!item){
        item=document.createElement('button');item.type='button';item.className='member-menu-item';item.dataset.action='contacts';
        item.innerHTML='<span>✉</span><b>طلبات التعارف</b><i>›</i><span class="ac-menu-badge" data-unread hidden></span>';
        const logout=menu.querySelector('[data-action="logout"]');menu.insertBefore(item,logout?.previousElementSibling||null);
        item.addEventListener('click',e=>{e.preventDefault();e.stopPropagation();window.__marriageBackToMenuPending=true;closeMarriageAccountMenu();openContactCenter()});
      }
      refreshUnreadBadge();
      subscribeUnreadUpdates();
    };
  }
  document.addEventListener('DOMContentLoaded',()=>{
    if(typeof window.updateLoginButton==='function')window.updateLoginButton();
    const modal=$('marriageAccountCenterModal');if(modal)modal.querySelector('.ac-shell')?.classList.toggle('gender-female',marriageMember?.gender==='female');
  });
})();