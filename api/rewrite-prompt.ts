import { handleRewritePromptRequest } from "./_lib/gemini";

export default {
  fetch(request: Request) {
    return handleRewritePromptRequest(request);
  },
};
