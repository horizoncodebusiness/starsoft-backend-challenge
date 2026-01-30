/**
 * Payload enviado para o tópico Dead Letter Queue (DLQ).
 * Permite reprocessamento ou análise de mensagens que falharam após todas as tentativas de retry.
 */
export interface DlqMessagePayload {
  originalTopic: string;
  originalPartition: number;
  originalOffset: string;
  originalKey: string | null;
  originalValue: unknown;
  errorMessage: string;
  errorStack?: string;
  timestamp: string;
}
