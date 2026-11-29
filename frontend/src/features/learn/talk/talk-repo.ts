import type { ConversationSessionRow } from '@shizen/engine';
import { db, getCurrentUserId, putRow } from '../../../services/db';

export type Turn = ConversationSessionRow['turns'][number];

export async function startConversation(scenarioId: string): Promise<ConversationSessionRow> {
  return putRow('conversation_sessions', { id: crypto.randomUUID(), scenario_id: scenarioId, turns: [], completed_at: null });
}

/** Save the transcript so far (called after every exchange, so nothing is lost mid-way). */
export async function saveConversation(row: ConversationSessionRow, turns: Turn[], completed: boolean): Promise<ConversationSessionRow> {
  return putRow('conversation_sessions', {
    ...row,
    turns,
    completed_at: completed ? new Date().toISOString() : row.completed_at,
  });
}

export async function conversationHistory(): Promise<ConversationSessionRow[]> {
  return db.conversation_sessions
    .where('user_id')
    .equals(getCurrentUserId())
    .filter((r) => !r.deleted_at)
    .toArray();
}
