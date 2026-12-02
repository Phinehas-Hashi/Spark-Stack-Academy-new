-- Expanded feature data model for the preserved Academy workflows.
-- No client policies are added here; RLS remains default-deny until reviewed.
alter table public.course_lessons add constraint course_lessons_id_course_unique unique(id,course_id);
alter table public.enrollments add constraint enrollments_id_course_unique unique(id,course_id);
alter table public.instructor_ledger_entries add constraint instructor_commission_split
 check(platform_amount_kes=round(gross_amount_kes*0.25,2) and instructor_amount_kes=gross_amount_kes-platform_amount_kes);

create table public.course_progress(
 id uuid primary key default gen_random_uuid(),
 enrollment_id uuid not null,
 course_id uuid not null,
 lesson_id uuid not null,
 completed boolean not null default false,
 watched_seconds integer not null default 0 check(watched_seconds>=0),
 last_position_seconds integer not null default 0 check(last_position_seconds>=0),
 completed_at timestamptz,
 updated_at timestamptz not null default now(),
 unique(enrollment_id,lesson_id),
 foreign key(enrollment_id,course_id) references public.enrollments(id,course_id) on delete cascade,
 foreign key(lesson_id,course_id) references public.course_lessons(id,course_id) on delete cascade
);

create table public.assignments(
 id uuid primary key default gen_random_uuid(),
 course_id uuid not null references public.courses(id) on delete cascade,
 instructor_id uuid not null references public.profiles(id),
 title text not null,
 instructions text not null default '',
 due_at timestamptz,
 max_score numeric(8,2) not null default 100 check(max_score>0),
 status text not null default 'published' check(status in ('draft','published','closed','archived')),
 created_at timestamptz not null default now(),
 unique(id,course_id)
);
create table public.assignment_submissions(
 id uuid primary key default gen_random_uuid(),
 assignment_id uuid not null references public.assignments(id) on delete cascade,
 course_id uuid not null,
 student_id uuid not null references public.profiles(id),
 submission jsonb not null default '{}'::jsonb,
 submitted_at timestamptz not null default now(),
 score numeric(8,2),
 feedback text,
 graded_by uuid references public.profiles(id),
 graded_at timestamptz,
 status text not null default 'submitted' check(status in ('submitted','late','graded','returned')),
 unique(assignment_id,student_id),
 foreign key(assignment_id,course_id) references public.assignments(id,course_id) on delete cascade
);

create table public.quizzes(
 id uuid primary key default gen_random_uuid(),
 course_id uuid not null references public.courses(id) on delete cascade,
 instructor_id uuid not null references public.profiles(id),
 title text not null,
 instructions text not null default '',
 time_limit_minutes integer check(time_limit_minutes is null or time_limit_minutes>0),
 pass_mark numeric(5,2) not null default 50 check(pass_mark between 0 and 100),
 attempts_allowed integer not null default 1 check(attempts_allowed>0),
 status text not null default 'draft' check(status in ('draft','published','closed')),
 created_at timestamptz not null default now(),
 unique(id,course_id)
);
create table public.quiz_questions(
 id uuid primary key default gen_random_uuid(),
 quiz_id uuid not null references public.quizzes(id) on delete cascade,
 question_text text not null,
 question_type text not null check(question_type in ('single_choice','multiple_choice','true_false','short_answer')),
 options jsonb not null default '[]'::jsonb,
 answer_key jsonb not null default '{}'::jsonb,
 points numeric(8,2) not null default 1 check(points>0),
 position integer not null check(position>=0),
 unique(quiz_id,position)
);
create table public.quiz_attempts(
 id uuid primary key default gen_random_uuid(),
 quiz_id uuid not null references public.quizzes(id) on delete cascade,
 student_id uuid not null references public.profiles(id),
 attempt_number integer not null check(attempt_number>0),
 answers jsonb not null default '{}'::jsonb,
 score numeric(8,2),
 passed boolean,
 started_at timestamptz not null default now(),
 submitted_at timestamptz,
 graded_at timestamptz,
 unique(quiz_id,student_id,attempt_number)
);

create table public.certificates(
 id uuid primary key default gen_random_uuid(),
 enrollment_id uuid not null unique references public.enrollments(id),
 student_id uuid not null references public.profiles(id),
 course_id uuid not null references public.courses(id),
 certificate_number text not null unique,
 issued_at timestamptz not null default now(),
 verification_data jsonb not null default '{}'::jsonb
);
create table public.course_reviews(
 id uuid primary key default gen_random_uuid(),
 course_id uuid not null references public.courses(id) on delete cascade,
 student_id uuid not null references public.profiles(id),
 rating smallint not null check(rating between 1 and 5),
 review text not null default '',
 created_at timestamptz not null default now(),
 unique(course_id,student_id)
);

