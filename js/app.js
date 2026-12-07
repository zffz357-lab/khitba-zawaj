const SUPABASE_URL = 'https://wjqconzpvuzmnmzsyebw.supabase.co';
const SUPABASE_KEY = 'sb_publishable_cvNBkrL518XOoQh_zcJIdA_iVvCpEkF';
const WA_NUMBER = '963932054064';

let marriageDB = null;
let marriageUser = null;
let marriageMember = null;
let currentCategory = 'free';
let currentRequests = [];
let authMode = 'register';

function normalizePhone(phone) {
  const arabic = '٠١٢٣٤٥٦٧٨٩';
  const persian = '۰۱۲۳۴۵۶۷۸۹';
  return String(phone || '')
    .replace(/[٠-٩]/g, d => String(arabic.indexOf(d)))
    .replace(/[۰-۹]/g, d => String(persian.indexOf(d)))
    .replace(/\D/g, '');
}

function phoneEmail(phone) {
  const digits = normalizePhone(phone);
  return 'u' + digits + '@example.com';
}

function authMessage(message, error = false) {
  let box = document.getElementById('marriageAuthMessage');
  if (!box) {
    box = document.createElement('div');
    box.id = 'marriageAuthMessage';
    box.className = 'notice';
    document.querySelector('#loginModal > form').appendChild(box);
  }
  box.textContent = message;
  box.style.display = 'block';
  box.style.border = error ? '1px solid #d9534f' : '1px solid #2c9b70';
}

function setAuthMode(mode) {
  authMode = mode;
  const form = document.querySelector('#loginModal > form');
  const submit = form.querySelector('[type="submit"]');
  const radios = form.querySelectorAll('input[name="gender"]');
  const ageCheck = form.querySelector('input[type="checkbox"]');

  submit.textContent = mode === 'register' ? 'إنشاء الحساب' : 'دخول إلى حسابي';
  radios.forEach(x => {
    x.required = mode === 'register';
    x.disabled = mode !== 'register';
  });
  ageCheck.required = mode === 'register';
  ageCheck.disabled = mode !== 'register';

  const genderTitle = form.querySelector('.gender-options')?.previousElementSibling;
  if (genderTitle) genderTitle.hidden = mode !== 'register';
  const genderOptions = form.querySelector('.gender-options');
  if (genderOptions) genderOptions.hidden = mode !== 'register';
  const ageLine = ageCheck.closest('.check-line');
  if (ageLine) ageLine.hidden = mode !== 'register';

  let toggle = document.getElementById('authModeToggle');
  if (!toggle) {
    toggle = document.createElement('button');
    toggle.type = 'button';
    toggle.id = 'authModeToggle';
    toggle.className = 'ghost-btn';
    submit.after(toggle);
    toggle.addEventListener('click', () =>
      setAuthMode(authMode === 'register' ? 'login' : 'register'));
  }
  toggle.textContent = mode === 'register'
    ? 'لدي حساب سابق — تسجيل الدخول'
    : 'إنشاء حساب جديد';

  const notice = form.querySelector('.notice');
  if (notice) notice.textContent = mode === 'register'
    ? 'التسجيل برقم الهاتف وكلمة المرور دون رسائل تحقق. التفعيل بعد موافقة الإدارة.'
    : 'أدخل رقم الهاتف وكلمة المرور اللذين سجلت بهما.';
}

function marriageDeviceId() {
  const key = '5edma_marriage_device_id';
  let id = localStorage.getItem(key);

  if (!id) {
    const bytes = new Uint8Array(24);
    if (window.crypto && window.crypto.getRandomValues) {
      window.crypto.getRandomValues(bytes);
      id = 'device_' + Array.from(bytes, b => b.toString(16).padStart(2, '0')).join('');
    } else {
      id = 'device_' + Date.now().toString(36) + Math.random().toString(36).slice(2) + Math.random().toString(36).slice(2);
    }
    localStorage.setItem(key, id);
  }

  return id;
}

