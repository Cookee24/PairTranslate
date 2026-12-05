import { describe, expect, test } from "bun:test";
import {
	evaluateSpring,
	isCssTransformTarget,
	parseSpringArgs,
	springToLinear,
	transformCssSpring,
} from "./css-spring";

describe("scripts/css-spring", () => {
	test("evaluates spring boundary and overshoot behavior", () => {
		const params = { mass: 1, stiffness: 300, damping: 20, velocity: 0 };
		expect(evaluateSpring(0, params)).toBeCloseTo(0, 6);

		let peak = 0;
		for (let t = 0; t <= 1; t += 0.01) {
			peak = Math.max(peak, evaluateSpring(t, params));
		}
		expect(peak).toBeGreaterThan(1.05);
		expect(evaluateSpring(2, params)).toBeCloseTo(1, 3);
	});

	test("default spring settles without overshoot", () => {
		const params = parseSpringArgs("");
		expect(params).toEqual({
			mass: 1,
			stiffness: 300,
			damping: 35,
			velocity: 0,
		});
		if (!params) return;

		let prev = 0;
		for (let t = 0; t <= 2; t += 0.01) {
			const val = evaluateSpring(t, params);
			expect(val).toBeGreaterThanOrEqual(prev - 1e-9);
			expect(val).toBeLessThanOrEqual(1);
			prev = val;
		}
		expect(evaluateSpring(2, params)).toBeCloseTo(1, 3);
	});

	test("parses spring arguments cleanly", () => {
		expect(parseSpringArgs("")).toEqual({
			mass: 1,
			stiffness: 300,
			damping: 35,
			velocity: 0,
		});
		expect(parseSpringArgs("260, 18")).toEqual({
			mass: 1,
			stiffness: 260,
			damping: 18,
			velocity: 0,
		});
		expect(parseSpringArgs("1, 300, 20, 2")).toEqual({
			mass: 1,
			stiffness: 300,
			damping: 20,
			velocity: 2,
		});
		expect(parseSpringArgs("0, 300, 20")).toBeNull();
		expect(parseSpringArgs("abc")).toBeNull();
	});

	test("compiles spring() to valid CSS linear() and skips comments", () => {
		const input = `
/* spring(1, 300, 20) should remain untouched in comments */
:root {
	--pt-ease-spring: spring(1, 300, 20);
}
.box {
	transition: transform 320ms spring(260 22);
}
`;
		const output = transformCssSpring(input);
		expect(output).toContain(
			"/* spring(1, 300, 20) should remain untouched in comments */",
		);
		expect(output).toContain("--pt-ease-spring: linear(0,");
		expect(output).toContain("transition: transform 320ms linear(0,");
		expect(output).not.toMatch(/:\s*spring\(/);

		const linear = springToLinear({
			mass: 1,
			stiffness: 300,
			damping: 20,
			velocity: 0,
		});
		expect(linear.startsWith("linear(0,")).toBe(true);
		expect(linear.endsWith(", 1)")).toBe(true);
	});

	test("filters CSS target ids accurately", () => {
		expect(isCssTransformTarget("/app/styles/page.css")).toBe(true);
		expect(isCssTransformTarget("/app/styles/shadow.css?inline")).toBe(true);
		expect(isCssTransformTarget("/app/styles/shadow.css?raw")).toBe(false);
		expect(isCssTransformTarget("/app/main.ts")).toBe(false);
	});
});
