-- 1. Bảng lưu trạng thái duyệt câu hỏi lên Bảng Truy Nã công khai
CREATE TABLE IF NOT EXISTS public.bounty_approved_questions (
  question_id text PRIMARY KEY,
  exam_id text NOT NULL,
  status text NOT NULL DEFAULT 'approved', -- 'approved' | 'hidden'
  updated_at timestamptz NOT NULL DEFAULT now()
);

ALTER TABLE public.bounty_approved_questions ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "Anyone can view bounty_approved_questions" ON public.bounty_approved_questions;
CREATE POLICY "Anyone can view bounty_approved_questions"
  ON public.bounty_approved_questions FOR SELECT USING (true);

DROP POLICY IF EXISTS "Admins can manage bounty_approved_questions" ON public.bounty_approved_questions;
CREATE POLICY "Admins can manage bounty_approved_questions"
  ON public.bounty_approved_questions FOR ALL
  USING (
    lower(coalesce(auth.jwt() ->> 'email', '')) = 'kienphung15101981@gmail.com'
    OR EXISTS (
      SELECT 1 FROM public.app_admins a
      WHERE lower(a.email) = lower(coalesce(auth.jwt() ->> 'email', ''))
    )
  )
  WITH CHECK (
    lower(coalesce(auth.jwt() ->> 'email', '')) = 'kienphung15101981@gmail.com'
    OR EXISTS (
      SELECT 1 FROM public.app_admins a
      WHERE lower(a.email) = lower(coalesce(auth.jwt() ->> 'email', ''))
    )
  );

-- 2. Bổ sung cột status cho bảng bounty_solutions (mặc định 'pending' chờ QTV duyệt)
ALTER TABLE public.bounty_solutions
  ADD COLUMN IF NOT EXISTS status text NOT NULL DEFAULT 'pending';

CREATE INDEX IF NOT EXISTS idx_bounty_solutions_status
  ON public.bounty_solutions (status, created_at DESC);
