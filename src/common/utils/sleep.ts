/**
 * Retorna uma Promise que resolve após o número de milissegundos especificado.
 */
export function sleep(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}
