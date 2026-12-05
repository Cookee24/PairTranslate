import { Dynamic } from "@solidjs/web";
import type { RootContent } from "mdast";
import remarkMath from "remark-math";
import remarkParse from "remark-parse";
import { createMemo, For, Match, Switch } from "solid-js";
import { unified } from "unified";
import { fixMarkdown } from "~/utils/markdown";
import { createMdElements, type MdElementMap } from "./Native";

const markdownParser = unified().use(remarkParse).use(remarkMath);
const nativeElements = createMdElements(false);
const styledElements = createMdElements(true);

const MdChildren = (props: {
	nodes: RootContent[];
	elements: MdElementMap;
}) => (
	<For each={props.nodes} keyed={false}>
		{(node) => <RenderMdNode node={node()} elements={props.elements} />}
	</For>
);

const RenderMdNode = (props: { node: RootContent; elements: MdElementMap }) => {
	return (
		<Switch>
			<Match when={props.node.type === "text" ? props.node : undefined}>
				{(n) => <>{n().value}</>}
			</Match>
			<Match when={props.node.type === "paragraph" ? props.node : undefined}>
				{(n) => (
					<props.elements.p>
						<MdChildren nodes={n().children} elements={props.elements} />
					</props.elements.p>
				)}
			</Match>
			<Match when={props.node.type === "heading" ? props.node : undefined}>
				{(n) => (
					<Dynamic component={props.elements[`h${n().depth}`]}>
						<MdChildren nodes={n().children} elements={props.elements} />
					</Dynamic>
				)}
			</Match>
			<Match when={props.node.type === "emphasis" ? props.node : undefined}>
				{(n) => (
					<props.elements.em>
						<MdChildren nodes={n().children} elements={props.elements} />
					</props.elements.em>
				)}
			</Match>
			<Match when={props.node.type === "strong" ? props.node : undefined}>
				{(n) => (
					<props.elements.strong>
						<MdChildren nodes={n().children} elements={props.elements} />
					</props.elements.strong>
				)}
			</Match>
			<Match when={props.node.type === "delete" ? props.node : undefined}>
				{(n) => (
					<props.elements.del>
						<MdChildren nodes={n().children} elements={props.elements} />
					</props.elements.del>
				)}
			</Match>
			<Match when={props.node.type === "inlineCode" ? props.node : undefined}>
				{(n) => <props.elements.code>{n().value}</props.elements.code>}
			</Match>
			<Match when={props.node.type === "code" ? props.node : undefined}>
				{(n) => (
					<props.elements.pre>
						<props.elements.code>{n().value}</props.elements.code>
					</props.elements.pre>
				)}
			</Match>
			<Match when={props.node.type === "blockquote" ? props.node : undefined}>
				{(n) => (
					<props.elements.blockquote>
						<MdChildren nodes={n().children} elements={props.elements} />
					</props.elements.blockquote>
				)}
			</Match>
			<Match when={props.node.type === "list" ? props.node : undefined}>
				{(n) => (
					<Dynamic
						component={n().ordered ? props.elements.ol : props.elements.ul}
					>
						<MdChildren nodes={n().children} elements={props.elements} />
					</Dynamic>
				)}
			</Match>
			<Match when={props.node.type === "listItem" ? props.node : undefined}>
				{(n) => (
					<props.elements.li>
						<MdChildren nodes={n().children} elements={props.elements} />
					</props.elements.li>
				)}
			</Match>
			<Match when={props.node.type === "thematicBreak"}>
				<props.elements.hr />
			</Match>
			<Match when={props.node.type === "break"}>
				<props.elements.br />
			</Match>
			<Match when={props.node.type === "link" ? props.node : undefined}>
				{(n) => (
					<props.elements.a href={n().url} title={n().title ?? undefined}>
						<MdChildren nodes={n().children} elements={props.elements} />
					</props.elements.a>
				)}
			</Match>
			<Match when={props.node.type === "image" ? props.node : undefined}>
				{(n) => (
					<props.elements.img
						src={n().url}
						alt={n().alt ?? ""}
						title={n().title ?? undefined}
					/>
				)}
			</Match>
			<Match when={props.node.type === "table" ? props.node : undefined}>
				{(n) => (
					<props.elements.table>
						<tbody>
							<MdChildren nodes={n().children} elements={props.elements} />
						</tbody>
					</props.elements.table>
				)}
			</Match>
			<Match when={props.node.type === "tableRow" ? props.node : undefined}>
				{(n) => (
					<props.elements.tr>
						<MdChildren nodes={n().children} elements={props.elements} />
					</props.elements.tr>
				)}
			</Match>
			<Match when={props.node.type === "tableCell" ? props.node : undefined}>
				{(n) => (
					<props.elements.td>
						<MdChildren nodes={n().children} elements={props.elements} />
					</props.elements.td>
				)}
			</Match>
			<Match when={props.node.type === "math" ? props.node : undefined}>
				{(n) => <props.elements.math value={n().value} />}
			</Match>
			<Match when={props.node.type === "inlineMath" ? props.node : undefined}>
				{(n) => <props.elements.inlineMath value={n().value} />}
			</Match>
		</Switch>
	);
};

export interface MdProps {
	text: string;
	class?: string;
}

const useParsedMarkdown = (text: () => string) =>
	createMemo(() => {
		const raw = fixMarkdown(text());
		return raw ? markdownParser.parse(raw).children : [];
	});

export const Md = (props: MdProps) => {
	const ast = useParsedMarkdown(() => props.text);
	return <MdChildren nodes={ast()} elements={nativeElements} />;
};

export const MdStyled = (props: MdProps) => {
	const ast = useParsedMarkdown(() => props.text);
	return (
		<div class={["pt-prose", props.class]}>
			<MdChildren nodes={ast()} elements={styledElements} />
		</div>
	);
};
