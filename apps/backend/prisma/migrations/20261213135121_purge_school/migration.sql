CREATE OR REPLACE FUNCTION purge_school(p_school_id uuid)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = pg_catalog, public
AS $$
DECLARE
  v_school_id uuid;
  v_status text;
  v_submission_files integer := 0;
  v_submission_answers integer := 0;
  v_submissions integer := 0;
  v_assignment_item_options integer := 0;
  v_assignment_items integer := 0;
  v_assignments integer := 0;
  v_lesson_completions integer := 0;
  v_delivery_lesson_releases integer := 0;
  v_delivery_lesson_teachings integer := 0;
  v_delivery_enrollments integer := 0;
  v_delivery_teachers integer := 0;
  v_deliveries integer := 0;
  v_subscriptions integer := 0;
  v_student_profiles integer := 0;
  v_teacher_profiles integer := 0;
  v_users integer := 0;
  v_class_sections integer := 0;
  v_school integer := 0;
BEGIN
  SELECT s.id, s.status::text
  INTO v_school_id, v_status
  FROM public.schools s
  WHERE s.id = p_school_id
  FOR UPDATE;

  IF v_school_id IS NULL THEN
    RAISE EXCEPTION 'SCHOOL_NOT_FOUND'
      USING ERRCODE = 'P0002';
  END IF;

  IF v_status <> 'INACTIVE' THEN
    RAISE EXCEPTION 'SCHOOL_NOT_INACTIVE'
      USING ERRCODE = 'P0003';
  END IF;

  IF EXISTS (
    SELECT 1
    FROM public.subscriptions s
    WHERE s.school_id = p_school_id
      AND s.end_date >= public.business_today()
  ) THEN
    RAISE EXCEPTION 'SCHOOL_HAS_ACTIVE_SUBSCRIPTION'
      USING ERRCODE = 'P0004';
  END IF;

  PERFORM set_config('steamx.purge', 'on', true);

  DELETE FROM public.submission_files
  WHERE school_id = p_school_id;
  GET DIAGNOSTICS v_submission_files = ROW_COUNT;

  DELETE FROM public.submission_answers
  WHERE school_id = p_school_id;
  GET DIAGNOSTICS v_submission_answers = ROW_COUNT;

  DELETE FROM public.submissions
  WHERE school_id = p_school_id;
  GET DIAGNOSTICS v_submissions = ROW_COUNT;

  DELETE FROM public.assignment_item_options
  WHERE item_id IN (
    SELECT ai.id
    FROM public.assignment_items ai
    JOIN public.assignments a ON a.id = ai.assignment_id
    WHERE a.school_id = p_school_id
  );
  GET DIAGNOSTICS v_assignment_item_options = ROW_COUNT;

  DELETE FROM public.assignment_items
  WHERE assignment_id IN (
    SELECT a.id
    FROM public.assignments a
    WHERE a.school_id = p_school_id
  );
  GET DIAGNOSTICS v_assignment_items = ROW_COUNT;

  DELETE FROM public.assignments
  WHERE school_id = p_school_id;
  GET DIAGNOSTICS v_assignments = ROW_COUNT;

  DELETE FROM public.lesson_completions
  WHERE school_id = p_school_id;
  GET DIAGNOSTICS v_lesson_completions = ROW_COUNT;

  DELETE FROM public.delivery_lesson_releases
  WHERE school_id = p_school_id;
  GET DIAGNOSTICS v_delivery_lesson_releases = ROW_COUNT;

  DELETE FROM public.delivery_lesson_teachings
  WHERE school_id = p_school_id;
  GET DIAGNOSTICS v_delivery_lesson_teachings = ROW_COUNT;

  DELETE FROM public.delivery_enrollments
  WHERE school_id = p_school_id;
  GET DIAGNOSTICS v_delivery_enrollments = ROW_COUNT;

  DELETE FROM public.delivery_teachers
  WHERE school_id = p_school_id;
  GET DIAGNOSTICS v_delivery_teachers = ROW_COUNT;

  DELETE FROM public.deliveries
  WHERE school_id = p_school_id;
  GET DIAGNOSTICS v_deliveries = ROW_COUNT;

  DELETE FROM public.subscriptions
  WHERE school_id = p_school_id;
  GET DIAGNOSTICS v_subscriptions = ROW_COUNT;

  DELETE FROM public.student_profiles
  WHERE school_id = p_school_id;
  GET DIAGNOSTICS v_student_profiles = ROW_COUNT;

  DELETE FROM public.teacher_profiles
  WHERE school_id = p_school_id;
  GET DIAGNOSTICS v_teacher_profiles = ROW_COUNT;

  DELETE FROM public.users
  WHERE school_id = p_school_id
    AND user_type <> 'PLATFORM_STAFF';
  GET DIAGNOSTICS v_users = ROW_COUNT;

  DELETE FROM public.class_sections
  WHERE school_id = p_school_id;
  GET DIAGNOSTICS v_class_sections = ROW_COUNT;

  -- Entries hold student names. The service writes one "school purged" entry after this commits.
  DELETE FROM public.audit_logs
  WHERE school_id = p_school_id;

  DELETE FROM public.schools
  WHERE id = p_school_id;
  GET DIAGNOSTICS v_school = ROW_COUNT;

  INSERT INTO public.storage_cleanup_queue (id, object_key, is_prefix, queued_at)
  VALUES (
    gen_random_uuid(),
    'submissions/' || p_school_id::text || '/',
    true,
    now()
  )
  ON CONFLICT (object_key) WHERE done_at IS NULL
  DO NOTHING;

  RETURN jsonb_build_object(
    'submission_files', v_submission_files,
    'submission_answers', v_submission_answers,
    'submissions', v_submissions,
    'assignment_item_options', v_assignment_item_options,
    'assignment_items', v_assignment_items,
    'assignments', v_assignments,
    'lesson_completions', v_lesson_completions,
    'delivery_lesson_releases', v_delivery_lesson_releases,
    'delivery_lesson_teachings', v_delivery_lesson_teachings,
    'delivery_enrollments', v_delivery_enrollments,
    'delivery_teachers', v_delivery_teachers,
    'deliveries', v_deliveries,
    'subscriptions', v_subscriptions,
    'student_profiles', v_student_profiles,
    'teacher_profiles', v_teacher_profiles,
    'users', v_users,
    'class_sections', v_class_sections,
    'schools', v_school
  );
