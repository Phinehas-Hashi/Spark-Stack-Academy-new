-- Restore the Academy's direct course publication and enrolment workflow.
-- Existing course_versions rows and enrollment.course_version_id values are retained
-- for historical records; new enrolments no longer require a version snapshot.

drop trigger if exists enrollments_pin_course_version on public.enrollments;
drop function if exists public.pin_enrollment_course_version();
