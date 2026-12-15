-- 0094: card messages up to 200 characters (was 600). 200 fits every place a
-- card shows without cutting: the profile wall on a phone, the downloadable
-- picture and the notification. Every card sent so far is well under it.
alter table public.greeting_cards drop constraint if exists greeting_cards_message_max;
alter table public.greeting_cards add constraint greeting_cards_message_max check (char_length(message) <= 200);
