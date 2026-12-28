const SUPABASE_URL = 'https://wjqconzpvuzmnmzsyebw.supabase.co';
const SUPABASE_KEY = 'sb_publishable_cvNBkrL518XOoQh_zcJIdA_iVvCpEkF';
const WA_NUMBER = '963932054064';

let marriageDB = null;
let marriageUser = null;
let marriageMember = null;
let currentCategory = 'free';
let currentRequests = [];
let requestDetailsScrollY = 0;
let authMode = 'login';
let marriagePhoneInput = null;

function normalizePhone(phone) {
  if (marriagePhoneInput && typeof marriagePhoneInput.getNumber === 'function') {
    const international = marriagePhoneInput.getNumber();
    if (international) return international.replace(/\D/g, '');
  }
  const arabic = '٠١٢٣٤٥٦٧٨٩';
  const persian = '۰۱۲۳۴۵۶۷۸۹';
  let raw = String(phone || '').trim()
    .replace(/[٠-٩]/g, d => String(arabic.indexOf(d)))
    .replace(/[۰-۹]/g, d => String(persian.indexOf(d)))
    .replace(/[\s().-]/g, '');

  let digits = raw.replace(/\D/g, '');
  if (raw.startsWith('00')) digits = digits.slice(2);
  if (/^09\d{8}$/.test(digits)) digits = '963' + digits.slice(1);
  return digits;
}

function isValidInternationalPhone(phone) {
  return /^[1-9]\d{7,14}$/.test(phone);
}

function isSyrianPhone(phone) {
  return /^9639\d{8}$/.test(phone);
}

function legacySyrianPhone(phone) {
  return isSyrianPhone(phone) ? '0' + phone.slice(3) : phone;
}

function phoneEmail(phone) {
  // Generate a private, syntactically valid alias; never expose it in the UI.
  // The legacy member restore still matches the phone field (09xxxxxxxx).
  const digits = normalizePhone(phone);
  const alias = isSyrianPhone(digits) ? legacySyrianPhone(digits) : digits;
  return 'u' + alias + '@khitba-zawaj.app';
}

function setAuthGenderTheme(gender) {
  const card = document.querySelector('#loginModal .auth-modal');
  if (!card) return;
  card.classList.remove('gender-male','gender-female');
  if (gender === 'male' || gender === 'female') card.classList.add('gender-' + gender);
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
  box.hidden = false;
  box.style.display = 'block';
  box.style.border = error ? '1px solid #d9534f' : '1px solid #2c9b70';
}

let membershipStatusTimer = null;
let membershipStatusChecking = false;

function membershipPendingKey(userId) {
  return 'zawaj_membership_pending_notice_' + String(userId || '');
}

function showMembershipNotice(message, tone = 'success') {
  let toast = document.getElementById('membershipStatusNotice');
  if (!toast) {
    toast = document.createElement('div');
    toast.id = 'membershipStatusNotice';
    toast.setAttribute('role', 'status');
    toast.setAttribute('aria-live', 'polite');
    toast.style.cssText = 'position:fixed;z-index:10050;top:calc(env(safe-area-inset-top,0px) + 14px);left:14px;right:14px;max-width:560px;margin:0 auto;padding:16px 18px;border-radius:18px;background:#102342;color:#fff;box-shadow:0 14px 40px #06152b55;border:1px solid #d8bd83;display:flex;align-items:flex-start;gap:12px;font:600 14px/1.8 Tahoma,Arial,sans-serif;';
    document.body.appendChild(toast);
  }
  toast.style.borderColor = tone === 'error' ? '#e17b7b' : '#d8bd83';
  toast.innerHTML = '';
  const copy = document.createElement('span');
  copy.style.flex = '1';
  copy.textContent = message;
  const close = document.createElement('button');
  close.type = 'button';
  close.textContent = '×';
  close.setAttribute('aria-label','إغلاق الإشعار');
  close.style.cssText = 'border:0;background:#ffffff18;color:#fff;border-radius:50%;width:28px;height:28px;font-size:20px;line-height:1;cursor:pointer;flex:none;';
  close.addEventListener('click',()=>toast.remove());
  toast.append(copy,close);
}

function notifyIfMembershipWasApproved(member) {
  if (!member?.user_id || member.status !== 'approved') return false;
  const key = membershipPendingKey(member.user_id);
  let wasPending = false;
  try { wasPending = localStorage.getItem(key) === '1'; } catch (_) {}
  if (!wasPending) return false;
  try { localStorage.removeItem(key); } catch (_) {}
  showMembershipNotice('مبروك! وافقت الإدارة على عضويتك في خطبة وزواج. أصبح بإمكانك الآن استخدام الموقع وتسجيل الدخول إلى حسابك.');
  return true;
}

function rememberPendingMembership(userId) {
  if (!userId) return;
  try { localStorage.setItem(membershipPendingKey(userId),'1'); } catch (_) {}
}

function startMembershipStatusWatcher() {
  if (membershipStatusTimer) clearInterval(membershipStatusTimer);
  if (!marriageDB || !marriageUser || marriageMember?.status !== 'pending') return;
  membershipStatusTimer = window.setInterval(checkMembershipStatus, 20000);
  document.addEventListener('visibilitychange', () => {
    if (!document.hidden) checkMembershipStatus();
  }, { once: true });
}

async function checkMembershipStatus() {
  if (membershipStatusChecking || !marriageDB || !marriageUser || marriageMember?.status !== 'pending') return;
  membershipStatusChecking = true;
  try {
    const {data:member,error} = await marriageDB.from('marriage_members')
      .select('phone,gender,status').eq('user_id',marriageUser.id).maybeSingle();
    if (error || !member || member.status === marriageMember.status) return;
    const previousStatus = marriageMember.status;
    marriageMember = member;
    updateLoginButton();
    if (member.status === 'approved') {
      notifyIfMembershipWasApproved({...member,user_id:marriageUser.id});
      await loadMarriageProfile();
      await loadFeed(currentCategory || 'free');
      if (document.getElementById('loginModal')?.classList.contains('show')) closeModal('loginModal');
    } else if (member.status === 'rejected') {
      try { localStorage.removeItem(membershipPendingKey(marriageUser.id)); } catch (_) {}
      showMembershipNotice('لم تتم الموافقة على طلب عضويتك حالياً. يمكنك التواصل مع الإدارة لمعرفة التفاصيل.', 'error');
    } else if (member.status === 'suspended' || member.status === 'banned') {
      showMembershipNotice('تم تغيير حالة عضويتك. يرجى مراجعة الإدارة قبل متابعة استخدام الموقع.', 'error');
    }
    if (previousStatus === 'pending' && member.status !== 'pending' && membershipStatusTimer) {
      clearInterval(membershipStatusTimer);
      membershipStatusTimer = null;
    }
  } catch (error) {
    console.warn('تعذر التحقق من حالة العضوية:',error);
  } finally {
    membershipStatusChecking = false;
  }
}

function setAuthMode(mode) {
  authMode = mode;
  const form = document.querySelector('#loginModal > form');
  const submit = form.querySelector('[type="submit"]');
  const radios = form.querySelectorAll('input[name="gender"]');
  const ageCheck = document.getElementById('authAdultCheck');
  const termsCheck = document.getElementById('authTermsCheck');
  const registerOnly = form.querySelector('.auth-register-only');
  const loginTab = document.getElementById('authLoginTab');
  const registerTab = document.getElementById('authRegisterTab');

  const registering = mode === 'register';
  submit.textContent = registering ? 'إنشاء حساب جديد' : 'دخول إلى حسابي';
  document.getElementById('authHeading').textContent = registering ? 'ابدأ رحلتك معنا' : 'أهلاً بعودتك';
  document.getElementById('authSubheading').textContent = registering
    ? 'خطوات بسيطة لإنشاء حسابك الخاص'
    : 'سجّل دخولك وتابع رحلتك بكل خصوصية';
  const passwordInput = document.getElementById('password');
  passwordInput.autocomplete = registering ? 'new-password' : 'current-password';
  passwordInput.minLength = registering ? 8 : 6;
  registerOnly.hidden = !registering;
  radios.forEach(x => {
    x.required = registering;
    x.disabled = !registering;
  });
  ageCheck.required = registering;
  ageCheck.disabled = !registering;
  termsCheck.required = registering;
  termsCheck.disabled = !registering;
  loginTab.classList.toggle('active', !registering);
  registerTab.classList.toggle('active', registering);
  loginTab.setAttribute('aria-selected', String(!registering));
  registerTab.setAttribute('aria-selected', String(registering));

  const message = document.getElementById('marriageAuthMessage');
  if (message) {
    message.hidden = true;
    message.textContent = '';
  }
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
  if (!marriageDB) return authMessage('تعذر الاتصال بقاعدة البيانات. حاول مجدداً.', true);

  const password = document.getElementById('password').value;

  const submit = document.getElementById('authSubmitButton');
  submit.disabled = true;
  const originalText = submit.textContent;
  submit.textContent = authMode === 'register' ? 'جارٍ إنشاء حسابك...' : 'جارٍ تسجيل الدخول...';

  try {
    // Wait until intl-tel-input has loaded its numbering utilities before
    // extracting E.164. Otherwise the country dial code can be omitted.
    if (marriagePhoneInput?.promise) await marriagePhoneInput.promise;
    const phone = normalizePhone(document.getElementById('phone').value);
    if (!isValidInternationalPhone(phone))
      throw new Error('اختر رمز بلدك واكتب رقم الهاتف بشكل صحيح، بدون الصفر الأول.');
    const minimumPasswordLength = authMode === 'register' ? 8 : 6;
    if (password.length < minimumPasswordLength)
      throw new Error(authMode === 'register'
        ? 'لإنشاء حساب جديد، يجب ألا تقل كلمة المرور عن 8 أحرف.'
        : 'كلمة المرور يجب ألا تقل عن 6 أحرف.');

    const deviceId = marriageDeviceId();
    const {data:deviceBanned,error:deviceBanError} = await marriageDB.rpc('marriage_device_is_banned',{p_device_id:deviceId});
    if (deviceBanError) throw deviceBanError;
    if (deviceBanned === true) throw new Error('هذا الجهاز محظور من استخدام العضويات في التطبيق.');

    if (authMode === 'register') {
      const gender = document.querySelector('input[name="gender"]:checked')?.value;
      const adult = document.getElementById('authAdultCheck').checked;
      const termsAccepted = document.getElementById('authTermsCheck').checked;
      if (!gender || !adult || !termsAccepted)
        throw new Error('حدد الجنس وأكد بلوغك 18 عاماً ووافق على سياسة الخصوصية والشروط.');

      const {data:available,error:availabilityError} = await marriageDB
        .rpc('marriage_legacy_device_available', {
          p_device_id:deviceId,
          p_phone:phone
        });
      if (availabilityError) throw availabilityError;
      if (available !== true)
        throw new Error('هذا الجهاز سبق أن سُجّل منه حساب. لا يمكن إنشاء حساب إضافي.');

      const {data,error} = await marriageDB.auth.signUp({
        email:phoneEmail(phone),password
      });
      if (error) {
        if (/already registered|already exists|duplicate/i.test(error.message || ''))
          throw new Error('هذا الرقم مسجل بالفعل. انتقل إلى «تسجيل الدخول».');
        throw error;
      }
      if (!data.session)
        throw new Error('تعذر إنشاء جلسة الدخول. إعدادات تأكيد البريد في النظام تحتاج مراجعة الإدارة.');

      const {data:deviceClaimed,error:deviceClaimError} = await marriageDB
        .rpc('marriage_claim_device',{p_device_id:deviceId});
      if (deviceClaimError) throw deviceClaimError;
      if (deviceClaimed !== true) {
        await marriageDB.auth.signOut();
        throw new Error('تعذر ربط هذا الجهاز بالحساب. تواصل مع الإدارة قبل إعادة المحاولة.');
      }

      // Preserve the original Syrian local-phone format in the member row.
      // The legacy restore trigger matches imported accounts by 09xxxxxxxx.
      const phoneToStore = isSyrianPhone(phone) ? legacySyrianPhone(phone) : phone;
      const {error:memberError} = await marriageDB.from('marriage_members').insert({
        user_id:data.user.id,
        phone:phoneToStore,
        gender,
        status:'approved',
        adult_confirmed:true,
        terms_version:'2026-12-15-v1'
      });
      if (memberError) {
        if (memberError.code === '23505')
          throw new Error('هذا الرقم مسجل بالفعل. جرّب تسجيل الدخول بدلاً من إنشاء حساب جديد.');
        throw memberError;
      }

      const {data:member,error:memberReadError} = await marriageDB
        .from('marriage_members').select('phone,gender,status')
        .eq('user_id',data.user.id).single();
      if (memberReadError) throw memberReadError;
      marriageUser = data.user;
      marriageMember = member;
      setAuthGenderTheme(member.gender);
      updateLoginButton();
      await loadMarriageProfile();
      await loadFeed(currentCategory || 'free');
      authMessage('أهلاً بك في خطبة وزواج! تم تفعيل عضويتك فوراً، ويمكنك الآن تصفح الموقع وإرسال طلب الزواج لمراجعته من الإدارة.');
      // Once signup succeeds, close the welcome/login panel and let the member
      // continue into the site. updateLoginButton() above hides the intro hero.
      window.setTimeout(() => closeModal('loginModal'), 1400);
      return;
    }

    const currentEmail = phoneEmail(phone);
    const oldEmail = currentEmail.replace('@khitba-zawaj.app','@example.com');
    let {data,error} = await marriageDB.auth.signInWithPassword({
      email:currentEmail,password
    });

    // A previous signup attempt may have created an Auth-only account under
    // the new alias while the real member profile remains linked to the old
    // @example.com account. If the new account has no member row, switch to
    // the legacy account instead of stranding the member on an empty profile.
    let member = null;
    if (!error) {
      const lookup = await marriageDB.from('marriage_members')
        .select('phone,gender,status').eq('user_id',data.user.id).maybeSingle();
      if (lookup.error) throw lookup.error;
      member = lookup.data;
      if (!member && oldEmail !== currentEmail) {
        await marriageDB.auth.signOut();
        const legacyLogin = await marriageDB.auth.signInWithPassword({
          email:oldEmail,password
        });
        data = legacyLogin.data;
        error = legacyLogin.error;
        if (!error) {
          const legacyMember = await marriageDB.from('marriage_members')
            .select('phone,gender,status').eq('user_id',data.user.id).maybeSingle();
          if (legacyMember.error) throw legacyMember.error;
          member = legacyMember.data;
        }
      }
    } else if (/invalid login credentials/i.test(error.message || '') && oldEmail !== currentEmail) {
      const legacyLogin = await marriageDB.auth.signInWithPassword({
        email:oldEmail,password
      });
      data = legacyLogin.data;
      error = legacyLogin.error;
      if (!error) {
        const legacyMember = await marriageDB.from('marriage_members')
          .select('phone,gender,status').eq('user_id',data.user.id).maybeSingle();
        if (legacyMember.error) throw legacyMember.error;
        member = legacyMember.data;
      }
    }

    if (error) {
      if (/invalid login credentials/i.test(error.message || ''))
        throw new Error('لم يتم العثور على حساب بهذا الرقم أو أن كلمة المرور غير صحيحة. إذا كانت هذه أول مرة، اختر «حساب جديد» وأنشئ حسابك بالرقم نفسه.');
      throw error;
    }
    if (!member) {
      await marriageDB.auth.signOut();
      throw new Error('لم نعثر على ملف عضوية مرتبط بهذا الحساب. لم نحذف أي بيانات؛ تواصل مع الإدارة لاستعادة الربط.');
    }

    const {error:deviceClaimError} = await marriageDB
      .rpc('marriage_claim_device',{p_device_id:marriageDeviceId()});
    if (deviceClaimError) console.warn('تعذر تسجيل ربط الجهاز:',deviceClaimError.message);

    marriageUser = data.user;
    marriageMember = member;
    setAuthGenderTheme(member.gender);
    updateLoginButton();

    if (member.status !== 'approved') {
      const messages = {
        pending:'حسابك بانتظار موافقة الإدارة.',
        rejected:'لم تتم الموافقة على عضويتك. تواصل مع الإدارة.',
        suspended:'حسابك موقوف حالياً. تواصل مع الإدارة.',
        banned:'تم حظر هذا الحساب من تسجيل الدخول إلى التطبيق.'
      };
      authMessage(messages[member.status] || 'الحساب غير مفعل.',true);
      return;
    }

    authMessage('أهلاً بك، تم تسجيل الدخول بنجاح.');
    await loadFeed(currentCategory);
    setTimeout(() => closeModal('loginModal'),900);
  } catch (e) {
    authMessage(e.message || 'حدث خطأ أثناء التسجيل.',true);
  } finally {
    submit.disabled = false;
    submit.textContent = originalText;
  }
}