async function submitAuth(event) {
  event.preventDefault();
  if (!marriageDB) return authMessage('تعذر الاتصال بقاعدة البيانات.', true);

  const phone = normalizePhone(document.getElementById('phone').value);
  const password = document.getElementById('password').value;
  if (!/^09\d{8}$/.test(phone))
    return authMessage('رقم الهاتف يجب أن يتكون من 10 أرقام ويبدأ بـ 09.', true);
  if (password.length < 6)
    return authMessage('كلمة المرور يجب ألا تقل عن 6 أحرف.', true);

  const submit = document.querySelector('#loginModal [type="submit"]');
  submit.disabled = true;

  try {
    if (authMode === 'register') {
      const gender = document.querySelector('input[name="gender"]:checked')?.value;
      const adult = document.querySelector('#loginModal input[type="checkbox"]').checked;
      if (!gender || !adult)
        throw new Error('حدد الجنس وأكد أن عمرك 18 عاماً أو أكثر.');

      const deviceId = marriageDeviceId();
      const {data:available, error:availabilityError} = await marriageDB
        .rpc('marriage_legacy_device_available', {p_device_id:deviceId,p_phone:phone});

      if (availabilityError) throw availabilityError;
      if (available !== true)
        throw new Error('هذا الجهاز سبق أن سُجّل منه حساب. لا يمكن إنشاء حساب إضافي.');

      const {data,error} = await marriageDB.auth.signUp({
        email: phoneEmail(phone), password
      });
      if (error) throw error;
      if (!data.session)
        throw new Error('يجب تعطيل Confirm email من إعدادات Supabase Auth أولاً.');

      const {data:deviceClaimed, error:deviceClaimError} = await marriageDB
        .rpc('marriage_claim_device', {p_device_id:deviceId});

      if (deviceClaimError) throw deviceClaimError;
      if (deviceClaimed !== true) {
        await marriageDB.auth.signOut();
        throw new Error('تعذر ربط هذا الجهاز بالحساب. تواصل مع الإدارة قبل إعادة المحاولة.');
      }

      const {error:memberError} = await marriageDB.from('marriage_members').insert({
        user_id:data.user.id, phone, gender, status:'pending'
      });
      if (memberError) throw memberError;

      const {data:restoredMember,error:restoredMemberError} = await marriageDB
        .from('marriage_members').select('phone,gender,status')
        .eq('user_id',data.user.id).single();
      if (restoredMemberError) throw restoredMemberError;
      marriageUser = data.user;
      marriageMember = restoredMember;
      updateLoginButton();
      if (restoredMember.status === 'approved') {
        authMessage('تم استعادة عضويتك السابقة بنجاح. أهلاً بعودتك.');
        await loadMarriageProfile();
        await loadFeed(currentCategory);
      } else {
        authMessage('تم إنشاء الحساب. حسابك بانتظار موافقة الإدارة.');
      }
      return;
    }

    const {data,error} = await marriageDB.auth.signInWithPassword({
      email:phoneEmail(phone), password
    });
    if (error) throw error;

    // ربط الجهاز بالحساب عند أول دخول؛ لا نمنع دخول الحساب القديم إذا كان الجهاز مربوطاً بحساب آخر.
    const {error:deviceClaimError} = await marriageDB
      .rpc('marriage_claim_device', {p_device_id:marriageDeviceId()});
    if (deviceClaimError) console.warn('تعذر تسجيل ربط الجهاز:', deviceClaimError.message);

    const {data:member,error:memberError} = await marriageDB
      .from('marriage_members').select('phone,gender,status')
      .eq('user_id',data.user.id).maybeSingle();
    if (memberError) throw memberError;
    if (!member) {
      await marriageDB.auth.signOut();
      throw new Error('ملف العضوية غير موجود. تواصل مع الإدارة.');
    }

    marriageUser = data.user;
    marriageMember = member;
    updateLoginButton();

    if (member.status !== 'approved') {
      const messages = {
        pending:'حسابك بانتظار موافقة الإدارة.',
        rejected:'لم تتم الموافقة على عضويتك. تواصل مع الإدارة.',
        suspended:'حسابك موقوف حالياً. تواصل مع الإدارة.'
      };
      authMessage(messages[member.status] || 'الحساب غير مفعل.', true);
      return;
    }

    authMessage('أهلاً بك، تم تسجيل الدخول.');
    updateLoginButton();
    await loadFeed(currentCategory);
    setTimeout(() => closeModal('loginModal'), 900);
  } catch (e) {
    authMessage(e.message || 'حدث خطأ أثناء التسجيل.', true);
  } finally {
    submit.disabled = false;
  }
}