create table public.announcements(
 id uuid primary key default gen_random_uuid(),
 created_by uuid not null references public.profiles(id),
 institution_id uuid references public.institutions(id),
 title text not null,
 body text not null,
 audience text not null default 'all' check(audience in ('all','students','instructors','admins','institution')),
 published_at timestamptz,
 expires_at timestamptz,
 created_at timestamptz not null default now()
);
create table public.notifications(
 id uuid primary key default gen_random_uuid(),
 recipient_id uuid not null references public.profiles(id) on delete cascade,
 notification_type text not null,
 title text not null,
 body text not null default '',
 action_url text,
 metadata jsonb not null default '{}'::jsonb,
 read_at timestamptz,
 created_at timestamptz not null default now()
);

create table public.conversations(
 id uuid primary key default gen_random_uuid(),
 subject text,
 created_by uuid not null references public.profiles(id),
 created_at timestamptz not null default now(),
 updated_at timestamptz not null default now()
);
create table public.conversation_members(
 conversation_id uuid not null references public.conversations(id) on delete cascade,
 profile_id uuid not null references public.profiles(id) on delete cascade,
 joined_at timestamptz not null default now(),
 last_read_at timestamptz,
 primary key(conversation_id,profile_id)
);
create table public.messages(
 id uuid primary key default gen_random_uuid(),
 conversation_id uuid not null references public.conversations(id) on delete cascade,
 sender_id uuid not null references public.profiles(id),
 body text not null,
 attachment jsonb,
 sent_at timestamptz not null default now(),
 edited_at timestamptz,
 deleted_at timestamptz
);

create table public.instructor_payout_requests(
 id uuid primary key default gen_random_uuid(),
 instructor_id uuid not null references public.profiles(id),
 period_start date not null,
 period_end date not null,
 amount_kes numeric(12,2) not null check(amount_kes>0),
 payout_method text not null default 'mpesa' check(payout_method='mpesa'),
 mpesa_phone text not null,
 status text not null default 'requested' check(status in ('requested','under_review','approved','processing','paid','rejected','failed')),
 requested_at timestamptz not null default now(),
 reviewed_by uuid references public.profiles(id),
 reviewed_at timestamptz,
 provider_reference text,
 paid_at timestamptz,
 check(period_end>period_start),
 unique(instructor_id,period_start,period_end)
);
create table public.student_reward_ledger(
 id uuid primary key default gen_random_uuid(),
 student_id uuid not null references public.profiles(id),
 event_key text not null,
 points integer not null,
 source_type text not null,
 source_id text,
 metadata jsonb not null default '{}'::jsonb,
 created_at timestamptz not null default now(),
 unique(student_id,event_key)
);
create table public.support_tickets(
 id uuid primary key default gen_random_uuid(),
 requester_id uuid not null references public.profiles(id),
 assigned_to uuid references public.profiles(id),
 institution_id uuid references public.institutions(id),
 subject text not null,
 description text not null,
 priority text not null default 'normal' check(priority in ('low','normal','high','urgent')),
 status text not null default 'open' check(status in ('open','in_progress','waiting','resolved','closed')),
 created_at timestamptz not null default now(),
 updated_at timestamptz not null default now()
);

alter table public.course_progress enable row level security;
alter table public.assignments enable row level security;
alter table public.assignment_submissions enable row level security;
alter table public.quizzes enable row level security;
alter table public.quiz_questions enable row level security;
alter table public.quiz_attempts enable row level security;
alter table public.certificates enable row level security;
alter table public.course_reviews enable row level security;
alter table public.announcements enable row level security;
alter table public.notifications enable row level security;
alter table public.conversations enable row level security;
alter table public.conversation_members enable row level security;
alter table public.messages enable row level security;
alter table public.instructor_payout_requests enable row level security;
alter table public.student_reward_ledger enable row level security;
alter table public.support_tickets enable row level security;

create index course_progress_enrollment_idx on public.course_progress(enrollment_id,updated_at desc);
create index assignment_submissions_student_idx on public.assignment_submissions(student_id,status);
create index quiz_attempts_student_idx on public.quiz_attempts(student_id,submitted_at desc);
create index certificates_student_idx on public.certificates(student_id,issued_at desc);
create index notifications_recipient_idx on public.notifications(recipient_id,read_at,created_at desc);
create index messages_conversation_idx on public.messages(conversation_id,sent_at);
create index payout_requests_instructor_idx on public.instructor_payout_requests(instructor_id,status,requested_at desc);
create index support_tickets_status_idx on public.support_tickets(status,priority,created_at desc);
