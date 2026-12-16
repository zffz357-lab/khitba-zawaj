(() => {
  'use strict';

  const URL = 'https://wjqconzpvuzmnmzsyebw.supabase.co';
  const KEY = 'sb_publishable_cvNBkrL518XOoQh_zcJIdA_iVvCpEkF';

  const badges = [
    ['⭐','مميز','#d4a017'],
    ['💎','اختيار خاص','#36a6c8'],
    ['👑','VIP','#b78b22'],
    ['🌹','موصى به','#d65b91'],
    ['✨','فرصة مميزة','#a477d1'],
    ['💍','جاد بالزواج','#b58a62'],
    ['❤️','قلب طيب','#df5268'],
    ['🏆','عرض استثنائي','#c18b32'],
    ['🌟','نجم القسم','#e4a52e'],
    ['🕊️','زواج بالحلال','#6c9e91'],
    ['🔥','طلب نشط','#e47c38'],
    ['🎖️','عضو موثوق','#7289bd'],
    ['💐','اختيار الإدارة','#c77ba8'],
    ['🦋','مميز جداً','#6cabc2'],
    ['📌','مثبت','#777777']
  ];

  const style = document.createElement('style');
  style.textContent = `
    #marriageSettings{direction:rtl;text-align:right;margin:20px 0;padding:18px;background:#171421;color:#fff;border:1px solid #55436b;border-radius:18px;font-family:inherit}
    #marriageSettings *{box-sizing:border-box}
    #marriageSettings h2,#marriageSettings h3{margin:8px 0 15px}
    #marriageSettings .ms-grid{display:grid;grid-template-columns:repeat(auto-fit,minmax(210px,1fr));gap:12px}
    #marriageSettings label{display:block;font-size:13px;color:#ddd;margin-bottom:5px}
    #marriageSettings input,#marriageSettings select,#marriageSettings textarea{width:100%;padding:11px;border-radius:9px;border:1px solid #554b62;background:#241e30;color:white;margin-bottom:10px;font:inherit}
    #marriageSettings button{border:0;border-radius:9px;padding:11px 15px;margin:4px;cursor:pointer;font:inherit;font-weight:bold}
    #marriageSettings .ms-save{background:#269b69;color:white}
    #marriageSettings .ms-blue{background:#3979c9;color:white}
    #marriageSettings .ms-red{background:#b93d50;color:white}
    #marriageSettings .ms-card{padding:14px;background:#241e30;border:1px solid #51445f;border-radius:12px;margin:10px 0}
    #marriageSettings .ms-badges{display:flex;flex-wrap:wrap;gap:8px}
    #marriageSettings .ms-badge{display:flex;align-items:center;gap:5px;padding:8px;border:1px solid #675875;border-radius:9px;cursor:pointer}
    #marriageSettings .ms-badge input{width:auto;margin:0}
    #marriageSettings .ms-muted{color:#c6b9d1;font-size:12px}
    #marriageSettings .ms-status{padding:10px;border-radius:8px;background:#30283b;margin:10px 0}
    #marriageSettings .ms-clock{font-size:23px;font-weight:bold;letter-spacing:1px;color:#b9e6ff}
  `;
  document.head.appendChild(style);

  let db, root, started = false;

  function el(tag, attrs = {}, html = '') {
    const n = document.createElement(tag);
    Object.entries(attrs).forEach(([k,v]) => {
      if (k === 'class') n.className = v;
      else if (k === 'text') n.textContent = v;
      else n.setAttribute(k,v);
    });
    if (html) n.innerHTML = html;
    return n;
  }

  function field(parent, label, type, value='', name='') {
    const wrap = el('div');
    wrap.appendChild(el('label',{text:label}));
    const input = el('input',{type});
    if (value !== null && value !== undefined) input.value = value;
    if (name) input.name = name;
    wrap.appendChild(input);
    parent.appendChild(wrap);
    return input;
  }

  function status(message, error=false) {
    const box = root.querySelector('#msStatus');
    if (box) {
      box.textContent = message;
      box.style.color = error ? '#ff9a9a' : '#9ee5bb';
    }
  }

  async function saveSetting(key,value) {
    const {error} = await db.from('marriage_admin_settings').upsert({
      setting_key:key,
      setting_value:String(value),
      updated_at:new Date().toISOString()
    },{onConflict:'setting_key'});
    if (error) throw error;
  }

  async function loadSettings() {
    const {data,error} = await db.from('marriage_admin_settings').select('*');
    if (error) throw error;
    return Object.fromEntries((data || []).map(x => [x.setting_key,x.setting_value]));
  }

  function build() {
    if (document.getElementById('marriageSettings')) return;
    root = el('section',{id:'marriageSettings'});
    root.innerHTML = `
      <h2>⚙️ إعدادات قسم زواج بالحلال</h2>
      <div id="msStatus" class="ms-status">جاري تحميل الإعدادات...</div>
      <div class="ms-card">
        <h3>🕒 التوقيت والتحكم بالمواعيد</h3>
        <p class="ms-muted">اختر التاريخ والساعة بحرية. لا توجد مدة ثابتة مفروضة.</p>
        <div class="ms-grid">
          <div><label>التوقيت المعتمد في اللوحة</label><select id="msTimezone"><option value="Asia/Damascus">دمشق</option><option value="Europe/Amsterdam">أمستردام</option><option value="UTC">UTC</option></select></div>
          <div><label>ساعة اللوحة الآن</label><div class="ms-clock" id="msClock">--:--:--</div><div class="ms-muted" id="msClockDate"></div></div>
        </div>
        <div><label>مكان ظهور الساعة في الموقع</label><select id="msClockPosition"><option value="top">الشريط العلوي</option><option value="footer">أسفل الموقع</option><option value="hidden">إخفاء الساعة</option></select></div>
        <div><label><input id="msClockEnabled" type="checkbox" checked style="width:auto"> إظهار الساعة والتاريخ</label></div>
        <button class="ms-save" id="msSaveTime">حفظ التوقيت ومكان الساعة</button>
      </div>
      <div class="ms-card">
        <h3>🏷️ مكتبة الشارات</h3>
        <p class="ms-muted">هذه الشارات متاحة للاختيار عند تحرير الطلب. يمكنك اختيار أكثر من شارة.</p>
        <div class="ms-badges" id="msBadgeList"></div>
        <div class="ms-grid" style="margin-top:12px">
          <div><label>إضافة شارة جديدة</label><input id="msNewBadge" placeholder="اسم الشارة"></div>
          <div><label>رمز الشارة</label><input id="msNewEmoji" placeholder="مثلاً 💖"></div>
          <div><label>لون الشارة</label><input id="msNewColor" type="color" value="#b78bce"></div>
        </div>
        <button class="ms-blue" id="msAddBadge">إضافة للمكتبة</button>
        <button class="ms-save" id="msSaveBadges">حفظ مكتبة الشارات</button>
      </div>
      <div class="ms-card">
        <h3>💎 إنشاء باقة VIP</h3>
        <div class="ms-grid">
          <div><label>اسم الباقة</label><input id="msPackageName" placeholder="باقة مميزة"></div>
          <div><label>الجمهور الذي سيشاهد العروض</label><select id="msAudience"><option value="male">الرجال</option><option value="female">النساء</option></select></div>
          <div><label>مدة الباقة بالأيام (تقبل الكسور)</label><input id="msDuration" type="number" min="0.01" step="any" value="30"></div>
          <div><label>السعر</label><input id="msPrice" type="number" min="0" step="any" value="0"></div>
          <div><label>العملة</label><select id="msCurrency"><option value="SYP">ليرة سورية</option><option value="USD">دولار</option></select></div>
        </div>
        <button class="ms-save" id="msAddPackage">حفظ الباقة</button>
        <div id="msPackages"></div>
      </div>
      <div class="ms-card">
        <h3>🎯 حصص طلبات التعارف الشهرية</h3>
        <p class="ms-muted">تحديد مستقل لطلبات التعارف العادية وطلبات VIP. اترك الحقل فارغاً لإلغاء الحد وجعل الإرسال مفتوحاً، واكتب 0 لإيقاف هذه الفئة تماماً. الحد يطبق لكل عضو خلال الشهر الحالي.</p>
        <div class="ms-grid">
          <div><label>الحد الشهري للطلبات العادية لكل عضو</label><input id="msIntroQuotaFree" type="number" min="0" max="1000" step="1" placeholder="فارغ = بلا حد"></div>
          <div><label>الحد الشهري لطلبات VIP لكل عضو</label><input id="msIntroQuotaVip" type="number" min="0" max="1000" step="1" placeholder="فارغ = بلا حد"></div>
        </div>
        <button class="ms-save" id="msSaveIntroQuotas">حفظ حصص التعارف</button>
      </div>
      <div class="ms-card">
        <h3>📢 بنرات عروض الباقات</h3>
        <p class="ms-muted">إعلانات مستقلة للباقات، مع تحديد الجمهور واللون والحركة ومدة الظهور.</p>
        <input id="msBannerId" type="hidden">
        <div class="ms-grid">
          <div><label>عنوان البنر</label><input id="msBannerTitle" maxlength="90" placeholder="عرض خاص لفترة محدودة"></div>
          <div><label>الجمهور</label><select id="msBannerAudience"><option value="all">الجميع</option><option value="male">الرجال</option><option value="female">النساء</option></select></div>
          <div><label>اللون</label><input id="msBannerColor" type="color" value="#302044"></div>
          <div><label>طريقة العرض</label><select id="msBannerMode"><option value="static">ثابت</option><option value="carousel">متحرك</option></select></div>
          <div><label>بداية الظهور</label><input id="msBannerStart" type="datetime-local"></div>
          <div><label>نهاية الظهور</label><input id="msBannerEnd" type="datetime-local"></div>
        </div>
        <label><input id="msBannerActive" type="checkbox" checked style="width:auto"> تفعيل البنر</label>
        <label>رابط صورة البنر (اختياري)</label><input id="msBannerImage" type="url" placeholder="https://example.com/banner.jpg">
        <label>نص الإعلان</label><textarea id="msBannerText" rows="3" placeholder="اكتب تفاصيل العرض ومزايا الباقة"></textarea>
        <button class="ms-save" id="msSaveBanner">حفظ البنر</button>
        <button class="ms-red" id="msClearBanner" type="button">تفريغ الحقول</button>
        <div id="msBanners"></div>
      </div>
      <div class="ms-card">
        <h3>📅 مواعيد الطلبات</h3>
        <p class="ms-muted">أداة لتحديد موعد نشر أو انتهاء أو أرشفة طلب. اختر الطلب ثم احفظ المواعيد.</p>
        <label>الطلب</label><select id="msRequest"></select>
        <div class="ms-grid">
          <div><label>بداية النشر</label><input id="msStart" type="datetime-local"></div>
          <div><label>نهاية النشر والأرشفة</label><input id="msEnd" type="datetime-local"></div>
          <div><label>انتهاء تثبيت البنر</label><input id="msBannerEnd" type="datetime-local"></div>
        </div>
        <button class="ms-save" id="msSaveDates">حفظ مواعيد الطلب</button>
      </div>
    `;
    const dashboard = document.querySelector('#dashboard');
    if (dashboard) dashboard.appendChild(root);
    else document.body.appendChild(root);
    bind();
  }

  async function bind() {
    const settings = await loadSettings();
    let tz = settings.timezone || 'Asia/Damascus';
    root.querySelector('#msTimezone').value = tz;
    root.querySelector('#msClockPosition').value = settings.clock_position || 'top';
    root.querySelector('#msClockEnabled').checked = settings.clock_display !== 'false';

    const clock = () => {
      try {
        const now = new Date();
        const zone = root.querySelector('#msTimezone').value;
        root.querySelector('#msClock').textContent = new Intl.DateTimeFormat('ar-SY',{
          timeZone:zone,hour:'2-digit',minute:'2-digit',second:'2-digit',hour12:false
        }).format(now);
        root.querySelector('#msClockDate').textContent = new Intl.DateTimeFormat('ar-SY',{
          timeZone:zone,weekday:'short',day:'numeric',month:'long',year:'numeric'
        }).format(now);
      } catch (_) {}
    };
    clock();
    if (window.msClockTimer) clearInterval(window.msClockTimer);
    window.msClockTimer = setInterval(clock,1000);

    root.querySelector('#msIntroQuotaFree').value=settings.intro_quota_free_monthly ?? '';
    root.querySelector('#msIntroQuotaVip').value=settings.intro_quota_vip_monthly ?? '';
    root.querySelector('#msSaveIntroQuotas').onclick=async()=>{
      const free=root.querySelector('#msIntroQuotaFree').value.trim();
      const vip=root.querySelector('#msIntroQuotaVip').value.trim();
      const valid=value=>value===''||(Number.isInteger(Number(value))&&Number(value)>=0&&Number(value)<=1000);
      if(!valid(free)||!valid(vip))return status('أدخل أعداداً صحيحة من 0 إلى 1000، أو اترك الحقل فارغاً بلا حد.',true);
      const now=new Date().toISOString();
      const {error}=await db.from('marriage_admin_settings').upsert([
        {setting_key:'intro_quota_free_monthly',setting_value:free,updated_at:now},
        {setting_key:'intro_quota_vip_monthly',setting_value:vip,updated_at:now}
      ],{onConflict:'setting_key'});
      if(error)return status('تعذر حفظ الحصص: '+error.message,true);
      settings.intro_quota_free_monthly=free;
      settings.intro_quota_vip_monthly=vip;
      status('تم حفظ حصص طلبات التعارف الشهرية.');
    };

    let badgeData = [];
    try { badgeData = JSON.parse(settings.badges || 'null') || badges; }
    catch (_) { badgeData = badges; }

    function renderBadges() {
      const list = root.querySelector('#msBadgeList');
      list.replaceChildren();
      badgeData.forEach((b,i) => {
        const label = el('label',{class:'ms-badge'});
        const check = el('input',{type:'checkbox'});
        check.checked = true;
        label.append(check,el('span',{text:`${b[0]} ${b[1]}`}));
        const color = el('input',{type:'color'});
        color.value = b[2];
        color.style.width = '38px';
        color.style.padding = '2px';
        color.addEventListener('change',()=>b[2]=color.value);
        const del = el('button',{type:'button',class:'ms-red',text:'×'});
        del.addEventListener('click',()=>{badgeData.splice(i,1);renderBadges();});
        label.append(color,del);
        list.appendChild(label);
      });
    }
    renderBadges();

    root.querySelector('#msAddBadge').onclick = () => {
      const name = root.querySelector('#msNewBadge').value.trim();
      if (!name) return status('اكتب اسم الشارة أولاً',true);
      badgeData.push([
        root.querySelector('#msNewEmoji').value.trim() || '⭐',
        name,
        root.querySelector('#msNewColor').value
      ]);
      root.querySelector('#msNewBadge').value = '';
      root.querySelector('#msNewEmoji').value = '';
      renderBadges();
    };

    root.querySelector('#msSaveBadges').onclick = async () => {
      try {
        await saveSetting('badges',JSON.stringify(badgeData));
        status('تم حفظ مكتبة الشارات بنجاح');
      } catch(e) { status('خطأ حفظ الشارات: '+e.message,true); }
    };

    root.querySelector('#msSaveTime').onclick = async () => {
      try {
        const enabled = root.querySelector('#msClockEnabled').checked;
        const position = enabled ? root.querySelector('#msClockPosition').value : 'hidden';
        const now = new Date().toISOString();
        const values = [
          {setting_key:'timezone',setting_value:root.querySelector('#msTimezone').value,updated_at:now},
          {setting_key:'clock_display',setting_value:enabled?'true':'false',updated_at:now},
          {setting_key:'clock_position',setting_value:position,updated_at:now}
        ];
        const {error} = await db.from('marriage_admin_settings').upsert(values,{onConflict:'setting_key'});
        if(error) throw error;
        settings.timezone = values[0].setting_value;
        settings.clock_display = values[1].setting_value;
        settings.clock_position = values[2].setting_value;
        status('تم حفظ التوقيت ومكان ظهور الساعة في الموقع.');
      } catch(e) { status('تعذر حفظ إعدادات الساعة: '+e.message,true); }
    };

    async function loadPackages() {
      const box = root.querySelector('#msPackages');
      box.replaceChildren();
      const {data,error} = await db.from('marriage_vip_packages')
        .select('*').order('created_at',{ascending:false});
      if (error) throw error;
      (data || []).forEach(p => {
        const card = el('div',{class:'ms-card'});
        card.appendChild(el('strong',{text:p.name}));
        card.appendChild(el('p',{text:`${p.audience==='male'?'الرجال':'النساء'} • ${p.duration_days} يوم • ${p.price} ${p.currency} • ${p.active?'فعالة':'متوقفة'}`}));
        const toggle = el('button',{class:p.active?'ms-red':'ms-save',text:p.active?'إيقاف الباقة':'تفعيل الباقة'});
        toggle.onclick = async () => {
          const r = await db.from('marriage_vip_packages').update({active:!p.active}).eq('id',p.id);
          if (r.error) status(r.error.message,true);
          else { status('تم تحديث حالة الباقة'); loadPackages(); }
        };
        card.appendChild(toggle);
        box.appendChild(card);
      });
    }

    root.querySelector('#msAddPackage').onclick = async () => {
      const name = root.querySelector('#msPackageName').value.trim();
      const duration = Number(root.querySelector('#msDuration').value);
      const price = Number(root.querySelector('#msPrice').value);
      if (!name || !Number.isFinite(duration) || duration<=0 || !Number.isFinite(price) || price<0)
        return status('تأكد من اسم الباقة والمدة والسعر',true);
      const result = await db.from('marriage_vip_packages').insert({
        name,
        audience:root.querySelector('#msAudience').value,
        duration_days:duration,
        price,
        currency:root.querySelector('#msCurrency').value,
        active:true
      });
      if (result.error) status('تعذر إنشاء الباقة: '+result.error.message,true);
      else {
        status('تم إنشاء الباقة');
        root.querySelector('#msPackageName').value='';
        loadPackages();
      }
    };
    await loadPackages();

    let packageBanners = [];
    async function syncPublicBanner(banner) {
      const {error} = await db.from('marriage_public_banners').upsert({
        id:String(banner.id),title:banner.title,description:banner.description || '',
        image_url:banner.image_url || null,audience:banner.audience || 'all',
        color:banner.color || '#302044',mode:banner.mode || 'static',
        starts_at:banner.starts_at || null,ends_at:banner.ends_at || null,
        active:!!banner.active,updated_at:new Date().toISOString()
      },{onConflict:'id'});
      if (error) throw error;
    }
    async function removePublicBanner(id) {
      const {error} = await db.from('marriage_public_banners').delete().eq('id',String(id));
      if (error) throw error;
    }
    const bannerLocal = value => {
      if (!value) return '';
      const d = new Date(value);
      return new Date(d - d.getTimezoneOffset()*60000).toISOString().slice(0,16);
    };
    const bannerIso = id => root.querySelector('#'+id).value
      ? new Date(root.querySelector('#'+id).value).toISOString() : null;

    async function loadPackageBanners() {
      const {data,error} = await db.from('marriage_admin_settings')
        .select('setting_value').eq('setting_key','package_banners').maybeSingle();
      if (error) throw error;
      try {
        packageBanners = data?.setting_value ? JSON.parse(data.setting_value) : [];
      } catch (_) { packageBanners = []; }
      if (!Array.isArray(packageBanners)) packageBanners = [];

      const box = root.querySelector('#msBanners');
      box.replaceChildren();

      packageBanners.forEach((b,i) => {
        const card = el('div',{class:'ms-card'});
        card.appendChild(el('strong',{text:b.title || 'بنر بدون عنوان'}));
        card.appendChild(el('p',{class:'ms-muted',text:
          (b.audience==='male'?'للرجال':b.audience==='female'?'للنساء':'للجميع')+
          ' • '+(b.mode==='carousel'?'متحرك':'ثابت')+
          ' • '+(b.active?'مفعّل':'متوقف')+
          ' • '+(b.ends_at?'ينتهي '+new Date(b.ends_at).toLocaleString('ar'):'دون نهاية محددة')
        }));

        const edit = el('button',{class:'ms-blue',text:'تعديل'});
        edit.onclick = () => {
          root.querySelector('#msBannerId').value=b.id || '';
          root.querySelector('#msBannerTitle').value=b.title || '';
          root.querySelector('#msBannerText').value=b.description || '';
          root.querySelector('#msBannerImage').value=b.image_url || '';
          root.querySelector('#msBannerAudience').value=b.audience || 'all';
          root.querySelector('#msBannerColor').value=/^#[0-9a-f]{6}$/i.test(b.color||'')?b.color:'#302044';
          root.querySelector('#msBannerMode').value=b.mode || 'static';
          root.querySelector('#msBannerStart').value=bannerLocal(b.starts_at);
          root.querySelector('#msBannerEnd').value=bannerLocal(b.ends_at);
          root.querySelector('#msBannerActive').checked=!!b.active;
          root.querySelector('#msBannerTitle').scrollIntoView({behavior:'smooth',block:'center'});
        };

        const toggle = el('button',{class:'ms-red',text:b.active?'إيقاف':'تفعيل'});
        toggle.onclick = async () => {
          packageBanners[i].active = !packageBanners[i].active;
          try {
            await saveSetting('package_banners',JSON.stringify(packageBanners));
            await syncPublicBanner(packageBanners[i]);
            await loadPackageBanners();
            status('تم تحديث حالة البنر');
          } catch(e) { status(e.message,true); }
        };

        const del = el('button',{class:'ms-red',text:'حذف'});
        del.onclick = async () => {
          if (!confirm('حذف هذا البنر؟')) return;
          packageBanners.splice(i,1);
          try {
            await saveSetting('package_banners',JSON.stringify(packageBanners));
            await removePublicBanner(b.id);
            await loadPackageBanners();
            status('تم حذف البنر');
          } catch(e) { status(e.message,true); }
        };

        card.append(edit,toggle,del);
        box.appendChild(card);
      });

      if (!packageBanners.length)
        box.appendChild(el('p',{class:'ms-muted',text:'لا توجد بنرات باقات حالياً.'}));
    }

    function clearBannerForm() {
      ['msBannerId','msBannerTitle','msBannerText','msBannerImage','msBannerStart','msBannerEnd']
        .forEach(id=>root.querySelector('#'+id).value='');
      root.querySelector('#msBannerAudience').value='all';
      root.querySelector('#msBannerColor').value='#302044';
      root.querySelector('#msBannerMode').value='static';
      root.querySelector('#msBannerActive').checked=true;
    }

    root.querySelector('#msClearBanner').onclick=clearBannerForm;

    root.querySelector('#msSaveBanner').onclick=async () => {
      const id=root.querySelector('#msBannerId').value ||
        (crypto.randomUUID ? crypto.randomUUID() : 'banner-'+Date.now());
      const title=root.querySelector('#msBannerTitle').value.trim();
      const description=root.querySelector('#msBannerText').value.trim();
      const starts_at=bannerIso('msBannerStart');
      const ends_at=bannerIso('msBannerEnd');

      if (!title) return status('اكتب عنوان البنر أولاً',true);
      if (starts_at && ends_at && new Date(ends_at)<=new Date(starts_at))
        return status('تاريخ النهاية يجب أن يكون بعد البداية',true);

      const item={
        id,title,description,
        image_url:root.querySelector('#msBannerImage').value.trim(),
        audience:root.querySelector('#msBannerAudience').value,
        color:root.querySelector('#msBannerColor').value,
        mode:root.querySelector('#msBannerMode').value,
        starts_at,ends_at,
        active:root.querySelector('#msBannerActive').checked,
        updated_at:new Date().toISOString()
      };

      const at=packageBanners.findIndex(x=>x.id===id);
      if (at>=0) packageBanners[at]=item;
      else packageBanners.unshift(item);

      try {
        await saveSetting('package_banners',JSON.stringify(packageBanners));
        await syncPublicBanner(item);
        await loadPackageBanners();
        clearBannerForm();
        status('تم حفظ بنر الباقة');
      } catch(e) { status('تعذر حفظ البنر: '+e.message,true); }
    };

    await loadPackageBanners();

    async function loadRequests() {
      const select = root.querySelector('#msRequest');
      const {data,error} = await db.from('marriage_requests')
        .select('id,gender,age,job,city,starts_at,ends_at,banner_until')
        .order('created_at',{ascending:false});
      if (error) throw error;
      select.replaceChildren();
      (data || []).forEach(r => {
        const opt = el('option',{value:r.id});
        opt.textContent = `${r.gender==='male'?'رجل':'امرأة'} • ${r.age || ''} • ${r.job || ''} • ${r.city || ''}`;
        opt.dataset.start = r.starts_at || '';
        opt.dataset.end = r.ends_at || '';
        opt.dataset.banner = r.banner_until || '';
        select.appendChild(opt);
      });
      function fill() {
        const o = select.selectedOptions[0];
        if (!o) return;
        const local = v => v ? new Date(v).toISOString().slice(0,16) : '';
        root.querySelector('#msStart').value=local(o.dataset.start);
        root.querySelector('#msEnd').value=local(o.dataset.end);
        root.querySelector('#msBannerEnd').value=local(o.dataset.banner);
      }
      select.onchange=fill;
      fill();
    }
    await loadRequests();

    root.querySelector('#msSaveDates').onclick = async () => {
      const id = root.querySelector('#msRequest').value;
      if (!id) return status('لا يوجد طلب محدد',true);
      const start = root.querySelector('#msStart').value;
      const end = root.querySelector('#msEnd').value;
      const banner = root.querySelector('#msBannerEnd').value;
      if (start && end && new Date(end)<=new Date(start))
        return status('موعد النهاية يجب أن يكون بعد البداية',true);
      const update = {
        starts_at:start?new Date(start).toISOString():null,
        ends_at:end?new Date(end).toISOString():null,
        banner_until:banner?new Date(banner).toISOString():null,
        archived_at:null,
        is_published:true,
        updated_at:new Date().toISOString()
      };
      const {error} = await db.from('marriage_requests').update(update).eq('id',id);
      if (error) status('تعذر حفظ المواعيد: '+error.message,true);
      else status('تم حفظ مواعيد الطلب وتفعيل نشره');
    };
    status('تم تحميل إعدادات الزواج');
  }

  async function start() {
    if (started || !window.supabase) return;
    const dashboard = document.querySelector('#dashboard');
    if (!dashboard) return;
    const client = window.supabase.createClient(URL,KEY);
    const {data:{session}} = await client.auth.getSession();
    if (!session) return;
    const {data:admins,error} = await client.from('marriage_admins')
      .select('*').eq('user_id',session.user.id).limit(1);
    if (error || !admins || !admins.length) return;
    db=client;
    started=true;
    build();
  }

  const watch = new MutationObserver(() => {
    if (!started) start().catch(e => console.error('Marriage settings:',e));
  });
  watch.observe(document.body,{childList:true,subtree:true,attributes:true});
  start().catch(e => console.error('Marriage settings:',e));
})();
