export type Json =
  | string
  | number
  | boolean
  | null
  | { [key: string]: Json | undefined }
  | Json[];

export type Database = {
  public: {
    Tables: {
      users: {
        Row: {
          id: string;
          email: string;
          name: string;
          role: "admin" | "reviewer";
          is_active: boolean;
          created_at: string;
          metadata: Json;
        };
        Insert: Omit<Database["public"]["Tables"]["users"]["Row"], "id" | "created_at">;
        Update: Partial<Database["public"]["Tables"]["users"]["Insert"]>;
      };
      documents: {
        Row: {
          id: string;
          title: string;
          file_type: string;
          trust_tier: number;
          status: string;
          is_synced: boolean;
          synced_at: string | null;
          synced_by: string | null;
          created_at: string;
        };
        Insert: Omit<Database["public"]["Tables"]["documents"]["Row"], "id" | "created_at">;
        Update: Partial<Database["public"]["Tables"]["documents"]["Insert"]>;
      };
      kb_entries: {
        Row: {
          id: string;
          question: string;
          answer: string;
          source_label: string;
          trust_tier: number;
          is_active: boolean;
          created_by: string | null;
          updated_by: string | null;
          created_at: string;
          updated_at: string;
          metadata: Json;
        };
        Insert: Omit<Database["public"]["Tables"]["kb_entries"]["Row"], "id" | "created_at" | "updated_at">;
        Update: Partial<Database["public"]["Tables"]["kb_entries"]["Insert"]>;
      };
      questionnaires: {
        Row: {
          id: string;
          title: string;
          status: string;
          assigned_to: string | null;
          context_profile: Json;
          created_at: string;
        };
        Insert: Omit<Database["public"]["Tables"]["questionnaires"]["Row"], "id" | "created_at">;
        Update: Partial<Database["public"]["Tables"]["questionnaires"]["Insert"]>;
      };
      questions: {
        Row: {
          id: string;
          questionnaire_id: string;
          question_text: string;
          order_index: number;
          created_at: string;
        };
        Insert: Omit<Database["public"]["Tables"]["questions"]["Row"], "id" | "created_at">;
        Update: Partial<Database["public"]["Tables"]["questions"]["Insert"]>;
      };
      answers: {
        Row: {
          id: string;
          question_id: string;
          answer_text: string | null;
          status: "not_reviewed" | "in_review" | "edited" | "approved" | "flagged";
          confidence_tier: string | null;
          locked_by: string | null;
          locked_at: string | null;
          last_edited_by: string | null;
          missing_knowledge: string | null;
          version: number;
          sources: Json;
          created_at: string;
          updated_at: string;
        };
        Insert: Omit<Database["public"]["Tables"]["answers"]["Row"], "id" | "created_at" | "updated_at">;
        Update: Partial<Database["public"]["Tables"]["answers"]["Insert"]>;
      };
      knowledge_gaps: {
        Row: {
          id: string;
          question_id: string;
          question_text: string;
          missing_knowledge: string;
          questionnaire_id: string | null;
          resolved: boolean;
          created_at: string;
        };
        Insert: Omit<Database["public"]["Tables"]["knowledge_gaps"]["Row"], "id" | "created_at">;
        Update: Partial<Database["public"]["Tables"]["knowledge_gaps"]["Insert"]>;
      };
      presence_sessions: {
        Row: {
          id: string;
          user_id: string;
          questionnaire_id: string;
          question_id: string | null;
          last_seen: string;
        };
        Insert: Omit<Database["public"]["Tables"]["presence_sessions"]["Row"], "id">;
        Update: Partial<Database["public"]["Tables"]["presence_sessions"]["Insert"]>;
      };
      activity_log: {
        Row: {
          id: string;
          questionnaire_id: string;
          question_id: string | null;
          user_id: string | null;
          event_type: string;
          old_value: string | null;
          new_value: string | null;
          created_at: string;
        };
        Insert: Omit<Database["public"]["Tables"]["activity_log"]["Row"], "id" | "created_at">;
        Update: Partial<Database["public"]["Tables"]["activity_log"]["Insert"]>;
      };
    };
  };
};
