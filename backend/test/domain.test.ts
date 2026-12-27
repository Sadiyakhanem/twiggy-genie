import { describe, expect, it } from "vitest";
import { outsideFood, redirect } from "../src/domain.js";
import { chat } from "../src/genie.js";
import { EventEmitter } from "node:events";
describe("Genie scope", () => {
  it.each([
    "Tell me about black holes.",
    "Write a Python script",
    "Who is Taylor Swift?",
    "Explain politics",
    "make it two black holes",
    "teach me programming",
    "Explain astrophysics",
  ])("redirects before configuration or tools: %s", async (message) => {
    const result: string[] = [];
    const response = Object.assign(new EventEmitter(), {
      type() {
        return this;
      },
      set() {
        return this;
      },
      end(line: string) {
        result.push(line);
      },
    });
    await chat(
      {
        body: {
          message,
          history: [{ role: "user", content: "I want a dosa" }],
        },
      } as any,
      response as any,
      () => {},
    );
    expect(result.map((x) => JSON.parse(x))).toEqual([{ text: redirect }]);
  });
  it.each([
    "hey","Tell me about idli sambar","Tell me about mac and cheese",
    "What is protein?",
    "Plan meals for a week",
    "What should I eat while coding?",
    "Make it two",
    "Jain dinner",
    "How many calories in pizza?",
    "Swap that for something milder",
    "What is a black hole cake?",
  ])("keeps food and chat in scope: %s", (message) =>
    expect(outsideFood(message)).toBe(false),
  );
});