function updateLoginButton() {
  const btn = document.querySelector('.login-btn');
  if (btn) btn.textContent = marriageMember
    ? (marriageMember.status === 'approved' ? 'حسابي' : 'حالة العضوية')
    : 'دخول / حساب جديد';

  let logout = document.getElementById('marriageLogoutBtn');
  if (!logout && btn) {
    logout = document.createElement('button');
    logout.type = 'button';
    logout.id = 'marriageLogoutBtn';
    logout.className = 'ghost-btn';
    logout.textContent = 'تسجيل الخروج';
    logout.addEventListener('click', logoutMarriageAccount);
    btn.after(logout);
  }
  if (logout) logout.hidden = !marriageUser;

  let profileBtn = document.getElementById('marriageProfileBtn');
  if (!profileBtn && btn) {
    profileBtn = document.createElement('button');
    profileBtn.type = 'button';
    profileBtn.id = 'marriageProfileBtn';
    profileBtn.className = 'ghost-btn';
    profileBtn.textContent = 'إعدادات حسابي';
    profileBtn.addEventListener('click', openMarriageProfile);
    btn.after(profileBtn);
  }
  if (profileBtn) profileBtn.hidden =
    !marriageUser || !marriageMember || marriageMember.status !== 'approved';
}


const marriageAvatars = {
  female: ['👩🏻','👩🏼','👩🏽‍🦱','🧕🏻','🧕🏽'],
  male: ['👨🏻','👨🏽‍🦱','🧑🏻','🧔🏻','👨🏼']
};
let marriageProfile = null;

async function loadMarriageProfile() {
  if (!marriageDB || !marriageUser) return;
  const {data,error} = await marriageDB.from('marriage_member_profiles')
    .select('nickname,avatar')
    .eq('user_id',marriageUser.id)
    .maybeSingle();
  if (error) {
    console.warn('تعذر تحميل الاسم المستعار',error.message);
    return;
  }
  marriageProfile = data || null;
}

async function openMarriageProfile() {
  if (!marriageUser || !marriageMember || marriageMember.status !== 'approved') {
    openModal('loginModal');
    return;
  }
  await loadMarriageProfile();

  const form = document.getElementById('marriageProfileForm');
  if (!form) return;
  form.elements.nickname.value = marriageProfile?.nickname || '';

  const choices = marriageAvatars[marriageMember.gender] || [];
  const selected = marriageProfile?.avatar || choices[0];
  document.getElementById('marriageAvatarChoices').innerHTML = choices.map((avatar,index) => `
    <label class="marriage-avatar-choice">
      <input type="radio" name="avatar" value="${avatar}" ${avatar===selected?'checked':''} required>
      <span>${avatar}</span>
    </label>
  `).join('');

  const message = document.getElementById('marriageProfileMessage');
  message.textContent = 'هذا الاسم المستعار سيظهر على بطاقتك عند نشر طلبك. لا يظهر اسمك الحقيقي أو رقم هاتفك.';
  message.className = 'notice';
  document.getElementById('marriageProfileModal').classList.add('show');
}

async function saveMarriageProfile(event) {
  event.preventDefault();
  if (!marriageUser || !marriageMember || marriageMember.status !== 'approved') return;

  const form = event.target;
  const nickname = form.elements.nickname.value.trim();
  const avatar = form.elements.avatar.value;
  const allowed = marriageAvatars[marriageMember.gender] || [];

  if (nickname.length < 2 || nickname.length > 24) {
    document.getElementById('marriageProfileMessage').textContent =
      'الاسم المستعار يجب أن يكون بين حرفين و24 حرفاً.';
    return;
  }
  if (!allowed.includes(avatar)) {
    document.getElementById('marriageProfileMessage').textContent =
      'اختر رمزاً مناسباً لنوع حسابك.';
    return;
  }

  const button = form.querySelector('[type="submit"]');
  button.disabled = true;
  button.textContent = 'جارٍ الحفظ...';

  const {error} = await marriageDB.from('marriage_member_profiles').upsert({
    user_id: marriageUser.id,
    nickname,
    avatar,
    updated_at: new Date().toISOString()
  }, {onConflict:'user_id'});

  button.disabled = false;
  button.textContent = 'حفظ التعديلات';

  const message = document.getElementById('marriageProfileMessage');
  if (error) {
    message.textContent = 'تعذر الحفظ: ' + error.message;
    message.className = 'notice profile-error';
    return;
  }

  marriageProfile = {nickname,avatar};
  message.textContent = 'تم حفظ اسمك المستعار والرمز بنجاح.';
  message.className = 'notice profile-success';
  setTimeout(() => closeModal('marriageProfileModal'), 900);
}

async function logoutMarriageAccount() {
  if (!marriageDB || !marriageUser) return;
  const btn = document.getElementById('marriageLogoutBtn');
  if (btn) btn.disabled = true;
  try {
    const {error} = await marriageDB.auth.signOut();
    if (error) throw error;
    marriageUser = null;
    marriageMember = null;
    updateLoginButton();
    closeModal('loginModal');
    location.reload();
  } catch (e) {
    authMessage(e.message || 'تعذر تسجيل الخروج.', true);
    if (btn) btn.disabled = false;
  }
}

