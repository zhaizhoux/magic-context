/// <reference types="bun-types" />

import { describe, expect, it } from "bun:test";
import {
    COMMIT_HASH_TEST_PATTERN,
    COMMIT_VERB_PATTERN,
    createCommitHashExtractPattern,
    textMentionsRecentCommit,
} from "./commit-detection";

describe("textMentionsRecentCommit", () => {
    it("fires on a hash + commit-action verb in the same text", () => {
        expect(textMentionsRecentCommit("Committed abc1234 with the fix")).toBe(true);
        expect(textMentionsRecentCommit("merged a1b2c3d into main")).toBe(true);
        expect(textMentionsRecentCommit("rebased onto feedb4d cleanly")).toBe(true);
        expect(textMentionsRecentCommit("cherry-picked deadbeef")).toBe(true);
    });

    it("does NOT fire on a hash alone, or the bare word 'hash'/'sha' + hex", () => {
        expect(textMentionsRecentCommit("the value is abc1234")).toBe(false);
        // 'hash'/'sha' are intentionally NOT commit-action verbs (parity contract).
        expect(textMentionsRecentCommit("hash is abc1234567")).toBe(false);
        expect(textMentionsRecentCommit("sha abc1234")).toBe(false);
    });

    it("does NOT fire on a verb alone (no hash)", () => {
        expect(textMentionsRecentCommit("I will commit later")).toBe(false);
    });

    it("respects the 7-12 hex length bound", () => {
        expect(textMentionsRecentCommit("committed abc12")).toBe(false); // too short
        expect(textMentionsRecentCommit("committed abc1234567890abcdef")).toBe(false); // too long
    });

    it("does not match commit-ish words that are not commit actions", () => {
        expect(COMMIT_VERB_PATTERN.test("commitment to abc1234")).toBe(false);
        expect(COMMIT_VERB_PATTERN.test("a merger of abc1234")).toBe(false);
    });

    it("rejects hex tokens joined to paths, names, or commit ranges", () => {
        expect(
            textMentionsRecentCommit("Committed after opening scratch/run-1a2b3c4/report.txt."),
        ).toBe(false);
        expect(textMentionsRecentCommit("Committed C:\\tmp\\1a2b3c4\\out.txt")).toBe(false);
        expect(textMentionsRecentCommit("Committed foo_1a2b3c4 and 1a2b3c4_bar")).toBe(false);
        expect(textMentionsRecentCommit("Committed pkg@1a2b3c4 and #1a2b3c4")).toBe(false);
        expect(textMentionsRecentCommit("Committed 7654abc.ts and foo.7654abc")).toBe(false);
        expect(textMentionsRecentCommit("Committed range 7654abc..8765bcd")).toBe(false);
        expect(textMentionsRecentCommit("Committed range 7654abc...8765bcd")).toBe(false);
    });

    it("rejects plain decimal numbers without a-f hex letters", () => {
        expect(textMentionsRecentCommit("Committed after 1234567 tokens on 20261224.")).toBe(false);
    });

    it("accepts standalone hashes with punctuation, brackets, backticks, or sentence-ending full stop", () => {
        expect(textMentionsRecentCommit("Committed 7654abc.")).toBe(true);
        expect(textMentionsRecentCommit("Committed 7654abc. Next step.")).toBe(true);
        expect(textMentionsRecentCommit("Committed (7654abc.)")).toBe(true);
        expect(textMentionsRecentCommit("Committed `7654abc`, [8765bcd].")).toBe(true);
        expect(
            textMentionsRecentCommit("Committed the parser fix and the tests, see 7654abc"),
        ).toBe(true);
    });
});

describe("shared regex instances are stateless across calls", () => {
    it("COMMIT_HASH_TEST_PATTERN.test is repeatable (non-global)", () => {
        expect(COMMIT_HASH_TEST_PATTERN.test("abc1234")).toBe(true);
        expect(COMMIT_HASH_TEST_PATTERN.test("abc1234")).toBe(true); // no lastIndex drift
    });

    it("createCommitHashExtractPattern returns a fresh global regex each call", () => {
        const a = createCommitHashExtractPattern();
        const b = createCommitHashExtractPattern();
        expect(a).not.toBe(b);
        expect(a.global).toBe(true);
    });
});

describe("createCommitHashExtractPattern (historian extraction)", () => {
    it("captures backtick-wrapped and bare hashes, deduped via matchAll", () => {
        const text = "Committed `abc1234` and def5678, also abc1234 again";
        const found = [...text.matchAll(createCommitHashExtractPattern())].map((m) =>
            m[1]?.toLowerCase(),
        );
        expect(found).toEqual(["abc1234", "def5678", "abc1234"]);
    });

    it("ignores path hex, plain decimal numbers, and commit ranges while matching standalone hashes", () => {
        const text =
            "Opened scratch/run-1a2b3c4/report.txt, saw 1234567 and 7654abc..8765bcd, committed (deadbeef), `feedb4d`, and cafe001.";
        const found = [...text.matchAll(createCommitHashExtractPattern())].map((m) =>
            m[1]?.toLowerCase(),
        );
        expect(found).toEqual(["deadbeef", "feedb4d", "cafe001"]);
    });

    it("only consumes matched backtick pairs around standalone hashes", () => {
        expect("Committed `abc1234`.".replace(createCommitHashExtractPattern(), "")).toBe(
            "Committed .",
        );
        expect("Committed `git show abc1234`.".replace(createCommitHashExtractPattern(), "")).toBe(
            "Committed `git show `.",
        );
    });
});