END;
$$;

REVOKE EXECUTE ON FUNCTION purge_school(uuid) FROM PUBLIC;

CREATE OR REPLACE FUNCTION public.enqueue_submission_file_cleanup_key()
RETURNS trigger
LANGUAGE plpgsql
AS $$
BEGIN
  IF public.is_purging() THEN
    RETURN OLD;
  END IF;

  INSERT INTO public.storage_cleanup_queue (id, object_key, is_prefix, queued_at)
  VALUES (gen_random_uuid(), OLD.storage_key, false, now())
  ON CONFLICT (object_key) WHERE done_at IS NULL
  DO NOTHING;

  RETURN OLD;
END;
$$;

-- An audit entry is never edited, and is kept for at least 2 years unless its school is purged.
CREATE FUNCTION guard_audit_log_history()
RETURNS trigger
LANGUAGE plpgsql
AS $$
BEGIN
  IF TG_OP = 'UPDATE' THEN
    RAISE EXCEPTION 'audit_logs rows cannot be updated'
      USING ERRCODE = 'integrity_constraint_violation',
        CONSTRAINT = TG_NAME;
  END IF;

  IF NOT public.is_purging() AND OLD."created_at" >= now() - interval '2 years' THEN
    RAISE EXCEPTION 'audit_logs rows younger than 2 years cannot be deleted'
      USING ERRCODE = 'integrity_constraint_violation',
        CONSTRAINT = TG_NAME;
  END IF;

  RETURN OLD;
END;
$$;

CREATE TRIGGER "trg_audit_logs_keep_history"
BEFORE UPDATE OR DELETE ON "audit_logs"
FOR EACH ROW EXECUTE FUNCTION guard_audit_log_history();
