export type Json =
  | string
  | number
  | boolean
  | null
  | { [key: string]: Json | undefined }
  | Json[]

export type Database = {
  // Allows to automatically instantiate createClient with right options
  // instead of createClient<Database, { PostgrestVersion: 'XX' }>(URL, KEY)
  __InternalSupabase: {
    PostgrestVersion: "17.1"
  }
  public: {
    Tables: {
      announcements: {
        Row: {
          audience: string
          body: string
          created_at: string
          created_by: string
          expires_at: string | null
          id: string
          institution_id: string | null
          published_at: string | null
          title: string
        }
        ComputedFields: never
        Insert: {
          audience?: string
          body: string
          created_at?: string
          created_by: string
          expires_at?: string | null
          id?: string
          institution_id?: string | null
          published_at?: string | null
          title: string
        }
        Update: {
          audience?: string
          body?: string
          created_at?: string
          created_by?: string
          expires_at?: string | null
          id?: string
          institution_id?: string | null
          published_at?: string | null
          title?: string
        }
        Relationships: [
          {
            foreignKeyName: "announcements_created_by_fkey"
            columns: ["created_by"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "announcements_institution_id_fkey"
            columns: ["institution_id"]
            isOneToOne: false
            referencedRelation: "institutions"
            referencedColumns: ["id"]
          },
        ]
      }
      assignment_submissions: {
        Row: {
          assignment_id: string
          course_id: string
          feedback: string | null
          graded_at: string | null
          graded_by: string | null
          id: string
          score: number | null
          status: string
          student_id: string
          submission: NonNullable<Json>
          submitted_at: string
        }
        ComputedFields: never
        Insert: {
          assignment_id: string
          course_id: string
          feedback?: string | null
          graded_at?: string | null
          graded_by?: string | null
          id?: string
          score?: number | null
          status?: string
          student_id: string
          submission?: NonNullable<Json>
          submitted_at?: string
        }
        Update: {
          assignment_id?: string
          course_id?: string
          feedback?: string | null
          graded_at?: string | null
          graded_by?: string | null
          id?: string
          score?: number | null
          status?: string
          student_id?: string
          submission?: NonNullable<Json>
          submitted_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "assignment_submissions_assignment_id_course_id_fkey"
            columns: ["assignment_id", "course_id"]
            isOneToOne: false
            referencedRelation: "assignments"
            referencedColumns: ["id", "course_id"]
          },
          {
            foreignKeyName: "assignment_submissions_assignment_id_fkey"
            columns: ["assignment_id"]
            isOneToOne: false
            referencedRelation: "assignments"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "assignment_submissions_graded_by_fkey"
            columns: ["graded_by"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "assignment_submissions_student_id_fkey"
            columns: ["student_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      assignments: {
        Row: {
          course_id: string
          created_at: string
          due_at: string | null
          id: string
          instructions: string
          instructor_id: string
          max_score: number
          status: string
          title: string
        }
        ComputedFields: never
        Insert: {
          course_id: string
          created_at?: string
          due_at?: string | null
          id?: string
          instructions?: string
          instructor_id: string
          max_score?: number
          status?: string
          title: string
        }
        Update: {
          course_id?: string
          created_at?: string
          due_at?: string | null
          id?: string
          instructions?: string
          instructor_id?: string
          max_score?: number
          status?: string
          title?: string
        }
        Relationships: [
          {
            foreignKeyName: "assignments_course_id_fkey"
            columns: ["course_id"]
            isOneToOne: false
            referencedRelation: "courses"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "assignments_instructor_id_fkey"
            columns: ["instructor_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      audit_logs: {
        Row: {
          action: string
          actor_profile_id: string | null
          created_at: string
          id: string
          metadata: NonNullable<Json>
          resource_id: string | null
          resource_type: string
        }
        ComputedFields: never
        Insert: {
          action: string
          actor_profile_id?: string | null
          created_at?: string
          id?: string
          metadata?: NonNullable<Json>
          resource_id?: string | null
          resource_type: string
        }
        Update: {
          action?: string
          actor_profile_id?: string | null
          created_at?: string
          id?: string
          metadata?: NonNullable<Json>
          resource_id?: string | null
          resource_type?: string
        }
        Relationships: [
          {
            foreignKeyName: "audit_logs_actor_profile_id_fkey"
            columns: ["actor_profile_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      certificates: {
        Row: {
          certificate_number: string
          course_id: string
          enrollment_id: string
          id: string
          issued_at: string
          student_id: string
          verification_data: NonNullable<Json>
        }
        ComputedFields: never
        Insert: {
          certificate_number: string
          course_id: string
          enrollment_id: string
          id?: string
          issued_at?: string
          student_id: string
          verification_data?: NonNullable<Json>
        }
        Update: {
          certificate_number?: string
          course_id?: string
          enrollment_id?: string
          id?: string
          issued_at?: string
          student_id?: string
          verification_data?: NonNullable<Json>
        }
        Relationships: [
          {
            foreignKeyName: "certificates_course_id_fkey"
            columns: ["course_id"]
            isOneToOne: false
            referencedRelation: "courses"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "certificates_enrollment_id_fkey"
            columns: ["enrollment_id"]
            isOneToOne: true
            referencedRelation: "enrollments"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "certificates_student_id_fkey"
            columns: ["student_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      conversation_members: {
        Row: {
          conversation_id: string
          joined_at: string
          last_read_at: string | null
          profile_id: string
        }
        ComputedFields: never
        Insert: {
          conversation_id: string
          joined_at?: string
          last_read_at?: string | null
          profile_id: string
        }
        Update: {
          conversation_id?: string
          joined_at?: string
          last_read_at?: string | null
          profile_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "conversation_members_conversation_id_fkey"
            columns: ["conversation_id"]
            isOneToOne: false
            referencedRelation: "conversations"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "conversation_members_profile_id_fkey"
            columns: ["profile_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      conversations: {
        Row: {
          created_at: string
          created_by: string
          id: string
          subject: string | null
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          created_by: string
          id?: string
          subject?: string | null
          updated_at?: string
        }
        Update: {
          created_at?: string
          created_by?: string
          id?: string
          subject?: string | null
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "conversations_created_by_fkey"
            columns: ["created_by"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      course_lessons: {
        Row: {
          content: NonNullable<Json>
          content_type: string
          course_id: string
          created_at: string
          id: string
          is_preview: boolean
          module_id: string
          position: number
          title: string
        }
        ComputedFields: never
        Insert: {
          content?: NonNullable<Json>
          content_type?: string
          course_id: string
          created_at?: string
          id?: string
          is_preview?: boolean
          module_id: string
          position: number
          title: string
        }
        Update: {
          content?: NonNullable<Json>
          content_type?: string
          course_id?: string
          created_at?: string
          id?: string
          is_preview?: boolean
          module_id?: string
          position?: number
          title?: string
        }
        Relationships: [
          {
            foreignKeyName: "course_lessons_course_id_fkey"
            columns: ["course_id"]
            isOneToOne: false
            referencedRelation: "courses"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "course_lessons_module_id_course_id_fkey"
            columns: ["module_id", "course_id"]
            isOneToOne: false
            referencedRelation: "course_modules"
            referencedColumns: ["id", "course_id"]
          },
        ]
      }
      course_modules: {
        Row: {
          course_id: string
          created_at: string
          id: string
          position: number
          title: string
        }
        ComputedFields: never
        Insert: {
          course_id: string
          created_at?: string
          id?: string
          position: number
          title: string
        }
        Update: {
          course_id?: string
          created_at?: string
          id?: string
          position?: number
          title?: string
        }
        Relationships: [
          {
            foreignKeyName: "course_modules_course_id_fkey"
            columns: ["course_id"]
            isOneToOne: false
            referencedRelation: "courses"
            referencedColumns: ["id"]
          },
        ]
      }
      course_progress: {
        Row: {
          completed: boolean
          completed_at: string | null
          course_id: string
          enrollment_id: string
          id: string
          last_position_seconds: number
          lesson_id: string
          updated_at: string
          watched_seconds: number
        }
        ComputedFields: never
        Insert: {
          completed?: boolean
          completed_at?: string | null
          course_id: string
          enrollment_id: string
          id?: string
          last_position_seconds?: number
          lesson_id: string
          updated_at?: string
          watched_seconds?: number
        }
        Update: {
          completed?: boolean
          completed_at?: string | null
          course_id?: string
          enrollment_id?: string
          id?: string
          last_position_seconds?: number
          lesson_id?: string
          updated_at?: string
          watched_seconds?: number
        }
        Relationships: [
          {
            foreignKeyName: "course_progress_enrollment_id_course_id_fkey"
            columns: ["enrollment_id", "course_id"]
            isOneToOne: false
            referencedRelation: "enrollments"
            referencedColumns: ["id", "course_id"]
          },
          {
            foreignKeyName: "course_progress_lesson_id_course_id_fkey"
            columns: ["lesson_id", "course_id"]
            isOneToOne: false
            referencedRelation: "course_lessons"
            referencedColumns: ["id", "course_id"]
          },
        ]
      }
      course_reviews: {
        Row: {
          course_id: string
          created_at: string
          id: string
          rating: number
          review: string
          student_id: string
        }
        ComputedFields: never
        Insert: {
          course_id: string
          created_at?: string
          id?: string
          rating: number
          review?: string
          student_id: string
        }
        Update: {
          course_id?: string
          created_at?: string
          id?: string
          rating?: number
          review?: string
          student_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "course_reviews_course_id_fkey"
            columns: ["course_id"]
            isOneToOne: false
            referencedRelation: "courses"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "course_reviews_student_id_fkey"
            columns: ["student_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      courses: {
        Row: {
          cover_image_url: string | null
          created_at: string
          delivery_mode: string | null
          description: string
          id: string
          institution_id: string | null
          instructor_id: string
          level: string | null
          price_kes: number
          published_at: string | null
          slug: string
          status: Database["public"]["Enums"]["course_status"]
          title: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          cover_image_url?: string | null
          cover_image_url?: string | null
          created_at?: string
          delivery_mode?: string | null
          description?: string
          id?: string
          institution_id?: string | null
          instructor_id: string
          level?: string | null
          price_kes?: number
          published_at?: string | null
          slug: string
          status?: Database["public"]["Enums"]["course_status"]
          title: string
          updated_at?: string
        }
        Update: {
          created_at?: string
          delivery_mode?: string | null
          description?: string
          id?: string
          institution_id?: string | null
          instructor_id?: string
          level?: string | null
          price_kes?: number
          published_at?: string | null
          slug?: string
          status?: Database["public"]["Enums"]["course_status"]
          title?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "courses_institution_id_fkey"
            columns: ["institution_id"]
            isOneToOne: false
            referencedRelation: "institutions"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "courses_instructor_id_fkey"
            columns: ["instructor_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      enrollments: {
        Row: {
          completed_at: string | null
          course_id: string
          created_at: string
          enrolled_at: string | null
          id: string
          institution_id: string | null
          status: Database["public"]["Enums"]["enrollment_status"]
          student_id: string
        }
        ComputedFields: never
        Insert: {
          completed_at?: string | null
          course_id: string
          created_at?: string
          enrolled_at?: string | null
          id?: string
          institution_id?: string | null
          status?: Database["public"]["Enums"]["enrollment_status"]
          student_id: string
        }
        Update: {
          completed_at?: string | null
          course_id?: string
          created_at?: string
          enrolled_at?: string | null
          id?: string
          institution_id?: string | null
          status?: Database["public"]["Enums"]["enrollment_status"]
          student_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "enrollments_course_id_fkey"
            columns: ["course_id"]
            isOneToOne: false
            referencedRelation: "courses"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "enrollments_institution_id_fkey"
            columns: ["institution_id"]
            isOneToOne: false
            referencedRelation: "institutions"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "enrollments_student_id_fkey"
            columns: ["student_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      institution_members: {
        Row: {
          created_at: string
          institution_id: string
          member_role: string
          profile_id: string
          status: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          institution_id: string
          member_role: string
          profile_id: string
          status?: string
        }
        Update: {
          created_at?: string
          institution_id?: string
          member_role?: string
          profile_id?: string
          status?: string
        }
        Relationships: [
          {
            foreignKeyName: "institution_members_institution_id_fkey"
            columns: ["institution_id"]
            isOneToOne: false
            referencedRelation: "institutions"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "institution_members_profile_id_fkey"
            columns: ["profile_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      institutions: {
        Row: {
          application_status: string
          created_at: string
          created_by: string
          id: string
          legal_name: string | null
          name: string
          registration_number: string | null
          trial_ends_at: string | null
          trial_started_at: string | null
        }
        ComputedFields: never
        Insert: {
          application_status?: string
          created_at?: string
          created_by: string
          id?: string
          legal_name?: string | null
          name: string
          registration_number?: string | null
          trial_ends_at?: string | null
          trial_started_at?: string | null
        }
        Update: {
          application_status?: string
          created_at?: string
          created_by?: string
          id?: string
          legal_name?: string | null
          name?: string
          registration_number?: string | null
          trial_ends_at?: string | null
          trial_started_at?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "institutions_created_by_fkey"
            columns: ["created_by"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      instructor_ledger_entries: {
        Row: {
          created_at: string
          gross_amount_kes: number
          id: string
          instructor_amount_kes: number
          instructor_id: string
          payment_transaction_id: string
          platform_amount_kes: number
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          gross_amount_kes: number
          id?: string
          instructor_amount_kes: number
          instructor_id: string
          payment_transaction_id: string
          platform_amount_kes: number
        }
        Update: {
          created_at?: string
          gross_amount_kes?: number
          id?: string
          instructor_amount_kes?: number
          instructor_id?: string
          payment_transaction_id?: string
          platform_amount_kes?: number
        }
        Relationships: [
          {
            foreignKeyName: "instructor_ledger_entries_instructor_id_fkey"
            columns: ["instructor_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "instructor_ledger_entries_payment_transaction_id_fkey"
            columns: ["payment_transaction_id"]
            isOneToOne: true
            referencedRelation: "payment_transactions"
            referencedColumns: ["id"]
          },
        ]
      }
      instructor_payout_requests: {
        Row: {
          amount_kes: number
          id: string
          instructor_id: string
          mpesa_phone: string
          paid_at: string | null
          payout_method: string
          period_end: string
          period_start: string
          provider_reference: string | null
          requested_at: string
          reviewed_at: string | null
          reviewed_by: string | null
          status: string
        }
        ComputedFields: never
        Insert: {
          amount_kes: number
          id?: string
          instructor_id: string
          mpesa_phone: string
          paid_at?: string | null
          payout_method?: string
          period_end: string
          period_start: string
          provider_reference?: string | null
          requested_at?: string
          reviewed_at?: string | null
          reviewed_by?: string | null
          status?: string
        }
        Update: {
          amount_kes?: number
          id?: string
          instructor_id?: string
          mpesa_phone?: string
          paid_at?: string | null
          payout_method?: string
          period_end?: string
          period_start?: string
          provider_reference?: string | null
          requested_at?: string
          reviewed_at?: string | null
          reviewed_by?: string | null
          status?: string
        }
        Relationships: [
          {
            foreignKeyName: "instructor_payout_requests_instructor_id_fkey"
            columns: ["instructor_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "instructor_payout_requests_reviewed_by_fkey"
            columns: ["reviewed_by"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      messages: {
        Row: {
          attachment: Json | null
          body: string
          conversation_id: string
          deleted_at: string | null
          edited_at: string | null
          id: string
          sender_id: string
          sent_at: string
        }
        ComputedFields: never
        Insert: {
          attachment?: Json | null
          body: string
          conversation_id: string
          deleted_at?: string | null
          edited_at?: string | null
          id?: string
          sender_id: string
          sent_at?: string
        }
        Update: {
          attachment?: Json | null
          body?: string
          conversation_id?: string
          deleted_at?: string | null
          edited_at?: string | null
          id?: string
          sender_id?: string
          sent_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "messages_conversation_id_fkey"
            columns: ["conversation_id"]
            isOneToOne: false
            referencedRelation: "conversations"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "messages_sender_id_fkey"
            columns: ["sender_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      notifications: {
        Row: {
          action_url: string | null
          body: string
          created_at: string
          id: string
          metadata: NonNullable<Json>
          notification_type: string
          read_at: string | null
          recipient_id: string
          title: string
        }
        ComputedFields: never
        Insert: {
          action_url?: string | null
          body?: string
          created_at?: string
          id?: string
          metadata?: NonNullable<Json>
          notification_type: string
          read_at?: string | null
          recipient_id: string
          title: string
        }
        Update: {
          action_url?: string | null
          body?: string
          created_at?: string
          id?: string
          metadata?: NonNullable<Json>
          notification_type?: string
          read_at?: string | null
          recipient_id?: string
          title?: string
        }
        Relationships: [
          {
            foreignKeyName: "notifications_recipient_id_fkey"
            columns: ["recipient_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      payment_transactions: {
        Row: {
          amount_kes: number
          created_at: string
          enrollment_id: string | null
          id: string
          payer_id: string
          provider: string
          provider_checkout_id: string | null
          provider_payload: Json | null
          provider_receipt: string | null
          status: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          amount_kes: number
          created_at?: string
          enrollment_id?: string | null
          id?: string
          payer_id: string
          provider?: string
          provider_checkout_id?: string | null
          provider_payload?: Json | null
          provider_receipt?: string | null
          status?: string
          updated_at?: string
        }
        Update: {
          amount_kes?: number
          created_at?: string
          enrollment_id?: string | null
          id?: string
          payer_id?: string
          provider?: string
          provider_checkout_id?: string | null
          provider_payload?: Json | null
          provider_receipt?: string | null
          status?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "payment_transactions_enrollment_id_fkey"
            columns: ["enrollment_id"]
            isOneToOne: false
            referencedRelation: "enrollments"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "payment_transactions_payer_id_fkey"
            columns: ["payer_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      platform_pricing: {
        Row: {
          amount_kes: number
          currency: string
          id: string
          pricing_key: string
          updated_at: string
          updated_by: string | null
        }
        ComputedFields: never
        Insert: {
          amount_kes: number
          currency?: string
          id?: string
          pricing_key: string
          updated_at?: string
          updated_by?: string | null
        }
        Update: {
          amount_kes?: number
          currency?: string
          id?: string
          pricing_key?: string
          updated_at?: string
          updated_by?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "platform_pricing_updated_by_fkey"
            columns: ["updated_by"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      profiles: {
        Row: {
          account_status: string
          avatar_url: string | null
          created_at: string
          email: string
          firebase_uid: string
          full_name: string
          id: string
          role: Database["public"]["Enums"]["academy_role"]
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          account_status?: string
          avatar_url?: string | null
          created_at?: string
          email: string
          firebase_uid: string
          full_name?: string
          id?: string
          role?: Database["public"]["Enums"]["academy_role"]
          updated_at?: string
        }
        Update: {
          account_status?: string
          avatar_url?: string | null
          created_at?: string
          email?: string
          firebase_uid?: string
          full_name?: string
          id?: string
          role?: Database["public"]["Enums"]["academy_role"]
          updated_at?: string
        }
        Relationships: []
      }
      quiz_attempts: {
        Row: {
          answers: NonNullable<Json>
          attempt_number: number
          graded_at: string | null
          id: string
          passed: boolean | null
          quiz_id: string
          score: number | null
          started_at: string
          student_id: string
          submitted_at: string | null
        }
        ComputedFields: never
        Insert: {
          answers?: NonNullable<Json>
          attempt_number: number
          graded_at?: string | null
          id?: string
          passed?: boolean | null
          quiz_id: string
          score?: number | null
          started_at?: string
          student_id: string
          submitted_at?: string | null
        }
        Update: {
          answers?: NonNullable<Json>
          attempt_number?: number
          graded_at?: string | null
          id?: string
          passed?: boolean | null
          quiz_id?: string
          score?: number | null
          started_at?: string
          student_id?: string
          submitted_at?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "quiz_attempts_quiz_id_fkey"
            columns: ["quiz_id"]
            isOneToOne: false
            referencedRelation: "quizzes"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "quiz_attempts_student_id_fkey"
            columns: ["student_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      quiz_questions: {
        Row: {
          answer_key: NonNullable<Json>
          id: string
          options: NonNullable<Json>
          points: number
          position: number
          question_text: string
          question_type: string
          quiz_id: string
        }
        ComputedFields: never
        Insert: {
          answer_key?: NonNullable<Json>
          id?: string
          options?: NonNullable<Json>
          points?: number
          position: number
          question_text: string
          question_type: string
          quiz_id: string
        }
        Update: {
          answer_key?: NonNullable<Json>
          id?: string
          options?: NonNullable<Json>
          points?: number
          position?: number
          question_text?: string
          question_type?: string
          quiz_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "quiz_questions_quiz_id_fkey"
            columns: ["quiz_id"]
            isOneToOne: false
            referencedRelation: "quizzes"
            referencedColumns: ["id"]
          },
        ]
      }
      quizzes: {
        Row: {
          attempts_allowed: number
          course_id: string
          created_at: string
          id: string
          instructions: string
          instructor_id: string
          pass_mark: number
          status: string
          time_limit_minutes: number | null
          title: string
        }
        ComputedFields: never
        Insert: {
          attempts_allowed?: number
          course_id: string
          created_at?: string
          id?: string
          instructions?: string
          instructor_id: string
          pass_mark?: number
          status?: string
          time_limit_minutes?: number | null
          title: string
        }
        Update: {
          attempts_allowed?: number
          course_id?: string
          created_at?: string
          id?: string
          instructions?: string
          instructor_id?: string
          pass_mark?: number
          status?: string
          time_limit_minutes?: number | null
          title?: string
        }
        Relationships: [
          {
            foreignKeyName: "quizzes_course_id_fkey"
            columns: ["course_id"]
            isOneToOne: false
            referencedRelation: "courses"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "quizzes_instructor_id_fkey"
            columns: ["instructor_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      student_reward_ledger: {
        Row: {
          created_at: string
          event_key: string
          id: string
          metadata: NonNullable<Json>
          points: number
          source_id: string | null
          source_type: string
          student_id: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          event_key: string
          id?: string
          metadata?: NonNullable<Json>
          points: number
          source_id?: string | null
          source_type: string
          student_id: string
        }
        Update: {
          created_at?: string
          event_key?: string
          id?: string
          metadata?: NonNullable<Json>
          points?: number
          source_id?: string | null
          source_type?: string
          student_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "student_reward_ledger_student_id_fkey"
            columns: ["student_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      support_tickets: {
        Row: {
          assigned_to: string | null
          created_at: string
          description: string
          id: string
          institution_id: string | null
          priority: string
          requester_id: string
          status: string
          subject: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          assigned_to?: string | null
          created_at?: string
          description: string
          id?: string
          institution_id?: string | null
          priority?: string
          requester_id: string
          status?: string
          subject: string
          updated_at?: string
        }
        Update: {
          assigned_to?: string | null
          created_at?: string
          description?: string
          id?: string
          institution_id?: string | null
          priority?: string
          requester_id?: string
          status?: string
          subject?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "support_tickets_assigned_to_fkey"
            columns: ["assigned_to"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "support_tickets_institution_id_fkey"
            columns: ["institution_id"]
            isOneToOne: false
            referencedRelation: "institutions"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "support_tickets_requester_id_fkey"
            columns: ["requester_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
    }
    Views: {
      [_ in never]: never
    }
    Functions: {
      [_ in never]: never
    }
    Enums: {
      academy_role:
        | "founder"
        | "admin"
        | "institution_owner"
        | "institution_staff"
        | "instructor"
        | "student"
      course_status:
        | "draft"
        | "submitted"
        | "under_review"
        | "published"
        | "rejected"
        | "archived"
      enrollment_status:
        | "pending"
        | "active"
        | "completed"
        | "cancelled"
        | "refunded"
    }
    CompositeTypes: {
      [_ in never]: never
    }
  }
}

type DatabaseWithoutInternals = Omit<Database, "__InternalSupabase">

type DefaultSchema = DatabaseWithoutInternals[Extract<keyof Database, "public">]

export type Tables<
  DefaultSchemaTableNameOrOptions extends
    | keyof (DefaultSchema["Tables"] & DefaultSchema["Views"])
    | { schema: keyof DatabaseWithoutInternals },
  TableName extends (DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof (DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"] &
        DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Views"])
    : never) = never,
> = DefaultSchemaTableNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals
}
  ? (DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"] &
      DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Views"])[TableName] extends {
      Row: infer R
    }
    ? R
    : never
  : DefaultSchemaTableNameOrOptions extends keyof (DefaultSchema["Tables"] &
        DefaultSchema["Views"])
    ? (DefaultSchema["Tables"] &
        DefaultSchema["Views"])[DefaultSchemaTableNameOrOptions] extends {
        Row: infer R
      }
      ? R
      : never
    : never

export type TablesInsert<
  DefaultSchemaTableNameOrOptions extends
    | keyof DefaultSchema["Tables"]
    | { schema: keyof DatabaseWithoutInternals },
  TableName extends (DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"]
    : never) = never,
> = DefaultSchemaTableNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals
}
  ? DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"][TableName] extends {
      Insert: infer I
    }
    ? I
    : never
  : DefaultSchemaTableNameOrOptions extends keyof DefaultSchema["Tables"]
    ? DefaultSchema["Tables"][DefaultSchemaTableNameOrOptions] extends {
        Insert: infer I
      }
      ? I
      : never
    : never

export type TablesUpdate<
  DefaultSchemaTableNameOrOptions extends
    | keyof DefaultSchema["Tables"]
    | { schema: keyof DatabaseWithoutInternals },
  TableName extends (DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"]
    : never) = never,
> = DefaultSchemaTableNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals
}
  ? DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"][TableName] extends {
      Update: infer U
    }
    ? U
    : never
  : DefaultSchemaTableNameOrOptions extends keyof DefaultSchema["Tables"]
    ? DefaultSchema["Tables"][DefaultSchemaTableNameOrOptions] extends {
        Update: infer U
      }
      ? U
      : never
    : never

export type Enums<
  DefaultSchemaEnumNameOrOptions extends
    | keyof DefaultSchema["Enums"]
    | { schema: keyof DatabaseWithoutInternals },
  EnumName extends (DefaultSchemaEnumNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaEnumNameOrOptions["schema"]]["Enums"]
    : never) = never,
> = DefaultSchemaEnumNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals
}
  ? DatabaseWithoutInternals[DefaultSchemaEnumNameOrOptions["schema"]]["Enums"][EnumName]
  : DefaultSchemaEnumNameOrOptions extends keyof DefaultSchema["Enums"]
    ? DefaultSchema["Enums"][DefaultSchemaEnumNameOrOptions]
    : never

export type CompositeTypes<
  PublicCompositeTypeNameOrOptions extends
    | keyof DefaultSchema["CompositeTypes"]
    | { schema: keyof DatabaseWithoutInternals },
  CompositeTypeName extends (PublicCompositeTypeNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[PublicCompositeTypeNameOrOptions["schema"]]["CompositeTypes"]
    : never) = never,
> = PublicCompositeTypeNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals
}
  ? DatabaseWithoutInternals[PublicCompositeTypeNameOrOptions["schema"]]["CompositeTypes"][CompositeTypeName]
  : PublicCompositeTypeNameOrOptions extends keyof DefaultSchema["CompositeTypes"]
    ? DefaultSchema["CompositeTypes"][PublicCompositeTypeNameOrOptions]
    : never

export const Constants = {
  public: {
    Enums: {
      academy_role: [
        "founder",
        "admin",
        "institution_owner",
        "institution_staff",
        "instructor",
        "student",
      ],
      course_status: [
        "draft",
        "submitted",
        "under_review",
        "published",
        "rejected",
        "archived",
      ],
      enrollment_status: [
        "pending",
        "active",
        "completed",
        "cancelled",
        "refunded",
      ],
    },
  },
} as const