function openModal(id) {
  if (id === 'loginModal') {
    setAuthMode('login');
    if (marriageMember) {
      const messages = {
        approved: 'أنت مسجل الدخول بالفعل.',
        pending: 'حسابك بانتظار موافقة الإدارة.',
        rejected: 'لم تتم الموافقة على عضويتك. تواصل مع الإدارة.',
        suspended: 'حسابك موقوف حالياً. تواصل مع الإدارة.'
      };
      authMessage(messages[marriageMember.status] || 'حالة عضويتك غير مفعلة.', marriageMember.status !== 'approved');
    }
  }
  if ((id === 'requestModal' || id === 'vipModal') &&
      (!marriageMember || marriageMember.status !== 'approved')) {
    document.getElementById('loginModal').classList.add('show');
    authMessage('هذا الخيار متاح بعد التسجيل وموافقة الإدارة.');
    return;
  }
  document.getElementById(id)?.classList.add('show');
}
function closeModal(id) {
  document.getElementById(id)?.classList.remove('show');
}

function selectCategory(category) {
  if (!marriageMember || marriageMember.status !== 'approved') {
    openModal('loginModal');
    authMessage('سجّل في قسم الزواج وانتظر موافقة الإدارة لتصفح الطلبات.');
    return;
  }
  currentCategory = category;
  loadFeed(category);
  document.getElementById('listSection').scrollIntoView({behavior:'smooth'});
}

function categoryConfig(category) {
  if (category === 'women') return {
    gender:'female', type:'VIP', title:'عروض النساء VIP'
  };
  if (category === 'men') return {
    gender:'male', type:'VIP', title:'عروض الرجال VIP'
  };
  return {gender:'male',type:'عادي',title:'طلبات الزواج العادية'};
}

function visitorToken() {
  const key = '5edma_marriage_visitor';
  let token = localStorage.getItem(key);
  if (!token) {
    token = crypto.randomUUID
      ? crypto.randomUUID()
      : 'v-' + Date.now() + '-' + Math.random().toString(36).slice(2);
    localStorage.setItem(key,token);
  }
  return token;
}

async function loadFeed(category) {
  if (!marriageMember || marriageMember.status !== 'approved') return;

  const cfg = categoryConfig(category);
  document.getElementById('sectionTitle').textContent = cfg.title;
  const box = document.getElementById('offerCards');
  box.innerHTML = '<div class="notice">جارٍ تحميل الطلبات...</div>';

  const fields = [
    'id','member_id','gender','age','job','city','religion',
    'preferred_religion','age_from','age_to','about','partner',
    'contact_method','financial_level','request_type','admin_badge',
    'badge_color','card_theme','banner_mode','banner_priority','banner_enabled',
    'banner_until','starts_at','ends_at','created_at'
  ].join(',');

  const {data,error} = await marriageDB.from('marriage_requests')
    .select(fields)
    .eq('is_published',true)
    .eq('gender',cfg.gender)
    .eq('request_type',cfg.type)
    .order('banner_priority',{ascending:false})
    .order('created_at',{ascending:false});

  if (error) {
    box.innerHTML = '<div class="notice">تعذر تحميل الطلبات: ' +
      escapeHTML(error.message) + '</div>';
    return;
  }

  currentRequests = data || [];
  const now = Date.now();
  currentRequests = currentRequests.filter(r =>
    (!r.starts_at || new Date(r.starts_at).getTime() <= now) &&
    (!r.ends_at || new Date(r.ends_at).getTime() > now)
  );

  if (!currentRequests.length) {
    currentRequests = getMarriageDemoRequests(category);
    box.innerHTML = currentRequests.map(renderMarriageDemoCard).join('');
    document.getElementById('emptyMessage').hidden = true;
    document.getElementById('resultCount').textContent =
      currentRequests.length + ' بطاقات تجريبية';
    await renderBanners([],marriageMember.gender);
    applyFilters();
    return;
  }

  document.getElementById('emptyMessage').hidden = true;
  document.getElementById('resultCount').textContent =
    currentRequests.length + ' طلب';

  const cards = await Promise.all(currentRequests.map(renderRequestCard));
  box.innerHTML = cards.join('');
  await renderBanners(currentRequests,marriageMember.gender);
  applyFilters();
}


const marriageDemoLikes = Object.create(null);

