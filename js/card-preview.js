(() => {
  const params=new URLSearchParams(location.search);
  if(params.get('preview')!=='cards')return;
  const portraits=[
    'https://randomuser.me/api/portraits/men/32.jpg','https://randomuser.me/api/portraits/women/44.jpg',
    'https://randomuser.me/api/portraits/men/46.jpg','https://randomuser.me/api/portraits/women/68.jpg',
    'https://randomuser.me/api/portraits/men/75.jpg','https://randomuser.me/api/portraits/women/21.jpg',
    'https://randomuser.me/api/portraits/men/12.jpg','https://randomuser.me/api/portraits/women/12.jpg',
    'https://randomuser.me/api/portraits/men/51.jpg','https://randomuser.me/api/portraits/women/53.jpg'
  ];
  const vip=[
    {id:1,name:'ليان',gender:'امرأة',age:27,city:'دمشق',job:'صيدلانية',photo:1,hobbies:['القراءة','السفر'],about:'أحب القراءة والعمل التطوعي وأسعى لتكوين أسرة يسودها الود والاحترام.'},
    {id:2,name:'يزن',gender:'رجل',age:31,city:'اللاذقية',job:'مهندس مدني',photo:1,hobbies:['كرة القدم','السباحة'],about:'شخص عملي وهادئ وأقدّر الاستقرار الأسري والحوار الهادئ.'},
    {id:3,name:'نور',gender:'امرأة',age:25,city:'طرطوس',job:'معلمة',photo:0,hobbies:['الرسم','الطبخ'],about:'أحب البساطة والوضوح وأؤمن أن التفاهم أساس نجاح الزواج.'},
    {id:4,name:'كريم',gender:'رجل',age:34,city:'حمص',job:'طبيب أسنان',photo:1,hobbies:['التنس','القراءة'],about:'أبحث عن شريكة ناضجة وصريحة وتحب بناء حياة مستقرة.'},
    {id:5,name:'سارة',gender:'امرأة',age:29,city:'حلب',job:'مصممة جرافيك',photo:1,hobbies:['التصوير','السفر'],about:'أهتم بالفن وتطوير الذات وأقدّر الاحترام المتبادل.'},
    {id:6,name:'آدم',gender:'رجل',age:28,city:'دمشق',job:'محاسب',photo:0,hobbies:['المشي','مشاهدة الأفلام'],about:'أبحث عن زواج جاد قائم على الثقة والتفاهم.'},
    {id:7,name:'جنى',gender:'امرأة',age:26,city:'حماة',job:'مهندسة معلوماتية',photo:1,hobbies:['السباحة','الموسيقى'],about:'أحب التعلم والهدوء والأنشطة الثقافية.'},
    {id:8,name:'عمر',gender:'رجل',age:36,city:'اللاذقية',job:'صاحب مشروع',photo:0,hobbies:['الرحلات','الطبخ'],about:'أقدّر العائلة والالتزام وأبحث عن شريكة تشاركني المستقبل.'},
    {id:9,name:'ميرا',gender:'امرأة',age:30,city:'حمص',job:'طبيبة مخبر',photo:1,hobbies:['القراءة','التطوع'],about:'أؤمن بالشراكة والاحترام وأحب العمل الإنساني.'},
    {id:10,name:'سامر',gender:'رجل',age:32,city:'طرطوس',job:'مدرس لغة إنكليزية',photo:0,hobbies:['كرة السلة','السفر'],about:'شخص اجتماعي وهادئ وأبحث عن الاستقرار.'}
  ];
  const regular=[
    {id:11,name:'رامي',gender:'رجل',age:29,city:'اللاذقية',job:'فني كهرباء',photo:1,hobbies:['المشي','كرة القدم'],about:'أبحث عن زواج جاد مبني على الاحترام والتفاهم.'},
    {id:12,name:'باسل',gender:'رجل',age:33,city:'دمشق',job:'موظف إداري',photo:0,hobbies:['القراءة','السفر'],about:'أقدّر الصراحة والهدوء وأحب الحياة الأسرية.'},
    {id:13,name:'مازن',gender:'رجل',age:27,city:'حمص',job:'ممرض',photo:1,hobbies:['السباحة','الطبخ'],about:'أحب مساعدة الآخرين وأبحث عن شريكة متفهمة.'},
    {id:14,name:'نديم',gender:'رجل',age:35,city:'طرطوس',job:'محاسب',photo:0,hobbies:['التصوير','الرحلات'],about:'أحب الطبيعة والسفر وأقدّر الحوار.'},
    {id:15,name:'فراس',gender:'رجل',age:30,city:'حلب',job:'مهندس زراعي',photo:1,hobbies:['التنس','الموسيقى'],about:'شخص جاد وأبحث عن الاستقرار وتكوين أسرة.'},
    {id:16,name:'هادي',gender:'رجل',age:28,city:'حماة',job:'مدرس',photo:0,hobbies:['القراءة','المشي'],about:'أؤمن أن الاحترام والتفاهم أساس العلاقة.'},
    {id:17,name:'جود',gender:'رجل',age:32,city:'دمشق',job:'مصمم داخلي',photo:1,hobbies:['الرسم','السفر'],about:'أحب الفن والأنشطة الهادئة والحياة العائلية.'},
    {id:18,name:'زياد',gender:'رجل',age:37,city:'اللاذقية',job:'صاحب محل',photo:0,hobbies:['الطبخ','كرة القدم'],about:'أبحث عن شريكة صادقة وتحب الاستقرار.'},
    {id:19,name:'إياد',gender:'رجل',age:26,city:'حمص',job:'مطور برمجيات',photo:1,hobbies:['الألعاب الإلكترونية','القراءة'],about:'أحب التعلم والتكنولوجيا وأقدّر البساطة.'},
    {id:20,name:'مروان',gender:'رجل',age:34,city:'طرطوس',job:'موظف قطاع خاص',photo:0,hobbies:['السباحة','الرحلات'],about:'شخص هادئ وجاد ويبحث عن زواج مستقر.'}
  ];
  [...vip,...regular].forEach(x=>{const n=x.id;const female=x.gender==='امرأة';x.weight=female?52+(n*3)%17:68+(n*5)%22;x.height=female?155+(n*3)%18:168+(n*4)%19;x.weightAccuracy=n%3===0?'approximate':'exact';x.heightAccuracy=n%2===0?'approximate':'exact';});
  const measure=(value,accuracy,unit)=>(accuracy==='approximate'?'حوالي ':'')+value+' '+unit+(accuracy==='exact'?' · دقيق':'');
  const esc=v=>String(v??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
  const makeCard=(x,i,isVip)=>{
    const theme=isVip?(x.gender==='امرأة'?'women-vip':'men-vip'):'free-offer';
    const avatar=x.photo?'<img class="offer-photo" src="'+portraits[i%portraits.length]+'" alt="صورة تجريبية" loading="lazy">':'<div class="avatar">'+(x.gender==='امرأة'?'♀':'♂')+'</div>';
    return '<article class="offer-card real-offer '+theme+' demo-showcase-card"><div class="offer-top">'+avatar+'<div class="offer-info"><span class="offer-kind">'+(isVip?'✦ عرض VIP تجريبي':'طلب عادي تجريبي')+'</span><h3>'+esc(x.name)+' · '+x.age+' سنة</h3><p>'+esc(x.city)+' · '+esc(x.job)+'</p></div></div><div class="offer-details offer-preview"><div class="demo-tags"><span>الوزن: '+esc(measure(x.weight,x.weightAccuracy,'كغ'))+'</span><span>الطول: '+esc(measure(x.height,x.heightAccuracy,'سم'))+'</span>'+x.hobbies.map(v=>'<span>#'+esc(v)+'</span>').join('')+'</div><p>'+esc(x.about)+'</p></div><div class="offer-footer"><button class="details-button" type="button" data-demo="'+x.id+'">عرض التفاصيل كاملة ←</button><span class="private-hint">'+(x.photo?'صورة شخصية':'بدون صورة')+'</span></div></article>';
  };
  const section=document.createElement('section');section.className='section card-preview-section';section.id='cardPreviewSection';
  section.innerHTML='<div class="demo-preview-banner"><b>معاينة فخمة — 20 بطاقة وهمية</b><span>هذه بيانات تجريبية فقط. 10 بطاقات VIP و10 بطاقات عادية، مع نماذج بصور شخصية وأخرى بدون صور. لا تمثل أعضاء حقيقيين.</span></div><div class="section-heading"><div><span class="eyebrow purple">وضع المعاينة</span><h2>بطاقات VIP — 10 نماذج</h2></div><span class="count">10 نماذج</span></div><div class="cards demo-preview-grid">'+vip.map((x,i)=>makeCard(x,i,true)).join('')+'</div><div class="section-heading demo-standard-heading"><div><span class="eyebrow">وضع المعاينة</span><h2>البطاقات العادية — 10 نماذج</h2></div><span class="count">10 نماذج</span></div><div class="cards demo-preview-grid">'+regular.map((x,i)=>makeCard(x,i,false)).join('')+'</div>';
  const owner=document.querySelector('.owner-contact-panel');(owner?.parentNode||document.querySelector('main')||document.body).insertBefore(section,owner||null);
  section.querySelectorAll('[data-demo]').forEach(button=>button.addEventListener('click',()=>openDemoProfile(Number(button.dataset.demo))));
  window.openDemoProfile=function(id){
    const x=vip.concat(regular).find(item=>item.id===id);if(!x)return;
    window.__demoPreviewScroll=window.scrollY;let modal=document.getElementById('requestDetailsModal');if(modal)modal.remove();
    modal=document.createElement('div');modal.id='requestDetailsModal';modal.className='modal-backdrop show';
    const row=(label,value)=>'<div class="detail-row"><b>'+esc(label)+'</b><span>'+esc(value)+'</span></div>';
    const photo=x.photo?'<img class="details-request-photo" src="'+portraits[(x.id-1)%portraits.length]+'" alt="صورة تجريبية">':'';
    modal.innerHTML='<article class="modal request-details-modal"><div class="details-sticky-head"><button type="button" class="details-back-button marriage-universal-back" onclick="closeDemoProfile()">‹ رجوع إلى البطاقات</button><span>تفاصيل البطاقة التجريبية</span></div><button type="button" class="close" onclick="closeDemoProfile()">×</button><div class="demo-details-note">نموذج توضيحي وهمي — لا يمثل شخصاً حقيقياً.</div>'+photo+'<div class="modal-symbol">'+(x.gender==='امرأة'?'♀':'♂')+'</div><span class="details-type">'+(vip.some(item=>item.id===id)?'عرض VIP تجريبي':'طلب عادي تجريبي')+'</span><h2>طلب زواج جاد</h2><div class="details-group"><h3>معلومات صاحب الطلب</h3>'+row('الاسم المستعار',x.name)+row('الجنس',x.gender)+row('العمر',x.age+' سنة')+row('المدينة',x.city)+row('المهنة',x.job)+row('الوزن',measure(x.weight,x.weightAccuracy,'كغ'))+row('الطول',measure(x.height,x.heightAccuracy,'سم'))+row('الهوايات',x.hobbies.join('، '))+'</div><div class="details-paragraph"><b>نبذة عن صاحب الطلب</b><p>'+esc(x.about)+'</p></div><div class="details-privacy">🔒 بيانات وصور وهمية للمعاينة فقط.</div><div class="details-bottom-back"><button type="button" onclick="closeDemoProfile()">رجوع إلى البطاقات</button></div></article>';
    document.body.appendChild(modal);document.body.style.overflow='hidden';
  };
  window.closeDemoProfile=function(){const modal=document.getElementById('requestDetailsModal');if(modal)modal.remove();document.body.style.overflow='';setTimeout(()=>window.scrollTo({top:window.__demoPreviewScroll||0,behavior:'auto'}),20)};
  setTimeout(()=>window.scrollTo({top:section.offsetTop-12,behavior:'smooth'}),150);
})();