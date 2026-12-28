insert into public.marriage_social_inventory_catalog
 (code,name,category,level_required,vip_only,visual,active,giftable,required_vip_feature)
values
 ('vip-royal-name','لون الاسم الملكي','name_color',1,true,'{"color":"#e7c77a","glow":"royal"}',true,false,'exclusive_cosmetics')
on conflict(code) do nothing;
