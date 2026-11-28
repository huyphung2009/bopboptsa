-- Tạo bảng question_reports để lưu báo lỗi câu hỏi từ thí sinh
CREATE TABLE IF NOT EXISTS public.question_reports (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  exam_id text NOT NULL,
  exam_title text NOT NULL,
  question_id text NOT NULL,
  question_number integer NOT NULL DEFAULT 1,
  user_id uuid REFERENCES auth.users(id) ON DELETE SET NULL,
  reporter_name text,
  reason text NOT NULL,
  note text,
  status text NOT NULL DEFAULT 'pending',
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_question_reports_status_created
  ON public.question_reports (status, created_at DESC);

ALTER TABLE public.question_reports ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "Anyone can view question_reports" ON public.question_reports;
CREATE POLICY "Anyone can view question_reports"
  ON public.question_reports FOR SELECT USING (true);

DROP POLICY IF EXISTS "Authenticated users can insert question_reports" ON public.question_reports;
CREATE POLICY "Authenticated users can insert question_reports"
  ON public.question_reports FOR INSERT
  WITH CHECK (auth.uid() IS NOT NULL);

DROP POLICY IF EXISTS "Admins can update question_reports" ON public.question_reports;
CREATE POLICY "Admins can update question_reports"
  ON public.question_reports FOR UPDATE
  USING (
    lower(coalesce(auth.jwt() ->> 'email', '')) = 'kienphung15101981@gmail.com'
    OR EXISTS (
      SELECT 1 FROM public.app_admins a
      WHERE lower(a.email) = lower(coalesce(auth.jwt() ->> 'email', ''))
    )
  );
