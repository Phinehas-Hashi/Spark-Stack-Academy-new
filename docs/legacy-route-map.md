# Legacy-to-Next.js route map

Source: `Phinehas-Hashi/Spark-Stack-Academy-SSA` at `main`.  
Target: this repository's `rebuild/nextjs-supabase-foundation` branch.

This is the route-preservation ledger for all **127 inventoried HTML files**. It maps legacy URLs to their intended App Router URL or shared component. A route mapping is not a claim that the page is implemented. Every row remains pending until the page's behavior, responsive design, permissions and acceptance checks have been migrated.

## Mapping conventions

- Public routes live in the root route space: `/`, `/login`, `/signup`, `/courses`, etc.
- Portal route spaces remain separate: `/founder/*`, `/admin/*`, `/institution/*`, `/instructor/*`, `/student/*`.
- Shared sidebar/topbar HTML fragments become reusable React layout components, not public routes.
- Legacy `admin/Settings.html` and `admin/settings.html` converge on one case-safe Next.js route: `/admin/settings`.
- Guides are public help/documentation routes under `/guides/*`.
- The public institution application remains outside the protected institution portal layout.

## Full legacy route mapping

| Legacy source file | Intended Next.js route / replacement | Migration status |
|---|---|---|
| `404.html` | `/not-found` | Not yet migrated |
| `admin-login.html` | `/admin-login` | Not yet migrated |
| `admin/Settings.html` | `/admin/settings (canonical; legacy case variants consolidated)` | Not yet migrated |
| `admin/admissions.html` | `/admin/admissions` | Not yet migrated |
| `admin/announcements.html` | `/admin/announcements` | Not yet migrated |
| `admin/assignments.html` | `/admin/assignments` | Not yet migrated |
| `admin/certificates.html` | `/admin/certificates` | Not yet migrated |
| `admin/components/sidebar.html` | `(shared portal layout component; not a standalone route)` | Not yet migrated |
| `admin/components/topbar.html` | `(shared portal layout component; not a standalone route)` | Not yet migrated |
| `admin/course-profile.html` | `/admin/course-profile` | Not yet migrated |
| `admin/courses.html` | `/admin/courses` | Not yet migrated |
| `admin/dashboard.html` | `/admin/dashboard` | Not yet migrated |
| `admin/institutions.html` | `/admin/institutions` | Not yet migrated |
| `admin/instructor-profile.html` | `/admin/instructor-profile` | Not yet migrated |
| `admin/instructors.html` | `/admin/instructors` | Not yet migrated |
| `admin/messages.html` | `/admin/messages` | Not yet migrated |
| `admin/notifications.html` | `/admin/notifications` | Not yet migrated |
| `admin/pricing.html` | `/admin/pricing` | Not yet migrated |
| `admin/profile.html` | `/admin/profile` | Not yet migrated |
| `admin/reports.html` | `/admin/reports` | Not yet migrated |
| `admin/settings.html` | `/admin/settings (canonical; legacy case variants consolidated)` | Not yet migrated |
| `admin/students.html` | `/admin/students` | Not yet migrated |
| `admin/withdrawals.html` | `/admin/withdrawals` | Not yet migrated |
| `founder/academy-profile.html` | `/founder/academy-profile` | Not yet migrated |
| `founder/admissions.html` | `/founder/admissions` | Not yet migrated |
| `founder/analytics.html` | `/founder/analytics` | Not yet migrated |
| `founder/announcements.html` | `/founder/announcements` | Not yet migrated |
| `founder/certificates.html` | `/founder/certificates` | Not yet migrated |
| `founder/command-center.html` | `/founder/command-center` | Not yet migrated |
| `founder/components/sidebar.html` | `(shared portal layout component; not a standalone route)` | Not yet migrated |
| `founder/components/topbar.html` | `(shared portal layout component; not a standalone route)` | Not yet migrated |
| `founder/courses.html` | `/founder/courses` | Not yet migrated |
| `founder/dashboard.html` | `/founder/dashboard` | Not yet migrated |
| `founder/instructor-admissions.html` | `/founder/instructor-admissions` | Not yet migrated |
| `founder/instructors-profile.html` | `/founder/instructors-profile` | Not yet migrated |
| `founder/instructors.html` | `/founder/instructors` | Not yet migrated |
| `founder/marketplace-products.html` | `/founder/marketplace-products` | Not yet migrated |
| `founder/marketplace.html` | `/founder/marketplace` | Not yet migrated |
| `founder/messages.html` | `/founder/messages` | Not yet migrated |
| `founder/monetization.html` | `/founder/monetization` | Not yet migrated |
| `founder/notifications.html` | `/founder/notifications` | Not yet migrated |
| `founder/payments.html` | `/founder/payments` | Not yet migrated |
| `founder/platform-settings.html` | `/founder/platform-settings` | Not yet migrated |
| `founder/premium-management.html` | `/founder/premium-management` | Not yet migrated |
| `founder/reports.html` | `/founder/reports` | Not yet migrated |
| `founder/revenue.html` | `/founder/revenue` | Not yet migrated |
| `founder/security.html` | `/founder/security` | Not yet migrated |
| `founder/settings.html` | `/founder/settings` | Not yet migrated |
| `founder/spark-ai-settings.html` | `/founder/spark-ai-settings` | Not yet migrated |
| `founder/spark-ai.html` | `/founder/spark-ai` | Not yet migrated |
| `founder/students.html` | `/founder/students` | Not yet migrated |
| `founder/wallets/payouts.html` | `/founder/wallets/payouts` | Not yet migrated |
| `founder/wallets/wallets.html` | `/founder/wallets/wallets` | Not yet migrated |
| `guides/admin.html` | `/guides/admin` | Not yet migrated |
| `guides/founder.html` | `/guides/founder` | Not yet migrated |
| `guides/instructor.html` | `/guides/instructor` | Not yet migrated |
| `guides/student.html` | `/guides/student` | Not yet migrated |
| `index.html` | `/` | Not yet migrated |
| `institution/components/sidebar.html` | `(shared portal layout component; not a standalone route)` | Not yet migrated |
| `institution/components/topbar.html` | `(shared portal layout component; not a standalone route)` | Not yet migrated |
| `institution/courses.html` | `/institution/courses` | Not yet migrated |
| `institution/dashboard.html` | `/institution/dashboard` | Not yet migrated |
| `institution/members.html` | `/institution/members` | Not yet migrated |
| `institution/register.html` | `/institution/register` | Not yet migrated |
| `instructor/analytics.html` | `/instructor/analytics` | Not yet migrated |
| `instructor/announcements.html` | `/instructor/announcements` | Not yet migrated |
| `instructor/assignment.html` | `/instructor/assignment` | Not yet migrated |
| `instructor/assignments.html` | `/instructor/assignments` | Not yet migrated |
| `instructor/calendar.html` | `/instructor/calendar` | Not yet migrated |
| `instructor/components/sidebar.html` | `(shared portal layout component; not a standalone route)` | Not yet migrated |
| `instructor/components/topbar.html` | `(shared portal layout component; not a standalone route)` | Not yet migrated |
| `instructor/course-builder.html` | `/instructor/course-builder` | Not yet migrated |
| `instructor/courses.html` | `/instructor/courses` | Not yet migrated |
| `instructor/create-assignment.html` | `/instructor/create-assignment` | Not yet migrated |
| `instructor/create-quiz.html` | `/instructor/create-quiz` | Not yet migrated |
| `instructor/dashboard.html` | `/instructor/dashboard` | Not yet migrated |
| `instructor/earnings.html` | `/instructor/earnings` | Not yet migrated |
| `instructor/help-center.html` | `/instructor/help-center` | Not yet migrated |
| `instructor/messages.html` | `/instructor/messages` | Not yet migrated |
| `instructor/notifications.html` | `/instructor/notifications` | Not yet migrated |
| `instructor/payments.html` | `/instructor/payments` | Not yet migrated |
| `instructor/portal-suspended.html` | `/instructor/portal-suspended` | Not yet migrated |
| `instructor/pro.html` | `/instructor/pro` | Not yet migrated |
| `instructor/profile.html` | `/instructor/profile` | Not yet migrated |
| `instructor/quiz-submission.html` | `/instructor/quiz-submission` | Not yet migrated |
| `instructor/quiz.html` | `/instructor/quiz` | Not yet migrated |
| `instructor/quizzes.html` | `/instructor/quizzes` | Not yet migrated |
| `instructor/report.html` | `/instructor/report` | Not yet migrated |
| `instructor/settings.html` | `/instructor/settings` | Not yet migrated |
| `instructor/students.html` | `/instructor/students` | Not yet migrated |
| `instructor/submission.html` | `/instructor/submission` | Not yet migrated |
| `login.html` | `/login` | Not yet migrated |
| `privacy.html` | `/privacy` | Not yet migrated |
| `report.html` | `/report` | Not yet migrated |
| `signup.html` | `/signup` | Not yet migrated |
| `student/achievements.html` | `/student/achievements` | Not yet migrated |
| `student/announcements.html` | `/student/announcements` | Not yet migrated |
| `student/assignment-details.html` | `/student/assignment-details` | Not yet migrated |
| `student/assignments.html` | `/student/assignments` | Not yet migrated |
| `student/calendar.html` | `/student/calendar` | Not yet migrated |
| `student/certificate-view.html` | `/student/certificate-view` | Not yet migrated |
| `student/certificates.html` | `/student/certificates` | Not yet migrated |
| `student/chat.html` | `/student/chat` | Not yet migrated |
| `student/components/sidebar.html` | `(shared portal layout component; not a standalone route)` | Not yet migrated |
| `student/components/topbar.html` | `(shared portal layout component; not a standalone route)` | Not yet migrated |
| `student/course-details.html` | `/student/course-details` | Not yet migrated |
| `student/course-library.html` | `/student/course-library` | Not yet migrated |
| `student/course-player.html` | `/student/course-player` | Not yet migrated |
| `student/courses.html` | `/student/courses` | Not yet migrated |
| `student/dashboard.html` | `/student/dashboard` | Not yet migrated |
| `student/help-center.html` | `/student/help-center` | Not yet migrated |
| `student/learning-progress.html` | `/student/learning-progress` | Not yet migrated |
| `student/marketplace.html` | `/student/marketplace` | Not yet migrated |
| `student/messages.html` | `/student/messages` | Not yet migrated |
| `student/new-chat.html` | `/student/new-chat` | Not yet migrated |
| `student/notifications.html` | `/student/notifications` | Not yet migrated |
| `student/payments.html` | `/student/payments` | Not yet migrated |
| `student/portal-suspended.html` | `/student/portal-suspended` | Not yet migrated |
| `student/premium-success.html` | `/student/premium-success` | Not yet migrated |
| `student/premium.html` | `/student/premium` | Not yet migrated |
| `student/profile.html` | `/student/profile` | Not yet migrated |
| `student/progress.html` | `/student/progress` | Not yet migrated |
| `student/quizzes.html` | `/student/quizzes` | Not yet migrated |
| `student/report.html` | `/student/report` | Not yet migrated |
| `student/settings.html` | `/student/settings` | Not yet migrated |
| `student/take-quiz.html` | `/student/take-quiz` | Not yet migrated |
| `terms.html` | `/terms` | Not yet migrated |

## Acceptance rule

A row changes from **Not yet migrated** only after the corresponding route has been implemented against the locked stack and tested. Visual review must use the approved gold-and-white design language while preserving the original page's purpose and information hierarchy. Backend workflows must use Firebase Auth for identity, Supabase PostgreSQL for data, and server-side authorization; no Firestore runtime is permitted in this rebuild.
