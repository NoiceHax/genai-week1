// Log every real tool execution so a run can prove which tools were actually used.
export const toolCalls = []; // also kept in memory so tests can assert on it

export function logToolCall(name, input) {
  toolCalls.push({ name, input });
  console.log(`[tool] ${name} ${JSON.stringify(input)}`);
}
