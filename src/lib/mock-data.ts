import type { User, Document, KbEntry, Questionnaire, Question, Answer, KnowledgeGap } from "@/types";

export const MOCK_USERS: User[] = [
  { id: "u1", email: "admin@questai.dev", name: "Alex (Admin)", role: "admin" },
  { id: "u2", email: "reviewer@questai.dev", name: "Priya (Reviewer)", role: "reviewer" },
];

export const DEMO_CREDENTIALS: Record<string, { userId: string; password: string }> = {
  "admin@questai.dev":    { userId: "u1", password: "admin123" },
  "reviewer@questai.dev": { userId: "u2", password: "review123" },
};

export const MOCK_DOCUMENTS: Document[] = [
  { id: "d1", title: "Security Policy v2.pdf",       file_type: "pdf",  trust_tier: 5, status: "approved", is_synced: true,  synced_at: "2026-03-01T10:00:00Z", created_at: "2026-02-20T08:00:00Z" },
  { id: "d2", title: "Infosec Handbook.docx",         file_type: "docx", trust_tier: 4, status: "approved", is_synced: true,  synced_at: "2026-03-05T14:00:00Z", created_at: "2026-02-21T09:00:00Z" },
  { id: "d3", title: "Vendor Risk Assessment.xlsx",   file_type: "xlsx", trust_tier: 3, status: "approved", is_synced: false, synced_at: null,                   created_at: "2026-02-28T11:00:00Z" },
  { id: "d4", title: "Data Retention Policy.pdf",     file_type: "pdf",  trust_tier: 4, status: "approved", is_synced: true,  synced_at: "2026-03-10T08:30:00Z", created_at: "2026-03-01T07:00:00Z" },
  { id: "d5", title: "Incident Response Playbook.pdf",file_type: "pdf",  trust_tier: 5, status: "approved", is_synced: false, synced_at: null,                   created_at: "2026-03-12T10:00:00Z" },
];

export const MOCK_KB_ENTRIES: KbEntry[] = [
  { id: "k1", question: "What encryption standard is used for data at rest?", answer: "AES-256 encryption is applied to all data at rest using HSM-managed keys.",        source_label: "Manual entry", trust_tier: 5, is_active: true, created_at: "2026-03-01T10:00:00Z", updated_at: "2026-03-01T10:00:00Z" },
  { id: "k2", question: "Is multi-factor authentication enforced?",           answer: "Yes, MFA is mandatory for all employees and enforced via Okta SSO.",               source_label: "Manual entry", trust_tier: 5, is_active: true, created_at: "2026-03-02T10:00:00Z", updated_at: "2026-03-02T10:00:00Z" },
  { id: "k3", question: "What is the RPO for critical systems?",              answer: "Recovery Point Objective is 4 hours for Tier-1 systems, 24 hours for Tier-2.",    source_label: "Manual entry", trust_tier: 4, is_active: true, created_at: "2026-03-03T10:00:00Z", updated_at: "2026-03-03T10:00:00Z" },
  { id: "k4", question: "How are third-party vendors assessed?",              answer: "Annual security questionnaires and SOC 2 Type II reports are required for all critical vendors.", source_label: "Manual entry", trust_tier: 4, is_active: false, created_at: "2026-03-04T10:00:00Z", updated_at: "2026-03-04T10:00:00Z" },
];

export const MOCK_QUESTIONNAIRES: Questionnaire[] = [
  { id: "q1", title: "Acme Corp — Security Questionnaire 2026",  status: "in_review",   assigned_to: "u2", created_at: "2026-03-10T08:00:00Z" },
  { id: "q2", title: "Globex — Vendor Risk Assessment",          status: "not_started", assigned_to: "u2", created_at: "2026-03-14T09:30:00Z" },
  { id: "q3", title: "Initech — Annual Compliance Review",       status: "completed",   assigned_to: "u1", created_at: "2026-02-28T12:00:00Z" },
];

export const MOCK_QUESTIONS: Question[] = [
  { id: "qs1", questionnaire_id: "q1", question_text: "Do you encrypt data at rest?",                                        order_index: 1 },
  { id: "qs2", questionnaire_id: "q1", question_text: "Is multi-factor authentication enforced for all users?",              order_index: 2 },
  { id: "qs3", questionnaire_id: "q1", question_text: "What is your breach notification SLA?",                               order_index: 3 },
  { id: "qs4", questionnaire_id: "q1", question_text: "Do you have a SOC 2 Type II report?",                                 order_index: 4 },
  { id: "qs5", questionnaire_id: "q1", question_text: "Describe your vulnerability management process.",                     order_index: 5 },
  { id: "qs6", questionnaire_id: "q1", question_text: "What is your RTO and RPO for critical systems?",                      order_index: 6 },
  { id: "qs7", questionnaire_id: "q1", question_text: "Do you conduct annual penetration tests?",                            order_index: 7 },
  { id: "qs8", questionnaire_id: "q1", question_text: "What is your policy on employee background checks?",                  order_index: 8 },
];

