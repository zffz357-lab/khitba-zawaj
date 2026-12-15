(() => {
  const params=new URLSearchParams(location.search);
  if(params.get('preview')!=='cards')return;
  const esc=v=>String(v??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
  const photoUrls=[
    'https://images.unsplash.com/photo-1500648767791-00dcc994a43e?w=480&h=600&fit=crop',
    'https://images.unsplash.com/photo-1534528741775-53994a69daeb?w=480&h=600&fit=crop',
    'https://images.unsplash.com/photo-1506794778202-cad84cf45f1d?w=480&h=600&fit=crop',
    'https://images.unsplash.com/photo-1531123897727-8f129e1688ce?w=480&h=600&fit=crop',
    'https://images.unsplash.com/photo-1508214751196-bcfd4ca60f91?w=480&h=600&fit=crop',
    'https://images.unsplash.com/photo-1507003211169-0a1dd7228f2d?w=480&h=600&fit=crop',
    'https://images.unsplash.com/photo-1524504388940-b1c1722653e1?w=480&h=600&fit=crop',
    'https://images.unsplash.com/photo-1506794778202-cad84cf45f1d?w=480&h=600&fit=crop',
    'https://images.unsplash.com/photo-1544005313-94ddf0286df2?w=480&h=600&fit=crop',
    'https://images.unsplash.com/photo-1500648767791-00dcc994a43e?w=480&h=600&fit=crop'
  ];
  const people=[
    ['سامي','رجل',29,'اللاذقية','مهندس مدني','VIP',true,'كرة القدم، السفر','جامعي'],
    ['ليان','امرأة',26,'دمشق','معلمة','VIP',true,'قراءة الروايات، المشي','جامعي'],
    ['عمر','رجل',34,'طرطوس','طبيب','VIP',false,'السباحة، التصوير','جامعي'],
    ['نور','امرأة',28,'حلب','صيدلانية','VIP',true,'الطبخ، القراءة','جامعي'],
    ['يزن','رجل',31,'حمص','صاحب عمل','VIP',false,'السفر، كرة السلة','ثانوي'],
    ['مريم','امرأة',24,'حماة','محاسبة','VIP',true,'الرسم، التطوع','جامعي'],
    ['كريم','رجل',37,'دمشق','مدير مشاريع','VIP',true,'الشطرنج، المشي','جامعي'],
    ['رنا','امرأة',30,'اللاذقية','مصممة','VIP',false,'الفن، الأفلام','جامعي'],
    ['مازن','رجل',27,'إدلب','مدرس','VIP',true,'القراءة، الرياضة','جامعي'],
    ['جود','امرأة',32,'بانياس','مهندسة','VIP',false,'السباحة، الرحلات','جامعي'],
    ['آدم','رجل',30,'جبلة','محاسب','عادي',true,'كرة القدم، الألعاب','جامعي'],
    ['سارة','رجل',33,'دمشق','فني كهرباء','عادي',false,'المشي، الطبخ','ثانوي'],
    ['ليث','رجل',28,'طرطوس','ممرض','عادي',true,'التنس، السباحة','جامعي'],
    ['هبة','رجل',25,'حمص','موظف','عادي',false,'القراءة، التصوير','جامعي'],
    ['فراس','رجل',35,'حلب','تاجر','عادي',true,'السفر، كرة السلة','ثانوي'],
    ['دانا','رجل',26,'حماة','مصمم','عادي',false,'الرسم، الأفلام','جامعي'],
    ['طارق','رجل',32,'اللاذقية','مدرس','عادي',true,'الركض، القراءة','جامعي'],
    ['رؤى','رجل',29,'بانياس','ممرضة','عادي',false,'الطبخ، المشي','جامعي'],
    ['باسل','رجل',36,'إدلب','مهندس','عادي',true,'السباحة، السفر','جامعي'],
    ['لمى','رجل',27,'جبلة','مصممة','عادي',false,'الموسيقى، القراءة','ثانوي']
  ];
  const rows=people.map((p,i)=>({id:i+1,name:p[0],gender:p[1],age:p[2],city:p[3],job:p[4],type:p[5],photo:p[6]?photoUrls[i%photoUrls.length]:'',hobbies:p[7],education:p[8],about:'شخص جاد ومتوازن، أقدّر الاحترام والصراحة والتفاهم، وأبحث عن بداية مستقرة تقوم على المودة والوضوح.',partner:'أبحث عن شريك متفهم وصريح، يقدّر الحياة الأسرية ويؤمن بالحوار والاحترام المتبادل.'}));
  const makeCard=x=>{
    const vip=x.type==='VIP',female=x.gender==='امرأة';
    const cls=vip?(female?'women-vip':'men-vip'):'free-offer';
    const photo=x.photo?'<img class="demo-card-photo" src="'+esc(x.photo)+'" alt="صورة تجريبية افتراضية">':'<span class="demo-card-symbol">'+(female?'♀':'♂')+'</span>';
    return '<article class="offer-card real-offer demo-lux-card '+cls+'">'+
      '<div class="demo-card-ribbon">'+(vip?'✦ VIP EXCLUSIVE':'✧ STANDARD')+'</div>'+
      '<div class="offer-top"><div class="avatar demo-card-avatar">'+photo+'</div><div class="offer-info"><span class="offer-kind">'+(vip?'✦ بطاقة VIP مميزة':'بطاقة عادية')+'</span><h3>'+esc(x.name)+' · '+x.age+' سنة</h3><p>'+esc(x.city)+' · '+esc(x.job)+'</p></div></div>'+
      '<div class="demo-card-tags"><span>'+esc(x.education)+'</span><span>خصوصية واحترام</span></div>'+
      '<div class="offer-details offer-preview"><p>'+esc(x.about.slice(0,118))+'…</p><div class="request-hobby-tags">'+x.hobbies.split('، ').map(v=>'<span class="request-hobby-tag">#'+esc(v)+'</span>').join('')+'</div></div>'+
      '<div class="offer-footer"><button class="details-button" type="button" data-demo="'+x.id+'">عرض التفاصيل كاملة ←</button><span class="private-hint">بيانات وهمية</span></div></article>';
  };
  const vip=rows.filter(x=>x.type==='VIP'),normal=rows.filter(x=>x.type==='عادي');
  const section=document.createElement('section');section.className='section card-preview-section';section.id='cardPreviewSection';
  section.innerHTML='<div class="demo-preview-banner"><b>معاينة فخامة البطاقات</b><span>20 بطاقة وهمية للعرض فقط — 10 VIP و10 عادية. الصور توضيحية وليست لأعضاء حقيقيين، ولا توجد وسائل تواصل مفعّلة.</span></div>'+
    '<div class="demo-preview-group vip-demo-group"><div class="section-heading"><div><span class="eyebrow purple">PREMIUM COLLECTION</span><h2>بطاقات VIP المميزة</h2></div><span class="count">10 بطاقات</span></div><div class="cards demo-preview-grid">'+vip.map(makeCard).join('')+'</div></div>'+
    '<div class="demo-preview-group regular-demo-group"><div class="section-heading"><div><span class="eyebrow purple">CLASSIC COLLECTION</span><h2>بطاقات النشر العادي</h2></div><span class="count">10 بطاقات</span></div><div class="cards demo-preview-grid">'+normal.map(makeCard).join('')+'</div></div>';
  const owner=document.querySelector('.owner-contact-panel');(owner?.parentNode||document.querySelector('main')).insertBefore(section,owner||null);
  section.querySelectorAll('[data-demo]').forEach(b=>b.addEventListener('click',()=>openDemoProfile(Number(b.dataset.demo))));
  window.openDemoProfile=function(id){
    const x=rows.find(v=>v.id===id);if(!x)return;
    window.__demoPreviewScroll=window.scrollY;
    let modal=document.getElementById('requestDetailsModal');if(modal)modal.remove();
    modal=document.createElement('div');modal.id='requestDetailsModal';modal.className='modal-backdrop show';
    const row=(label,value)=>'<div class="detail-row"><b>'+esc(label)+'</b><span>'+esc(value)+'</span></div>';
    modal.innerHTML='<article class="modal request-details-modal"><div class="details-sticky-head"><button type="button" class="details-back-button marriage-universal-back" onclick="closeDemoProfile()">‹ رجوع إلى البطاقات</button><span>تفاصيل البطاقة التجريبية</span></div><button type="button" class="close" onclick="closeDemoProfile()">×</button><div class="demo-details-note">نموذج توضيحي وهمي — لا يمثل شخصاً حقيقياً ولا يمكن التواصل معه.</div><div class="details-profile-head"><div class="details-avatar">'+(x.photo?'<img class="details-photo" src="'+esc(x.photo)+'" alt="صورة توضيحية">':(x.gender==='امرأة'?'♀':'♂'))+'</div><div><strong>'+esc(x.name)+' · '+x.age+' سنة</strong><small>'+esc(x.city)+' · '+esc(x.job)+'</small></div></div><div class="details-group"><h3>معلومات صاحب الطلب</h3>'+row('الجنس',x.gender)+row('العمر',x.age+' سنة')+row('المدينة',x.city)+row('المهنة',x.job)+row('الشهادة',x.education)+row('الهوايات',x.hobbies)+'</div><div class="details-group"><h3>مواصفات الشريك المطلوب</h3>'+row('الهدف','زواج جاد قائم على التفاهم')+'<div class="details-paragraph"><b>نبذة عن صاحب الطلب</b><p>'+esc(x.about)+'</p></div><div class="details-paragraph"><b>مواصفات الشريك المطلوب</b><p>'+esc(x.partner)+'</p></div></div><div class="details-privacy">🔒 هذه معاينة فقط. الصور والأسماء والبيانات افتراضية، ولا تمثل أشخاصاً حقيقيين.</div><div class="details-bottom-back"><button type="button" onclick="closeDemoProfile()">رجوع إلى البطاقات</button></div></article>';
    document.body.appendChild(modal);document.body.style.overflow='hidden';
  };
  window.closeDemoProfile=function(){const m=document.getElementById('requestDetailsModal');if(m)m.remove();document.body.style.overflow='';setTimeout(()=>window.scrollTo({top:window.__demoPreviewScroll||0,behavior:'auto'}),20)};
  setTimeout(()=>window.scrollTo({top:section.offsetTop-12,behavior:'smooth'}),120);
})();