/**
 * Where a person's data lives, and what happens to each place when they delete their account.
 * `tests/unit/accountDeletion.test.ts` fails when code uses a collection that is not listed here, so a
 * new collection cannot be forgotten.
 */

/** One document per person, named by their id. Everything below the document goes too. */
export const BY_ID = [
  'users', 'user_stats', 'userStats', 'timetables', 'planners', 'userDirectory', 'userCryptoKeys', 'companion_state',
  'presence', 'conversation_sessions', 'teacherProfiles', 'teacherPayoutProfiles',
] as const;

/** Documents that belong to one person, found by a field. Everything below each document goes too. */
export const BY_FIELD: readonly (readonly [collection: string, field: string, op?: 'array-contains'])[] = [
  ['chat_sessions', 'userId'],
  ['quiz_attempts', 'userId'],
  ['quizAttempts', 'userId'],
  ['test_attempts', 'userId'],
  ['study_goals', 'userId'],
  ['planning_sessions', 'userId'],
  ['podcasts', 'userId'],
  ['podcast_jobs', 'userId'],
  ['podcast_timelines', 'userId'],
  ['podcast_producer_plans', 'userId'],
  ['video_lessons', 'userId'],
  ['artifacts', 'userId'],
  ['agent_uploads', 'userId'],
  ['agent_runs', 'userId'],
  ['studentPassports', 'userId'],
  ['passportShares', 'userId'],
  ['passportGenerationJobs', 'userId'],
  ['user_feedback', 'userId'],
  ['user_usage', 'userId'],
  ['support_tickets', 'userId'],
  ['entitlementGrants', 'userId'],
  ['artifact_lineage', 'userId'],
  ['notification_analytics', 'userId'],
  ['failed_notifications', 'payload.userId'],
  ['workflowExecutions', 'studentId'],
  ['classAssignmentAttempts', 'studentUid'],
  ['teacherVerificationEvents', 'teacherUid'],
  ['published_assets', 'authorId'],
  ['connections', 'users', 'array-contains'],
  ['follows', 'followerId'],
  ['follows', 'followingId'],
  ['blocks', 'blockerId'],
  ['blocks', 'blockedId'],
];

/** Running costs. The amounts stay for the totals; whose they were does not. */
export const ANONYMISE: readonly (readonly [collection: string, field: string])[] = [
  ['cost_records', 'userId'],
  ['telemetry', 'userId'],
  ['podcast_costs', 'userId'],
];

/** Has steps of its own in `accountDeletion.service.ts`, because other people are in it or it needs more than a delete. */
export const HANDLED = [
  'notebooks', 'classes', 'classEnrollments', 'classPosts', 'studyGroups', 'dmConversations', 'discussions', 'podcast_monthly_costs',
] as const;

/** Kept, with the reason. */
export const KEPT: Record<string, string> = {
  payments: 'tax and accounting law',
  webhookEvents: 'payment records: tax and accounting law',
  teacherEarnings: 'tax and accounting law',
  teacherPayouts: 'tax and accounting law',
  referrals: 'the other person’s reward depends on it; holds two ids and nothing else',
  admin_audit_log: 'security log of what staff did',
  account_deletions: 'proof that a deletion ran, without saying whose',
  whatsapp_webhook_logs: 'security log, no account id',
};

/** Holds no student's data: the syllabus, questions, books, settings and system records. */
export const NOT_PERSONAL = [
  '_health', '_healthcheck', 'admin_alerts', 'audio_asset_registry', 'book_chapters', 'book_ingestion_jobs', 'book_questions', 'books',
  'classAssignments', 'classInvitations', 'classResources', 'classSessions', 'config', 'curriculum', 'exam_audit_logs', 'exam_notifications',
  'exam_official_sources', 'exam_syllabi', 'exam_syllabi_graphs', 'exams', 'feature_flags', 'intelligence_analytics', 'intelligence_evaluations',
  'knowledge_graph', 'masteryEventsDedup', 'messagingEventsDedup', 'mock_tests', 'parent_documents', 'platform', 'practice_bank',
  'prompt_experiments', 'pyq_analytics', 'pyq_audit_logs', 'pyq_provenance_verifications', 'pyq_questions', 'pyq_source_registry', 'question_bank', 'questions', 'rewardRules',
  'rooms', 'runtime_secrets', 'semantic_cache', 'system_config', 'system_logs', 'test_series', 'workflowAuditLogs', 'workflows', 'edtech_ai_rag',
] as const;

/** Always inside a document listed above, so they go with it. */
export const NESTED = [
  'analytics', 'analytics_logs', 'assessments', 'assets', 'bookmarks', 'channels', 'characters', 'chunks', 'circleChat', 'circleConcepts',
  'circleKnowledge', 'cycles', 'daily_briefings', 'documents', 'doubts', 'edges', 'errors', 'events', 'extracted', 'feedback', 'graph_edges',
  'graph_nodes', 'intelligence', 'interactions', 'jobs', 'kg_edges', 'kg_nodes', 'login_activity', 'mastery', 'memory', 'messages',
  'nodeExecutions', 'nodes', 'notification_preferences', 'notifications', 'policy_consent_history', 'profile', 'reads', 'responses',
  'savedMessages', 'sessions', 'sources', 'step_outputs', 'teacher', 'timeline', 'tool_calls', 'understanding', 'versions',
] as const;

/** Folders in file storage. The trailing slash matters: without it `u1` would also match `u12`. */
export const storageFolders = (uid: string): string[] => [
  `users/${uid}/`, `artifacts/${uid}/`, `agent_uploads/${uid}/`, `podcasts/${uid}/`, `public/attachments/${uid}/`, `public/avatars/${uid}/`,
];
