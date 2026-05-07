import { handleGenerateImageRequest } from "./_lib/gemini";

export default {
  fetch(request: Request) {
    return handleGenerateImageRequest(request);
  },
};