function getMarriageDemoRequests(category) {
  const demos = [
    {
      id:'demo-man-free', gender:'male', request_type:'عادي', age:32,
      city:'دمشق', job:'مهندس مدني', financial_level:'متوسط',
      religion:'مسلم', preferred_religion:'لا مانع من التفاهم',
      age_from:25, age_to:32,
      about:'شاب جاد وهادئ، أقدّر الحياة الأسرية والاستقرار والاحترام المتبادل. أعمل وأعتمد على نفسي وأبحث عن ارتباط رسمي مبني على الصراحة.',
      partner:'أبحث عن فتاة خلوقة وواعية، تقدّر الحياة الزوجية وتحب بناء أسرة مستقرة.',
      contact_method:'عن طريق إدارة البرنامج'
    },
    {
      id:'demo-man-vip', gender:'male', request_type:'VIP', age:35,
      city:'حلب', job:'صاحب شركة', financial_level:'غني',
      religion:'مسلم', preferred_religion:'يفضل التوافق',
      age_from:24, age_to:31,
      about:'شخص عملي وطموح، أبحث عن زواج جاد وتفاهم طويل الأمد. أحب الوضوح والاحترام وأقدّر الخصوصية.',
      partner:'فتاة ناضجة وخلوقة، تهتم بالتفاهم والاستقرار وتكوين أسرة.',
      contact_method:'عن طريق إدارة البرنامج'
    },
    {
      id:'demo-woman-vip', gender:'female', request_type:'VIP', age:28,
      city:'اللاذقية', job:'مدرّسة', financial_level:'متوسط',
      religion:'مسلمة', preferred_religion:'التفاهم أهم من الاختلاف',
      age_from:30, age_to:38,
      about:'فتاة هادئة ومتعلمة، أحب القراءة والأجواء العائلية، وأبحث عن شريك حياة جاد يقدّر الاحترام والمودة.',
      partner:'رجل صادق ومسؤول، واضح في نواياه، ومستعد لتأسيس أسرة قائمة على المودة والاحترام.',
      contact_method:'عن طريق ولي الأمر'
    }
  ];

  return demos.filter(r =>
    category === 'women' ? r.gender === 'female' && r.request_type === 'VIP' :
    category === 'men' ? r.gender === 'male' && r.request_type === 'VIP' :
    r.gender === 'male' && r.request_type === 'عادي'
  );
}

function renderMarriageDemoCard(r) {
  const vip = r.request_type === 'VIP';
  const theme = vip
    ? (r.gender === 'female' ? 'women-vip' : 'men-vip')
    : 'free-offer';
  const avatar = r.gender === 'female' ? '👩🏻' : '👨🏻';
  const count = marriageDemoLikes[r.id] || 0;

  return `<article class="offer-card real-offer demo-offer ${theme}"
    data-city="${escapeHTML(r.city)}" data-age="${r.age}"
    data-job="${escapeHTML(r.job)}">
    <div class="demo-ribbon">بطاقة تجريبية — ليست إعلاناً حقيقياً</div>
    <div class="offer-top">
      <div class="avatar">${avatar}</div>
      <div class="offer-info">
        <span class="offer-kind">${vip ? '✦ عرض VIP تجريبي' : 'طلب زواج تجريبي'}</span>
        <h3>${r.gender === 'female' ? 'عضوة تجريبية' : 'عضو تجريبي'} · ${r.age} سنة</h3>
        <p>${escapeHTML(r.city)} · ${escapeHTML(r.job)}</p>
      </div>
    </div>
    <div class="offer-details offer-preview">
      <p>${escapeHTML(r.about.slice(0,125))}…</p>
    </div>
    <div class="offer-footer">
      <button class="details-button" onclick="openRequestDetails('${r.id}')">عرض التفاصيل كاملة ←</button>
      <button class="like-button ${count ? 'liked' : ''}"
        onclick="toggleMarriageDemoLike('${r.id}')">
        ${count ? '♥' : '♡'} <span>${count}</span> إعجاب تجريبي
      </button>
    </div>
  </article>`;
}

function toggleMarriageDemoLike(id) {
  marriageDemoLikes[id] = marriageDemoLikes[id] ? 0 : 1;
  document.getElementById('offerCards').innerHTML =
    currentRequests.map(renderMarriageDemoCard).join('');
  applyFilters();
}

