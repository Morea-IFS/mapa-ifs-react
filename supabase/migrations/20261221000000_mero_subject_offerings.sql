alter table public.mero_subjects
  add column offering_key text not null default '' check (char_length(offering_key) <= 300),
  add column subject_details text not null default '' check (char_length(subject_details) <= 300),
  drop constraint mero_subjects_pkey,
  add primary key (user_id, semester, class_code, subject_key, offering_key);