function updateLoginButton() {
  document.body.classList.remove('auth-state-pending');
  const loginBtn = document.querySelector('.login-btn');
  const addRequestBtn = document.querySelector('.top-actions > .ghost-btn');
  const approved = !!(marriageUser && marriageMember && marriageMember.status === 'approved');
  const signedIn = !!marriageUser;
  document.body.classList.toggle('marriage-member-signed-in', signedIn);
  const hero = document.querySelector('main > .hero');
  if (hero) {
    hero.hidden = signedIn;
    if (signedIn) hero.style.setProperty('display','none','important');
    else hero.style.removeProperty('display');
  }
  if (!signedIn) closeMarriageAccountMenu();

  // A signed-in member must never be sent back to the login form by the
  // former login button. Replace it with a dedicated account menu.
  if (loginBtn) {
    loginBtn.hidden = signedIn;
    loginBtn.textContent = 'دخول / حساب جديد';
  }
  if (addRequestBtn) addRequestBtn.hidden = !approved;

  let accountBtn = document.getElementById('marriageAccountMenuBtn');
  if (!accountBtn && loginBtn) {
    accountBtn = document.createElement('button');
    accountBtn.type = 'button';
    accountBtn.id = 'marriageAccountMenuBtn';
    accountBtn.className = 'member-account-trigger';
    accountBtn.setAttribute('aria-haspopup','true');
    accountBtn.setAttribute('aria-expanded','false');
    accountBtn.innerHTML = '<span class="member-trigger-icon">♙</span><span class="member-trigger-label">حسابي</span><span class="member-trigger-chevron">⌄</span>';
    loginBtn.after(accountBtn);
    accountBtn.addEventListener('click', toggleMarriageAccountMenu);
  }
  if (accountBtn) {
    accountBtn.hidden = !signedIn;
    const label = accountBtn.querySelector('.member-trigger-label');
    if (label) label.textContent = approved ? 'حسابي' : 'حالة العضوية';
    accountBtn.classList.toggle('gender-male', marriageMember?.gender === 'male');
    accountBtn.classList.toggle('gender-female', marriageMember?.gender === 'female');
  }

  let menu = document.getElementById('marriageAccountMenu');
  if (!menu && accountBtn) {
    menu = document.createElement('div');
    menu.id = 'marriageAccountMenu';
    menu.className = 'member-account-menu';
    
    menu.innerHTML = `
      <div class="member-menu-heading"><span class="member-menu-avatar member-menu-signet" aria-hidden="true"><i></i></span><span><b>مساحتك الخاصة</b><small class="member-menu-caption">إدارة حسابك بسهولة</small></span></div>
      <button type="button" class="member-menu-item" data-action="profile"><span>♙</span><b>إعدادات الحساب</b><i>›</i></button>
      <button type="button" class="member-menu-item" data-action="requests"><span>▤</span><b>طلباتي</b><i>›</i></button>
      <button type="button" class="member-menu-item" data-action="new-request"><span>＋</span><b>إضافة طلب زواج</b><i>›</i></button>
      <div class="member-menu-divider"></div>
      <button type="button" class="member-menu-item member-menu-logout" data-action="logout"><span>⇥</span><b>تسجيل الخروج</b><i>›</i></button>
    `;
    document.body.appendChild(menu);
    menu.addEventListener('click', event => {
      const item = event.target.closest('[data-action]');
      if (!item) return;
      window.__marriageBackToMenuPending = true;
      closeMarriageAccountMenu();
      const action = item.dataset.action;
      if (action === 'profile') openMarriageProfile();
      if (action === 'requests') openMyRequests();
      if (action === 'new-request') openModal('requestModal');
      if (action === 'logout') logoutMarriageAccount();
    });
  }
  if (menu) {
    // Never open the account panel as a side effect of restoring a session.
    // It is shown only by an explicit tap on the account button.
    menu.hidden = true;
    menu.dataset.menuOpen = '0';
    menu.style.display = 'none';
    menu.classList.toggle('gender-male', marriageMember?.gender === 'male');
    menu.classList.toggle('gender-female', marriageMember?.gender === 'female');
    menu.querySelector('[data-action="profile"]').hidden = !approved;
    menu.querySelector('[data-action="requests"]').hidden = !approved;
    menu.querySelector('[data-action="new-request"]').hidden = !approved;
    const caption = menu.querySelector('.member-menu-caption');
    if (caption) caption.textContent = approved
      ? 'إدارة حسابك وطلباتك'
      : (marriageMember?.status === 'pending' ? 'عضويتك بانتظار موافقة الإدارة' : 'راجع حالة عضويتك');
  }
}

function positionMarriageAccountMenu() {
  const menu = document.getElementById('marriageAccountMenu');
  const button = document.getElementById('marriageAccountMenuBtn');
  if (!menu || !button || menu.hidden || menu.dataset.menuOpen !== '1') return;
  // Keep the account panel attached to the top navigation area, never to
  // the scrolling category/feed content.
  menu.style.setProperty('position','fixed','important');
  menu.style.setProperty('left','12px','important');
  menu.style.setProperty('right','auto','important');
  menu.style.setProperty('top','84px','important');
  menu.style.setProperty('bottom','auto','important');
  menu.style.setProperty('max-height','calc(100dvh - 100px)','important');
  menu.style.setProperty('overflow-y','auto','important');
  menu.style.setProperty('z-index','2147483647','important');
}

function openMarriageAccountMenu() {
  const menu = document.getElementById('marriageAccountMenu');
  const button = document.getElementById('marriageAccountMenuBtn');
  if (!menu || !button || !marriageUser) return;
  if (menu.parentElement !== document.body) document.body.appendChild(menu);
  menu.hidden = false;
  menu.style.display = 'block';
  menu.dataset.menuOpen = '1';
  button.setAttribute('aria-expanded','true');
  positionMarriageAccountMenu();
}

function toggleMarriageAccountMenu() {
  const menu = document.getElementById('marriageAccountMenu');
  if (!menu) return;
  if (menu.dataset.menuOpen === '1' && !menu.hidden) closeMarriageAccountMenu();
  else openMarriageAccountMenu();
}

function closeMarriageAccountMenu() {
  const menu = document.getElementById('marriageAccountMenu');
  const button = document.getElementById('marriageAccountMenuBtn');
  if (menu) {
    menu.dataset.menuOpen = '0';
    menu.hidden = true;
    menu.style.display = 'none';
  }
  if (button) button.setAttribute('aria-expanded','false');
}

if (!window._marriageMenuOutsideClickBound) {
  window._marriageMenuOutsideClickBound = true;
  document.addEventListener('click', event => {
    const menu = document.getElementById('marriageAccountMenu');
    const button = document.getElementById('marriageAccountMenuBtn');
    if (!menu || menu.hidden) return;
    if (menu.contains(event.target) || button?.contains(event.target)) return;
    closeMarriageAccountMenu();
  });
}

if (!window._marriageMenuPositionEventsBound) {
  window._marriageMenuPositionEventsBound = true;
  window.addEventListener('resize', positionMarriageAccountMenu);
  window.addEventListener('scroll', positionMarriageAccountMenu, true);
}


const marriageAvatars = {
  female: ['👩🏻','👩🏼','👩🏽‍🦱','🧕🏻','🧕🏽'],
  male: ['👨🏻','👨🏽‍🦱','🧑🏻','🧔🏻','👨🏼']
};
let marriageProfile = null;

async function loadMarriageProfile() {
  if (!marriageDB || !marriageUser) return;
  const {data,error} = await marriageDB.from('marriage_member_profiles')
    .select('nickname,avatar,nickname_changed_at')
    .eq('user_id',marriageUser.id)
    .maybeSingle();
  if (error) {
    console.warn('تعذر تحميل الاسم المستعار',error.message);
    return;
  }
  const detailsResult = await marriageDB.rpc('marriage_get_my_profile_details_v2');
  if (detailsResult.error) console.warn('تعذر تحميل تفاصيل الملف الشخصي',detailsResult.error.message);
  const details = detailsResult.data || {};
  marriageProfile = {...(data || {}),...(details || {})};
}

