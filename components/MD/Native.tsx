import type { JSX } from "@solidjs/web";
import katex from "katex";
import { createEffect, omit } from "solid-js";

export type MdTag =
	| "h1"
	| "h2"
	| "h3"
	| "h4"
	| "h5"
	| "h6"
	| "a"
	| "blockquote"
	| "br"
	| "code"
	| "del"
	| "em"
	| "hr"
	| "img"
	| "li"
	| "ol"
	| "p"
	| "pre"
	| "strong"
	| "table"
	| "td"
	| "tr"
	| "ul"
	| "span";

const STYLED_CLASS_MAP: Partial<Record<MdTag, string>> = {
	h1: "pt-prose__h1",
	h2: "pt-prose__h2",
	h3: "pt-prose__h3",
	h4: "pt-prose__h4",
	h5: "pt-prose__h5",
	h6: "pt-prose__h6",
	a: "pt-prose__a",
	blockquote: "pt-prose__blockquote",
	code: "pt-prose__code",
	del: "pt-prose__del",
	hr: "pt-prose__hr",
	img: "pt-prose__img",
	li: "pt-prose__li",
	ol: "pt-prose__ol",
	p: "pt-prose__p",
	pre: "pt-prose__pre",
	table: "pt-prose__table",
	td: "pt-prose__td",
	tr: "pt-prose__tr",
	ul: "pt-prose__ul",
};

const MathNode = (props: { value: string; displayMode: boolean }) => {
	let containerEl: HTMLElement | undefined;

	createEffect(
		() => [props.value, props.displayMode] as const,
		([latex, displayMode]) => {
			if (!containerEl) return;
			try {
				katex.render(latex, containerEl, {
					displayMode,
					throwOnError: false,
				});
			} catch {
				containerEl.textContent = latex;
			}
		},
	);

	return (
		<span
			ref={(el) => (containerEl = el)}
			class={
				props.displayMode ? "pt-prose__math-block" : "pt-prose__math-inline"
			}
		/>
	);
};

function createElementWrapper<T extends keyof JSX.IntrinsicElements & MdTag>(
	tag: T,
	styled: boolean,
) {
	const styledClass = styled ? STYLED_CLASS_MAP[tag] : undefined;

	return (props: JSX.IntrinsicElements[T]) => {
		const rest = omit(props as Record<string, unknown>, "class");
		// Dynamically build native tag cleanly via JSX intrinsic switch helper
		const className = () => {
			const incoming = (props as { class?: string }).class;
			if (styledClass && incoming) return `${styledClass} ${incoming}`;
			return styledClass || incoming;
		};

		switch (tag) {
			case "h1":
				return <h1 {...rest} class={className()} />;
			case "h2":
				return <h2 {...rest} class={className()} />;
			case "h3":
				return <h3 {...rest} class={className()} />;
			case "h4":
				return <h4 {...rest} class={className()} />;
			case "h5":
				return <h5 {...rest} class={className()} />;
			case "h6":
				return <h6 {...rest} class={className()} />;
			case "a":
				return (
					<a
						{...rest}
						class={className()}
						target="_blank"
						rel="noopener noreferrer"
					/>
				);
			case "blockquote":
				return <blockquote {...rest} class={className()} />;
			case "br":
				return <br {...rest} class={className()} />;
			case "code":
				return <code {...rest} class={className()} />;
			case "del":
				return <del {...rest} class={className()} />;
			case "em":
				return <em {...rest} class={className()} />;
			case "hr":
				return <hr {...rest} class={className()} />;
			case "img":
				return (
					<img
						{...rest}
						alt={(props as { alt?: string }).alt ?? ""}
						class={className()}
					/>
				);
			case "li":
				return <li {...rest} class={className()} />;
			case "ol":
				return <ol {...rest} class={className()} />;
			case "p":
				return <p {...rest} class={className()} />;
			case "pre":
				return <pre {...rest} class={className()} />;
			case "strong":
				return <strong {...rest} class={className()} />;
			case "table":
				return <table {...rest} class={className()} />;
			case "td":
				return <td {...rest} class={className()} />;
			case "tr":
				return <tr {...rest} class={className()} />;
			case "ul":
				return <ul {...rest} class={className()} />;
			default:
				return <span {...rest} class={className()} />;
		}
	};
}

export const createMdElements = (styled = false) => ({
	h1: createElementWrapper("h1", styled),
	h2: createElementWrapper("h2", styled),
	h3: createElementWrapper("h3", styled),
	h4: createElementWrapper("h4", styled),
	h5: createElementWrapper("h5", styled),
	h6: createElementWrapper("h6", styled),
	a: createElementWrapper("a", styled),
	blockquote: createElementWrapper("blockquote", styled),
	br: createElementWrapper("br", styled),
	code: createElementWrapper("code", styled),
	del: createElementWrapper("del", styled),
	em: createElementWrapper("em", styled),
	hr: createElementWrapper("hr", styled),
	img: createElementWrapper("img", styled),
	li: createElementWrapper("li", styled),
	ol: createElementWrapper("ol", styled),
	p: createElementWrapper("p", styled),
	pre: createElementWrapper("pre", styled),
	strong: createElementWrapper("strong", styled),
	table: createElementWrapper("table", styled),
	td: createElementWrapper("td", styled),
	tr: createElementWrapper("tr", styled),
	ul: createElementWrapper("ul", styled),
	span: createElementWrapper("span", styled),
	math: (props: { value: string }) => (
		<MathNode value={props.value} displayMode={true} />
	),
	inlineMath: (props: { value: string }) => (
		<MathNode value={props.value} displayMode={false} />
	),
});

export type MdElementMap = ReturnType<typeof createMdElements>;
export default createMdElements;
