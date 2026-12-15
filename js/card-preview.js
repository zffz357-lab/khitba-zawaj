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
    {id:1,name:'ليان',gender:'امرأة',age:27,city:'دمشق',job:'صيدلانية',photo:1,about:'أحب القراءة والعمل التطوعي وأسعى لتكوين أسرة يسودها الود والاحترام.'},
    {id:2,name:'يزن',gender:'رجل',age:31,city:'اللاذقية',job:'مهندس مدني',photo:1,about:'شخص عملي وهادئ وأقدّر الاستقرار الأسري والحوار الهادئ.'},
    {id:3,name:'نور',gender:'امرأة',age:25,city:'طرطوس',job:'معلمة',photo:0,about:'أحب البساطة والوضوح وأؤمن أن التفاهم أساس نجاح الزواج.'},
    {id:4,name:'كريم',gender:'رجل',age:34,city:'حمص',job:'طبيب أسنان',photo:1,about:'أبحث عن شريكة ناضجة وصريحة وتحب بناء حياة مستقرة.'},
    {id:5,name:'سارة',gender:'امرأة',age:29,city:'حلب',job:'مصممة جرافيك',photo:1,about:'أهتم بالفن وتطوير الذات وأقدّر الاحترام المتبادل.'},
    {id:6,name:'آدم',gender:'رجل',age:28,city:'دمشق',job:'محاسب',photo:0,about:'أبحث عن زواج جاد قائم على الثقة والتفاهم.'},
    {id:7,name:'جنى',gender:'امرأة',age:26,city:'حماة',job:'مهندسة معلوماتية',photo:1,about:'أحب التعلم والهدوء والأنشطة الثقافية.'},
    {id:8,name:'عمر',gender:'رجل',age:36,city:'اللاذقية',job:'صاحب مشروع',photo:0,about:'أقدّر العائلة والالتزام وأبحث عن شريكة تشاركني المستقبل.'},
    {id:9,name:'ميرا',gender:'امرأة',age:30,city:'حمص',job:'طبيبة مخبر',photo:1,about:'أؤمن بالشراكة والاحترام وأحب العمل الإنساني.'},
    {id:10,name:'سامر',gender:'رجل',age:32,city:'طرطوس',job:'مدرس لغة إنكليزية',photo:0,about:'شخص اجتماعي وهادئ وأبحث عن الاستقرار.'}
  ];
  const regular=[
    {id:11,name:'رامي',gender:'رجل',age:29,city:'اللاذقية',job:'فني كهرباء',photo:1,about:'أبحث عن زواج جاد مبني على الاحترام والتفاهم.'},
    {id:12,name:'باسل',gender:'رجل',age:33,city:'دمشق',job:'موظف إداري',photo:0,about:'أقدّر الصراحة والهدوء وأحب الحياة الأسرية.'},
    {id:13,name:'مازن',gender:'رجل',age:27,city:'حمص',job:'ممرض',photo:1,about:'أحب مساعدة الآخرين وأبحث عن شريكة متفهمة.'},
    {id:14,name:'نديم',gender:'رجل',age:35,city:'طرطوس',job:'محاسب',photo:0,about:'أحب الطبيعة والسفر وأقدّر الحوار.'},
    {id:15,name:'فراس',gender:'رجل',age:30,city:'حلب',job:'مهندس زراعي',photo:1,about:'شخص جاد وأبحث عن الاستقرار وتكوين أسرة.'},
    {id:16,name:'هادي',gender:'رجل',age:28,city:'حماة',job:'مدرس',photo:0,about:'أؤمن أن الاحترام والتفاهم أساس العلاقة.'},
    {id:17,name:'جود',gender:'رجل',age:32,city:'دمشق',job:'مصمم داخلي',photo:1,about:'أحب الفن والأنشطة الهادئة والحياة العائلية.'},
    {id:18,name:'زياد',gender:'رجل',age:37,city:'اللاذقية',job:'صاحب محل',photo:0,about:'أبحث عن شريكة صادقة وتحب الاستقرار.'},
    {id:19,name:'إياد',gender:'رجل',age:26,city:'حمص',job:'مطور برمجيات',photo:1,about:'أحب التعلم والتكنولوجيا وأقدّر البساطة.'},
    {id:20,name:'مروان',gender:'رجل',age:34,city:'طرطوس',job:'موظف قطاع خاص',photo:0,about:'شخص هادئ وجاد ويبحث عن زواج مستقر.'}
  ];
  const options=[
    {marital:'single',preferred:['single','divorced'],polygamy:false,education:'university',specialty:'صيدلة',hobbies:['القراءة','السفر'],preferredHobbies:['الرياضة','القراءة'],weight:57,weightAccuracy:'exact',height:164,heightAccuracy:'approximate',wants:'yes',has:'no',smoking:'non_smoker'},
    {marital:'single',preferred:['single','divorced','widowed'],education:'university',specialty:'هندسة مدنية',hobbies:['كرة القدم','السباحة'],preferredHobbies:['القراءة','الرحلات'],weight:78,weightAccuracy:'approximate',height:181,heightAccuracy:'exact',wants:'yes',has:'no',smoking:'non_smoker'},
    {marital:'divorced',preferred:['single','divorced'],education:'secondary',hobbies:['الرسم','الطبخ'],preferredHobbies:['القراءة'],weight:61,weightAccuracy:'approximate',height:160,heightAccuracy:'exact',wants:'depends',has:'yes',smoking:'prefer_not_to_say'},
    {marital:'single',preferred:['single','divorced'],education:'university',specialty:'طب الأسنان',hobbies:['التنس','القراءة'],preferredHobbies:['السفر','المشي'],weight:84,weightAccuracy:'exact',height:177,heightAccuracy:'approximate',wants:'yes',has:'no',smoking:'smoker'},
    {marital:'single',preferred:['single','divorced'],education:'university',specialty:'تصميم جرافيك',hobbies:['التصوير','السفر'],preferredHobbies:['الفن','القراءة'],weight:55,weightAccuracy:'approximate',height:168,heightAccuracy:'exact',wants:'yes',has:'no',smoking:'non_smoker'},
    {marital:'widowed',preferred:['single','divorced','widowed'],education:'secondary',hobbies:['المشي','الأفلام'],preferredHobbies:['الهدوء','الطبخ'],weight:91,weightAccuracy:'exact',height:174,heightAccuracy:'approximate',wants:'no',has:'yes',smoking:'prefer_not_to_say'},
    {marital:'single',preferred:['single','divorced'],education:'university',specialty:'هندسة معلوماتية',hobbies:['السباحة','الموسيقى'],preferredHobbies:['التعلم','الرحلات'],weight:59,weightAccuracy:'exact',height:166,heightAccuracy:'approximate',wants:'yes',has:'no',smoking:'non_smoker'},
    {marital:'divorced',preferred:['single','divorced','widowed'],education:'preparatory',hobbies:['الرحلات','الطبخ'],preferredHobbies:['الطبيعة','الطبخ'],weight:86,weightAccuracy:'approximate',height:172,heightAccuracy:'exact',wants:'depends',has:'yes',smoking:'smoker'},
    {marital:'single',preferred:['single','divorced'],education:'university',specialty:'تحاليل طبية',hobbies:['القراءة','التطوع'],preferredHobbies:['التطوع','السفر'],weight:63,weightAccuracy:'exact',height:158,heightAccuracy:'approximate',wants:'yes',has:'no',smoking:'non_smoker'},
    {marital:'single',preferred:['single','divorced'],education:'secondary',hobbies:['كرة السلة','السفر'],preferredHobbies:['الرياضة','الموسيقى'],weight:73,weightAccuracy:'approximate',height:179,heightAccuracy:'exact',wants:'yes',has:'no',smoking:'prefer_not_to_say'},
    {marital:'single',preferred:['single','divorced'],education:'secondary',hobbies:['المشي','كرة القدم'],preferredHobbies:['القراءة','السفر'],weight:75,weightAccuracy:'exact',height:176,heightAccuracy:'approximate',wants:'yes',has:'no',smoking:'non_smoker'},
    {marital:'divorced',preferred:['single','divorced','widowed'],education:'preparatory',hobbies:['القراءة','السفر'],preferredHobbies:['الهدوء','الطبخ'],weight:88,weightAccuracy:'approximate',height:170,heightAccuracy:'exact',wants:'depends',has:'yes',smoking:'smoker'},
    {marital:'single',preferred:['single','divorced'],education:'university',specialty:'تمريض',hobbies:['السباحة','الطبخ'],preferredHobbies:['القراءة','التطوع'],weight:69,weightAccuracy:'exact',height:173,heightAccuracy:'approximate',wants:'yes',has:'no',smoking:'non_smoker'},
    {marital:'widowed',preferred:['single','divorced','widowed'],education:'primary',hobbies:['التصوير','الرحلات'],preferredHobbies:['الطبيعة','السفر'],weight:82,weightAccuracy:'approximate',height:168,heightAccuracy:'exact',wants:'no',has:'yes',smoking:'prefer_not_to_say'},
    {marital:'single',preferred:['single','divorced'],education:'university',specialty:'هندسة زراعية',hobbies:['التنس','الموسيقى'],preferredHobbies:['الرياضة','الفن'],weight:79,weightAccuracy:'exact',height:182,heightAccuracy:'approximate',wants:'yes',has:'no',smoking:'smoker'},
    {marital:'single',preferred:['single','divorced'],education:'secondary',hobbies:['القراءة','المشي'],preferredHobbies:['القراءة','الهدوء'],weight:71,weightAccuracy:'approximate',height:175,heightAccuracy:'exact',wants:'depends',has:'no',smoking:'non_smoker'},
    {marital:'divorced',preferred:['single','divorced','widowed'],education:'university',specialty:'تصميم داخلي',hobbies:['الرسم','السفر'],preferredHobbies:['الفن','الرحلات'],weight:83,weightAccuracy:'exact',height:178,heightAccuracy:'approximate',wants:'yes',has:'yes',smoking:'prefer_not_to_say'},
    {marital:'single',preferred:['single','divorced'],education:'primary',hobbies:['الطبخ','كرة القدم'],preferredHobbies:['الرياضة','الطبخ'],weight:94,weightAccuracy:'approximate',height:169,heightAccuracy:'exact',wants:'no',has:'no',smoking:'smoker'},
    {marital:'single',preferred:['single','divorced'],education:'university',specialty:'تطوير برمجيات',hobbies:['الألعاب الإلكترونية','القراءة'],preferredHobbies:['التكنولوجيا','القراءة'],weight:68,weightAccuracy:'exact',height:180,heightAccuracy:'approximate',wants:'yes',has:'no',smoking:'non_smoker'},
    {marital:'single',preferred:['single','divorced','widowed'],education:'secondary',hobbies:['السباحة','الرحلات'],preferredHobbies:['السفر','الطبيعة'],weight:87,weightAccuracy:'approximate',height:177,heightAccuracy:'exact',wants:'depends',has:'no',smoking:'prefer_not_to_say'}
  ];
  const all=vip.concat(regular);
  const religions=['سني','علوي','أفضل عدم الإجابة','مسيحي','سني','درزي','علوي','أفضل عدم الإجابة','سني','مسيحي','سني','علوي','مسيحي','أفضل عدم الإجابة','سني','درزي','علوي','سني','مسيحي','سني'];
  const preferredReligions=['جميع الطوائف','سني','جميع الطوائف','علوي','جميع الطوائف','سني','جميع الطوائف','جميع الطوائف','علوي','جميع الطوائف','جميع الطوائف','سني','جميع الطوائف','علوي','سني','جميع الطوائف','جميع الطوائف','سني','جميع الطوائف','جميع الطوائف'];
  const financialLevels=['متوسط','غني','متوسط','متوسط','غني','متوسط','متوسط','غني','متوسط','متوسط','متوسط','فقير','متوسط','متوسط','غني','متوسط','متوسط','فقير','متوسط','غني'];
  const ageRanges=[[25,34],[25,32],[27,36],[26,35],[26,34],[25,33],[25,34],[28,38],[27,36],[25,34],[24,32],[25,35],[23,31],[27,37],[25,34],[24,33],[27,37],[25,36],[23,32],[25,35]];
  all.forEach((x,i)=>Object.assign(x,options[i],{requestType:i<10?'VIP':'عادي',religion:religions[i],preferredReligion:preferredReligions[i],financialLevel:financialLevels[i],ageFrom:ageRanges[i][0],ageTo:ageRanges[i][1],contactMethod:['الاتصال المباشر','التواصل مع ولي الأمر','عن طريق إدارة التطبيق'][i%3],partner:'أبحث عن شريك صادق ومتفاهم، يحترم الحياة الأسرية ويقدّر الحوار والوضوح.'}));
  vip[0].preferred.push('married');vip[0].polygamy=true;vip[2].polygamy=false;vip[4].polygamy=false;vip[6].polygamy=false;vip[8].polygamy=false;
  const esc=v=>String(v??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
  const education={primary:'ابتدائي',preparatory:'إعدادي',secondary:'ثانوي',university:'جامعي'};
  const marital={single:'أعزب/عزباء',divorced:'مطلق/مطلقة',widowed:'أرمل/أرملة',married:'متزوج'};
  const accuracy=(v,a,u)=>(a==='approximate'?'حوالي ':'')+v+' '+u+(a==='exact'?' · دقيق':'');
  const family={wants:{yes:'نعم',no:'لا',depends:'حسب الظروف',prefer_not_to_say:'أفضل عدم الإجابة'},has:{yes:'نعم',no:'لا',prefer_not_to_say:'أفضل عدم الإجابة'},smoking:{smoker:'مدخن',non_smoker:'غير مدخن',prefer_not_to_say:'أفضل عدم الإجابة'}};
  const labels=x=>[
    'الوزن: '+accuracy(x.weight,x.weightAccuracy,'كغ'),
    'الطول: '+accuracy(x.height,x.heightAccuracy,'سم'),
    'الإنجاب: '+family.wants[x.wants],
    'الأطفال: '+family.has[x.has],
    'التدخين: '+family.smoking[x.smoking]
  ];
  const makeCard=(x,i,isVip)=>{
    const theme=isVip?(x.gender==='امرأة'?'women-vip':'men-vip'):'free-offer';
    const avatar=x.photo?'<img class="offer-photo" src="'+portraits[i%portraits.length]+'" alt="صورة تجريبية" loading="lazy">':'<div class="avatar">'+(x.gender==='امرأة'?'♀':'♂')+'</div>';
    const tags=['الحالة: '+marital[x.marital],'الدراسة: '+education[x.education],...labels(x)].map(v=>'<span>'+esc(v)+'</span>').concat(x.hobbies.slice(0,3).map(v=>'#'+esc(v))).join('');
    return '<article class="offer-card real-offer '+theme+' demo-showcase-card"><div class="offer-top">'+avatar+'<div class="offer-info"><span class="offer-kind">'+(isVip?'✦ عرض VIP تجريبي':'طلب عادي تجريبي')+'</span><h3>'+esc(x.name)+' · '+x.age+' سنة</h3><p>'+esc(x.city)+' · '+esc(x.job)+'</p></div></div><div class="offer-details offer-preview"><div class="demo-tags">'+tags+'</div><p>'+esc(x.about)+'</p></div><div class="offer-footer"><button class="details-button" type="button" data-demo="'+x.id+'">عرض التفاصيل كاملة ←</button><span class="private-hint">'+(x.photo?'صورة شخصية':'بدون صورة')+'</span></div></article>';
  };
  const section=document.createElement('section');section.className='section card-preview-section';section.id='cardPreviewSection';
  section.innerHTML='<div class="demo-preview-banner"><b>معاينة فخمة — 20 بطاقة وهمية</b><span>بيانات تجريبية فقط: 10 بطاقات VIP و10 عادية. تتضمن جميع خيارات الملف الشخصي، مع صور ونماذج بدون صور، ولا تمثل أعضاء حقيقيين.</span></div><div class="section-heading"><div><span class="eyebrow purple">وضع المعاينة</span><h2>بطاقات VIP — 10 نماذج</h2></div><span class="count">10 نماذج</span></div><div class="cards demo-preview-grid">'+vip.map((x,i)=>makeCard(x,i,true)).join('')+'</div><div class="section-heading demo-standard-heading"><div><span class="eyebrow">وضع المعاينة</span><h2>البطاقات العادية — 10 نماذج</h2></div><span class="count">10 نماذج</span></div><div class="cards demo-preview-grid">'+regular.map((x,i)=>makeCard(x,i,false)).join('')+'</div>';
  const owner=document.querySelector('.owner-contact-panel');(owner?.parentNode||document.querySelector('main')||document.body).insertBefore(section,owner||null);
  section.querySelectorAll('[data-demo]').forEach(button=>button.addEventListener('click',()=>openDemoProfile(Number(button.dataset.demo))));
  window.openDemoProfile=function(id){
    const x=all.find(item=>item.id===id);if(!x)return;
    window.__demoPreviewScroll=window.scrollY;let modal=document.getElementById('requestDetailsModal');if(modal)modal.remove();
    modal=document.createElement('div');modal.id='requestDetailsModal';modal.className='modal-backdrop show';
    const row=(label,value)=>value?'<div class="detail-row"><b>'+esc(label)+'</b><span>'+esc(value)+'</span></div>':'';
    const photo=x.photo?'<img class="details-request-photo" src="'+portraits[(x.id-1)%portraits.length]+'" alt="صورة تجريبية">':'';
    const gender=x.gender;
    const familyRows=row('الرغبة بالإنجاب مستقبلاً',family.wants[x.wants])+row('الأطفال من زواج سابق',family.has[x.has])+row('التدخين',family.smoking[x.smoking]);
    const pref=(x.preferred||[]).map(v=>marital[v]).join('، ');
    const polygamy=gender==='امرأة'?row('قبول التعدد',x.polygamy?'نعم':'لا'):'';
    modal.innerHTML='<article class="modal request-details-modal"><div class="details-sticky-head"><button type="button" class="details-back-button marriage-universal-back" onclick="closeDemoProfile()">‹ رجوع إلى البطاقات</button><span>تفاصيل البطاقة التجريبية</span></div><button type="button" class="close" onclick="closeDemoProfile()">×</button><div class="demo-details-note">نموذج توضيحي وهمي — لا يمثل شخصاً حقيقياً.</div>'+photo+'<div class="modal-symbol">'+(gender==='امرأة'?'♀':'♂')+'</div><span class="details-type">'+(x.requestType==='VIP'?'عرض VIP تجريبي':'طلب عادي تجريبي')+'</span><h2>طلب زواج جاد</h2><div class="details-group"><h3>معلومات صاحب الطلب</h3>'+row('الاسم المستعار',x.name)+row('الجنس',gender)+row('العمر',x.age+' سنة')+row('الحالة الاجتماعية',marital[x.marital])+row('المدينة',x.city)+row('المهنة',x.job)+row('الوزن',accuracy(x.weight,x.weightAccuracy,'كغ'))+row('الطول',accuracy(x.height,x.heightAccuracy,'سم'))+row('المستوى الدراسي',education[x.education])+row('الاختصاص الجامعي',x.specialty)+row('الطائفة',x.religion)+row('المستوى المادي',x.financialLevel)+familyRows+row('هواياتي واهتماماتي',x.hobbies.join('، '))+'</div><div class="details-group"><h3>مواصفات الشريك المطلوب</h3>'+row('الحالة الاجتماعية المناسبة',pref)+row('العمر المطلوب',x.ageFrom+' إلى '+x.ageTo+' سنة')+row('الطائفة المطلوبة',x.preferredReligion)+row('هوايات الشريك المفضلة',x.preferredHobbies.join('، '))+row('طريقة التواصل',x.contactMethod)+polygamy+'</div><div class="details-paragraph"><b>مواصفات الشريك</b><p>'+esc(x.partner)+'</p></div><div class="details-paragraph"><b>نبذة عن صاحب الطلب</b><p>'+esc(x.about)+'</p></div><div class="details-privacy">🔒 بيانات وصور وهمية للمعاينة فقط.</div><div class="details-bottom-back"><button type="button" onclick="closeDemoProfile()">رجوع إلى البطاقات</button></div></article>';
    document.body.appendChild(modal);document.body.style.overflow='hidden';
  };
  window.closeDemoProfile=function(){const modal=document.getElementById('requestDetailsModal');if(modal)modal.remove();document.body.style.overflow='';setTimeout(()=>window.scrollTo({top:window.__demoPreviewScroll||0,behavior:'auto'}),20)};
  setTimeout(()=>window.scrollTo({top:section.offsetTop-12,behavior:'smooth'}),150);
})();