function updateProfileCompletion(form) {
  const fields = ['nickname','avatar','age','city','marital_status','education_level','education_specialty','height_cm','weight_kg','wants_children','has_children','smoking_status','religion','financial_level','residence_country','residence_city','origin_city','occupation','annual_income_range','profile_bio','hobbies_text','preferred_age_min','preferred_age_max','preferred_religion','preferred_hobbies_text'];
  let completed=0;
  for (const name of fields) {
    const value=name==='avatar'?form.elements.avatar?.value:form.elements[name]?.value;
    if (String(value||'').trim()) completed++;
  }
  if(form.querySelector('[name="preferred_partner_statuses"]:checked'))completed++;
  if(marriageMember.gender==='female')completed++;
  const total=fields.length+1+(marriageMember.gender==='female'?1:0);
  const percent=Math.round((completed/total)*100);
  const label=document.getElementById('profileCompletionPercent');
  const bar=document.getElementById('profileCompletionBar');
  const hint=document.getElementById('profileCompletionHint');
  if(label)label.textContent=percent+'%';
  if(bar)bar.style.width=percent+'%';
  if(hint)hint.textContent=percent===100?'ممتاز! ملفك الشخصي مكتمل.':'أكمل الحقول الاختيارية المتبقية لرفع نسبة اكتمال ملفك.';
}

