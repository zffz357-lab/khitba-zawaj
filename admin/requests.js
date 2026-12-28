(() => {
  const URL = 'https://wjqconzpvuzmnmzsyebw.supabase.co';
  const KEY = 'sb_publishable_cvNBkrL518XOoQh_zcJIdA_iVvCpEkF';
  const db = window.supabase.createClient(URL, KEY);
  let members = [], requests = [];

  const style = document.createElement('style');
  style.textContent = `
  #marriageRequestsAdmin{background:white;border-radius:15px;padding:16px;margin:14px 0}
  #marriageRequestsAdmin input,#marriageRequestsAdmin select,#marriageRequestsAdmin textarea{width:100%;padding:10px;border:1px solid #ddd;border-radius:8px;margin:5px 0 10px;font:inherit}
  #marriageRequestsAdmin .grid{display:grid;grid-template-columns:repeat(auto-fit,minmax(160px,1fr));gap:8px}
  #marriageRequestsAdmin .item{border:1px solid #eee;border-right:5px solid #9673a8;border-radius:10px;padding:12px;margin:9px 0}
  #marriageRequestsAdmin .item.vip{border-right-color:#d58bb4}
  #marriageRequestsAdmin button{border:0;border-radius:8px;padding:9px 12px;margin:3px;cursor:pointer;font-weight:bold}
  #marriageRequestsAdmin .purple{background:#65427d;color:white}
  #marriageRequestsAdmin .green{background:#16834b;color:white}
  #marriageRequestsAdmin .red{background:#c43c48;color:white}
  #marriageRequestsAdmin .dark{background:#29252d;color:white}
  #marriageRequestsAdmin .stats{display:grid;grid-template-columns:repeat(auto-fit,minmax(100px,1fr));gap:8px}
  #marriageRequestsAdmin .stat{background:#f5f0f8;padding:12px;text-align:center;border-radius:9px}
  #marriageRequestsAdmin .stat b{display:block;font-size:23px;color:#684782}
  #marriageRequestsAdmin .badge-choices{display:flex;flex-wrap:wrap;gap:9px;padding:10px;background:#faf7fc;border-radius:10px}
  #marriageRequestsAdmin .badge-choice{display:flex;align-items:center;gap:7px;border:1px solid #e5dce9;border-radius:9px;padding:7px;background:white}
  #marriageRequestsAdmin .badge-choice input[type=checkbox]{width:auto;margin:0}
  #marriageRequestsAdmin .badge-choice input[type=color]{width:34px;height:30px;padding:2px;margin:0}
  #marriageRequestsAdmin .admin-badges-preview{display:flex;flex-wrap:wrap;gap:5px;margin:7px 0}
  #marriageRequestsAdmin .admin-badges-preview span{padding:4px 8px;border-radius:15px;color:white;font-size:12px}
  `;
  document.head.appendChild(style);

  const esc = v => String(v ?? '').replace(/[&<>"']/g, c =>
    ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
  const el = id => document.getElementById(id);

  async function start() {
    const {data} = await db.auth.getSession();
    if (!data.session) return;
    const {data:admin} = await db.from('marriage_admins')
      .select('user_id').eq('user_id',data.session.user.id).maybeSingle();
    if (!admin) return;
    if (el('marriageRequestsAdmin')) return;

    const root = document.createElement('section');
    root.id = 'marriageRequestsAdmin';
    root.innerHTML = `
      <h2>إدارة طلبات الزواج</h2>
      <div class="stats">
        <div class="stat"><b id="raAll">0</b>كل الطلبات</div>
        <div class="stat"><b id="raPublished">0</b>منشورة</div>
        <div class="stat"><b id="raLikes">0</b>إعجابات</div>
        <div class="stat"><b id="raViews">0</b>مشاهدات</div>
      </div>
      <section style="margin:18px 0;padding:14px;background:#faf7fc;border-radius:12px">
        <h3>إحصائيات الأعضاء والاشتراكات</h3>
        <div class="stats">
          <div class="stat"><b id="raMembersAll">—</b>كل الأعضاء</div>
          <div class="stat"><b id="raMembersPending">—</b>بانتظار الموافقة</div>
          <div class="stat"><b id="raMembersApproved">—</b>مقبولون</div>
          <div class="stat"><b id="raMembersSuspended">—</b>موقوفون</div>
          <div class="stat"><b id="raSubsActive">—</b>اشتراكات فعالة</div>
          <div class="stat"><b id="raSubsPaid">—</b>اشتراكات مدفوعة</div>
        </div>
        <div class="grid" style="margin-top:12px">
          <div class="item"><b>الأكثر إعجاباً</b><div id="raTopLikes">جارٍ التحميل...</div></div>
          <div class="item"><b>الأكثر مشاهدة</b><div id="raTopViews">جارٍ التحميل...</div></div>
        </div>
        <p class="muted">المشاهدات أرقام إجمالية خاصة بصاحب الطلب والمدير فقط، ولا تظهر هوية المشاهدين.</p>
      </section>
      <hr>
      <h3 id="raFormTitle">إضافة طلب جديد</h3>
      <form id="raForm">
        <input type="hidden" id="raId">
        <div class="grid">
          <label>صاحب الطلب<select id="raOwner" required></select></label>
          <label>الجنس<select id="raGender"><option value="male">رجل</option><option value="female">امرأة</option></select></label>
          <label>الحالة الاجتماعية<select id="raMaritalStatus" required><option value="">غير محدد</option><option value="single">أعزب/عزباء</option><option value="divorced">مطلق/مطلقة</option><option value="widowed">أرمل/أرملة</option><option value="married">متزوج</option></select></label>
          <label>الحالات المطلوبة بالشريك<select id="raPreferredStatuses" multiple size="5" required><option value="any">لا يهمني</option><option value="single">أعزب/عزباء</option><option value="divorced">مطلق/مطلقة</option><option value="widowed">أرمل/أرملة</option><option value="married">متزوج</option></select></label>
          <label id="raPolygamyLabel"><input id="raAcceptsPolygamy" type="checkbox" style="width:auto"> تقبل التعدد (للنساء)</label>
          <label>العمر<input id="raAge" type="number" min="18" max="90" required></label><label>الوزن (كغ)<input id="raWeight" type="number" min="25" max="350" step="0.1"></label><label>دقة الوزن<select id="raWeightAccuracy"><option value="">غير محدد</option><option value="exact">دقيق</option><option value="approximate">تقريبي</option></select></label><label>الطول (سم)<input id="raHeight" type="number" min="100" max="250" step="0.1"></label><label>دقة الطول<select id="raHeightAccuracy"><option value="">غير محدد</option><option value="exact">دقيق</option><option value="approximate">تقريبي</option></select></label>
          <label>الرغبة بالإنجاب<select id="raWantsChildren"><option value="">غير محدد</option><option value="yes">نعم</option><option value="no">لا</option><option value="depends">حسب الظروف</option><option value="prefer_not_to_say">أفضل عدم الإجابة</option></select></label>
          <label>أطفال من زواج سابق<select id="raHasChildren"><option value="">غير محدد</option><option value="yes">نعم</option><option value="no">لا</option><option value="prefer_not_to_say">أفضل عدم الإجابة</option></select></label>
          <label>التدخين<select id="raSmokingStatus"><option value="">غير محدد</option><option value="smoker">مدخن</option><option value="non_smoker">غير مدخن</option><option value="prefer_not_to_say">أفضل عدم الإجابة</option></select></label>
          <label>المهنة<input id="raJob" required></label>
          <label>المدينة<input id="raCity" required></label>
          <label>هوايات صاحب الطلب (افصل بفاصلة)<input id="raHobbies" placeholder="كرة القدم، القراءة"></label>
          <label>هوايات الشريك المطلوبة (افصل بفاصلة)<input id="raPreferredHobbies" placeholder="الطبخ، السفر"></label>
          <label>المستوى الدراسي<select id="raEducation"><option value="">غير محدد</option><option value="primary">ابتدائي</option><option value="preparatory">إعدادي</option><option value="secondary">ثانوي</option><option value="university">جامعي</option></select></label>
          <label>الاختصاص الجامعي<input id="raSpecialty"></label>
          <label>رابط خارجي أو مسار صورة الطلب<input id="raPhotoUrl" type="text" maxlength="1000" placeholder="مسار داخل التخزين أو رابط خارجي"></label>
          <label>نوع الطلب<select id="raType"><option value="عادي">عادي — إضافة يدوية</option><option value="VIP">VIP</option></select></label>
          <label>الطائفة<input id="raReligion"></label>
          <label>الطائفة المطلوبة<input id="raPreferred"></label>
          <label>العمر المطلوب من<input id="raFrom" type="number" min="18"></label>
          <label>العمر المطلوب إلى<input id="raTo" type="number" min="18"></label>
          <label>طريقة التواصل<select id="raContact">
            <option value="الاتصال المباشر">الاتصال المباشر</option>
            <option value="التواصل مع ولي الأمر">التواصل مع ولي الأمر</option>
            <option value="عن طريق إدارة التطبيق">عن طريق إدارة التطبيق</option>
          </select></label>
          <label>رقم الاتصال المباشر / ولي الأمر<input id="raContactPhone" type="tel" inputmode="tel" placeholder="يظهر لصاحب الطلب عند فتح الإعلان"></label>
          <label>رقم الاتصال السري للإدارة<input id="raPrivateContactPhone" type="tel" inputmode="tel" placeholder="لا يظهر للعامة — عند اختيار إدارة التطبيق"></label>
          <label>المستوى المادي<select id="raFinancial"><option>متوسط</option><option>فقير</option><option>غني</option></select></label>
          <div style="grid-column:1/-1">
            <label>الشارات الإدارية — يمكنك اختيار أكثر من شارة، وتغيير لون كل واحدة</label>
            <div id="raBadgeChoices" class="badge-choices">جارٍ تحميل مكتبة الشارات...</div>
          </div>
          <label>نوع البنر<select id="raBanner"><option value="none">بدون</option><option value="static">ثابت</option><option value="carousel">متحرك</option></select></label>
          <label>أولوية البنر<input id="raPriority" type="number" min="0" value="0"></label>
          <label><input id="raBannerEnabled" type="checkbox" style="width:auto"> تفعيل ظهور البنر</label>
          <label>انتهاء تثبيت البنر<input id="raBannerUntil" type="datetime-local"></label>
          <label>بداية النشر<input id="raStarts" type="datetime-local"></label>
          <label>نهاية النشر<input id="raEnds" type="datetime-local"></label>
        </div>
        <label>نبذة صاحب الطلب<textarea id="raAbout" required></textarea></label>
        <label>مواصفات الشريك المطلوب<textarea id="raPartner" required></textarea></label>
        <label>ملاحظة إدارية<textarea id="raNote"></textarea></label>
        <label><input id="raPublish" type="checkbox" checked style="width:auto"> نشر الطلب</label><br>
        <button class="purple" type="submit">حفظ الطلب</button>
        <button class="dark" type="button" id="raCancel">تفريغ النموذج</button>
        <p id="raMessage"></p>
      </form>
      <hr>
      <h3>الطلبات المنشورة وغير المنشورة</h3>
      <input id="raSearch" placeholder="بحث بالمدينة أو المهنة أو العمر">
      <select id="raFilter">
        <option value="all">كل الطلبات</option>
        <option value="published">المنشورة</option>
        <option value="hidden">قيد المراجعة / غير منشورة</option>
        <option value="VIP">VIP</option>
        <option value="عادي">العادية</option>
      </select>
      <div id="raList">جارٍ التحميل...</div>
      <div id="raLikesBox"></div>`;
    el('dashboard').appendChild(root);
    await loadBadgeLibrary();
    renderBadgeChoices([]);

    el('raForm').addEventListener('submit',save);
    el('raGender').addEventListener('change',syncAdminMaritalOptions);
    syncAdminMaritalOptions();
    el('raCancel').onclick = resetForm;
    el('raSearch').oninput = render;
    el('raFilter').onchange = render;
    await load();
  }

  async function load() {
    const [m,r,notes,allMembers,subscriptions] = await Promise.all([
      db.from('marriage_members').select('user_id,phone,gender,status')
        .eq('status','approved'),
      db.from('marriage_requests').select('id,member_id,gender,age,job,city,religion,preferred_religion,age_from,age_to,about,partner,marital_status,preferred_partner_statuses,accepts_polygamy,hobbies,preferred_hobbies,education_level,education_specialty,request_photo_url,weight_kg,weight_accuracy,height_cm,height_accuracy,wants_children,has_children,smoking_status,contact_method,contact_phone,financial_level,request_type,is_published,starts_at,ends_at,admin_badge,badge_color,card_theme,banner_mode,banner_priority,banner_until,created_at,updated_at,archived_at,banner_enabled').order('created_at',{ascending:false}),
      db.rpc('marriage_admin_request_notes'),
      db.from('marriage_members').select('status'),
      db.from('marriage_vip_subscriptions').select('id,active,ends_at,payment_status')
    ]);
    if(m.error) return el('raList').textContent = m.error.message;
    if(r.error) return el('raList').textContent = r.error.message;
    members = m.data || [];
    requests = r.data || [];
    if(notes.error) console.warn('تعذر تحميل ملاحظات الإدارة:',notes.error.message);
    const noteById = new Map((notes.data || []).map(n=>[n.id,n.admin_note]));
    for(const x of requests) x.admin_note = noteById.get(x.id) ?? null;
    if(allMembers.error) console.warn('تعذر تحميل إحصائيات الأعضاء:',allMembers.error.message);
    if(subscriptions.error) console.warn('تعذر تحميل إحصائيات الاشتراكات:',subscriptions.error.message);
    el('raOwner').innerHTML = '<option value="">اختر صاحب الطلب</option>' +
      members.map(x=>'<option value="'+x.user_id+'">'+esc(x.phone)+' — '+(x.gender==='male'?'رجل':'امرأة')+'</option>').join('');
    let likes=0,views=0;
    for(const x of requests){
      const {data} = await db.rpc('marriage_request_private_stats',{p_request_id:x.id});
      const s=Array.isArray(data)?data[0]:data;
      x._likes=Number(s?.likes_count||0); x._views=Number(s?.views_count||0);
      likes+=x._likes; views+=x._views;
    }
    el('raAll').textContent=requests.length;
    el('raPublished').textContent=requests.filter(x=>x.is_published).length;
    el('raLikes').textContent=likes; el('raViews').textContent=views;
    renderAnalytics(allMembers.data||[],subscriptions.data||[]);
    render();
  }

  function renderAnalytics(allMembers,subscriptions){
    const count=status=>(allMembers||[]).filter(m=>m.status===status).length;
    el('raMembersAll').textContent=(allMembers||[]).length;
    el('raMembersPending').textContent=count('pending');
    el('raMembersApproved').textContent=count('approved');
    el('raMembersSuspended').textContent=count('suspended');

    const now=Date.now();
    const active=(subscriptions||[]).filter(x=>
      x.active && (!x.ends_at || new Date(x.ends_at).getTime()>now)
    );
    el('raSubsActive').textContent=active.length;
    el('raSubsPaid').textContent=active.filter(x=>x.payment_status==='paid').length;

    const top=key=>requests.slice()
      .sort((a,b)=>(b[key]||0)-(a[key]||0))
      .filter(x=>(x[key]||0)>0).slice(0,5);

    const line=x=>'<p style="margin:8px 0;border-bottom:1px solid #eee;padding-bottom:7px">'+
      '<b>'+(x.gender==='male'?'رجل':'امرأة')+' · '+esc(x.age)+' سنة</b>'+
      '<br><span class="muted">'+esc(x.city||'')+' · '+esc(x.job||'')+'</span>'+
      '<br><span>♡ '+Number(x._likes||0)+' إعجاب · '+Number(x._views||0)+' مشاهدة</span></p>';

    el('raTopLikes').innerHTML=top('_likes').map(line).join('')||'لا توجد إعجابات بعد.';
    el('raTopViews').innerHTML=top('_views').map(line).join('')||'لا توجد مشاهدات بعد.';
  }

  function render() {
    const f=el('raFilter').value, q=el('raSearch').value.trim().toLowerCase();
    const list=requests.filter(x=>
      (f==='all'||(f==='published'&&x.is_published)||(f==='hidden'&&!x.is_published)||x.request_type===f) &&
      (!q||[x.city,x.job,x.age,x.about].join(' ').toLowerCase().includes(q))
    );
    el('raList').innerHTML=list.map(x=>{
      const owner=members.find(m=>m.user_id===x.member_id);
      return '<div class="item '+(x.request_type==='VIP'?'vip':'')+'">'+
        '<b>'+(x.gender==='male'?'رجل':'امرأة')+' · '+esc(x.age)+' سنة · '+esc(x.city)+'</b>'+
        '<p>'+esc(x.job)+' · '+esc(x.request_type)+' · '+(x.is_published?'منشور':'بانتظار مراجعة الإدارة')+'</p>'+
        '<p class="muted">صاحب الطلب: '+esc(owner?.phone||'غير معروف')+'</p>'+
        '<p class="muted">طريقة التواصل: '+esc(x.contact_method||'غير محددة')+
          (x.contact_phone?' · رقم التواصل: '+esc(x.contact_phone):' · الرقم محفوظ سرياً أو غير متوفر')+'</p>'+
        '<p>الحالة الاجتماعية: '+esc(({single:'أعزب/عزباء',divorced:'مطلق/مطلقة',widowed:'أرمل/أرملة',married:'متزوج'})[x.marital_status]||'غير محدد')+'</p>'+
        '<p>الحالات المطلوبة: '+esc((x.preferred_partner_statuses||[]).map(v=>({any:'لا يهمني',single:'أعزب/عزباء',divorced:'مطلق/مطلقة',widowed:'أرمل/أرملة',married:'متزوج'})[v]||v).join('، '))+(x.gender==='female'?' · تقبل التعدد: '+(x.accepts_polygamy?'نعم':'لا'):'')+'</p>'+
        '<p>'+esc((x.about||'').slice(0,160))+'</p>'+
        '<p>البنر: '+(x.banner_enabled?'مفعّل':'متوقف')+' · '+(x.banner_mode==='static'?'ثابت':x.banner_mode==='carousel'?'متحرك':'بدون')+' · الأولوية: '+Number(x.banner_priority||0)+'</p>'+
        '<p>انتهاء التثبيت: '+(x.banner_until?new Date(x.banner_until).toLocaleString('ar'):'غير محدد')+'</p>'+
        '<span>♡ '+x._likes+' إعجاب</span> · <span>مشاهدات: '+x._views+'</span>'+
        '<div><button class="dark" data-private-contact="'+x.id+'">رقم الاتصال السري</button>'+
        '<button class="purple" data-edit="'+x.id+'">تعديل</button>'+
        '<button class="'+(x.request_type==='VIP'?'green':'purple')+'" data-type="'+x.id+'" data-next-type="'+(x.request_type==='VIP'?'عادي':'VIP')+'">'+(x.request_type==='VIP'?'إرجاع إلى مجاني':'ترقية إلى VIP')+'</button>'+
        '<button class="'+(x.banner_enabled?'dark':'green')+'" data-banner="'+x.id+'">'+(x.banner_enabled?'إيقاف البنر':'تفعيل البنر')+'</button>'+
        '<button class="green" data-pub="'+x.id+'">'+(x.is_published?'إيقاف النشر':'قبول الطلب ونشره')+'</button>'+
        '<button class="purple" data-likes="'+x.id+'">معرفة أصحاب الإعجاب</button>'+
        '<button class="red" data-del="'+x.id+'">حذف</button></div></div>';
    }).join('') || 'لا توجد طلبات مطابقة.';
    el('raList').querySelectorAll('[data-private-contact]').forEach(b=>b.onclick=()=>showPrivateContact(b.dataset.privateContact));
    el('raList').querySelectorAll('[data-edit]').forEach(b=>b.onclick=()=>edit(b.dataset.edit));
    el('raList').querySelectorAll('[data-type]').forEach(b=>b.onclick=()=>changeType(b.dataset.type,b.dataset.nextType));
    el('raList').querySelectorAll('[data-banner]').forEach(b=>b.onclick=()=>toggleBanner(b.dataset.banner));
    el('raList').querySelectorAll('[data-pub]').forEach(b=>b.onclick=()=>publish(b.dataset.pub));
    el('raList').querySelectorAll('[data-likes]').forEach(b=>b.onclick=()=>showLikes(b.dataset.likes));
    el('raList').querySelectorAll('[data-del]').forEach(b=>b.onclick=()=>remove(b.dataset.del));
  }


  let badgeLibrary = [];

  async function loadBadgeLibrary(){
    const defaults = [
      ['⭐','مميز','#d4a017'],['💎','اختيار خاص','#36a6c8'],
      ['👑','VIP','#b78b22'],['🌹','موصى به','#d65b91'],
      ['✨','فرصة مميزة','#a477d1'],['💍','جاد بالزواج','#b58a62'],
      ['❤️','قلب طيب','#df5268'],['🏆','عرض استثنائي','#c18b32'],
      ['🌟','نجم القسم','#e4a52e'],['🕊️','زواج بالحلال','#6c9e91'],
      ['🔥','طلب نشط','#e47c38'],['🎖️','عضو موثوق','#7289bd'],
      ['💐','اختيار الإدارة','#c77ba8'],['🦋','مميز جداً','#6cabc2'],
      ['📌','مثبت','#777777']
    ];
    const {data,error} = await db.from('marriage_admin_settings')
      .select('setting_value').eq('setting_key','badges').maybeSingle();
    if(error) console.warn('تعذر تحميل مكتبة الشارات:',error.message);
    try {
      const saved = data?.setting_value ? JSON.parse(data.setting_value) : null;
      badgeLibrary = Array.isArray(saved) && saved.length ? saved : defaults;
    } catch (_) {
      badgeLibrary = defaults;
    }
    badgeLibrary = badgeLibrary.map(b => Array.isArray(b)
      ? {emoji:String(b[0]||'⭐'),label:String(b[1]||''),color:validBadgeColor(b[2])}
      : {emoji:String(b.emoji||'⭐'),label:String(b.label||b.name||''),color:validBadgeColor(b.color)}
    ).filter(b => b.label);
    renderBadgeChoices([]);
  }

  function validBadgeColor(c){
    return /^#[0-9a-f]{6}$/i.test(c||'') ? c : '#b99b62';
  }

  function parseSavedBadges(raw,color){
    if(!raw) return [];
    try {
      const parsed = JSON.parse(raw);
      if(Array.isArray(parsed)) return parsed.map(b => Array.isArray(b)
        ? {emoji:String(b[0]||'⭐'),label:String(b[1]||''),color:validBadgeColor(b[2])}
        : {emoji:String(b.emoji||'⭐'),label:String(b.label||''),color:validBadgeColor(b.color)}
      ).filter(b=>b.label);
    } catch (_) {}
    return [{emoji:'⭐',label:String(raw),color:validBadgeColor(color)}];
  }

  function renderBadgeChoices(selected){
    const box = el('raBadgeChoices');
    if(!box) return;
    const chosen = new Map((selected||[]).map(b=>[b.emoji+'|'+b.label,b]));
    box.innerHTML = badgeLibrary.map((b,i)=>{
      const old = chosen.get(b.emoji+'|'+b.label);
      return '<label class="badge-choice">'+
        '<input type="checkbox" data-badge-check="'+i+'" '+(old?'checked':'')+'>'+
        '<span>'+esc(b.emoji+' '+b.label)+'</span>'+
        '<input type="color" data-badge-color="'+i+'" value="'+validBadgeColor(old?.color||b.color)+'" title="لون هذه الشارة">'+
        '</label>';
    }).join('') || 'لا توجد شارات. أضف شارات من إعدادات القسم أولاً.';
  }

  function readSelectedBadges(){
    const box = el('raBadgeChoices');
    if(!box) return [];
    return Array.from(box.querySelectorAll('[data-badge-check]:checked')).map(check=>{
      const i = Number(check.dataset.badgeCheck);
      const b = badgeLibrary[i];
      const color = box.querySelector('[data-badge-color="'+i+'"]');
      return {emoji:b.emoji,label:b.label,color:validBadgeColor(color?.value||b.color)};
    });
  }

  function resetForm(){
    el('raForm').reset(); el('raId').value=''; el('raPublish').checked=true;
    renderBadgeChoices([]); el('raPriority').value=0; el('raMaritalStatus').value='';
    Array.from(el('raPreferredStatuses').options).forEach(o=>o.selected=false);el('raAcceptsPolygamy').checked=false;syncAdminMaritalOptions();
    el('raFormTitle').textContent='إضافة طلب جديد'; el('raMessage').textContent='';
  }
  async function edit(id){
    const x=requests.find(r=>r.id===id); if(!x)return;
    const set=(id,v)=>el(id).value=v??'';
    set('raId',x.id);set('raOwner',x.member_id);set('raGender',x.gender);
    set('raAge',x.age);set('raWeight',x.weight_kg);set('raWeightAccuracy',x.weight_accuracy);set('raHeight',x.height_cm);set('raHeightAccuracy',x.height_accuracy);set('raWantsChildren',x.wants_children);set('raHasChildren',x.has_children);set('raSmokingStatus',x.smoking_status);set('raJob',x.job);set('raCity',x.city);
    set('raHobbies',(x.hobbies||[]).join(', '));set('raPreferredHobbies',(x.preferred_hobbies||[]).join(', '));set('raEducation',x.education_level);set('raSpecialty',x.education_specialty);set('raPhotoUrl',x.request_photo_url);
    set('raMaritalStatus',x.marital_status);
    Array.from(el('raPreferredStatuses').options).forEach(o=>o.selected=(x.preferred_partner_statuses||[]).includes(o.value));
    el('raAcceptsPolygamy').checked=!!x.accepts_polygamy;syncAdminMaritalOptions();
    set('raType',x.request_type);set('raReligion',x.religion);
    set('raPreferred',x.preferred_religion);set('raFrom',x.age_from);
    set('raTo',x.age_to);
    set('raContact',x.contact_method||'الاتصال المباشر');
    set('raContactPhone',x.contact_phone||'');
    set('raPrivateContactPhone','');
    if(x.contact_method==='عن طريق إدارة التطبيق'){
      const {data:privatePhone,error:privateError}=await db.rpc('marriage_admin_private_request_contact',{p_request_id:id});
      if(!privateError) set('raPrivateContactPhone',privatePhone||'');
    }
    set('raFinancial',x.financial_level||'متوسط');
    renderBadgeChoices(parseSavedBadges(x.admin_badge,x.badge_color));
    set('raBanner',x.banner_mode||'none');
    set('raPriority',x.banner_priority||0);set('raBannerUntil',localDate(x.banner_until));
    el('raBannerEnabled').checked=!!x.banner_enabled;set('raAbout',x.about);
    set('raPartner',x.partner);set('raNote',x.admin_note);
    set('raStarts',localDate(x.starts_at));set('raEnds',localDate(x.ends_at));
    el('raPublish').checked=!!x.is_published;
    el('raFormTitle').textContent='تعديل الطلب';
    el('marriageRequestsAdmin').scrollIntoView({behavior:'smooth'});
  }
  function syncAdminMaritalOptions(){
    const gender=el('raGender').value;
    const ownMarried=el('raMaritalStatus').querySelector('option[value="married"]');if(ownMarried)ownMarried.disabled=gender==='female';
    const wantedMarried=el('raPreferredStatuses').querySelector('option[value="married"]');if(wantedMarried)wantedMarried.disabled=gender==='male';
    el('raPolygamyLabel').hidden=gender!=='female';
    if(gender!=='female')el('raAcceptsPolygamy').checked=false;
  }
  function localDate(v){
    if(!v)return '';const d=new Date(v);
    return new Date(d-d.getTimezoneOffset()*60000).toISOString().slice(0,16);
  }
  async function save(e){
    e.preventDefault();
    const iso=id=>el(id).value?new Date(el(id).value).toISOString():null;
    const selectedBadges = readSelectedBadges();
    const contactMethod=el('raContact').value;
    const publicPhone=el('raContactPhone').value.trim();
    const privatePhone=el('raPrivateContactPhone').value.trim();
    const owner=members.find(m=>m.user_id===el('raOwner').value);
    const age=Number(el('raAge').value);
    const ageFrom=el('raFrom').value?Number(el('raFrom').value):null;
    const ageTo=el('raTo').value?Number(el('raTo').value):null;
    if(!owner)return el('raMessage').textContent='اختر صاحب الطلب أولاً.';
    if(owner.gender!==el('raGender').value)return el('raMessage').textContent='جنس الطلب يجب أن يطابق جنس صاحب الحساب.';
    if(!Number.isInteger(age)||age<18||age>90)return el('raMessage').textContent='العمر يجب أن يكون بين 18 و90 سنة.';
    if((ageFrom!==null&&(!Number.isInteger(ageFrom)||ageFrom<18||ageFrom>90))||
       (ageTo!==null&&(!Number.isInteger(ageTo)||ageTo<18||ageTo>90))||
       (ageFrom!==null&&ageTo!==null&&ageTo<ageFrom))
      return el('raMessage').textContent='تحقق من مجال العمر المطلوب؛ يجب أن يكون بين 18 و90 وبترتيب صحيح.';
    const digits=(contactMethod==='عن طريق إدارة التطبيق'?privatePhone:publicPhone).replace(/\D/g,'');
    if(digits.length<7||digits.length>15)
      return el('raMessage').textContent=contactMethod==='عن طريق إدارة التطبيق'
        ?'أدخل رقم الاتصال السري للإدارة بشكل صحيح.'
        :'أدخل رقم الاتصال المباشر أو رقم ولي الأمر بشكل صحيح.';
    const weight=el('raWeight').value?Number(el('raWeight').value):null;
    const height=el('raHeight').value?Number(el('raHeight').value):null;
    if(weight!==null&&(!Number.isFinite(weight)||weight<25||weight>350||!['exact','approximate'].includes(el('raWeightAccuracy').value)))return el('raMessage').textContent='أدخل وزناً بين 25 و350 كغ وحدد دقته.';
    if(height!==null&&(!Number.isFinite(height)||height<100||height>250||!['exact','approximate'].includes(el('raHeightAccuracy').value)))return el('raMessage').textContent='أدخل طولاً بين 100 و250 سم وحدد دقته.';
    const selectedPartnerStatuses=Array.from(el('raPreferredStatuses').selectedOptions).map(o=>o.value);
    if(!el('raMaritalStatus').value)return el('raMessage').textContent='حدد الحالة الاجتماعية لصاحب الطلب.';
    if(el('raHobbies').value.split(',').filter(x=>x.trim()).length>5||el('raPreferredHobbies').value.split(',').filter(x=>x.trim()).length>5)return el('raMessage').textContent='الحد الأقصى خمس هوايات في كل حقل.';
    if(!selectedPartnerStatuses.length)return el('raMessage').textContent='حدد الحالة الاجتماعية المناسبة للشريك.';
    if(el('raGender').value==='female' && selectedPartnerStatuses.includes('married') && !el('raAcceptsPolygamy').checked)
      return el('raMessage').textContent='اختيار رجل متزوج يتطلب تفعيل قبول التعدد.';
    const payload={
      member_id:owner.user_id,gender:el('raGender').value,
      age,weight_kg:el('raWeight').value?Number(el('raWeight').value):null,weight_accuracy:el('raWeight').value?el('raWeightAccuracy').value:null,
      height_cm:el('raHeight').value?Number(el('raHeight').value):null,height_accuracy:el('raHeight').value?el('raHeightAccuracy').value:null,wants_children:el('raWantsChildren').value||null,has_children:el('raHasChildren').value||null,smoking_status:el('raSmokingStatus').value||null,job:el('raJob').value.trim(),
      city:el('raCity').value.trim(),request_type:el('raType').value,
      religion:el('raReligion').value,preferred_religion:el('raPreferred').value,
      age_from:ageFrom,age_to:ageTo,
      marital_status:el('raMaritalStatus').value||null,
      preferred_partner_statuses:selectedPartnerStatuses,
      accepts_polygamy:el('raAcceptsPolygamy').checked,
      hobbies:el('raHobbies').value.split(',').map(x=>x.trim()).filter(Boolean).slice(0,5),
      preferred_hobbies:el('raPreferredHobbies').value.split(',').map(x=>x.trim()).filter(Boolean).slice(0,5),
      education_level:el('raEducation').value||null,education_specialty:el('raEducation').value==='university'?el('raSpecialty').value.trim()||null:null,
      request_photo_url:el('raPhotoUrl').value.trim()||null,
      contact_method:contactMethod,
      contact_phone:contactMethod==='عن طريق إدارة التطبيق'?null:publicPhone,
      financial_level:el('raFinancial').value,
      admin_badge:selectedBadges.length?JSON.stringify(selectedBadges):null,
      badge_color:selectedBadges[0]?.color||'#b99b62',
      banner_mode:el('raBanner').value,banner_priority:Number(el('raPriority').value)||0,
      banner_enabled:el('raBannerEnabled').checked,
      banner_until:iso('raBannerUntil'),
      starts_at:iso('raStarts'),ends_at:iso('raEnds'),
      about:el('raAbout').value,partner:el('raPartner').value,
      admin_note:el('raNote').value,is_published:el('raPublish').checked
    };
    const id=el('raId').value;
    const existing=id?requests.find(x=>x.id===id):null;
    if(existing && existing.gender==='female' && existing.request_type==='VIP' && payload.request_type!=='VIP'){
      return el('raMessage').textContent='لا يمكن تحويل طلب امرأة VIP إلى عادي. أضيفي طلباً عادياً منفصلاً إذا لزم الأمر.';
    }
    const result=id
      ? await db.from('marriage_requests').update(payload).eq('id',id).select('id').single()
      : await db.from('marriage_requests').insert(payload).select('id').single();
    if(result.error)return el('raMessage').textContent='خطأ: '+result.error.message;
    const requestId=id||result.data?.id;
    const {error:privateError}=await db.rpc('marriage_admin_save_private_request_contact',{
      p_request_id:requestId,
      p_phone:contactMethod==='عن طريق إدارة التطبيق'?privatePhone:''
    });
    if(privateError)return el('raMessage').textContent='تم حفظ بيانات الطلب لكن تعذر مزامنة رقم الاتصال السري: '+privateError.message;
    el('raMessage').textContent='تم حفظ الطلب ومزامنة بيانات التواصل بنجاح.';
    resetForm();await load();
  }
  async function changeType(id,nextType){
    const x=requests.find(r=>r.id===id);if(!x)return;
    if(!['VIP','عادي'].includes(nextType))return;
    const ownerLabel=x.gender==='female'?'طلب المرأة':'طلب الرجل';
    const message=nextType==='VIP'
      ? 'تأكيد نقل '+ownerLabel+' إلى قسم VIP؟'
      : 'تأكيد نقل '+ownerLabel+' إلى القسم المجاني؟';
    if(!confirm(message+'\\nسيبقى الطلب نفسه مع إعجاباته ومشاهداته وبنره.'))return;
    const {error}=await db.from('marriage_requests')
      .update({request_type:nextType}).eq('id',id);
    if(error)return alert('تعذر تغيير التصنيف: '+error.message);
    await load();
  }
  async function publish(id){
    const x=requests.find(r=>r.id===id);if(!x)return;
    if(!x.is_published&&!confirm('هل توافق على طلب الزواج وتنشره الآن في القسم المناسب؟'))return;
    const {error}=await db.from('marriage_requests').update({is_published:!x.is_published}).eq('id',id);
    if(error)return alert(error.message);await load();
  }
  async function toggleBanner(id){
    const x=requests.find(r=>r.id===id);if(!x)return;
    if(!x.banner_enabled && (!x.banner_mode || x.banner_mode==='none')){
      alert('عدّل الطلب واختر نوع البنر أولاً: ثابت أو متحرك.');return;
    }
    const {error}=await db.from('marriage_requests')
      .update({banner_enabled:!x.banner_enabled}).eq('id',id);
    if(error)return alert('تعذر تعديل البنر: '+error.message);
    await load();
  }
  async function remove(id){
    if(!confirm('تأكيد حذف الطلب نهائياً؟'))return;
    const {error}=await db.from('marriage_requests').delete().eq('id',id);
    if(error)return alert(error.message);await load();
  }
  async function showPrivateContact(id){
    const box=el('raLikesBox');
    box.textContent='جارٍ تحميل رقم الاتصال السري...';
    const {data,error}=await db.rpc('marriage_admin_private_request_contact',{p_request_id:id});
    if(error){box.textContent='تعذر عرض الرقم: '+error.message;return;}
    box.innerHTML='<h3>رقم الاتصال السري</h3><p dir="ltr" style="font-size:20px;font-weight:bold">'+
      (data?esc(data):'لم يضف صاحب الطلب رقم اتصال خاصاً.')+'</p>';
  }

  async function showLikes(id){
    const box=el('raLikesBox');box.textContent='جارٍ تحميل الإعجابات...';
    const {data,error}=await db.rpc('marriage_request_like_details',{p_request_id:id});
    if(error)return box.textContent='تعذر عرض الإعجابات: '+error.message;
    box.innerHTML='<h3>الأعضاء الذين أعجبوا بالطلب</h3>'+
      ((data||[]).map(x=>'<p>'+esc(x.phone||'رقم غير متوفر')+' — '+(x.gender==='male'?'رجل':'امرأة')+
      ' — '+(x.liked_at?new Date(x.liked_at).toLocaleString('ar'):'')+'</p>').join('')||'لا توجد إعجابات بعد.');
  }

  const observer=new MutationObserver(()=>{if(!el('dashboard')?.classList.contains('hidden'))start()});
  observer.observe(document.body,{subtree:true,attributes:true,attributeFilter:['class']});
  if(!el('dashboard')?.classList.contains('hidden'))start();
})();
