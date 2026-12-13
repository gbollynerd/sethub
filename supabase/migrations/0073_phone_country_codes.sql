-- ============================================================================
-- SetHub — 0073 PHONE NUMBERS WITH COUNTRY CODES
-- Numbers are now saved in international form (+<country><number>) from a
-- country picker. This fixes saved numbers whose country is certain:
-- * a US member's WhatsApp was saved as +4704570742 (missing +1);
-- * local numbers (0807…) at Nigerian profiles get +234;
-- * a phone saved as 0703… whose WhatsApp (same number) is already +234703….
-- Numbers whose country can't be told for sure are left for the member to confirm.
-- Each update checks the current value, so it does nothing if it was already changed.
-- ============================================================================
update profiles set phone = '+14704570742', whatsapp = '+14704570742'
 where id = '244f0edf-75f0-483c-b52f-61e4a9859492' and phone = '4704570742' and whatsapp = '+4704570742';

update profiles set phone = '+234' || substr(phone, 2)
 where country = 'Nigeria' and phone ~ '^0[789][01][0-9]{8}$';

update profiles set phone = whatsapp
 where phone ~ '^0[0-9]{10}$' and whatsapp = '+234' || substr(phone, 2);
