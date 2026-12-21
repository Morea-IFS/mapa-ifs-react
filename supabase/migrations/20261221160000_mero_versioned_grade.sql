alter table public.mero_subjects
  add column schedule_revision text not null default 'legacy'
    check (schedule_revision = 'legacy' or schedule_revision ~ '^[a-f0-9]{64}:[0-9]+$'),
  add column revision_recorded_at timestamptz not null default now(),
  drop constraint mero_subjects_pkey,
  add primary key (user_id, semester, schedule_revision, class_code, subject_key, offering_key);
