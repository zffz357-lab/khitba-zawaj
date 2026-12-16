(() => {
  'use strict';
  const URL = 'https://wjqconzpvuzmnmzsyebw.supabase.co';
  const KEY = 'sb_publishable_cvNBkrL518XOoQh_zcJIdA_iVvCpEkF';
  const top = document.getElementById('siteClockTop');
  const footer = document.getElementById('siteClockFooter');
  if (!top || !footer) return;

  function place(position, enabled) {
    top.hidden = true;
    footer.hidden = true;
    if (!enabled) return;
    if (position === 'footer') footer.hidden = false;
    else top.hidden = false;
  }

  function render(timezone) {
    const now = new Date();
    try {
      const time = new Intl.DateTimeFormat('ar-SY', {
        timeZone: timezone, hour: '2-digit', minute: '2-digit', hour12: false
      }).format(now);
      const date = new Intl.DateTimeFormat('ar-SY', {
        timeZone: timezone, day: 'numeric', month: 'short', year: 'numeric'
      }).format(now);
      const label = '🕒 ' + time + ' · ' + date;
      top.textContent = label;
      footer.textContent = label;
    } catch (_) {
      top.textContent = '';
      footer.textContent = '';
    }
  }

  window.addEventListener('load', async () => {
    try {
      if (!window.supabase?.createClient) return;
      const db = window.supabase.createClient(URL, KEY, {
        auth: { persistSession: false, autoRefreshToken: false, detectSessionInUrl: false }
      });
      const { data, error } = await db.from('marriage_admin_settings')
        .select('setting_key,setting_value')
        .in('setting_key', ['timezone','clock_display','clock_position']);
      if (error) throw error;
      const settings = Object.fromEntries((data || []).map(row => [row.setting_key, row.setting_value]));
      const timezone = settings.timezone || 'Asia/Damascus';
      const enabled = settings.clock_display !== 'false' && settings.clock_position !== 'hidden';
      const position = settings.clock_position || 'top';
      place(position, enabled);
      if (!enabled) return;
      render(timezone);
      window.setInterval(() => render(timezone), 1000);
    } catch (error) {
      console.warn('تعذر تحميل إعدادات الساعة:', error);
      // The public page remains usable if clock settings are unavailable.
      place('top', false);
    }
  }, { once: true });
})();