export type UserRole = "admin" | "reviewer";

export type AnswerStatus =
  | "not_reviewed"
  | "in_review"
  | "edited"
  | "approved"
  | "flagged";

export interface User {
  id: string;
  email: string;
  name: string;
  role: UserRole;
}

export interface Document {
  id: string;
  title: string;
  file_type: string;
  trust_tier: number;
  status: string;
  is_synced: boolean;
  synced_at: string | null;
  created_at: string;
}

export interface KbEntry {
  id: string;
  question: string;
  answer: string;
  source_label: string;
  trust_tier: number;
  is_active: boolean;
  created_at: string;
  updated_at: string;
}

export interface Questionnaire {
  id: string;
  title: string;
  status: string;
  assigned_to: string | null;
  created_at: string;
}

export interface Question {
  id: string;
  questionnaire_id: string;
  question_text: string;
  order_index: number;
}

export interface AnswerSource {
  source_doc_title: string;
  text: string;
  score: number;
}

export interface Answer {
  id: string;
  question_id: string;
  answer_text: string | null;
  status: AnswerStatus;
  confidence_tier: string | null;
  locked_by: string | null;
  locked_at: string | null;
  last_edited_by: string | null;
  missing_knowledge: string | null;
  version: number;
  sources: AnswerSource[];
  signal_breakdown?: Record<string, number>;
}

export interface PresenceUser {
  user_id: string;
  name: string;
  question_id: string | null;
  last_seen: string;
}

export interface KnowledgeGap {
  id: string;
  question_id: string;
  question_text: string;
  missing_knowledge: string;
  questionnaire_id: string | null;
  resolved: boolean;
  created_at: string;
}
