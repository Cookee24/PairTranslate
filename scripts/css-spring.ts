import type { Plugin } from "vite";

export interface SpringParams {
	mass: number;
	stiffness: number;
	damping: number;
	velocity: number;
}

interface Point {
	x: number;
	y: number;
}

const DEFAULT_SPRING: SpringParams = {
	mass: 1,
	stiffness: 300,
	damping: 20,
	velocity: 0,
};

const CSS_ID_RE = /\.(?:css|pcss|postcss)(?:$|\?)/;
const EXCLUDED_QUERY_RE = /[?&](?:raw|url|commonjs-proxy)\b/;

export function isCssTransformTarget(id: string): boolean {
	return CSS_ID_RE.test(id) && !EXCLUDED_QUERY_RE.test(id);
}

/**
 * Evaluates a damped harmonic oscillator moving from 0 toward 1.
 */
export function evaluateSpring(t: number, params: SpringParams): number {
	const { mass, stiffness, damping, velocity } = params;
	const w0 = Math.sqrt(stiffness / mass);
	const zeta = damping / (2 * Math.sqrt(stiffness * mass));

	if (zeta < 1 - 1e-6) {
		const wd = w0 * Math.sqrt(1 - zeta * zeta);
		const envelope = Math.exp(-zeta * w0 * t);
		const sinCoeff = (zeta * w0 - velocity) / wd;
		return 1 - envelope * (Math.cos(wd * t) + sinCoeff * Math.sin(wd * t));
	}

	if (Math.abs(zeta - 1) <= 1e-6) {
		return 1 - Math.exp(-w0 * t) * (1 + (w0 - velocity) * t);
	}

	const gamma = w0 * Math.sqrt(zeta * zeta - 1);
	const r1 = -w0 * zeta + gamma;
	const r2 = -w0 * zeta - gamma;
	const a = (velocity + r2) / (r1 - r2);
	const b = -1 - a;
	return 1 + a * Math.exp(r1 * t) + b * Math.exp(r2 * t);
}

/**
 * Finds the settling duration (in seconds) where displacement and velocity remain near target 1.
 */
export function findSpringSettleTime(params: SpringParams): number {
	const dt = 0.001;
	const maxSeconds = 10;
	const requiredStableSteps = 30;
	let stableSteps = 0;
	let prev = 0;

	for (let step = 1; step <= maxSeconds / dt; step++) {
		const t = step * dt;
		const val = evaluateSpring(t, params);
		const vel = (val - prev) / dt;
		prev = val;

		if (Math.abs(val - 1) < 0.0005 && Math.abs(vel) < 0.005) {
			stableSteps++;
			if (stableSteps >= requiredStableSteps) {
				return t;
			}
		} else {
			stableSteps = 0;
		}
	}

	return maxSeconds;
}

function perpendicularDistance(p: Point, start: Point, end: Point): number {
	const dx = end.x - start.x;
	const dy = end.y - start.y;
	const lenSq = dx * dx + dy * dy;
	if (lenSq === 0) {
		return Math.hypot(p.x - start.x, p.y - start.y);
	}
	const num = Math.abs(dy * p.x - dx * p.y + end.x * start.y - end.y * start.x);
	return num / Math.sqrt(lenSq);
}

function simplifyPoints(points: Point[], epsilon: number): Point[] {
	if (points.length <= 2) return points;

	const first = points[0];
	const last = points[points.length - 1];
	if (!first || !last) return points;

	let maxDist = 0;
	let maxIndex = 0;

	for (let i = 1; i < points.length - 1; i++) {
		const pt = points[i];
		if (!pt) continue;
		const dist = perpendicularDistance(pt, first, last);
		if (dist > maxDist) {
			maxDist = dist;
			maxIndex = i;
		}
	}

	if (maxDist > epsilon) {
		const left = simplifyPoints(points.slice(0, maxIndex + 1), epsilon);
		const right = simplifyPoints(points.slice(maxIndex), epsilon);
		return [...left.slice(0, -1), ...right];
	}

	return [first, last];
}

function formatNumber(n: number, decimals: number): string {
	const factor = 10 ** decimals;
	const rounded = Math.round(n * factor) / factor;
	return Object.is(rounded, -0) ? "0" : String(rounded);
}

/**
 * Computes a CSS `linear(...)` timing function from spring parameters.
 */
export function springToLinear(params: SpringParams = DEFAULT_SPRING): string {
	const duration = findSpringSettleTime(params);
	const sampleCount = 200;
	const samples: Point[] = [];

	for (let i = 0; i <= sampleCount; i++) {
		const progress = i / sampleCount;
		const y =
			i === 0
				? 0
				: i === sampleCount
					? 1
					: evaluateSpring(progress * duration, params);
		samples.push({ x: progress, y });
	}

	const simplified = simplifyPoints(samples, 0.002);
	const stops = simplified.map((pt, index) => {
		if (index === 0) return "0";
		if (index === simplified.length - 1) return "1";
		const value = formatNumber(pt.y, 4);
		const percent = formatNumber(pt.x * 100, 1);
		return `${value} ${percent}%`;
	});

	return `linear(${stops.join(", ")})`;
}

export function parseSpringArgs(rawArgs: string): SpringParams | null {
	const trimmed = rawArgs.trim();
	if (!trimmed) return { ...DEFAULT_SPRING };

	const parts = trimmed
		.split(/[\s,]+/)
		.map((part) => part.trim())
		.filter(Boolean);

	if (parts.length < 2 || parts.length > 4) return null;

	const nums = parts.map(Number);
	if (nums.some((n) => !Number.isFinite(n))) return null;

	let mass = DEFAULT_SPRING.mass;
	let stiffness = DEFAULT_SPRING.stiffness;
	let damping = DEFAULT_SPRING.damping;
	let velocity = DEFAULT_SPRING.velocity;

	if (nums.length === 2) {
		stiffness = nums[0] ?? stiffness;
		damping = nums[1] ?? damping;
	} else {
		mass = nums[0] ?? mass;
		stiffness = nums[1] ?? stiffness;
		damping = nums[2] ?? damping;
		velocity = nums[3] ?? 0;
	}

	if (mass <= 0 || stiffness <= 0 || damping < 0) return null;

	return { mass, stiffness, damping, velocity };
}

/**
 * Replaces `spring(...)` CSS functions outside comments with precomputed `linear(...)` curves.
 */
export function transformCssSpring(css: string): string {
	if (!css.includes("spring(")) return css;

	return css.replace(
		/(\/\*[\s\S]*?\*\/)|spring\(([^()]*)\)/g,
		(match, comment: string | undefined, args: string | undefined) => {
			if (comment !== undefined) return match;
			const parsed = parseSpringArgs(args ?? "");
			if (!parsed) return match;
			return springToLinear(parsed);
		},
	);
}

/**
 * Vite plugin that compiles CSS `spring(...)` easing functions into `linear(...)` at build/serve time.
 */
export function cssSpringPlugin(): Plugin {
	return {
		name: "pt-css-spring",
		transform(code, id) {
			if (!isCssTransformTarget(id)) return null;
			if (!code.includes("spring(")) return null;
			const transformed = transformCssSpring(code);
			if (transformed === code) return null;
			return { code: transformed, map: null };
		},
	};
}
