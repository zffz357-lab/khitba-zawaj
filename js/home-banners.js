(() => {
  'use strict';
  const SUPABASE_URL = 'https://wjqconzpvuzmnmzsyebw.supabase.co';
  const KEY = 'sb_publishable_cvNBkrL518XOoQh_zcJIdA_iVvCpEkF';
  const safe = value => String(value || '').replace(/[&<>"']/g, c =>
    ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
  const validImage = value => {
    try { const u = new URL(value); return u.protocol === 'https:' ? u.href : ''; }
    catch (_) { return ''; }
  };
  function render(slot, banner, fallbackTitle, fallbackText, category) {
    if (!slot) return;
    if (!banner) {
      slot.dataset.bannerState = 'empty';
      return;
    }
    const image = validImage(banner.image_url);
    const color = /^#[0-9a-f]{6}$/i.test(banner.color || '') ? banner.color : '#302044';
    slot.classList.add('has-managed-banner');
    slot.style.setProperty('--managed-banner-color', color);
    slot.innerHTML = `
      ${image ? '<img class="managed-banner-image" src="' + safe(image) + '" alt="">' : ''}
      <span class="vip-banner-topline"><span>${safe(fallbackTitle)}</span><b>✦ VIP</b></span>
      <strong>${safe(banner.title || fallbackText)}</strong>
      ${banner.description ? '<span class="managed-banner-description">' + safe(banner.description) + '</span>' : ''}
      <span class="vip-banner-bottom"><span>عرض مميز من إدارة التطبيق</span><b>اكتشف الباقات ←</b></span>`;
    slot.onclick = () => {
      if (typeof window.openModal === 'function') window.openModal('vipModal');
      else if (typeof window.selectCategory === 'function') window.selectCategory(category);
    };
    if (banner.mode === 'carousel') slot.classList.add('managed-banner-moving');
  }
  async function load() {
    const stage = document.querySelector('.vip-banner-stage');
    if (!stage) return;
    const started = Date.now();
    while (!window.supabase && Date.now() - started < 12000) {
      await new Promise(resolve => setTimeout(resolve, 120));
    }
    if (!window.supabase) return;
    const db = window.supabase.createClient(SUPABASE_URL, KEY);
    const {data,error} = await db.from('marriage_public_banners')
      .select('id,title,description,image_url,audience,color,mode,starts_at,ends_at,active,updated_at')
      .order('updated_at',{ascending:false});
    if (error) {
      console.warn('تعذر تحميل بنرات VIP:', error.message);
      return;
    }
    let banners = Array.isArray(data) ? data : [];
    const now = Date.now();
    banners = banners.filter(b => b && b.active === true &&
      (!b.starts_at || new Date(b.starts_at).getTime() <= now) &&
      (!b.ends_at || new Date(b.ends_at).getTime() > now));
    const maleAudience = banners.find(b => b.audience === 'male') || banners.find(b => b.audience === 'all');
    const femaleAudience = banners.find(b => b.audience === 'female') || banners.find(b => b.audience === 'all');
    render(stage.querySelector('.women-banner-slot'), maleAudience,
      '✿ عروض VIP النسائية', 'عروض نسائية مميزة', 'women');
    render(stage.querySelector('.men-banner-slot'), femaleAudience,
      '♛ عروض VIP الرجالية', 'اختيارات رجالية مميزة', 'men');
  }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', load);
  else load();
})();