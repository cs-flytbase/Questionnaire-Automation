/**
 * question-store — persists parsed questions for newly uploaded questionnaires.
 * Uses localStorage so data survives navigation between Questionnaires → ReviewAnswers.
 *
 * Key: `questions:${questionnaireId}`
 * Value: JSON array of { id, questionnaire_id, question_text, order_index }
 */
import type { Question } from "@/types";

const PREFIX     = "questions:";
const META_PREFIX = "questionnaire:";

export function storeQuestions(questionnaireId: string, questions: Question[]) {
  try {
    localStorage.setItem(PREFIX + questionnaireId, JSON.stringify(questions));
  } catch {
    // Ignore storage errors (private browsing etc.)
  }
}

export function loadQuestions(questionnaireId: string): Question[] | null {
  try {
    const raw = localStorage.getItem(PREFIX + questionnaireId);
    if (!raw) return null;
    return JSON.parse(raw) as Question[];
  } catch {
    return null;
  }
}

export function removeQuestions(questionnaireId: string) {
  try {
    localStorage.removeItem(PREFIX + questionnaireId);
    localStorage.removeItem(META_PREFIX + questionnaireId);
  } catch {
    // ignore
  }
}

export function storeQuestionnaireMeta(id: string, title: string) {
  try {
    localStorage.setItem(META_PREFIX + id, JSON.stringify({ title }));
  } catch { /* ignore */ }
}

export function loadQuestionnaireMeta(id: string): { title: string } | null {
  try {
    const raw = localStorage.getItem(META_PREFIX + id);
    return raw ? JSON.parse(raw) : null;
  } catch { return null; }
}
