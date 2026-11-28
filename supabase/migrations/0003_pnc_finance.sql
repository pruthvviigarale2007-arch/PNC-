-- ============================================================================
-- PNC FINANCE – COMPLETE FINANCIAL MANAGEMENT MODULE
-- Tables, Constraints, Indexes, Triggers, & Row Level Security
-- ============================================================================

-- 1. FINANCE ACCOUNTS
create table if not exists public.finance_accounts (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  name text not null,
  account_type text not null default 'bank' check (account_type in ('bank', 'cash', 'upi', 'credit_card', 'other')),
  currency text not null default 'INR',
  opening_balance numeric(14,2) not null default 0 check (opening_balance >= 0),
  notes text default '',
  is_default boolean not null default false,
  created_at timestamptz not null default timezone('utc', now()),
  updated_at timestamptz not null default timezone('utc', now())
);

create index if not exists idx_finance_accounts_user on public.finance_accounts(user_id);
create trigger trg_finance_accounts_updated_at
  before update on public.finance_accounts
  for each row execute function public.set_updated_at();

-- 2. FINANCE CATEGORIES
create table if not exists public.finance_categories (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  name text not null,
  type text not null check (type in ('expense', 'income')),
  is_default boolean not null default false,
  created_at timestamptz not null default timezone('utc', now()),
  unique (user_id, name, type)
);

create index if not exists idx_finance_categories_user on public.finance_categories(user_id, type);

-- 3. FINANCE TRANSACTIONS (Income & Expenses)
create table if not exists public.finance_transactions (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  account_id uuid references public.finance_accounts(id) on delete set null,
  transaction_type text not null check (transaction_type in ('income', 'expense')),
  title text not null,
  amount numeric(14,2) not null check (amount > 0),
  category text not null,
  transaction_date date not null default current_date,
  payment_method text not null default 'UPI' check (payment_method in ('Cash', 'UPI', 'Debit card', 'Credit card', 'Bank transfer', 'Other')),
  description text default '',
  notes text default '',
  currency text not null default 'INR',
  client_request_id text,
  created_at timestamptz not null default timezone('utc', now()),
  updated_at timestamptz not null default timezone('utc', now()),
  unique (user_id, client_request_id)
);

create index if not exists idx_finance_tx_user_date on public.finance_transactions(user_id, transaction_date desc);
create index if not exists idx_finance_tx_user_type on public.finance_transactions(user_id, transaction_type, transaction_date desc);
create trigger trg_finance_transactions_updated_at
  before update on public.finance_transactions
  for each row execute function public.set_updated_at();

-- 4. FINANCE BUDGETS (Monthly Total & Category-wise)
create table if not exists public.finance_budgets (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  month text not null check (month ~ '^\d{4}-\d{2}$'),
  category text not null,
  limit_amount numeric(14,2) not null check (limit_amount >= 0),
  currency text not null default 'INR',
  notes text default '',
  created_at timestamptz not null default timezone('utc', now()),
  updated_at timestamptz not null default timezone('utc', now()),
  unique (user_id, month, category)
);

create index if not exists idx_finance_budgets_user_month on public.finance_budgets(user_id, month desc);
create trigger trg_finance_budgets_updated_at
  before update on public.finance_budgets
  for each row execute function public.set_updated_at();

-- 5. FINANCE SAVINGS GOALS
create table if not exists public.finance_savings_goals (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  title text not null,
  description text default '',
  target_amount numeric(14,2) not null check (target_amount > 0),
  current_amount numeric(14,2) not null default 0 check (current_amount >= 0),
  deadline date,
  currency text not null default 'INR',
  status text not null default 'active' check (status in ('active', 'completed')),
  created_at timestamptz not null default timezone('utc', now()),
  updated_at timestamptz not null default timezone('utc', now())
);

create index if not exists idx_finance_savings_goals_user on public.finance_savings_goals(user_id, status);
create trigger trg_finance_savings_goals_updated_at
  before update on public.finance_savings_goals
  for each row execute function public.set_updated_at();

-- 6. FINANCE SAVINGS TRANSACTIONS (Deposits & Withdrawals)
create table if not exists public.finance_savings_transactions (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  goal_id uuid not null references public.finance_savings_goals(id) on delete cascade,
  entry_type text not null check (entry_type in ('deposit', 'withdrawal')),
  amount numeric(14,2) not null check (amount > 0),
  transaction_date date not null default current_date,
  notes text default '',
  linked_transaction_id uuid references public.finance_transactions(id) on delete set null,
  created_at timestamptz not null default timezone('utc', now())
);

create index if not exists idx_finance_savings_tx_goal on public.finance_savings_transactions(goal_id, transaction_date desc);
create index if not exists idx_finance_savings_tx_user on public.finance_savings_transactions(user_id, transaction_date desc);

-- 7. FINANCE SUBSCRIPTIONS
create table if not exists public.finance_subscriptions (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  name text not null,
  amount numeric(14,2) not null check (amount > 0),
  billing_frequency text not null default 'monthly' check (billing_frequency in ('weekly', 'monthly', 'yearly')),
  renewal_date date not null,
  category text not null default 'Subscriptions',
  payment_method text not null default 'UPI' check (payment_method in ('Cash', 'UPI', 'Debit card', 'Credit card', 'Bank transfer', 'Other')),
  status text not null default 'active' check (status in ('active', 'cancelled')),
  currency text not null default 'INR',
  notes text default '',
  created_at timestamptz not null default timezone('utc', now()),
  updated_at timestamptz not null default timezone('utc', now())
);

create index if not exists idx_finance_subs_user on public.finance_subscriptions(user_id, status, renewal_date);
create trigger trg_finance_subscriptions_updated_at
  before update on public.finance_subscriptions
  for each row execute function public.set_updated_at();

-- ============================================================================
-- ROW LEVEL SECURITY (RLS)
-- ============================================================================
alter table public.finance_accounts enable row level security;
alter table public.finance_categories enable row level security;
alter table public.finance_transactions enable row level security;
alter table public.finance_budgets enable row level security;
alter table public.finance_savings_goals enable row level security;
alter table public.finance_savings_transactions enable row level security;
alter table public.finance_subscriptions enable row level security;

do $$
declare
  tbl text;
begin
  foreach tbl in array array[
    'finance_accounts',
    'finance_categories',
    'finance_transactions',
    'finance_budgets',
    'finance_savings_goals',
    'finance_savings_transactions',
    'finance_subscriptions'
  ]
  loop
    execute format('create policy "Select own %I" on public.%I for select using (auth.uid() = user_id);', tbl, tbl);
    execute format('create policy "Insert own %I" on public.%I for insert with check (auth.uid() = user_id);', tbl, tbl);
    execute format('create policy "Update own %I" on public.%I for update using (auth.uid() = user_id) with check (auth.uid() = user_id);', tbl, tbl);
    execute format('create policy "Delete own %I" on public.%I for delete using (auth.uid() = user_id);', tbl, tbl);
  end loop;
end $$;