async function renderRequestCard(r) {
  const [likesResult,likedResult] = await Promise.all([
    marriageDB.rpc('marriage_request_like_count',{p_request_id:r.id}),
    marriageDB.rpc('marriage_user_liked_request',{p_request_id:r.id})
  ]);

  const likes = Number(likesResult.data || 0);
  const liked = likedResult.data === true;
  const owner = marriageUser && r.member_id === marriageUser.id;

  if (!owner) {
    marriageDB.rpc('marriage_record_request_view',{
      p_request_id:r.id,
      p_visitor_token:visitorToken()
    }).then(({error}) => {
      if (error) console.warn('تعذر تسجيل المشاهدة',error.message);
    });
  }

  let privateStats = '';
  if (owner) {
    const {data} = await marriageDB.rpc(
      'marriage_request_private_stats',{p_request_id:r.id}
    );
    const stats = Array.isArray(data) ? data[0] : data;
    if (stats) privateStats =
      `<span class="owner-stats">مشاهداتك: ${Number(stats.views_count||0)}</span>`;
  }

  const vip = r.request_type === 'VIP';
  const theme = vip
    ? (r.gender === 'female' ? 'women-vip' : 'men-vip')
    : 'free-offer';

  let publicProfile = null;
  if (r.member_id) {
    const {data} = await marriageDB.from('marriage_member_profiles')
      .select('nickname,avatar')
      .eq('user_id',r.member_id)
      .maybeSingle();
    publicProfile = data || null;
  }
  const displayName = publicProfile?.nickname
    ? escapeHTML(publicProfile.nickname)
    : (r.gender === 'female' ? 'عضوة' : 'عضو');
  const displayAvatar = publicProfile?.avatar ||
    (r.gender === 'female' ? '♀' : '♂');

  return `<article class="offer-card real-offer ${theme}" data-city="${escapeHTML(r.city||'')}"
    data-age="${r.age}" data-job="${escapeHTML(r.job||'')}">
    <div class="offer-top">
      <div class="avatar">${displayAvatar}</div>
      <div class="offer-info">
        <span class="offer-kind">${vip?'✦ عرض VIP':'طلب زواج عادي'}</span>
        <h3>${displayName} · ${r.age} سنة</h3>
        <p>${escapeHTML(r.city||'')} · ${escapeHTML(r.job||'')}</p>
      </div>
      ${renderAdminBadges(r)}
    </div>
    <div class="offer-details offer-preview">
      <p>${escapeHTML((r.about||'').slice(0,125))}${(r.about||'').length>125?'…':''}</p>
    </div>
    <div class="offer-footer">
      <button class="details-button" onclick="openRequestDetails('${r.id}')">عرض التفاصيل كاملة ←</button>
      <button class="like-button ${liked?'liked':''}" onclick="toggleLike('${r.id}')">
        ${liked?'♥':'♡'} <span>${likes}</span> إعجاب
      </button>
      ${privateStats}
      <span class="private-hint">♡ التفاعل بدون إظهار هويتك</span>
    </div>
  </article>`;
}


function openRequestDetails(id) {
  const r = currentRequests.find(item => String(item.id) === String(id));
  if (!r) return;

  let modal = document.getElementById('requestDetailsModal');
  if (!modal) {
    modal = document.createElement('div');
    modal.id = 'requestDetailsModal';
    modal.className = 'modal-backdrop';
    document.body.appendChild(modal);
  }

  const row = (label, value) => value
    ? `<div class="detail-row"><b>${label}</b><span>${escapeHTML(String(value))}</span></div>`
    : '';

  const ageRange = r.age_from || r.age_to
    ? `${r.age_from || 'غير محدد'} إلى ${r.age_to || 'غير محدد'}`
    : '';

  const genderLabel = r.gender === 'female' ? 'امرأة' : 'رجل';
  const typeLabel = r.request_type === 'VIP' ? 'عرض VIP مميز' : 'طلب زواج عادي';

  modal.innerHTML = `
    <article class="modal request-details-modal">
      <button type="button" class="close" onclick="closeModal('requestDetailsModal')">×</button>
      <div class="modal-symbol">${r.gender === 'female' ? '♀' : '♂'}</div>
      <span class="details-type">${escapeHTML(typeLabel)}</span>
      <h2>${r.gender === 'female' ? 'طلب تعارف جاد' : 'طلب زواج جاد'}</h2>
      <p class="details-subtitle">معلومات الطلب المنشور والمعتمد من إدارة خدمة</p>

      <div class="details-profile-head">
        <div class="details-avatar">${r.gender === 'female' ? '♀' : '♂'}</div>
        <div>
          <strong>${r.age} سنة</strong>
          <small>${escapeHTML(r.city || '')} · ${escapeHTML(r.job || '')}</small>
        </div>
      </div>

      <div class="details-group">
        <h3>معلومات صاحب الطلب</h3>
        ${row('الجنس', genderLabel)}
        ${row('العمر', `${r.age} سنة`)}
        ${row('المدينة', r.city)}
        ${row('المهنة', r.job)}
        ${row('الوضع المادي', r.financial_level)}
        ${row('الطائفة', r.religion)}
      </div>

      <div class="details-group">
        <h3>مواصفات الشريك المطلوب</h3>
        ${row('الطائفة المطلوبة', r.preferred_religion)}
        ${row('العمر المطلوب', ageRange)}
        <div class="details-paragraph">
          <b>نبذة عن صاحب الطلب</b>
          <p>${escapeHTML(r.about || 'لم تتم إضافة نبذة.')}</p>
        </div>
        <div class="details-paragraph">
          <b>مواصفات الشريك المطلوب</b>
          <p>${escapeHTML(r.partner || 'لم تتم إضافة مواصفات.')}</p>
        </div>
      </div>

      <div class="details-privacy">
        🔒 الاسم الحقيقي ورقم الهاتف غير معروضين حفاظاً على الخصوصية.
        ${r.contact_method ? `<p>طريقة التواصل المحددة: ${escapeHTML(r.contact_method)}</p>` : ''}
      </div>
      <button type="button" class="primary-btn full" onclick="closeModal('requestDetailsModal')">إغلاق التفاصيل</button>
    </article>
  `;

  modal.classList.add('show');
}

