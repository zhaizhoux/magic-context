// Canonical commit-detection patterns — the SINGLE source of truth shared by:
//   - the historian commit-cluster trigger + summary hash extraction
//     (read-session-formatting.ts),
//   - the OpenCode note-nudge `commit_detected` boundary (tag-messages.ts),
//   - the Pi note-nudge detector (detect-recent-commit.ts).
//
// These three previously each carried their own hash/verb regexes that had
// drifted (hash length 6 vs 7; verb sets {hash, sha} vs {merge, rebas}). Keeping
// them here stops that drift: change the patterns once and every site follows.
//
// All three sites look for a short git hash AND a commit-related word in the
// SAME assistant text part — the pairing is what keeps false positives low.

/** A short git hash: 7-12 hex chars with at least one a-f letter (git's default
 *  abbreviated hash is 7). 6 was too loose, and requiring a-f excludes plain
 *  decimal numbers like token counts or YYYYMMDD dates. */
const HASH_HEX = "(?=[0-9a-f]{0,11}[a-f])[0-9a-f]{7,12}";

/**
 * Standalone token boundaries: nothing joins the hash to a path, identifier,
 * range, or file extension — no letter, digit, `_`, `-`, `/`, `\`, `@`, `#`,
 * or `.` directly before it, and none of those directly after it except a
 * sentence-ending full stop `.` (followed by end-of-string, whitespace, or a
 * closing quote/bracket).
 */
const BEFORE_HASH_BOUNDARY = "(?<![a-z0-9_\\-/\\\\@#.])";
const AFTER_HASH_BOUNDARY = "(?![a-z0-9_\\-/\\\\@#])(?!\\.(?![\\s\"')\\]}]|$))";
const STANDALONE_HASH = `${BEFORE_HASH_BOUNDARY}${HASH_HEX}${AFTER_HASH_BOUNDARY}`;

/**
 * Boolean hash test. Non-global (stateless), so this single instance is safe to
 * reuse with `.test()` across call sites — only `/g` regexes carry `lastIndex`.
 */
export const COMMIT_HASH_TEST_PATTERN = new RegExp(STANDALONE_HASH, "i");

/**
 * Commit-ACTION verbs, with common inflections, each fully word-boundary-anchored
 * (so they don't match e.g. "commitment"/"merger"). Non-global → safe to share.
 *
 * Scope decision: this is the commit-action set the OpenCode + Pi note-nudge
 * detectors used and pin in tests ("commit/cherry-pick/merge/rebase"). It does
 * NOT include the bare nouns "hash"/"sha" that the historian's old hint regex
 * carried — a parity test asserts "hash <hex>" alone must NOT count as a commit,
 * and those nouns only ever gated a cosmetic hash-strip in historian summaries
 * (never a trigger), so unifying to the action set is behavior-preserving where
 * it matters.
 */
export const COMMIT_VERB_PATTERN =
    /\b(?:commit(?:ted|ting|s)?|cherry-?pick(?:ed|ing|s)?|merge[ds]?|merging|rebas(?:e|ed|es|ing))\b/i;

/** True when a text part mentions a commit hash in a commit context. Used by the
 *  OpenCode + Pi note-nudge detectors. */
export function textMentionsRecentCommit(text: string): boolean {
    return COMMIT_HASH_TEST_PATTERN.test(text) && COMMIT_VERB_PATTERN.test(text);
}

/**
 * Fresh `/g` capturing, backtick-aware hash pattern for the historian's
 * extract-and-strip path (matchAll + replace). Returned as a NEW instance per
 * call: a `/g` regex carries `lastIndex`, so handing out a fresh one is
 * bulletproof against accidental `.exec()` reuse across callers.
 */
export function createCommitHashExtractPattern(): RegExp {
    // Only consume backticks when a matched pair wraps the standalone hash.
    return new RegExp(
        `(?:\`(?=${HASH_HEX}${AFTER_HASH_BOUNDARY}\`))?(${STANDALONE_HASH})(?:(?<=\`[0-9a-f]{7,12})\`)?`,
        "gi",
    );
}
