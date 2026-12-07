create table if not exists site_settings (
  id smallint primary key default 1 check (id = 1),
  welcome_message text not null default 'Welcome.',
  next_meeting_title text not null default 'Sunday Fellowship & Bible Study',
  next_meeting_time timestamptz,
  next_meeting_location text not null default 'Main Fellowship Hall',
  next_meeting_details text not null default 'Join us for worship, fellowship, and guided Scripture study.',
  contact_email text default '',
  contact_phone text default '',
  contact_address text default '',
  updated_at timestamptz not null default now()
);

insert into site_settings (id) values (1) on conflict (id) do nothing;

create table if not exists leaders (
  id bigserial primary key,
  name text not null,
  role text not null,
  bio text not null default '',
  email text default '',
  created_at timestamptz not null default now()
);

create table if not exists events (
  id bigserial primary key,
  title text not null,
  description text not null default '',
  location text not null,
  start_at timestamptz not null,
  end_at timestamptz not null,
  recurrence_type text not null default 'NONE' check (recurrence_type in ('NONE', 'WEEKLY')),
  recurrence_until timestamptz,
  created_at timestamptz not null default now()
);

create index if not exists events_start_at_idx on events (start_at);
create index if not exists events_recurrence_type_idx on events (recurrence_type);

create table if not exists prayer_requests (
  id bigserial primary key,
  requester_name text,
  requester_email text,
  is_anonymous boolean not null default true,
  request_text text not null,
  reviewed boolean not null default false,
  reviewer_note text not null default '',
  submitted_ip_hash text not null,
  created_at timestamptz not null default now()
);

create index if not exists prayer_requests_created_at_idx on prayer_requests (created_at desc);
create index if not exists prayer_requests_reviewed_idx on prayer_requests (reviewed);

create table if not exists resources_links (
  id bigserial primary key,
  category text not null check (category in ('BOOK', 'ARTICLE', 'TOOL')),
  title text not null,
  url text not null,
  description text not null default '',
  created_at timestamptz not null default now()
);

create table if not exists rate_limits (
  action text not null,
  identifier text not null,
  window_start timestamptz not null,
  request_count integer not null default 0,
  primary key (action, identifier, window_start)
);

create index if not exists rate_limits_window_start_idx on rate_limits (window_start);

create table if not exists prayer_lists (
  published_on date primary key,
  original_pdf bytea not null,
  paragraphs jsonb not null check (jsonb_typeof(paragraphs) = 'array'),
  file_hash text not null
);
alter table prayer_lists enable row level security;

create table if not exists members (
  user_id text primary key references "user"(id) on delete cascade,
  first_name text not null,
  last_name text not null,
  birthday date,
  status text not null default 'pending' check (status in ('pending','approved','declined')),
  is_admin boolean not null default false,
  requested_at timestamptz not null default now()
);
create table if not exists list_prayers (
  id bigint generated always as identity primary key,
  published_on date not null references prayer_lists(published_on),
  author_id text not null references members(user_id),
  body text not null check (length(body) between 1 and 3000),
  posted_at timestamptz not null default now()
);
create index if not exists list_prayers_date_idx on list_prayers(published_on, posted_at);

create table if not exists membership_invitations (
  digest text primary key,
  user_id text not null references members(user_id) on delete cascade,
  issued_at timestamptz not null default now(),
  used_at timestamptz,
  revoked_at timestamptz,
  delivery text not null default 'reserved' check (delivery in ('reserved','sent','unconfirmed'))
);
create index if not exists invitations_issued_idx on membership_invitations(issued_at);
create index if not exists invitations_member_idx on membership_invitations(user_id, issued_at desc);
