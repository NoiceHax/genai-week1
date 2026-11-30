import { tool } from "@langchain/core/tools";
import { z } from "zod";
import { availableTopics, lookupUniversityInformation } from "./data.js";
import { logToolCall } from "../../shared/toolLog.js";

// The callback does the work. The name/description/schema are what the LLM sees; LangChain executes
// this function on the server when the model asks for it. Zod checks the ARGUMENTS only; it does not
// prove that a policy exists (the lookup decides that).
export const universityTool = tool(
  async ({ topic }) => {
    logToolCall("get_university_information", { topic });
    return JSON.stringify(lookupUniversityInformation(topic));
  },
  {
    name: "get_university_information",
    description:
      "Look up official university information for ONE topic. Call it once per topic. " +
      `Known topics: ${availableTopics.join(", ")}. ` +
      "Returns the matching policy, or found=false when the university has no information on that topic.",
    schema: z.object({
      topic: z.string().min(1).describe("One university topic, for example 'fees', 'library' or 'attendance'."),
    }),
  },
);
