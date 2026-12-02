# Legacy Academy Page Preservation Inventory

Source repository: https://github.com/Phinehas-Hashi/Spark-Stack-Academy-SSA
Source ref: main
Target repository: https://github.com/Phinehas-Hashi/Spark-Stack-Academy-new
Target branch: rebuild/nextjs-supabase-foundation

This manifest records every HTML page found in the source repository at the time of the initial clean-rebuild audit. These routes are in-scope for preservation and rebuild. Preserve route purpose, user-facing capabilities, portal ownership, and approved design references. Do not copy legacy implementation code blindly.

Total HTML files discovered: 127

## Page paths

- `404.html`
- `admin-login.html`
- `admin/Settings.html`
- `admin/admissions.html`
- `admin/announcements.html`
- `admin/assignments.html`
- `admin/certificates.html`
- `admin/components/sidebar.html`
- `admin/components/topbar.html`
- `admin/course-profile.html`
- `admin/courses.html`
- `admin/dashboard.html`
- `admin/institutions.html`
- `admin/instructor-profile.html`
- `admin/instructors.html`
- `admin/messages.html`
- `admin/notifications.html`
- `admin/pricing.html`
- `admin/profile.html`
- `admin/reports.html`
- `admin/settings.html`
- `admin/students.html`
- `admin/withdrawals.html`
- `founder/academy-profile.html`
- `founder/admissions.html`
- `founder/analytics.html`
- `founder/announcements.html`
- `founder/certificates.html`
- `founder/command-center.html`
- `founder/components/sidebar.html`
- `founder/components/topbar.html`
- `founder/courses.html`
- `founder/dashboard.html`
- `founder/instructor-admissions.html`
- `founder/instructors-profile.html`
- `founder/instructors.html`
- `founder/marketplace-products.html`
- `founder/marketplace.html`
- `founder/messages.html`
- `founder/monetization.html`
- `founder/notifications.html`
- `founder/payments.html`
- `founder/platform-settings.html`
- `founder/premium-management.html`
- `founder/reports.html`
- `founder/revenue.html`
- `founder/security.html`
- `founder/settings.html`
- `founder/spark-ai-settings.html`
- `founder/spark-ai.html`
- `founder/students.html`
- `founder/wallets/payouts.html`
- `founder/wallets/wallets.html`
- `guides/admin.html`
- `guides/founder.html`
- `guides/instructor.html`
- `guides/student.html`
- `index.html`
- `institution/components/sidebar.html`
- `institution/components/topbar.html`
- `institution/courses.html`
- `institution/dashboard.html`
- `institution/members.html`
- `institution/register.html`
- `instructor/analytics.html`
- `instructor/announcements.html`
- `instructor/assignment.html`
- `instructor/assignments.html`
- `instructor/calendar.html`
- `instructor/components/sidebar.html`
- `instructor/components/topbar.html`
- `instructor/course-builder.html`
- `instructor/courses.html`
- `instructor/create-assignment.html`
- `instructor/create-quiz.html`
- `instructor/dashboard.html`
- `instructor/earnings.html`
- `instructor/help-center.html`
- `instructor/messages.html`
- `instructor/notifications.html`
- `instructor/payments.html`
- `instructor/portal-suspended.html`
- `instructor/pro.html`
- `instructor/profile.html`
- `instructor/quiz-submission.html`
- `instructor/quiz.html`
- `instructor/quizzes.html`
- `instructor/report.html`
- `instructor/settings.html`
- `instructor/students.html`
- `instructor/submission.html`
- `login.html`
- `privacy.html`
- `report.html`
- `signup.html`
- `student/achievements.html`
- `student/announcements.html`
- `student/assignment-details.html`
- `student/assignments.html`
- `student/calendar.html`
- `student/certificate-view.html`
- `student/certificates.html`
- `student/chat.html`
- `student/components/sidebar.html`
- `student/components/topbar.html`
- `student/course-details.html`
- `student/course-library.html`
- `student/course-player.html`
- `student/courses.html`
- `student/dashboard.html`
- `student/help-center.html`
- `student/learning-progress.html`
- `student/marketplace.html`
- `student/messages.html`
- `student/new-chat.html`
- `student/notifications.html`
- `student/payments.html`
- `student/portal-suspended.html`
- `student/premium-success.html`
- `student/premium.html`
- `student/profile.html`
- `student/progress.html`
- `student/quizzes.html`
- `student/report.html`
- `student/settings.html`
- `student/take-quiz.html`
- `terms.html`

## Migration rules

- Every listed page must be mapped to a Next.js route or an explicitly documented replacement.
- Do not silently drop a page. If two pages are intentionally consolidated, document the old-to-new route mapping.
- Preserve public pages and all five portals: Founder, Admin, Institution, Instructor, Student.
- Keep separate role-based access boundaries, especially private Founder/Admin entry points.
- Rebuild behavior against Firebase Auth, Supabase PostgreSQL, Next.js API routes, Supabase Edge Functions, and Daraja as appropriate.
- Recreate page-level visual design deliberately; do not apply a generic dashboard template to every page.
- Track route implementation and acceptance tests in a migration checklist.
