type TrieNode = {
	children: Map<string, TrieNode>;
	endIndex?: number;
};

type MatchCandidate = {
	index: number;
	exactLabels: number;
	totalLabels: number;
};

const SCHEME_RE = /^[a-zA-Z][a-zA-Z\d+.-]*:\/\//;
const LABEL_RE = /^(?:\*|[\p{L}\p{N}](?:[\p{L}\p{N}-]*[\p{L}\p{N}])?)$/u;
const IPV4_OR_HOSTNAME_PORT_RE = /^([^:\s]+):(\d+)$/;

/**
 * Normalize a raw domain/URL pattern input into a lowercase hostname pattern.
 * Strips scheme, path, query, hash, and port; returns null if invalid.
 */
export const normalizeDomainPattern = (raw: string): string | null => {
	let value = raw.trim();
	if (!value || /\s/.test(value)) return null;

	value = value.replace(SCHEME_RE, "");
	const cutIndex = value.search(/[/?#]/);
	if (cutIndex !== -1) {
		value = value.slice(0, cutIndex);
	}

	const userInfoIdx = value.lastIndexOf("@");
	if (userInfoIdx !== -1) {
		value = value.slice(userInfoIdx + 1);
	}

	const portMatch = value.match(IPV4_OR_HOSTNAME_PORT_RE);
	if (portMatch?.[1]) {
		value = portMatch[1];
	}

	value = value.replace(/\.+$/, "").toLowerCase();
	if (!value) return null;

	const labels = value.split(".");
	for (const label of labels) {
		if (!label || !LABEL_RE.test(label)) {
			return null;
		}
	}

	return value;
};

const normalizeHostname = (domain: string): string =>
	domain.trim().replace(/\.+$/, "").toLowerCase();

const createTrie = (patterns: readonly string[]): TrieNode => {
	const root: TrieNode = { children: new Map() };

	patterns.forEach((rawPattern, index) => {
		const normalized = normalizeDomainPattern(rawPattern);
		if (!normalized) return;

		const parts = normalized.split(".").reverse();
		let currentNode = root;
		for (const part of parts) {
			let next = currentNode.children.get(part);
			if (!next) {
				next = { children: new Map() };
				currentNode.children.set(part, next);
			}
			currentNode = next;
		}

		// Preserve first occurrence so earlier rules win ties deterministically
		if (currentNode.endIndex === undefined) {
			currentNode.endIndex = index;
		}
	});

	return root;
};

const isBetterCandidate = (
	candidate: MatchCandidate,
	best: MatchCandidate | null,
): boolean => {
	if (!best) return true;
	if (candidate.exactLabels !== best.exactLabels) {
		return candidate.exactLabels > best.exactLabels;
	}
	if (candidate.totalLabels !== best.totalLabels) {
		return candidate.totalLabels > best.totalLabels;
	}
	return candidate.index < best.index;
};

/**
 * Compile a domain matcher from a list of patterns.
 * Specificity order: more exact (non-wildcard) labels > more total labels > earlier index.
 */
export const makeDomainMatcher = (
	patterns: readonly string[],
): ((domain: string) => number | null) => {
	const trie = createTrie(patterns);

	return (domain: string): number | null => {
		const normalized = normalizeHostname(domain);
		if (!normalized) return null;

		const parts = normalized.split(".").reverse();
		let best: MatchCandidate | null = null;

		const recordMatch = (candidate: MatchCandidate) => {
			if (isBetterCandidate(candidate, best)) {
				best = candidate;
			}
		};

		const visit = (
			node: TrieNode,
			depth: number,
			exactLabels: number,
			totalLabels: number,
		) => {
			// Terminal wildcard (`*` or `*.example.com`) matches 1+ remaining labels
			const wildcardNode = node.children.get("*");
			if (wildcardNode) {
				if (wildcardNode.endIndex !== undefined && depth < parts.length) {
					recordMatch({
						index: wildcardNode.endIndex,
						exactLabels,
						totalLabels: totalLabels + 1,
					});
				}
				if (depth < parts.length && wildcardNode.children.size > 0) {
					visit(wildcardNode, depth + 1, exactLabels, totalLabels + 1);
				}
			}

			if (depth >= parts.length) {
				if (node.endIndex !== undefined) {
					recordMatch({
						index: node.endIndex,
						exactLabels,
						totalLabels,
					});
				}
				return;
			}

			const part = parts[depth];
			if (!part) return;
			const nextNode = node.children.get(part);
			if (nextNode) {
				visit(nextNode, depth + 1, exactLabels + 1, totalLabels + 1);
			}
		};

		visit(trie, 0, 0, 0);
		return best ? (best as MatchCandidate).index : null;
	};
};

/**
 * Compile a reusable matcher for website rules.
 * Maps each matched pattern back to its parent rule index.
 */
export const createWebsiteRuleMatcher = (
	rules: readonly { urlPatterns: readonly string[] }[],
): ((domain: string) => number | null) => {
	if (rules.length === 0) return () => null;

	const patterns: string[] = [];
	const patternToRuleIndex: number[] = [];

	rules.forEach((rule, ruleIndex) => {
		for (const pattern of rule.urlPatterns) {
			patterns.push(pattern);
			patternToRuleIndex.push(ruleIndex);
		}
	});

	if (patterns.length === 0) return () => null;
	const matcher = makeDomainMatcher(patterns);
	return (domain: string): number | null => {
		const matchedPatternIndex = matcher(domain);
		return matchedPatternIndex === null
			? null
			: (patternToRuleIndex[matchedPatternIndex] ?? null);
	};
};

export const matchWebsiteRule = (
	rules: readonly { urlPatterns: readonly string[] }[],
	domain: string,
): number | null => {
	if (!domain || rules.length === 0) return null;
	return createWebsiteRuleMatcher(rules)(domain);
};