async function toggleLike(id) {
  if (!marriageMember || marriageMember.status !== 'approved') {
    openModal('loginModal'); return;
  }
  const {error} = await marriageDB.rpc('marriage_toggle_like',{p_request_id:id});
  if (error) {
    alert('تعذر تسجيل الإعجاب: '+error.message);
    return;
  }
  await loadFeed(currentCategory);
}

async function renderBanners(requests,viewerGender) {
  let wrap=document.getElementById('featuredBanners');
  if(!wrap){
    wrap=document.createElement('div');
    wrap.id='featuredBanners';
    wrap.className='featured-banners';
    const section=document.getElementById('listSection');
    section.insertBefore(wrap,section.querySelector('.filters'));
  }

  const now=Date.now();
  const requestBanners=requests.filter(r=>
    r.banner_enabled===true &&
    r.banner_mode && r.banner_mode!=='none' &&
    (!r.banner_until || new Date(r.banner_until).getTime()>now)
  ).sort((a,b)=>(Number(b.banner_priority)||0)-(Number(a.banner_priority)||0));

  let packageBanners=[];
  const {data,error}=await marriageDB.from('marriage_admin_settings')
    .select('setting_value')
    .eq('setting_key','package_banners')
    .maybeSingle();

  if(!error && data?.setting_value){
    try { packageBanners=JSON.parse(data.setting_value); }
    catch(_) { packageBanners=[]; }
  }

  if(!Array.isArray(packageBanners)) packageBanners=[];

  packageBanners=packageBanners.filter(b=>
    (b.audience==='all' || b.audience===viewerGender) &&
    b.active===true &&
    (!b.starts_at || new Date(b.starts_at).getTime()<=now) &&
    (!b.ends_at || new Date(b.ends_at).getTime()>now)
  );

  const packageHtml=packageBanners.map(b=>`
    <div class="featured-banner package-featured-banner ${b.mode==='carousel'?'banner-moving':''}"
      style="--banner-color:${safeColor(b.color)};background:linear-gradient(115deg,${safeColor(b.color)},#171421);color:#fff">
      <span>💎 عرض باقة</span>
      <b>${escapeHTML(b.title||'عرض خاص')}</b>
      ${b.description?'<small>'+escapeHTML(b.description)+'</small>':''}
      <button type="button" style="margin-top:10px;padding:9px 15px;border:0;border-radius:10px;background:#fff;color:#302044;font-weight:bold"
        onclick="openModal('vipModal')">اكتشف باقات VIP ←</button>
    </div>
  `).join('');

  const requestHtml=requestBanners.map(r=>`
    <div class="featured-banner ${r.banner_mode==='carousel'?'banner-moving':''}"
      style="--banner-color:${safeColor(r.badge_color)}">
      ${renderAdminBadges(r)||'<span>✦ عرض مميز</span>'}
      <b>${r.gender==='female'?'عرض نسائي مميز':'عرض رجالي مميز'} · ${r.age} سنة</b>
      <small>${escapeHTML(r.city||'')} · ${escapeHTML(r.job||'')}</small>
    </div>
  `).join('');

  wrap.innerHTML=packageHtml+requestHtml;
}


