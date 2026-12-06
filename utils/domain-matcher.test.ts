import { describe, expect, test } from "bun:test";
import {
	createWebsiteRuleMatcher,
	makeDomainMatcher,
	matchWebsiteRule,
	normalizeDomainPattern,
} from "./domain-matcher";

describe("utils/domain-matcher", () => {
	test("normalizes URLs, ports, case, and trailing dots", () => {
		expect(normalizeDomainPattern("  Example.COM  ")).toBe("example.com");
		expect(
			normalizeDomainPattern("https://Docs.GitHub.com/en/get-started"),
		).toBe("docs.github.com");
		expect(normalizeDomainPattern("http://localhost:3000/pages?a=1")).toBe(
			"localhost",
		);
		expect(normalizeDomainPattern("*.Example.com.")).toBe("*.example.com");
		expect(normalizeDomainPattern("*.example.com/path")).toBe("*.example.com");
		expect(normalizeDomainPattern("")).toBeNull();
		expect(normalizeDomainPattern("   ")).toBeNull();
		expect(normalizeDomainPattern(".example.com")).toBeNull();
		expect(normalizeDomainPattern("a..b.com")).toBeNull();
		expect(normalizeDomainPattern("bad domain.com")).toBeNull();
	});

	test("prefers more specific matches over earlier wildcard rules", () => {
		const rules = [
			{ urlPatterns: ["*.github.com"] },
			{ urlPatterns: ["*.docs.github.com"] },
			{ urlPatterns: ["gist.github.com"] },
		];
		const match = createWebsiteRuleMatcher(rules);

		expect(match("gist.github.com")).toBe(2);
		expect(match("api.docs.github.com")).toBe(1);
		expect(match("raw.github.com")).toBe(0);
		expect(match("github.com")).toBeNull();
	});

	test("supports single-label intermediate wildcards and multi-level prefix wildcards", () => {
		const matcher = makeDomainMatcher([
			"*.example.com",
			"docs.*.example.com",
			"a.b.example.com",
		]);

		expect(matcher("a.b.example.com")).toBe(2);
		expect(matcher("docs.us.example.com")).toBe(1);
		expect(matcher("x.y.example.com")).toBe(0);
		expect(matcher("sub.example.com")).toBe(0);
		expect(matcher("example.com")).toBeNull();
	});

	test("breaks equal-specificity ties by earlier index and preserves duplicate first index", () => {
		const rules = [
			{ urlPatterns: ["example.com"] },
			{ urlPatterns: ["example.com"] },
		];
		expect(matchWebsiteRule(rules, "EXAMPLE.COM.")).toBe(0);

		const wildcardRules = [
			{ urlPatterns: ["*.example.com"] },
			{ urlPatterns: ["*.example.com"] },
		];
		expect(matchWebsiteRule(wildcardRules, "docs.example.com")).toBe(0);
	});

	test("handles global wildcard and empty inputs safely", () => {
		const rules = [{ urlPatterns: ["*"] }, { urlPatterns: ["special.org"] }];
		expect(matchWebsiteRule(rules, "special.org")).toBe(1);
		expect(matchWebsiteRule(rules, "anything.io")).toBe(0);
		expect(matchWebsiteRule(rules, "")).toBeNull();
		expect(matchWebsiteRule([], "example.com")).toBeNull();
		expect(matchWebsiteRule([{ urlPatterns: [] }], "example.com")).toBeNull();
	});
});
