/** Every shipped version, newest first. Feedback entries quote the note that caused the change. */
export type Version = {
  version: string;
  date: string; // YYYY-MM-DD
  title: string;
  shipped: string[];
  feedback?: { from: string; note: string; change: string }[];
};

export const VERSIONS: Version[] = [
  {
    version: "1.0.0",
    date: "2026-12-14",
    title: "Penny keeps the tab",
    shipped: [
      "Add Penny's number to an iMessage group, or open a shared tab and invite people with one link",
      "\"I paid 312 for the carp and wine, everyone except Marta\": logged with a tapback, split exactly to the grosz",
      "\"who owes what?\": the provably smallest set of transfers, each line @mentioning who pays",
      "\"I paid Tomek back\": the plan line gets a ✅ sticker; the last one sets off confetti",
      "Euro, dollar and pound expenses convert at the ECB rate of the day",
      "A browser version of the same group chat at /try, for anyone without an iPhone",
    ],
  },
];

export const CURRENT_VERSION = VERSIONS[0];
