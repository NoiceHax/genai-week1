// Fictional university data. Kept separate from the user's question and OUT of the system prompt,
// so the agent can only learn these facts by calling the tool.
export const universityInformation = [
  { topic: "attendance", information: "Students must maintain a minimum attendance of 75%." },
  { topic: "examination", information: "End-term examinations begin on December 15." },
  { topic: "fees", information: "The semester fee payment deadline is December 5." },
  { topic: "library", information: "The library is open from 8 AM to 10 PM." },
  { topic: "assignments", information: "Late submissions carry a penalty of 10% per day." },
  { topic: "scholarship", information: "Students with a CGPA above 9 are eligible to apply for a merit scholarship." },
];

export const availableTopics = universityInformation.map((e) => e.topic);

const normalise = (s) => String(s).trim().toLowerCase().replace(/\s+/g, " ");

// Plain JavaScript lookup (testable without any AI).
// Case and extra spaces are ignored; an exact topic wins, otherwise a topic that contains / is contained
// in the request ("library hours" -> library). Returns a not-found result instead of throwing.
export function lookupUniversityInformation(topic, data = universityInformation) {
  const wanted = normalise(topic);
  if (!wanted) return { found: false, topic: "", message: "No topic was given." };

  const match =
    data.find((e) => e.topic === wanted) ??
    data.find((e) => wanted.includes(e.topic) || (wanted.length >= 4 && e.topic.includes(wanted)));

  if (!match) {
    return {
      found: false,
      topic: wanted,
      message: `No information is available for "${wanted}".`,
      availableTopics: data.map((e) => e.topic),
    };
  }
  return { found: true, topic: match.topic, information: match.information };
}