export const MOCK_ANSWERS: Answer[] = [
  {
    id: "a1", question_id: "qs1",
    answer_text: "Yes. All data at rest is encrypted using AES-256 with HSM-managed keys. Encryption is enforced across all storage tiers including databases, backups, and file storage.",
    status: "approved", confidence_tier: "HIGH", locked_by: null, locked_at: null,
    last_edited_by: "u2", missing_knowledge: null, version: 2,
    sources: [
      { source_doc_title: "Security Policy v2.pdf",  text: "AES-256 encryption is applied to all data at rest using HSM-managed keys...", score: 0.94 },
      { source_doc_title: "Manual Q&A entry",        text: "Q: encryption standard  A: AES-256 with HSM key management",                 score: 0.88 },
    ],
  },
  {
    id: "a2", question_id: "qs2",
    answer_text: "Yes. MFA is mandatory for all employees and contractors via Okta SSO. Hardware security keys (FIDO2) are required for privileged access accounts.",
    status: "approved", confidence_tier: "HIGH", locked_by: null, locked_at: null,
    last_edited_by: "u1", missing_knowledge: null, version: 1,
    sources: [
      { source_doc_title: "Infosec Handbook.docx", text: "MFA is enforced via Okta SSO for all user accounts...", score: 0.91 },
    ],
  },
  {
    id: "a3", question_id: "qs3",
    answer_text: null,
    status: "not_reviewed", confidence_tier: "UNANSWERABLE", locked_by: null, locked_at: null,
    last_edited_by: null,
    missing_knowledge: "Breach notification SLA documentation — specifically the timeframe (e.g. 72-hour GDPR requirement) and internal escalation procedure.",
    version: 1, sources: [],
  },
  {
    id: "a4", question_id: "qs4",
    answer_text: "Our most recent SOC 2 Type II report was issued in January 2026, covering the period October 2024 – October 2025. It is available under NDA upon request.",
    status: "edited", confidence_tier: "HIGH", locked_by: null, locked_at: null,
    last_edited_by: "u2", missing_knowledge: null, version: 3,
    sources: [
      { source_doc_title: "Security Policy v2.pdf", text: "Annual SOC 2 Type II audit is conducted by an independent third party...", score: 0.87 },
    ],
  },
  {
    id: "a5", question_id: "qs5",
    answer_text: "Vulnerabilities are tracked in Jira Security. Critical CVEs are patched within 24 hours, high within 7 days, medium within 30 days. Weekly automated scans run via Qualys.",
    status: "in_review", confidence_tier: "MEDIUM", locked_by: "u2", locked_at: new Date().toISOString(),
    last_edited_by: null, missing_knowledge: null, version: 1,
    sources: [
      { source_doc_title: "Infosec Handbook.docx",   text: "Vulnerability management follows a risk-based patching schedule...", score: 0.79 },
      { source_doc_title: "Security Policy v2.pdf",  text: "Critical vulnerabilities must be remediated within 24 hours...",    score: 0.75 },
    ],
  },
  {
    id: "a6", question_id: "qs6",
    answer_text: "RTO is 2 hours and RPO is 4 hours for Tier-1 critical systems. Tier-2 systems have RTO of 8 hours and RPO of 24 hours. DR drills are conducted twice annually.",
    status: "not_reviewed", confidence_tier: "HIGH", locked_by: null, locked_at: null,
    last_edited_by: null, missing_knowledge: null, version: 1,
    sources: [
      { source_doc_title: "Manual Q&A entry", text: "Q: RPO for critical systems  A: 4 hours for Tier-1, 24 hours for Tier-2", score: 0.92 },
    ],
  },
  {
    id: "a7", question_id: "qs7",
    answer_text: "Annual penetration tests are conducted by an approved third-party vendor. The most recent test was completed in November 2025. Results are reviewed by the CISO.",
    status: "flagged", confidence_tier: "MEDIUM", locked_by: null, locked_at: null,
    last_edited_by: "u1", missing_knowledge: null, version: 2,
    sources: [
      { source_doc_title: "Security Policy v2.pdf", text: "External penetration testing is performed annually by certified vendors...", score: 0.81 },
    ],
  },
  {
    id: "a8", question_id: "qs8",
    answer_text: null,
    status: "not_reviewed", confidence_tier: "UNANSWERABLE", locked_by: null, locked_at: null,
    last_edited_by: null,
    missing_knowledge: "HR background check policy documentation — screening scope (criminal, credit, employment history), applicable roles, and frequency of re-screening.",
    version: 1, sources: [],
  },
];

export const MOCK_GAPS: KnowledgeGap[] = [
  { id: "g1", question_id: "qs3", question_text: "What is your breach notification SLA?",          missing_knowledge: "Breach notification SLA documentation — specifically the timeframe (e.g. 72-hour GDPR requirement) and internal escalation procedure.", questionnaire_id: "q1", resolved: false, created_at: "2026-03-10T10:00:00Z" },
  { id: "g2", question_id: "qs8", question_text: "What is your policy on employee background checks?", missing_knowledge: "HR background check policy documentation — screening scope, applicable roles, and frequency of re-screening.",                                   questionnaire_id: "q1", resolved: false, created_at: "2026-03-10T10:05:00Z" },
  { id: "g3", question_id: "qs9", question_text: "What SIEM platform do you use?",                  missing_knowledge: "SIEM tooling documentation — platform name, log sources ingested, and alerting configuration.",                                                questionnaire_id: "q2", resolved: true,  created_at: "2026-03-08T09:00:00Z" },
];
