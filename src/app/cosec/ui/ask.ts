/**
 * Open the assistant from anywhere on a client's file (0372): the Overview's
 * "Ask" bar, the search box, the side menu. With a question, it is asked
 * straight away.
 */
export const ASK_EVENT = "fd-cosec-ask";
export function askAssistant(question?: string) {
  window.dispatchEvent(new CustomEvent<string | undefined>(ASK_EVENT, { detail: question }));
}
