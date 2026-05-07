import { handleGenerateDescriptionRequest } from "./_lib/gemini";

export default {
  fetch(request: Request) {
    return handleGenerateDescriptionRequest(request);
  },
};