async function openMarriageProfile() {
  if (!marriageUser) {
    openModal('loginModal');
    return;
  }
  if (!marriageMember || marriageMember.status !== 'approved') {
    authMessage('إعدادات الملف الشخصي متاحة بعد إنشاء الحساب وتسجيل الدخول.');
    return;
  }
  // Switch immediately to profile settings so the request form never remains underneath.
  showOnlyMarriageModal(document.getElementById('marriageProfileModal'));
  await loadMarriageProfile();

  const form = document.getElementById('marriageProfileForm');
  if (!form) return;
  form.elements.nickname.value = marriageProfile?.nickname || '';
  for (const field of ['age','city','marital_status','education_level','education_specialty','height_cm','height_accuracy','weight_kg','weight_accuracy','wants_children','has_children','smoking_status','religion','financial_level','residence_country','residence_city','origin_city','occupation','annual_income_range','annual_income_currency','profile_bio']) {
    if (form.elements[field]) form.elements[field].value = marriageProfile?.[field] ?? '';
  }
  if (form.elements.hobbies_text) form.elements.hobbies_text.value = Array.isArray(marriageProfile?.hobbies) ? marriageProfile.hobbies.join('، ') : '';
  if (form.elements.preferred_age_min) form.elements.preferred_age_min.value = marriageProfile?.preferred_age_min ?? '';
  if (form.elements.preferred_age_max) form.elements.preferred_age_max.value = marriageProfile?.preferred_age_max ?? '';
  if (form.elements.preferred_religion) form.elements.preferred_religion.value = marriageProfile?.preferred_religion || '';
  if (form.elements.preferred_hobbies_text) form.elements.preferred_hobbies_text.value = Array.isArray(marriageProfile?.preferred_hobbies) ? marriageProfile.preferred_hobbies.join('، ') : '';
  const preferredStatuses=Array.isArray(marriageProfile?.preferred_partner_statuses)?marriageProfile.preferred_partner_statuses:[];
  form.querySelectorAll('[name="preferred_partner_statuses"]').forEach(cb=>cb.checked=preferredStatuses.includes(cb.value));
  if (form.elements.accepts_polygamy) form.elements.accepts_polygamy.checked = marriageProfile?.accepts_polygamy === true;
  const polygamyField=document.getElementById('profilePolygamyField');
  if(polygamyField)polygamyField.hidden=marriageMember.gender!=='female';
  if (form.elements.marital_status) {
    const marriedOption=form.elements.marital_status.querySelector('[data-male-only]');
    if (marriedOption) marriedOption.hidden = marriageMember.gender !== 'male';
  }
  const preferredStatusLabels=marriageMember.gender==='male'
    ? {single:'عزباء',divorced:'مطلقة',widowed:'أرملة'}
    : {single:'أعزب',divorced:'مطلق',widowed:'أرمل',married:'متزوج'};
  form.querySelectorAll('[name="preferred_partner_statuses"]').forEach(cb=>{
    const label=cb.parentElement?.querySelector('span');
    if(label&&preferredStatusLabels[cb.value])label.textContent=preferredStatusLabels[cb.value];
  });
  const preferredMarried=form.querySelector('[name="preferred_partner_statuses"][value="married"]');
  const preferredMarriedLabel=preferredMarried?.closest('label');
  if(preferredMarriedLabel)preferredMarriedLabel.hidden=marriageMember.gender!=='female';
  const syncPreferredMarried=()=>{
    if(!preferredMarried)return;
    const canChoose=marriageMember.gender==='female'&&form.elements.accepts_polygamy?.checked===true;
    preferredMarried.disabled=!canChoose;
    if(!canChoose)preferredMarried.checked=false;
  };
  if(form.elements.accepts_polygamy)form.elements.accepts_polygamy.onchange=()=>{
    syncPreferredMarried();
    updateProfileCompletion(form);
  };
  syncPreferredMarried();
  form.oninput = () => updateProfileCompletion(form);
  form.onchange = () => updateProfileCompletion(form);
  form.querySelectorAll('[name="preferred_partner_statuses"]').forEach(cb=>cb.onchange=()=>{
    const all=form.querySelector('[name="preferred_partner_statuses"][value="any"]');
    if(cb.value==='any'&&cb.checked)form.querySelectorAll('[name="preferred_partner_statuses"]').forEach(other=>{if(other!==cb)other.checked=false;});
    else if(cb.checked&&all)all.checked=false;
    syncPreferredMarried();
    updateProfileCompletion(form);
  });

  const choices = marriageAvatars[marriageMember.gender] || [];
  const selected = marriageProfile?.avatar || choices[0];
  document.getElementById('marriageAvatarChoices').innerHTML = choices.map((avatar,index) => `
    <label class="marriage-avatar-choice">
      <input type="radio" name="avatar" value="${avatar}" ${avatar===selected?'checked':''} required>
      <span>${avatar}</span>
    </label>
  `).join('');
  if (form.elements.share_income) form.elements.share_income.checked = marriageProfile?.share_income === true;
  updateProfileCompletion(form);

  const message = document.getElementById('marriageProfileMessage');
  const changedAt=marriageProfile?.nickname_changed_at ? new Date(marriageProfile.nickname_changed_at).getTime() : 0;
  const remaining=changedAt ? Math.max(0,15*86400000-(Date.now()-changedAt)) : 0;
  form.elements.nickname.disabled=remaining>0;
  message.textContent=remaining>0?'اسمك مثبت. يمكنك تغييره بعد '+Math.ceil(remaining/86400000)+' يوم. للتغيير الآن راجع الإدارة.':'هذا الاسم سيظهر على بطاقة طلبك. تغييره مسموح مرة كل 15 يوماً.';
  message.className='notice';
  showOnlyMarriageModal(document.getElementById('marriageProfileModal'));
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
  const preferredStatuses=Array.from(form.querySelectorAll('[name="preferred_partner_statuses"]:checked')).map(cb=>cb.value);
  const hobbies=form.elements.hobbies_text.value.split(/[,،]/).map(x=>x.trim()).filter(Boolean);
  const preferredHobbies=form.elements.preferred_hobbies_text.value.split(/[,،]/).map(x=>x.trim()).filter(Boolean);
  if(hobbies.length>5||preferredHobbies.length>5){
    document.getElementById('marriageProfileMessage').textContent='يمكن إضافة خمس هوايات كحد أقصى في كل حقل.';
    return;
  }
  if(preferredStatuses.includes('any')&&preferredStatuses.length>1){
    document.getElementById('marriageProfileMessage').textContent='اختر «الكل» وحده أو حدد الحالات الاجتماعية بشكل منفصل.';
    return;
  }
  if(marriageMember.gender==='male'&&preferredStatuses.includes('married')){
    document.getElementById('marriageProfileMessage').textContent='حالة «متزوج» غير متاحة ضمن تفضيلات الشريك للرجال.';
    return;
  }
  if (marriageMember.gender==='female' && preferredStatuses.includes('married') && !form.elements.accepts_polygamy.checked) {
    document.getElementById('marriageProfileMessage').textContent='إذا اخترتِ قبول الرجل المتزوج، لازم تفعّلي خيار قبول التعدد أيضاً.';
    return;
  }
  const minAge=form.elements.preferred_age_min.value?Number(form.elements.preferred_age_min.value):null;
  const maxAge=form.elements.preferred_age_max.value?Number(form.elements.preferred_age_max.value):null;
  if((minAge!==null&&(!Number.isInteger(minAge)||minAge<18||minAge>90))||(maxAge!==null&&(!Number.isInteger(maxAge)||maxAge<18||maxAge>90))||(minAge!==null&&maxAge!==null&&minAge>maxAge)){
    document.getElementById('marriageProfileMessage').textContent='تحقق من عمر الشريك المطلوب؛ يجب أن يكون بين 18 و90 سنة وبترتيب صحيح.';
    return;
  }
  if (form.elements.height_cm.value && !form.elements.height_accuracy.value) {
    document.getElementById('marriageProfileMessage').textContent='حدد إذا كان الطول دقيقاً أو تقريبياً.';
    return;
  }
  if (form.elements.weight_kg.value && !form.elements.weight_accuracy.value) {
    document.getElementById('marriageProfileMessage').textContent='حدد إذا كان الوزن دقيقاً أو تقريبياً.';
    return;
  }
  button.disabled = true;
  button.textContent = 'جارٍ الحفظ...';

  const profileValues = {
    user_id: marriageUser.id,
    nickname:form.elements.nickname.disabled?(marriageProfile?.nickname||nickname):nickname,
    avatar,
    age:form.elements.age.value || null,
    city:form.elements.city.value.trim(),
    marital_status:form.elements.marital_status.value || null,
    education_level:form.elements.education_level.value || null,
    education_specialty:form.elements.education_specialty.value.trim(),
    height_cm:form.elements.height_cm.value || null,
    height_accuracy:form.elements.height_cm.value ? form.elements.height_accuracy.value || null : null,
    weight_kg:form.elements.weight_kg.value || null,
    weight_accuracy:form.elements.weight_kg.value ? form.elements.weight_accuracy.value || null : null,
    wants_children:form.elements.wants_children.value || null,
    has_children:form.elements.has_children.value || null,
    smoking_status:form.elements.smoking_status.value || null,
    religion:form.elements.religion.value.trim(),
    financial_level:form.elements.financial_level.value.trim(),
    hobbies,
    preferred_age_min:form.elements.preferred_age_min.value || null,
    preferred_age_max:form.elements.preferred_age_max.value || null,
    preferred_partner_statuses:preferredStatuses,
    preferred_religion:form.elements.preferred_religion.value.trim(),
    preferred_hobbies:preferredHobbies,
    accepts_polygamy:marriageMember.gender==='female'&&form.elements.accepts_polygamy.checked,
    residence_country:form.elements.residence_country.value.trim(),
    residence_city:form.elements.residence_city.value.trim(),
    origin_city:form.elements.origin_city.value.trim(),
    occupation:form.elements.occupation.value.trim(),
    annual_income_range:form.elements.annual_income_range.value || null,
    annual_income_currency:form.elements.annual_income_currency.value || 'USD',
    profile_bio:form.elements.profile_bio.value.trim(),
    share_income:form.elements.share_income.checked
  };
  const detailsSave = await marriageDB.rpc('marriage_save_my_profile_details_v2',{
    p_details:profileValues
  });
  const saveError = detailsSave.error;

  button.disabled = false;
  button.textContent = 'حفظ التعديلات';

  const message = document.getElementById('marriageProfileMessage');
  if (saveError) {
    message.textContent = 'تعذر الحفظ: ' + saveError.message;
    message.className = 'notice profile-error';
    return;
  }

  marriageProfile = {...(marriageProfile||{}),...profileValues,nickname:form.elements.nickname.disabled?(marriageProfile?.nickname||nickname):nickname,avatar};
  updateProfileCompletion(form);
  message.textContent = 'تم حفظ ملفك الشخصي بنجاح.';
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

function showOnlyMarriageModal(modal) {
  if (!modal) return;
  document.querySelectorAll('.modal-backdrop.show').forEach(open => {
    if (open !== modal) open.classList.remove('show');
  });
  modal.classList.add('show');
}

function openModal(id) {
  closeMarriageAccountMenu();
  if (id === 'loginModal') {
    setAuthMode('login');
    if (marriageMember) {
      const messages = {
        approved: 'أنت مسجل الدخول بالفعل.',
        pending: 'حسابك بانتظار موافقة الإدارة.',
        rejected: 'لم تتم الموافقة على عضويتك. تواصل مع الإدارة.',
        suspended: 'حسابك موقوف حالياً. تواصل مع الإدارة.',
        banned: 'تم حظر هذا الحساب من تسجيل الدخول إلى التطبيق.'
      };
      authMessage(messages[marriageMember.status] || 'حالة عضويتك غير مفعلة.', marriageMember.status !== 'approved');
    }
  }
  if ((id === 'requestModal' || id === 'vipModal') &&
      (!marriageMember || marriageMember.status !== 'approved')) {
    showOnlyMarriageModal(document.getElementById('loginModal'));
    authMessage('هذا الخيار متاح بعد إنشاء حساب وتسجيل الدخول.');
    return;
  }
  if (id === 'requestModal' && marriageMember) {
    void loadMarriageProfile().then(()=>{const n=document.getElementById('requestPublishNickname');if(n)n.textContent=marriageProfile?.nickname||'ثبّت اسمك من إعدادات حسابي';});
    setupMarriageRequestExtras();
    configureMaritalFields();
    const gender = document.querySelector('#marriageRequestForm [name="gender"]');
    if (gender) {
      gender.value = marriageMember.gender === 'male' ? 'رجل' : 'امرأة';
      gender.disabled = false;
    }
  }
  showOnlyMarriageModal(document.getElementById(id));
   if (id === 'requestModal') void configureRequestTypeControl();
   if (id === 'vipModal') void loadVipPackages();
}
async function loadVipPackages(){
 const host=document.getElementById('vipPackagesList');if(!host)return;
 if(!marriageDB||!marriageMember||marriageMember.status!=='approved'){host.innerHTML='<p>سجّل الدخول أولاً لعرض باقات VIP المناسبة لحسابك.</p>';return}
 host.innerHTML='<p>جارٍ تحميل الباقات...</p>';
 const {data,error}=await marriageDB.from('marriage_vip_packages').select('id,name,audience,tier,duration_days,price,currency,description,feature_flags,sort_order').eq('active',true).order('sort_order',{ascending:true}).order('duration_days',{ascending:true});
 if(error){host.innerHTML='<p>تعذر تحميل الباقات حالياً. حاول مجدداً لاحقاً.</p>';return}
 const audience=marriageMember.gender==='male'?'male':'female',rows=(data||[]).filter(p=>p.audience===audience);
 if(!rows.length){host.innerHTML='<div class="vip-packages-empty"><b>باقات VIP قيد التجهيز</b><p>تم تجهيز مستويات الفضي والذهبي والملكي ومدد الشهر و3 و6 و12 شهراً. ستظهر الأسعار وخيارات الاشتراك هنا بعد اعتمادها.</p></div>';return}
 const labels={publish_text:'نشر النصوص',publish_media:'نشر الصور والفيديو',stories:'نشر الستوري',comments:'التعليق',follow:'المتابعة',browse_profiles:'تصفح الملفات بلا حدود',profile_visitors:'معرفة زوار الملف',vip_profile_details:'مشاهدة التفاصيل المخصصة لـ VIP',view_vip_listings:'مشاهدة طلبات VIP',advanced_search:'البحث المتقدم',priority_profile:'أولوية الظهور',exclusive_cosmetics:'إطارات وتيجان ملكية'};
 labels.view_vip_listings=audience==='male'?'مشاهدة طلبات النساء VIP':'مشاهدة طلبات الرجال VIP';
 const tierNames={silver:'فضي',gold:'ذهبي',royal:'ملكي'};
 host.innerHTML=rows.map(p=>{
  const features=Object.entries(p.feature_flags||{}).filter(([k,v])=>v&&labels[k]).map(([k])=>'<li>'+labels[k]+'</li>').join('');
  const text='مرحباً، أرغب بالاشتراك في '+p.name+' ('+p.duration_days+' يوم) المخصصة لـ '+(audience==='male'?'الرجال':'النساء')+'. أرجو توضيح خطوات التفعيل.';
  const priceMarkup=Number(p.price)>0?Number(p.price).toLocaleString('ar-SY')+' '+escapeHTML(p.currency||'SYP'):'السعر يُعلن عند إطلاق باقات VIP';
  const actionLabel=Number(p.price)>0?'طلب الاشتراك عبر واتساب':'استفسار عن الباقة عبر واتساب';
  return '<article class="vip-package-card vip-tier-'+p.tier+'"><span class="vip-package-tier">VIP '+(tierNames[p.tier]||'مميز')+'</span><h3>'+escapeHTML(p.name)+'</h3><p>'+escapeHTML(p.description||'مزايا عضوية زواج بوك المميزة.')+'</p><small>'+(audience==='male'?'للرجال · تفتح طلبات النساء VIP':'للنساء · تفتح طلبات الرجال VIP')+'</small><ul>'+features+'</ul><div class="vip-package-price">'+priceMarkup+'</div><small>'+p.duration_days+' يوم</small><a target="_blank" rel="noopener" href="https://wa.me/963932054064?text='+encodeURIComponent(text)+'">'+actionLabel+'</a></article>';
 }).join('');
}
function closeModal(id) {
  document.getElementById(id)?.classList.remove('show');
  if (id === 'requestDetailsModal') {
    const restoreY = requestDetailsScrollY;
    setTimeout(() => window.scrollTo({top:restoreY,behavior:'auto'}), 30);
  }
}

function ensureCategoryWorkspace() {
  const workspace=document.getElementById('categoryWorkspace');
  const host=document.getElementById('categoryFeedHost');
  const list=document.getElementById('listSection');
  if(workspace && host && list && list.parentElement!==host) host.appendChild(list);
  return workspace;
}

function closeCategoryWorkspace() {
  closeMarriageAccountMenu();
  const workspace=document.getElementById('categoryWorkspace');
  if(workspace)workspace.hidden=true;
  document.body.classList.remove('category-view-active');
  window.scrollTo({top:0,behavior:'smooth'});
}

function selectCategory(category) {
  closeMarriageAccountMenu();
  if (!marriageMember || marriageMember.status !== 'approved') {
    openModal('loginModal');
    authMessage('أنشئ حساباً أو سجّل الدخول لتصفح الطلبات مباشرة.');
    return;
  }
  const workspace=ensureCategoryWorkspace();
  if(!workspace)return;
  currentCategory=category;
  workspace.hidden=false;
  document.body.classList.add('category-view-active');
  const cfg=categoryConfig(category);
  const title=document.getElementById('workspaceTitle');
  if(title)title.textContent=cfg.title;
  loadFeed(category);
  window.scrollTo({top:0,behavior:'smooth'});
}

function categoryConfig(category) {
  if (category === 'women') return {
    gender:'female', type:'all', title:'طلبات النساء'
  };
  if (category === 'men') return {
    gender:'male', type:'VIP', title:'عروض الرجال VIP'
  };
  return {gender:'male',type:'عادي',title:'طلبات الزواج العادية'};
}

const marriageHobbyList=['كرة القدم','التنس','كرة السلة','الرياضة','المشي','الركض','السباحة','ركوب الدراجة','الرحلات','السفر','التخييم','الطبخ','الخبز والحلويات','القهوة','القراءة','قراءة القصص','الشعر','الكتابة','الرسم','التصوير','الموسيقى','العزف','الغناء','مشاهدة الأفلام','المسلسلات','الألعاب الإلكترونية','ألعاب النادي','الألعاب الجماعية','البستنة','الحيوانات الأليفة','الأعمال التطوعية','التسوق','الاسترخاء','التأمل','تعلم اللغات','التاريخ','التكنولوجيا','الأعمال اليدوية'];
const marriagePreferredHobbies=['القراءة','قراءة القصص والروايات','مشاهدة الأفلام','مشاهدة المسلسلات','الطبخ','السفر','الرحلات','المشي','الركض','السباحة','كرة القدم','التنس','الرياضة','الألعاب الإلكترونية','ألعاب النادي','الموسيقى','العزف','الرسم','التصوير','الشعر','الكتابة','البستنة','الأعمال التطوعية','الاسترخاء','التأمل','تعلم اللغات','الحيوانات الأليفة','القهوة','الاهتمام بالصحة','التخييم','ركوب الدراجة','الرقص','التسوق','التاريخ','التكنولوجيا'];
function toggleHobbyPicker(id){const e=document.getElementById(id);if(e)e.hidden=!e.hidden;}
function renderHobbyPicker(id,items){const box=document.getElementById(id);if(!box||box.dataset.ready)return;box.innerHTML=items.map(v=>'<label class="hobby-chip"><input type="checkbox" name="'+id+'" value="'+v+'"><span>#'+v+'</span></label>').join('');box.dataset.ready='1';}
function setupMarriageRequestExtras(){renderHobbyPicker('requestHobbies',marriageHobbyList);renderHobbyPicker('requestPreferredHobbies',marriagePreferredHobbies);}
document.addEventListener('change',e=>{if(e.target.matches('.hobby-chip input')){const group=e.target.closest('.hobby-chip-grid');if(group.querySelectorAll('input:checked').length>5){e.target.checked=false;alert('يمكن اختيار خمس هوايات كحد أقصى.');}const count=document.getElementById(group.id+'Count');if(count)count.textContent=group.querySelectorAll('input:checked').length+' من 5';}if(e.target.id==='requestEducation'){const f=document.getElementById('educationSpecialtyField');if(f)f.hidden=e.target.value!=='university';}if(e.target.id==='requestPhoto'){const file=e.target.files&&e.target.files[0],box=document.getElementById('requestPhotoPreview');if(!box)return;box.replaceChildren();if(!file){box.hidden=true;return;}const img=document.createElement('img');img.src=URL.createObjectURL(file);img.alt='معاينة الصورة';img.style='width:110px;height:110px;object-fit:cover;border-radius:16px';box.append(img);box.hidden=false;}});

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

function marriageRequestPhotoPath(value) {
  const raw=String(value||'').trim();
  if(!raw)return null;
  const markers=[
    '/storage/v1/object/public/marriage-request-photos/',
    '/storage/v1/object/sign/marriage-request-photos/'
  ];
  for(const marker of markers){
    const at=raw.indexOf(marker);
    if(at>=0){
      const path=raw.slice(at+marker.length).split('?')[0];
      try{return decodeURIComponent(path);}catch(_){return path;}
    }
  }
  if(/^[a-z][a-z0-9+.-]*:/i.test(raw))return null;
  return raw.replace(/^\/+/, '');
}

async function signMarriageRequestPhotos(rows) {
  if(!Array.isArray(rows)||!marriageDB)return rows;
  const bucket=marriageDB.storage.from('marriage-request-photos');
  const rowsByPath=new Map();
  for(const row of rows){
    const raw=String(row?.request_photo_url||'').trim();
    if(!raw)continue;
    const isStoragePath=raw.includes('/storage/v1/object/public/marriage-request-photos/')||raw.includes('/storage/v1/object/sign/marriage-request-photos/');
    if(/^https?:\/\//i.test(raw)&&!isStoragePath){
      if(!/^https:\/\//i.test(raw))row.request_photo_url=null;
      continue;
    }
    const path=marriageRequestPhotoPath(raw);
    if(!path){row.request_photo_url=null;continue;}
    if(!rowsByPath.has(path))rowsByPath.set(path,[]);
    rowsByPath.get(path).push(row);
  }
  const paths=[...rowsByPath.keys()];
  if(!paths.length)return rows;
  const {data,error}=await bucket.createSignedUrls(paths,3600);
  const signedByPath=new Map((data||[]).filter(item=>item.path&&item.signedUrl).map(item=>[item.path,item.signedUrl]));
  for(const [path,pathRows] of rowsByPath.entries()){
    const signed=!error?signedByPath.get(path):null;
    pathRows.forEach(row=>{row.request_photo_url=signed||null});
  }
  return rows;
}

function compatibilitySummaryMarkup(score,factors) {
  const labels={age:'العمر',marital:'الحالة الاجتماعية',religion:'الدين',children:'تفضيلات الإنجاب',hobbies:'الهوايات',location:'المدينة ومكان الإقامة'};
  const weights={age:25,marital:20,religion:15,children:15,hobbies:15,location:10};
  const entries=Object.entries(factors||{}).filter(([,v])=>v&&v.score!==null&&v.score!==undefined);
  const coverage=Object.entries(weights).reduce((sum,[key,weight])=>sum+(factors?.[key]?.score!==null&&factors?.[key]?.score!==undefined?weight:0),0);
  if(score===null||score===undefined){
    return '<div class="ac-compat offer-compatibility"><b>نحتاج معلومات أكثر لحساب التوافق</b><small>أكمل بياناتك وتفضيلاتك في حسابي، وتأكد من اكتمال بيانات الطرف الآخر لتظهر أسباب التوافق.</small></div>';
  }
  const names=items=>items.map(([key])=>labels[key]||key).join('، ');
  const strong=entries.filter(([,v])=>Number(v.score)>=80);
  const partial=entries.filter(([,v])=>Number(v.score)>0&&Number(v.score)<80);
  const different=entries.filter(([,v])=>Number(v.score)===0);
  const reasons=[];
  if(strong.length)reasons.push('توافق واضح في '+names(strong));
  if(partial.length)reasons.push('توافق جزئي في '+names(partial));
  if(different.length)reasons.push('اختلاف في '+names(different));
  const explanation=reasons.length?reasons.join(' · '):'لا تتوفر بيانات كافية لشرح نقاط التوافق بعد.';
  const chips=entries.map(([key,value])=>'<span>'+escapeHTML(labels[key]||key)+': '+Number(value.score)+'%</span>').join('');
  return '<div class="ac-compat offer-compatibility"><b>مدى التوافق المبدئي معك: '+Number(score)+'%</b><small>'+escapeHTML(explanation)+' · المقارنة اعتمدت على '+coverage+'% من العوامل المتاحة من الطرفين.</small>'+(chips?'<div class="ac-compat-factors">'+chips+'</div>':'')+'</div>';
}

async function loadFeed(category) {
  if (!marriageMember || marriageMember.status !== 'approved') return;

  const cfg = categoryConfig(category);
  document.getElementById('sectionTitle').textContent = cfg.title;
  const box = document.getElementById('offerCards');
  document.getElementById('emptyMessage').hidden = true;
  box.innerHTML = '<div class="notice">جارٍ تحميل الطلبات...</div>';
  if(category==='men'&&marriageMember.gender==='female'){
    const {data:canViewVipListings,error:vipListingError}=await marriageDB.rpc('marriage_social_has_feature',{p_user_id:marriageUser.id,p_feature:'view_vip_listings'});
    if(vipListingError){box.innerHTML='<div class="notice">تعذر التحقق من صلاحية باقتك حالياً.</div>';return}
    if(!canViewVipListings){
      box.innerHTML='<article class="vip-listing-access-card"><div class="vip-listing-access-icon">♛</div><span>مساحة VIP للنساء</span><h3>عروض الرجال المميزة بانتظارك</h3><p>فعّلي باقة VIP المناسبة لتشاهدي طلبات الرجال VIP وتفاصيلها وتتواصلي وفق ضوابط الموقع.</p><ul><li>مشاهدة طلبات الرجال VIP</li><li>تصفح الملفات الشخصية وفق باقتك</li><li>معرفة زوار ملفك ومزايا إضافية</li></ul><button type="button" class="details-button" onclick="openModal(\'vipModal\')">اكتشفي باقات VIP ✦</button></article>';
      document.getElementById('resultCount').textContent='محتوى مميز للأعضاء المشتركات';
      await renderBanners([],marriageMember.gender);
      return;
    }
  }

  const fields = [
    'id','member_id','gender','age','job','city','religion','hobbies','preferred_hobbies','education_level','education_specialty','request_photo_url','weight_kg','weight_accuracy','height_cm','height_accuracy','wants_children','has_children','smoking_status',
    'preferred_religion','age_from','age_to','about','partner','marital_status',
    'preferred_partner_statuses','accepts_polygamy','contact_method','contact_phone','financial_level','request_type','admin_badge',
    'badge_color','card_theme','banner_mode','banner_priority','banner_enabled',
    'banner_until','starts_at','ends_at','created_at'
  ].join(',');

  let data=null,error=null;
  if (category === 'women') {
    const result = await marriageDB.rpc('marriage_women_feed');
    data=result.data;error=result.error;
  } else {
    const result = await marriageDB.from('marriage_requests')
      .select(fields)
      .eq('is_published',true)
      .eq('gender',cfg.gender)
      .eq('request_type',cfg.type)
      .order('banner_priority',{ascending:false})
      .order('created_at',{ascending:false});
    data=result.data;error=result.error;
  }

  if (error) {
    box.innerHTML = '<div class="notice">تعذر تحميل الطلبات: ' +
      escapeHTML(error.message) + '</div>';
    return;
  }

  currentRequests = data || [];
  await signMarriageRequestPhotos(currentRequests);
  const now = Date.now();
  currentRequests = currentRequests.filter(r =>
    (!r.starts_at || new Date(r.starts_at).getTime() <= now) &&
    (!r.ends_at || new Date(r.ends_at).getTime() > now)
  );

  if(marriageMember?.status==='approved'&&marriageUser?.id){
    const memberIds=[...new Set(currentRequests
      .filter(r=>r.member_id&&r.member_id!==marriageUser.id&&r.is_vip_teaser!==true)
      .map(r=>r.member_id))];
    if(memberIds.length){
      const {data:compatibilityRows,error:compatibilityError}=await marriageDB.rpc(
        'marriage_my_feed_compatibility',{p_member_ids:memberIds}
      );
      if(!compatibilityError&&Array.isArray(compatibilityRows)){
        const compatibilityByMember=new Map(compatibilityRows.map(item=>[item.member_id,item]));
        currentRequests=currentRequests.map(row=>{
          const match=compatibilityByMember.get(row.member_id);
          return match?{...row,compatibility_score:match.compatibility_score,compatibility_factors:match.compatibility_factors}:row;
        });
      }else if(compatibilityError){
        console.warn('تعذر تحميل التوافق المبدئي للبطاقات:',compatibilityError.message);
      }
    }
  }

  refreshMarriageFilters();

  if (!currentRequests.length) {
    box.innerHTML = '';
    document.getElementById('emptyMessage').hidden = false;
    document.getElementById('resultCount').textContent = '0 طلب';
    await renderBanners([],marriageMember.gender);
    return;
  }

  document.getElementById('emptyMessage').hidden = true;
  document.getElementById('resultCount').textContent =
    currentRequests.length + ' طلب';

  const profileIds=[...new Set(currentRequests.filter(r=>r.member_id&&r.is_vip_teaser!==true).map(r=>r.member_id))];
  const profileResult=profileIds.length
    ? await marriageDB.from('marriage_member_profiles').select('user_id,nickname,avatar').in('user_id',profileIds)
    : {data:[]};
  const publicProfilesById=new Map((profileResult.data||[]).map(profile=>[profile.user_id,profile]));
  const cards = await Promise.all(currentRequests.map(r=>renderRequestCard(r,publicProfilesById.get(r.member_id)||null)));
  box.innerHTML = cards.join('');
  await renderBanners(currentRequests,marriageMember.gender);
  applyFilters();
}


async function renderRequestCard(r, publicProfile=null) {
  if (r.is_vip_teaser === true) {
    return `<article class="offer-card real-offer women-vip vip-teaser-card" data-age="${Number(r.age)||''}">
      <div class="offer-top">
        <div class="vip-teaser-photo ${r.has_photo?'has-photo':''}"><span class="vip-teaser-blur">👤</span><small>${r.has_photo?'الصورة محجوبة':'ملف VIP'}</small></div>
        <div class="offer-info">
          <span class="offer-kind">✦ فرصة توافق من قسم VIP</span>
          <h3>${escapeHTML(r.display_name||'شخص من VIP')} · ${Number(r.age)||'—'} سنة</h3>
          <p>بقية المعلومات متاحة للمشتركين فقط</p>
        </div>
      </div>
      <div class="vip-teaser-locked"><span>🔒 التفاصيل والصورة مخفية</span></div>
      <div class="offer-footer"><button class="details-button vip-teaser-cta" onclick="openModal('vipModal')">⭐ فعّل VIP لعرض التفاصيل والتقدم</button></div>
    </article>`;
  }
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

  const maritalLabels = {single:'أعزب/عزباء',divorced:'مطلق/مطلقة',widowed:'أرمل/أرملة',married:'متزوج'};
  const maritalTag = r.marital_status ? `<span class="marital-tag">${escapeHTML(maritalLabels[r.marital_status]||r.marital_status)}</span>` : '';
  const preferenceLabels={any:'لا يهمني',single:'أعزب/عزباء',divorced:'مطلق/مطلقة',widowed:'أرمل/أرملة',married:'متزوج'};
  const preferenceTag=(r.preferred_partner_statuses||[]).length ? `<span class="marital-tag">يقبل: ${escapeHTML((r.preferred_partner_statuses||[]).map(v=>preferenceLabels[v]||v).join('، '))}</span>` : '';
  const polygamyTag=r.gender==='female'&&r.accepts_polygamy===true?'<span class="marital-tag">تقبل التعدد</span>':'';
  const measureText=(value,accuracy,unit)=>value===null||value===undefined||value===''?'':(accuracy==='approximate'?'حوالي ':'')+Number(value).toLocaleString('en-US')+' '+unit+(accuracy==='exact'?' · دقيق':'');
  const measureTags=[r.weight_kg!==null&&r.weight_kg!==undefined?'<span class="measure-tag">الوزن: '+escapeHTML(measureText(r.weight_kg,r.weight_accuracy,'كغ'))+'</span>':'',r.height_cm!==null&&r.height_cm!==undefined?'<span class="measure-tag">الطول: '+escapeHTML(measureText(r.height_cm,r.height_accuracy,'سم'))+'</span>':''].join('');
  const familyLabels={wants_children:{yes:'يرغب بالإنجاب',no:'لا يرغب بالإنجاب',depends:'الإنجاب حسب الظروف',prefer_not_to_say:'يفضل عدم الإجابة'},has_children:{yes:'لديه أطفال',no:'ليس لديه أطفال',prefer_not_to_say:'يفضل عدم الإجابة'},smoking_status:{smoker:'مدخن',non_smoker:'غير مدخن',prefer_not_to_say:'يفضل عدم الإجابة'}};
  const familyTags=[r.wants_children,r.has_children,r.smoking_status].map((v,i)=>{const k=['wants_children','has_children','smoking_status'][i];return v&&familyLabels[k][v]?'<span class="measure-tag">'+familyLabels[k][v]+'</span>':'';}).join('');
  const vip = r.request_type === 'VIP';
  const theme = vip
    ? (r.gender === 'female' ? 'women-vip' : 'men-vip')
    : 'free-offer';

  publicProfile = publicProfile || null;
  const displayName = publicProfile?.nickname
    ? escapeHTML(publicProfile.nickname)
    : (r.gender === 'female' ? 'عضوة' : 'عضو');
  const displayAvatar = escapeHTML(publicProfile?.avatar || (r.gender === 'female' ? '♀' : '♂'));
  const avatarMarkup=r.request_photo_url ? '<img class="offer-photo" src="'+escapeHTML(r.request_photo_url)+'" alt="الصورة الشخصية" loading="lazy">' : '<div class="avatar">'+displayAvatar+'</div>';
  const compatibilityMarkup=!owner?compatibilitySummaryMarkup(r.compatibility_score,r.compatibility_factors):'';

  return `<article class="offer-card real-offer ${theme}" data-request-id="${escapeHTML(r.id)}" data-city="${escapeHTML(r.city||'')}"
    data-age="${r.age}" data-job="${escapeHTML(r.job||'')}">
    <div class="offer-top">
      ${avatarMarkup}
      <div class="offer-info">
        <span class="offer-kind">${vip?'✦ عرض VIP':'طلب زواج عادي'}</span>
        <h3>${displayName} · ${r.age} سنة</h3>
        <p>${escapeHTML(r.city||'')} · ${escapeHTML(r.job||'')}</p>
      </div>
      ${renderAdminBadges(r)}
    </div>
    <div class="offer-details offer-preview">
      <div class="marital-tags">${maritalTag}${preferenceTag}${polygamyTag}</div><div class="request-card-tags">${measureTags}${familyTags}${(r.hobbies||[]).slice(0,5).map(v=>"<span>#"+escapeHTML(v)+"</span>").join("")}</div>
      ${compatibilityMarkup}
      <p>${escapeHTML((r.about||'').slice(0,125))}${(r.about||'').length>125?'…':''}</p>
    </div>
    <div class="offer-footer">
      <button class="details-button" onclick="openRequestDetails('${r.id}')">عرض التفاصيل كاملة ←</button>
      <button class="like-button ${liked?'liked':''}" data-request-like onclick="toggleLike('${r.id}')">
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
  requestDetailsScrollY = window.scrollY || 0;
  const isOwner = !!(marriageUser && r.member_id === marriageUser.id);

  let modal = document.getElementById('requestDetailsModal');
  if (r.is_vip_teaser === true) {
    if (!modal) {
      modal=document.createElement('div');modal.id='requestDetailsModal';modal.className='modal-backdrop';document.body.appendChild(modal);
    }
    modal.innerHTML=`<article class="modal request-details-modal vip-teaser-details">
      <div class="details-sticky-head"><button type="button" class="details-back-button marriage-universal-back" onclick="closeModal('requestDetailsModal')">‹ رجوع إلى البطاقات</button><span>فرصة من VIP</span></div>
      <button type="button" class="close" onclick="closeModal('requestDetailsModal')" aria-label="إغلاق">×</button>
      <div class="modal-symbol">✦</div><span class="details-type">فرصة VIP</span>
      <h2>${escapeHTML(r.display_name||'شخص من VIP')} · ${Number(r.age)||'—'} سنة</h2>
      <div class="vip-teaser-photo-large"><span class="vip-teaser-blur">👤</span><b>${r.has_photo?'الصورة الشخصية محجوبة':'الملف الشخصي محجوب'}</b></div>
      <p class="details-subtitle">هذا الملف ضمن قسم VIP. الاسم والعمر فقط ظاهرين حالياً، وبقية التفاصيل محمية.</p>
      <div class="vip-teaser-locked"><span>🔒 لا يمكن إرسال طلب تعارف قبل تفعيل VIP.</span></div>
      <button type="button" class="primary-btn full" onclick="closeModal('requestDetailsModal');openModal('vipModal')">⭐ فعّل VIP لعرض التفاصيل وإرسال طلب التعارف</button>
    </article>`;
    modal.classList.add('show');
    return;
  }
  if (!modal) {
    modal = document.createElement('div');
    modal.id = 'requestDetailsModal';
    modal.className = 'modal-backdrop';
    document.body.appendChild(modal);
  }

  const row = (label, value) => value
    ? `<div class="detail-row"><b>${label}</b><span>${escapeHTML(String(value))}</span></div>`
    : '';
  const measureText=(value,accuracy,unit)=>value===null||value===undefined||value===''?'':(accuracy==='approximate'?'حوالي ':'')+Number(value).toLocaleString('en-US')+' '+unit+(accuracy==='exact'?' (بالضبط)':'');

  const ageRange = r.age_from || r.age_to
    ? `${r.age_from || 'غير محدد'} إلى ${r.age_to || 'غير محدد'}`
    : '';

  const genderLabel = r.gender === 'female' ? 'امرأة' : 'رجل';
  const typeLabel = r.request_type === 'VIP' ? 'عرض VIP مميز' : 'طلب زواج عادي';

  modal.innerHTML = `
    <article class="modal request-details-modal">
      <div class="details-sticky-head"><button type="button" class="details-back-button marriage-universal-back" onclick="closeModal('requestDetailsModal')">‹ رجوع إلى البطاقات</button><span>تفاصيل الطلب</span></div>
      <button type="button" class="close" onclick="closeModal('requestDetailsModal')" aria-label="إغلاق">×</button>
      <div class="modal-symbol">${r.gender === 'female' ? '♀' : '♂'}</div>
      <span class="details-type">${escapeHTML(typeLabel)}</span>
      <h2>${r.gender === 'female' ? 'طلب تعارف جاد' : 'طلب زواج جاد'}</h2>
      <p class="details-subtitle">معلومات الطلب المنشور والمعتمد من إدارة خدمة</p>

      ${r.request_photo_url ? '<img class="details-request-photo" src="'+escapeHTML(r.request_photo_url)+'" alt="صورة صاحب الطلب">' : ''}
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
        ${row('الحالة الاجتماعية', ({single:'أعزب/عزباء',divorced:'مطلق/مطلقة',widowed:'أرمل/أرملة',married:'متزوج'})[r.marital_status] || '')}
        ${row('العمر', `${r.age} سنة`)}
        ${row('المدينة', r.city)}
        ${row('المهنة', r.job)}
        ${row('الوزن',r.weight_kg!==null&&r.weight_kg!==undefined?measureText(r.weight_kg,r.weight_accuracy,'كغ'):'')}
        ${row('الطول',r.height_cm!==null&&r.height_cm!==undefined?measureText(r.height_cm,r.height_accuracy,'سم'):'')}
        ${row('الرغبة بالإنجاب مستقبلاً',({yes:'نعم',no:'لا',depends:'حسب الظروف',prefer_not_to_say:'أفضل عدم الإجابة'})[r.wants_children]||'')}
        ${row('الأطفال من زواج سابق',({yes:'نعم',no:'لا',prefer_not_to_say:'أفضل عدم الإجابة'})[r.has_children]||'')}
        ${row('التدخين',({smoker:'مدخن',non_smoker:'غير مدخن',prefer_not_to_say:'أفضل عدم الإجابة'})[r.smoking_status]||'')}
        ${row('المستوى الدراسي', ({primary:'ابتدائي',preparatory:'إعدادي',secondary:'ثانوي',university:'جامعي'})[r.education_level]||'')}
        ${row('الاختصاص الجامعي',r.education_specialty)}
        ${row('الوضع المادي', r.financial_level)}
        ${row('الطائفة', r.religion)}
      </div>

      <div class="details-group">
        <h3>مواصفات الشريك المطلوب</h3>
        ${row('الطائفة المطلوبة', r.preferred_religion)}
        ${row('العمر المطلوب', ageRange)}
        ${row('هوايات صاحب الطلب',(r.hobbies||[]).join('، '))}
        ${row('هوايات يفضلها في الشريك',(r.preferred_hobbies||[]).join('، '))}
        ${row('الحالة الاجتماعية المطلوبة', (r.preferred_partner_statuses||[]).map(v=>({any:'لا يهمني',single:'أعزب/عزباء',divorced:'مطلق/مطلقة',widowed:'أرمل/أرملة',married:'متزوج'}[v]||v)).join('، '))}
        ${r.gender==='female' ? row('قبول التعدد',r.accepts_polygamy===true?'نعم، أقبل الزواج برجل متزوج':'لا أقبل التعدد') : ''}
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
        🔒 الاسم الحقيقي لا يظهر ضمن بيانات الطلب.
        ${r.contact_method ? `<p>طريقة التواصل: ${escapeHTML(r.contact_method)}</p>` : ''}
      </div>
      ${(() => {
        const digits = normalizeMarriageContactPhone(r.contact_phone).replace(/\D/g, '');
        return digits.length >= 7 ? '<div class="public-contact-actions detail-contact-actions">' +
          '<a class="detail-whatsapp" href="https://wa.me/' + digits + '" target="_blank" rel="noopener noreferrer">واتساب</a>' +
          '<a class="detail-call" href="tel:+' + digits + '">اتصال مباشر</a></div>' : '';
      })()}
      ${!isOwner ? '<section class="detail-inapp-contact"><h3>تواصل داخل الموقع</h3><p>أرسل طلب تواصل خاص. بعد موافقة صاحب الطلب، تصبح الدردشة متاحة بينكما.</p><button type="button" class="detail-chat-button" onclick="startProfileContact(\''+String(r.id)+'\')">💬 طلب تواصل ودردشة</button><div id="detailContactFeedback" role="status"></div></section>' : ''}
      <div class="details-bottom-back"><button type="button" onclick="closeModal('requestDetailsModal')">رجوع إلى البطاقات</button></div>
    </article>
  `;

  modal.classList.add('show');
}

async function startProfileContact(requestId) {
  const request = currentRequests.find(item => String(item.id) === String(requestId));
  const feedback = document.getElementById('detailContactFeedback');
  if (!marriageUser || !marriageMember || marriageMember.status !== 'approved') {
    openModal('loginModal');
    if (feedback) feedback.textContent = 'سجّل الدخول أولاً لإرسال طلب التواصل.';
    return;
  }
  if (!request || !request.member_id || request.member_id === marriageUser.id) return;
  const message = prompt('اكتب رسالة طلب التواصل (5 أحرف على الأقل):');
  if (message === null) return;
  if (message.trim().length < 5 || message.trim().length > 600) {
    if (feedback) feedback.textContent = 'يجب أن تكون الرسالة بين 5 و600 حرف.';
    return;
  }
  const button = document.querySelector('.detail-chat-button');
  if (button) { button.disabled = true; button.textContent = 'جارٍ إرسال الطلب...'; }
  const {error} = await marriageDB.from('marriage_contact_requests').insert({
    request_id:request.id, sender_id:marriageUser.id, recipient_id:request.member_id, message:message.trim()
  });
  if (error) {
    if (feedback) feedback.textContent = error.code === '23505' ? 'لديك طلب تواصل سابق مع هذا العضو.' : 'تعذر إرسال الطلب: '+error.message;
    if (button) { button.disabled = false; button.textContent = '💬 طلب تواصل ودردشة'; }
    return;
  }
  if (feedback) feedback.textContent = 'تم إرسال طلب التواصل. ستظهر الدردشة بعد موافقة الطرف الآخر.';
  if (button) { button.disabled = true; button.textContent = '✓ تم إرسال الطلب'; }
}

async function toggleLike(id) {
  if (!marriageMember || marriageMember.status !== 'approved') {
    openModal('loginModal'); return;
  }
  const card=[...document.querySelectorAll('.offer-card[data-request-id]')].find(node=>node.dataset.requestId===String(id));
  const button=card?.querySelector('[data-request-like]');
  const countNode=button?.querySelector('span');
  const wasLiked=button?.classList.contains('liked')===true;
  const previousCount=Number(countNode?.textContent||0);
  if(button){
    button.disabled=true;
    button.classList.toggle('liked',!wasLiked);
    if(countNode)countNode.textContent=String(Math.max(0,previousCount+(wasLiked?-1:1)));
    if(button.firstChild)button.firstChild.textContent=wasLiked?'♡ ':'♥ ';
  }
  const {error}=await marriageDB.rpc('marriage_toggle_like',{p_request_id:id});
  if(button){
    button.disabled=false;
    if(error){
      button.classList.toggle('liked',wasLiked);
      if(countNode)countNode.textContent=String(previousCount);
      if(button.firstChild)button.firstChild.textContent=wasLiked?'♥ ':'♡ ';
    }
  }
  if(error)alert('تعذر تسجيل الإعجاب: '+error.message);
}

async function renderBanners(requests,viewerGender) {
  let wrap=document.getElementById('featuredBanners');
  if(!wrap){
    wrap=document.createElement('div');
    wrap.id='featuredBanners';
    wrap.className='featured-banners';
    const section=document.getElementById('listSection');
    section.insertBefore(wrap,section.querySelector('.marriage-filters') || section.firstChild);
  }

  const now=Date.now();
  const requestBanners=requests.filter(r=>
    r.banner_enabled===true &&
    r.banner_mode && r.banner_mode!=='none' &&
    (!r.banner_until || new Date(r.banner_until).getTime()>now)
  ).sort((a,b)=>(Number(b.banner_priority)||0)-(Number(a.banner_priority)||0));

  // Public clients must read the published banner projection, not the
  // admin-only settings table. The admin panel syncs these rows on every save.
  const {data:packageBannersData,error:packageBannersError}=await marriageDB
    .from('marriage_public_banners')
    .select('id,title,description,audience,color,mode,starts_at,ends_at,active,updated_at')
    .order('updated_at',{ascending:false});
  let packageBanners=packageBannersError ? [] : (packageBannersData || []);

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

function refreshMarriageFilters() {
  const select = document.getElementById('cityFilter');
  if (!select) return;
  const previous = select.value;
  const cities = [...new Set(currentRequests
    .map(request => String(request.city || '').trim())
    .filter(Boolean))].sort((a,b) => a.localeCompare(b,'ar'));
  select.innerHTML = '<option value="">كل المحافظات</option>' +
    cities.map(city => '<option value="' + escapeHTML(city) + '">' +
      escapeHTML(city) + '</option>').join('');
  if (cities.includes(previous)) select.value = previous;
}

function resetMarriageFilters() {
  const city = document.getElementById('cityFilter');
  const age = document.getElementById('ageFilter');
  const job = document.getElementById('jobFilter');
  if (city) city.value = '';
  if (age) age.value = '';
  if (job) job.value = '';
  applyFilters();
}

function applyFilters() {
  const city = document.getElementById('cityFilter')?.value || '';
  const age = document.getElementById('ageFilter')?.value || '';
  const job = (document.getElementById('jobFilter')?.value || '').trim().toLocaleLowerCase('ar');
  const range = age ? age.split('-').map(Number) : [0,999];
  let visible = 0;

  document.querySelectorAll('#offerCards .offer-card').forEach(card => {
    const a = Number(card.dataset.age);
    const cardJob = (card.dataset.job || '').toLocaleLowerCase('ar');
    const ok = (!city || card.dataset.city === city) &&
      a >= range[0] && a <= range[1] &&
      (!job || cardJob.includes(job));
    card.hidden = !ok;
    if (ok) visible++;
  });
  const count = document.getElementById('resultCount');
  const empty = document.getElementById('emptyMessage');
  if (count) count.textContent = visible+' طلب';
  if (empty) empty.hidden = visible > 0;
}

async function openMyRequests() {
  if (!marriageUser) {
    openModal('loginModal');
    return;
  }
  if (!marriageMember || marriageMember.status !== 'approved') {
    authMessage('سجّل الدخول أولاً لعرض طلباتك.');
    return;
  }
  const modal = document.getElementById('marriageRequestsModal');
  const box = document.getElementById('marriageMyRequestsList');
  // Replace any currently open modal instead of stacking account screens.
  showOnlyMarriageModal(modal);
  box.textContent = 'جارٍ تحميل طلباتك...';
  const {data,error} = await marriageDB.from('marriage_requests')
    .select('id,age,city,job,request_type,is_published,created_at,archived_at')
    .eq('member_id',marriageUser.id)
    .order('created_at',{ascending:false});
  if (error) {
    box.textContent = 'تعذر تحميل طلباتك: ' + error.message;
    return;
  }
  if (!data || !data.length) {
    box.innerHTML = '<div class="my-request-empty">لم ترسل أي طلب بعد. يمكنك تقديم طلب جديد من زر «إضافة طلب».</div>';
    return;
  }
  box.innerHTML = data.map(r => {
    const status = r.archived_at ? 'مؤرشف' : r.is_published ? 'تمت الموافقة والنشر' : 'بانتظار مراجعة الإدارة';
    const cls = r.archived_at ? 'archived' : r.is_published ? 'published' : 'pending';
    return '<article class="my-request-item">' +
      '<div><b>' + escapeHTML(r.request_type || 'طلب عادي') + ' · ' + escapeHTML(r.age) + ' سنة</b>' +
      '<p>' + escapeHTML(r.city || '') + ' · ' + escapeHTML(r.job || '') + '</p>' +
      '<small>تاريخ الإرسال: ' + new Date(r.created_at).toLocaleDateString('ar') + '</small></div>' +
      '<span class="my-request-status ' + cls + '">' + status + '</span></article>';
  }).join('');
}

function normalizeMarriageContactPhone(value) {
  let raw = String(value || '').trim();
  let digits = raw.replace(/\D/g, '');
  if (digits.startsWith('00')) digits = digits.slice(2);
  if (!digits) return '';
  // Syrian numbers work whether the user enters +963, 00963, 09..., or 9...
  if (digits.startsWith('963')) return '+' + digits;
  if (raw.startsWith('+') || raw.startsWith('00')) return '+' + digits;
  if (digits.startsWith('0')) digits = digits.slice(1);
  if (digits.length === 9 && digits.startsWith('9')) return '+963' + digits;
  if (digits.length >= 7 && digits.length <= 10) return '+963' + digits;
  return '+' + digits;
}

function updateContactFields() {
  const form = document.getElementById('marriageRequestForm');
  if (!form) return;
  const method = form.elements.contact?.value || 'direct';
  const privateBox = document.getElementById('privateContactField');
  const publicBox = document.getElementById('publicContactField');
  const privateInput = form.elements.private_contact_phone;
  const publicInput = form.elements.contact_phone;
  const publicLabel = document.getElementById('publicContactLabel');
  const publicHint = document.getElementById('publicContactHint');
  const isAdmin = method === 'admin';
  const isGuardian = method === 'guardian';
  if (privateBox) privateBox.hidden = !isAdmin;
  if (publicBox) publicBox.hidden = isAdmin;
  if (privateInput) privateInput.required = isAdmin;
  if (publicInput) publicInput.required = !isAdmin;
  if (publicLabel) publicLabel.firstChild.textContent = isGuardian ? 'رقم هاتف ولي الأمر' : 'رقم هاتفك للتواصل المباشر';
  if (publicHint) {
    publicHint.hidden = !isGuardian;
    publicHint.textContent = 'هذا الرقم رح يظهر ضمن بطاقة طلب الزواج.';
  }
}
async function hasActiveMaleVipPosting() {
  if (!marriageUser || marriageMember?.gender !== 'male') return false;
  const now = new Date().toISOString();
  const {data,error} = await marriageDB.from('marriage_vip_subscriptions')
    .select('id')
    .eq('user_id',marriageUser.id)
    .eq('audience','male')
    .eq('active',true)
    .in('payment_status',['paid','waived'])
    .lte('starts_at',now)
    .gt('ends_at',now)
    .limit(1);
  if (error) {
    console.warn('تعذر التحقق من اشتراك VIP؛ سيتم اعتماد القسم العادي:',error.message);
    return false;
  }
  return !!data?.length;
}

async function configureMaritalFields() {
  const form=document.getElementById('marriageRequestForm');
  if(!form || !marriageMember)return;
  const gender=marriageMember.gender;
  const own=form.elements.marital_status;
  const choices=document.getElementById('partnerStatusChoices');
  const polygamy=document.getElementById('requestPolygamy');
  own.innerHTML=gender==='male'
    ? '<option value="">اختر حالتك الاجتماعية</option><option value="single">أعزب</option><option value="divorced">مطلق</option><option value="widowed">أرمل</option><option value="married">متزوج</option>'
    : '<option value="">اختاري حالتك الاجتماعية</option><option value="single">عزباء</option><option value="divorced">مطلقة</option><option value="widowed">أرملة</option>';
  const options=gender==='male'?[['any','لا يهمني'],['single','عزباء'],['divorced','مطلقة'],['widowed','أرملة']]:[['any','لا يهمني'],['single','أعزب'],['divorced','مطلق'],['widowed','أرمل'],['married','متزوج']];
  choices.innerHTML=options.map(([value,label])=>'<label class="preference-chip"><input type="checkbox" name="preferred_partner_statuses" value="'+value+'" data-partner-status="'+value+'"><span>'+label+'</span></label>').join('');
  document.getElementById('requestPolygamyField').hidden=gender!=='female';
  polygamy.required=gender==='female';polygamy.value='';
  choices.querySelectorAll('input').forEach(input=>input.addEventListener('change',()=>{
    const any=choices.querySelector('[value="any"]');
    if(input.value==='any'&&input.checked)choices.querySelectorAll('input:not([value="any"])').forEach(x=>x.checked=false);
    else if(input.checked&&any)any.checked=false;
  }));
  polygamy.onchange=()=>{
    const married=choices.querySelector('[data-partner-status="married"]');
    if(married){married.disabled=polygamy.value!=='true';if(married.disabled)married.checked=false;}
  };
  polygamy.onchange();
}
async function configureRequestTypeControl() {
  const label=document.getElementById('requestTypeLabel');
  const select=document.querySelector('#marriageRequestForm [name="request_type"]');
  const hint=document.getElementById('requestTypeHint');
  if (!label || !select || !hint || !marriageMember) return;
  label.hidden=false;
  select.disabled=true;
  select.value='عادي';
  hint.hidden=false;
  hint.textContent='جارٍ تحديد قسم نشر طلبك...';

  if (marriageMember.gender === 'female') {
    select.value='VIP';
    label.hidden=true;
    hint.textContent='طلبكِ سينتقل تلقائياً إلى قسم النساء VIP.';
    return;
  }

  const activeVip=await hasActiveMaleVipPosting();
  if (activeVip) {
    label.hidden=false;
    select.disabled=false;
    hint.textContent='اشتراك VIP فعّال: يمكنك اختيار نشر طلبك في VIP أو القسم العادي.';
  } else {
    label.hidden=true;
    select.value='عادي';
    hint.textContent='سيُنشر طلبك تلقائياً ضمن الطلبات العادية. اختيار VIP متاح عند تفعيل باقة VIP.';
  }
}

async function submitMarriageRequest(event) {
  event.preventDefault();
  if (!marriageUser || !marriageMember || marriageMember.status !== 'approved') {
    openModal('loginModal');
    authMessage('سجّل الدخول أو أنشئ حساباً أولاً قبل إرسال طلب الزواج.');
    return;
  }

  const form = event.target;
  if(!marriageProfile) await loadMarriageProfile();
  const messageBox = document.getElementById('marriageRequestMessage');
  const button = form.querySelector('[type="submit"]');
  const values = Object.fromEntries(new FormData(form).entries());
  const hobbies=Array.from(form.querySelectorAll('[name="requestHobbies"]:checked')).map(x=>x.value);
  const preferredHobbies=Array.from(form.querySelectorAll('[name="requestPreferredHobbies"]:checked')).map(x=>x.value);
  if(hobbies.length>5||preferredHobbies.length>5){showMessage('يمكن اختيار خمس هوايات كحد أقصى في كل مجموعة.',true);return;}
  if(!marriageProfile?.nickname){showMessage('ثبّت اسمك المستعار أولاً من إعدادات حسابي.',true);return;}
  const age = Number(values.age);
  const ageFrom = values.age_from ? Number(values.age_from) : null;
  const ageTo = values.age_to ? Number(values.age_to) : null;
  const selectedGender = values.gender === 'رجل' ? 'male' : values.gender === 'امرأة' ? 'female' : '';

  function showMessage(message,error=false){
    messageBox.hidden=false;
    messageBox.textContent=message;
    messageBox.className=error?'notice profile-error':'notice profile-success';
  }

  if (selectedGender !== marriageMember.gender) {
    showMessage('الجنس في الطلب يجب أن يطابق جنس حسابك المسجل.', true);
    return;
  }
  const weight=values.weight_kg?Number(values.weight_kg):null;
  const height=values.height_cm?Number(values.height_cm):null;
  if(weight!==null&&(!Number.isFinite(weight)||weight<25||weight>350||!['exact','approximate'].includes(values.weight_accuracy))){showMessage('أدخل وزناً بين 25 و350 كغ وحدد إن كان دقيقاً أم تقريبياً.',true);return;}
  if(height!==null&&(!Number.isFinite(height)||height<100||height>250||!['exact','approximate'].includes(values.height_accuracy))){showMessage('أدخل طولاً بين 100 و250 سم وحدد إن كان دقيقاً أم تقريبياً.',true);return;}
  const maritalStatus=values.marital_status;
  const preferredStatuses=Array.from(form.querySelectorAll('[name="preferred_partner_statuses"]:checked')).map(x=>x.value);
  const acceptsPolygamy=marriageMember.gender==='female' && values.accepts_polygamy==='true';
  if(!maritalStatus||!preferredStatuses.length){showMessage('حدد حالتك الاجتماعية والحالات الاجتماعية التي تناسبك في الشريك.',true);return;}
  if(marriageMember.gender==='female'&&!values.accepts_polygamy){showMessage('حددي موقفك من الزواج برجل متزوج.',true);return;}
  if(marriageMember.gender==='female'&&preferredStatuses.includes('married')&&!acceptsPolygamy){showMessage('اختيار رجل متزوج يتطلب قبولك بالتعدد أولاً.',true);return;}
  if (!Number.isInteger(age) || age < 18 || age > 90) {
    showMessage('العمر يجب أن يكون بين 18 و90 سنة.', true);
    return;
  }
  if ((ageFrom !== null && (!Number.isInteger(ageFrom) || ageFrom < 18 || ageFrom > 90)) ||
      (ageTo !== null && (!Number.isInteger(ageTo) || ageTo < 18 || ageTo > 90)) ||
      (ageFrom !== null && ageTo !== null && ageTo < ageFrom)) {
    showMessage('تحقق من مجال العمر المطلوب؛ يجب أن يكون منطقياً وبين 18 و90.', true);
    return;
  }
  const contactMethod = values.contact || 'direct';
  const chosenPhone = normalizeMarriageContactPhone(contactMethod === 'admin' ? values.private_contact_phone || '' : values.contact_phone || '');
  if (chosenPhone.replace(/\D/g, '').length < 7) {
    showMessage(contactMethod === 'admin' ? 'يرجى إدخال رقم هاتفك السري بشكل صحيح.' : contactMethod === 'guardian' ? 'يرجى إدخال رقم هاتف ولي الأمر بشكل صحيح.' : 'يرجى إدخال رقم هاتفك للتواصل المباشر بشكل صحيح.', true);
    return;
  }

  if (!values.job?.trim() || !values.city?.trim() ||
      !values.about?.trim() || !values.partner?.trim()) {
    showMessage('يرجى إكمال المهنة والمدينة والنبذة ومواصفات الشريك.', true);
    return;
  }

  const photoFile=form.elements.request_photo?.files?.[0];
  if(photoFile){if(!['image/jpeg','image/png','image/webp'].includes(photoFile.type)||photoFile.size>5*1024*1024){showMessage('الصورة يجب أن تكون JPG أو PNG أو WebP وألا يتجاوز حجمها 5 ميغابايت.',true);return;}const ext=photoFile.type==='image/png'?'png':photoFile.type==='image/webp'?'webp':'jpg';const path=marriageUser.id+'/request-'+crypto.randomUUID()+'.'+ext;const {error:uploadError}=await marriageDB.storage.from('marriage-request-photos').upload(path,photoFile,{contentType:photoFile.type,upsert:false});if(uploadError){showMessage('تعذر رفع الصورة: '+uploadError.message,true);return;}values.request_photo_url=path;}
  
  const activeMaleVip = marriageMember.gender === 'male' ? await hasActiveMaleVipPosting() : false;
  const payload = {
    member_id: marriageUser.id,
    gender: marriageMember.gender,
    age,
    job: values.job.trim(),
    city: values.city.trim(),
    religion: values.religion === 'أفضل عدم الإجابة' ? null : values.religion,
    preferred_religion: values.preferred_religion || null,
    age_from: ageFrom,
    age_to: ageTo,
    about: values.about.trim(),
    partner: values.partner.trim(),
    marital_status: maritalStatus,
    preferred_partner_statuses: preferredStatuses,
    accepts_polygamy: acceptsPolygamy,
    hobbies,preferred_hobbies:preferredHobbies,
    weight_kg:values.weight_kg?Number(values.weight_kg):null,weight_accuracy:values.weight_kg?values.weight_accuracy:null,
    height_cm:values.height_cm?Number(values.height_cm):null,height_accuracy:values.height_cm?values.height_accuracy:null,
    wants_children:values.wants_children||null,has_children:values.has_children||null,smoking_status:values.smoking_status||null,
    education_level:values.education_level||null,
    education_specialty:values.education_level==='university'?(values.education_specialty||'').trim()||null:null,
    request_photo_url:values.request_photo_url||null,
    contact_method: contactMethod === 'guardian' ? 'التواصل مع ولي الأمر' : contactMethod === 'direct' ? 'الاتصال المباشر' : 'عن طريق إدارة التطبيق',
    contact_phone: contactMethod === 'admin' ? null : chosenPhone,
    request_type: marriageMember.gender === 'female' ? 'VIP' :
      (activeMaleVip && values.request_type === 'VIP' ? 'VIP' : 'عادي'),
    is_published: false,
    banner_enabled: false,
    banner_mode: 'none',
    banner_priority: 0
  };

  button.disabled = true;
  button.textContent = 'جارٍ حفظ الطلب...';
  showMessage('جارٍ حفظ طلبك داخل التطبيق...');
  try {
    const {data:createdRequest,error} = await marriageDB.from('marriage_requests').insert(payload).select('id').single();
    if (error) throw error;
    if (contactMethod === 'admin') {
      const {error:privateContactError} = await marriageDB.rpc('marriage_save_private_request_contact', {
        p_request_id: createdRequest.id,
        p_phone: chosenPhone
      });
      if (privateContactError) throw new Error('تم إنشاء الطلب لكن تعذر حفظ رقم الاتصال السري: ' + privateContactError.message);
    }
    form.reset();
    updateContactFields();
    showMessage('تم حفظ طلبك بنجاح. أصبح الآن بانتظار مراجعة الإدارة، ولن يظهر للآخرين قبل الموافقة.');
    button.textContent = 'تم إرسال الطلب';
    setTimeout(() => {
      closeModal('requestModal');
      messageBox.hidden = true;
      button.disabled = false;
      button.textContent = 'حفظ الطلب وإرساله للمراجعة';
    }, 1800);
  } catch (error) {
    showMessage('تعذر حفظ الطلب: ' + (error.message || 'خطأ غير معروف'), true);
    button.disabled = false;
    button.textContent = 'حفظ الطلب وإرساله للمراجعة';
  }
}

async function waitForMarriageSupabase(timeout = 12000) {
  const started = Date.now();
  while (!window.supabase && Date.now() - started < timeout) {
    await new Promise(resolve => setTimeout(resolve, 120));
  }
  return window.supabase || null;
}

document.addEventListener('DOMContentLoaded',async()=>{
  const supabaseLibrary = await waitForMarriageSupabase();
  if (!supabaseLibrary) {
    authMessage('تعذر تحميل مكتبة الاتصال حالياً. يمكنك تصفح الموقع، وحاول تسجيل الدخول بعد التأكد من الإنترنت.');
    const loginButton = document.querySelector('.top-actions .login-btn');
    if (loginButton) loginButton.hidden = false;
    document.body.classList.remove('auth-state-pending');
    return;
  }

  marriageDB = supabaseLibrary.createClient(SUPABASE_URL,SUPABASE_KEY);
  const form = document.querySelector('#loginModal > form');
  form.addEventListener('submit',submitAuth);
  document.getElementById('marriageProfileForm')
    ?.addEventListener('submit',saveMarriageProfile);
  setAuthMode('login');
  form.querySelectorAll('input[name="gender"]').forEach(radio => {
    radio.addEventListener('change', () => setAuthGenderTheme(radio.value));
  });
  const phoneField = document.getElementById('phone');
  if (window.intlTelInput && phoneField) {
    marriagePhoneInput = window.intlTelInput(phoneField, {
      initialCountry: 'sy', separateDialCode: true, nationalMode: true,
      autoPlaceholder: 'polite', formatOnDisplay: true,
      preferredCountries: ['sy','nl','sa','ae','tr','de','se','us','gb'],
      countrySearch: true,
      loadUtils: () => import('https://cdn.jsdelivr.net/npm/intl-tel-input@25.3.1/build/js/utils.js')
    });
  }
  document.getElementById('toggleAuthPassword')?.addEventListener('click',() => {
    const field = document.getElementById('password');
    const toggle = document.getElementById('toggleAuthPassword');
    const showing = field.type === 'text';
    field.type = showing ? 'password' : 'text';
    toggle.textContent = showing ? 'إظهار' : 'إخفاء';
  });

  try {
  const {data} = await marriageDB.auth.getSession();
  if (data.session) {
    const {data:deviceBanned,error:deviceBanError}=await marriageDB.rpc('marriage_device_is_banned',{p_device_id:marriageDeviceId()});
    if(deviceBanError)throw deviceBanError;
    if(deviceBanned){
      await marriageDB.auth.signOut();
      authMessage('هذا الجهاز محظور من استخدام العضويات في التطبيق.',true);
    }else{
    marriageUser = data.session.user;
    const {data:member} = await marriageDB.from('marriage_members')
      .select('phone,gender,status')
      .eq('user_id',marriageUser.id).maybeSingle();
    marriageMember = member;
    if (!member) {
      // Clear stale sessions belonging to Auth-only duplicate accounts.
      await marriageDB.auth.signOut();
      marriageUser = null;
      marriageMember = null;
    }
    setAuthGenderTheme(member?.gender);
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
  }
  } catch (error) {
    console.warn('تعذر استعادة جلسة العضو:', error);
    const loginButton = document.querySelector('.top-actions .login-btn');
    if (loginButton) loginButton.hidden = false;
  } finally {
    document.body.classList.remove('auth-state-pending');
  }

  document.querySelectorAll('.modal-backdrop').forEach(modal=>{
    modal.addEventListener('click',e=>{
      if(e.target===modal) modal.classList.remove('show');
    });
  });
});


/* Universal back control for every marriage popup */
(function(){
  if(window.__marriageUniversalBackInstalled)return;
  window.__marriageUniversalBackInstalled=true;
  let lastActiveModal=null;
  let floatingBack=null;
  function ensureFloatingBack(){
    if(floatingBack && floatingBack.isConnected)return floatingBack;
    floatingBack=document.createElement('button');
    floatingBack.type='button';
    floatingBack.className='marriage-floating-back';
    floatingBack.setAttribute('aria-label','رجوع خطوة واحدة');
    floatingBack.innerHTML='<span aria-hidden="true">↩</span> رجوع';
    floatingBack.hidden=true;
    floatingBack.addEventListener('click',()=>{
      const visible=visibleModals();
      const active=visible[visible.length-1]||lastActiveModal;
      if(active){goBack(active);return;}
      const workspace=document.getElementById('categoryWorkspace');
      if(workspace && !workspace.hidden && typeof window.closeCategoryWorkspace==='function'){
        window.closeCategoryWorkspace();
      }
    });
    document.body.appendChild(floatingBack);
    return floatingBack;
  }
  function visibleModals(){return Array.from(document.querySelectorAll('.modal-backdrop.show'))}
  function closeCurrentModal(backdrop){
    if(!backdrop)return;
    if(backdrop.id==='privateChatModal'){
      const close=backdrop.querySelector('.pc-head button[aria-label="إغلاق"]');
      if(close){close.click();return}
    }
    const close=backdrop.querySelector('.ac-close, .close');
    if(close){close.click();return}
    backdrop.classList.remove('show');
  }
  function goBack(backdrop){
    const toMenu=backdrop.dataset.marriageBackToMenu==='1';
    closeCurrentModal(backdrop);
    // Closing a popup ends that flow; never restore a previously closed popup.
    if(toMenu && typeof window.toggleMarriageAccountMenu==='function'){
      window.toggleMarriageAccountMenu();lastActiveModal=null;return
    }
    lastActiveModal=null;
  }
  function addButton(backdrop){
    const card=backdrop.querySelector('.modal');
    if(!card || card.querySelector('.marriage-universal-back'))return;
    const button=document.createElement('button');
    button.type='button';button.className='marriage-universal-back';
    button.setAttribute('aria-label','رجوع خطوة واحدة');
    button.innerHTML='<span aria-hidden="true">↩</span> رجوع';
    button.addEventListener('click',()=>goBack(backdrop));
    const header=card.querySelector('.pc-head');
    if(header)header.insertBefore(button,header.firstChild);
    else card.insertBefore(button,card.firstChild);
  }
  function scan(){
    document.querySelectorAll('.modal-backdrop').forEach(addButton);
    const visible=visibleModals();
    const newest=visible[visible.length-1]||null;
    // Keep exactly one visible popup, even when other scripts open modals directly.
    visible.slice(0,-1).forEach(modal=>{
      modal.classList.remove('show');
      delete modal.dataset.marriageBackTarget;
      delete modal.dataset.marriageBackToMenu;
    });
    const floating=ensureFloatingBack();
    const workspace=document.getElementById('categoryWorkspace');
    const workspaceActive=!!(workspace && !workspace.hidden);
    // Only write when the value really changes: writing `hidden` again fires a new
    // attribute mutation, which re-runs scan() forever and freezes the page.
    // Show the floating button only when nothing else offers a way back:
    // an open popup already carries its own back button inside the card.
    const newestHasOwnBack=!!(newest && newest.querySelector('.marriage-universal-back'));
    const shouldHide=newest ? newestHasOwnBack : !workspaceActive;
    if(floating.hidden!==shouldHide)floating.hidden=shouldHide;
    const activeModalId=newest?.id||'';
    if(floating.dataset.activeModal!==activeModalId)floating.dataset.activeModal=activeModalId;
    const activeWorkspace=workspaceActive?'1':'0';
    if(floating.dataset.activeWorkspace!==activeWorkspace)floating.dataset.activeWorkspace=activeWorkspace;
    if(newest && newest!==lastActiveModal){
      const previous=lastActiveModal && lastActiveModal.classList.contains('show')?lastActiveModal:null;
      if(previous && previous!==newest){
        newest.dataset.marriageBackTarget=previous.id;
        delete newest.dataset.marriageBackToMenu;
      }else if(window.__marriageBackToMenuPending){
        newest.dataset.marriageBackToMenu='1';
        delete newest.dataset.marriageBackTarget;
        window.__marriageBackToMenuPending=false;
      }else{
        delete newest.dataset.marriageBackTarget;
        delete newest.dataset.marriageBackToMenu;
      }
      lastActiveModal=newest;
    }else if(!newest){lastActiveModal=null}
  }
  let scanQueued=false;
  function queueScan(){
    if(scanQueued)return;
    scanQueued=true;
    requestAnimationFrame(()=>{scanQueued=false;scan()});
  }
  const observer=new MutationObserver(queueScan);
  function start(){ensureFloatingBack();scan();observer.observe(document.body,{subtree:true,childList:true,attributes:true,attributeFilter:['class','hidden']})}
  if(document.readyState==='loading')document.addEventListener('DOMContentLoaded',start,{once:true});else start();
})();