function renderAdminBadges(request) {
  if (!request.admin_badge) return '';
  let badges = [];
  try {
    const parsed = JSON.parse(request.admin_badge);
    if (Array.isArray(parsed)) {
      badges = parsed.map(b => Array.isArray(b)
        ? {emoji:b[0]||'⭐',label:b[1]||'',color:b[2]}
        : {emoji:b.emoji||'⭐',label:b.label||'',color:b.color}
      ).filter(b=>b.label);
    }
  } catch (_) {}
  if (!badges.length) {
    badges = [{emoji:'',label:String(request.admin_badge),color:request.badge_color}];
  }
  return '<span class="admin-sticker-group">'+badges.map(b =>
    '<span class="admin-sticker" style="background:'+safeColor(b.color||request.badge_color)+'">'+
    escapeHTML((b.emoji ? b.emoji+' ' : '')+b.label)+'</span>'
  ).join('')+'</span>';
}

function safeColor(value) {
  return /^#[0-9a-f]{6}$/i.test(value||'') ? value : '#b99b62';
}
function escapeHTML(value) {
  return String(value??'').replace(/[&<>"']/g,c=>({
    '&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'
  }[c]));
}

function applyFilters() {
  const city = document.getElementById('cityFilter')?.value || '';
  const age = document.getElementById('ageFilter')?.value || '';
  const job = (document.getElementById('jobFilter')?.value || '').trim().toLowerCase();
  const range = age ? age.split('-').map(Number) : [0,999];
  let visible = 0;

  document.querySelectorAll('#offerCards .offer-card').forEach(card => {
    const a = Number(card.dataset.age);
    const ok = (!city || card.dataset.city === city) &&
      a >= range[0] && a <= range[1] &&
      (!job || card.dataset.job.toLowerCase().includes(job));
    card.hidden = !ok;
    if (ok) visible++;
  });
  document.getElementById('resultCount').textContent = visible+' طلب';
  document.getElementById('emptyMessage').hidden = visible > 0;
}

async function submitDemo(event,type) {
  event.preventDefault();
  if (type !== 'request') return;
  if (!marriageMember || marriageMember.status !== 'approved') {
    openModal('loginModal');
    authMessage('يجب تفعيل عضويتك أولاً.');
    return;
  }

  const form = event.target;
  const values = Object.fromEntries(new FormData(form).entries());
  const message = [
    'مرحباً، أنا عضو في برنامج زواج بالحلال وأرغب بتثبيت طلب زواج',
    'الجنس: '+values.gender,
    'العمر: '+values.age,
    'المهنة: '+values.job,
    'المدينة: '+values.city,
    'الطائفة: '+values.religion,
    'الطائفة المطلوبة: '+values.preferred_religion,
    'العمر المطلوب: '+(values.age_from||'غير محدد')+' إلى '+(values.age_to||'غير محدد'),
    'نبذة: '+values.about,
    'مواصفات الشريك: '+values.partner,
    'طريقة التواصل: '+values.contact,
    'نوع الطلب: '+values.request_type,
    'رقم العضو المسجل: '+marriageMember.phone,
    'يرجى التواصل معي لتأكيد تفاصيل النشر والرسوم.'
  ].join('\n');

  window.open('https://wa.me/'+WA_NUMBER+'?text='+encodeURIComponent(message),'_blank');
  closeModal('requestModal');
  form.reset();
}

document.addEventListener('DOMContentLoaded',async()=>{
  if (!window.supabase) {
    authMessage('مكتبة الاتصال غير محمّلة. تحقق من الإنترنت.');
    return;
  }

  marriageDB = window.supabase.createClient(SUPABASE_URL,SUPABASE_KEY);
  const form = document.querySelector('#loginModal > form');
  form.addEventListener('submit',submitAuth);
  document.getElementById('marriageProfileForm')
    ?.addEventListener('submit',saveMarriageProfile);
  setAuthMode('login');

  const {data} = await marriageDB.auth.getSession();
  if (data.session) {
    marriageUser = data.session.user;
    const {data:member} = await marriageDB.from('marriage_members')
      .select('phone,gender,status')
      .eq('user_id',marriageUser.id).maybeSingle();
    marriageMember = member;
    updateLoginButton();
    if (member?.status === 'approved') {
      await loadMarriageProfile();
      await loadFeed('free');
    } else if (member) {
      const messages = {
        pending: 'حسابك محفوظ وبانتظار موافقة الإدارة.',
        rejected: 'لم تتم الموافقة على عضويتك. تواصل مع الإدارة.',
        suspended: 'حسابك موقوف حالياً. تواصل مع الإدارة.'
      };
      authMessage(messages[member.status] || 'حسابك غير مفعل.', true);
    }
  }

  document.querySelectorAll('.modal-backdrop').forEach(modal=>{
    modal.addEventListener('click',e=>{
      if(e.target===modal) modal.classList.remove('show');
    });
  });
});
