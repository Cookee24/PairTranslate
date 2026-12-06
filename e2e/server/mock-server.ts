import {
	createServer,
	type IncomingMessage,
	type Server,
	type ServerResponse,
} from "node:http";
import type { AddressInfo } from "node:net";

export interface RecordedRequest {
	method: string;
	path: string;
	query: Record<string, string>;
	headers: Record<string, string | string[] | undefined>;
	body: unknown;
}

export interface MockServerController {
	url: string;
	localhostUrl: string;
	port: number;
	requests: RecordedRequest[];
	setDelayMs: (ms: number) => void;
	setRevision: (rev: number) => void;
	setNextStatusError: (status: number | null, message?: string) => void;
	reset: () => void;
	close: () => Promise<void>;
}

const ARTICLE_HTML = `<!doctype html>
<html lang="en">
	<head>
		<meta charset="utf-8" />
		<title>PairTranslate Article Fixture</title>
		<style>
			body {
				font-family: system-ui, sans-serif;
				max-width: 720px;
				margin: 40px auto;
				line-height: 1.6;
			}
			.notranslate {
				color: #666;
			}
		</style>
	</head>
	<body>
		<header>Site Header Text</header>
		<nav><a href="#top">Navigation Link</a></nav>
		<main>
			<h1 id="title">Understanding Modern Web Extensions</h1>
			<p id="p1">Web extensions enhance browser workflows with side-by-side translation.</p>
			<p id="p2">Background service workers coordinate network requests and persistent storage.</p>
			<pre class="lang-ts"><code>const ignoredCode = "do not translate";</code></pre>
			<p id="p-excluded" class="notranslate">This paragraph should never be translated.</p>
			<button id="add-paragraph" type="button">Add Dynamic Paragraph</button>
			<div id="dynamic-container"></div>
		</main>
		<footer>Footer Copyright Notice</footer>
		<script>
			document.getElementById("add-paragraph").addEventListener("click", () => {
				const p = document.createElement("p");
				p.id = "dynamic-p";
				p.textContent = "Dynamically inserted content appears after user interaction.";
				document.getElementById("dynamic-container").appendChild(p);
			});
		</script>
	</body>
</html>`;

const LONG_HTML = `<!doctype html>
<html lang="en">
	<head>
		<meta charset="utf-8" />
		<title>PairTranslate Long Page Fixture</title>
		<style>
			body {
				font-family: system-ui, sans-serif;
				max-width: 720px;
				margin: 24px auto;
				line-height: 1.6;
			}
			.spacer {
				height: 2800px;
			}
		</style>
	</head>
	<body>
		<main>
			<p id="above-p">Above the fold paragraph ready for immediate translation.</p>
			<div class="spacer"></div>
			<p id="below-p">Below the fold paragraph revealed after scrolling.</p>
		</main>
	</body>
</html>`;

const SELECTION_HTML = `<!doctype html>
<html lang="en">
	<head>
		<meta charset="utf-8" />
		<title>PairTranslate Selection Fixture</title>
		<style>
			body {
				font-family: system-ui, sans-serif;
				max-width: 720px;
				margin: 48px auto;
				font-size: 18px;
				line-height: 1.8;
			}
			p {
				margin: 0 0 40px 0;
			}
		</style>
	</head>
	<body>
		<main>
			<p id="sel-p1">The <span id="target-word">ephemeral</span> algorithm converges rapidly across distributed systems.</p>
			<p id="sel-p2">Consistent hashing distributes cache keys evenly among nodes.</p>
			<p id="sel-p3">Third paragraph outside drag selection bounds.</p>
		</main>
	</body>
</html>`;

const INPUT_HTML = `<!doctype html>
<html lang="en">
	<head>
		<meta charset="utf-8" />
		<title>PairTranslate Input Fixture</title>
		<style>
			body {
				font-family: system-ui, sans-serif;
				max-width: 720px;
				margin: 48px auto;
			}
			input, textarea {
				display: block;
				width: 360px;
				margin-bottom: 24px;
				padding: 8px;
				font-size: 16px;
			}
		</style>
	</head>
	<body>
		<main>
			<input id="text-input" type="text" value="Hello world" />
			<textarea id="textarea-input" rows="4">Bonjour le monde</textarea>
		</main>
		<script>
			window.__inputEvents = { input: 0, change: 0 };
			const textarea = document.getElementById("textarea-input");
			textarea.addEventListener("input", () => {
				window.__inputEvents.input += 1;
			});
			textarea.addEventListener("change", () => {
				window.__inputEvents.change += 1;
			});
		</script>
	</body>
</html>`;

const PAGES: Record<string, string> = {
	"/pages/article.html": ARTICLE_HTML,
	"/pages/long.html": LONG_HTML,
	"/pages/selection.html": SELECTION_HTML,
	"/pages/input.html": INPUT_HTML,
};

const readBody = async (req: IncomingMessage): Promise<string> => {
	const chunks: Buffer[] = [];
	for await (const chunk of req) {
		chunks.push(typeof chunk === "string" ? Buffer.from(chunk) : chunk);
	}
	return Buffer.concat(chunks).toString("utf8");
};

const parseJsonSafe = (raw: string): unknown => {
	if (!raw) return undefined;
	try {
		return JSON.parse(raw);
	} catch {
		return raw;
	}
};

const sleep = (ms: number) =>
	new Promise<void>((resolve) => {
		setTimeout(resolve, ms);
	});

const extractTargetLanguage = (systemText: string): string => {
	const quotedMatch = systemText.match(/into "([^"]+)"/);
	if (quotedMatch?.[1]) return quotedMatch[1];
	const inMatch = systemText.match(/in "([^"]+)"/);
	if (inMatch?.[1]) return inMatch[1];
	const bareMatch = systemText.match(/into ([^\s.,;"<]+)/);
	return bareMatch?.[1] ?? "target";
};

const splitBatchInputSections = (
	userText: string,
): Array<{ index: number; text: string }> => {
	const delimiter = /^==== (\d+)/gm;
	const entries: Array<{ index: number; from: number; end?: number }> = [];
	for (const match of userText.matchAll(delimiter)) {
		const rawIndex = match[1];
		if (!rawIndex) continue;
		const prev = entries.at(-1);
		if (prev) {
			prev.end = match.index;
		}
		entries.push({
			index: Number.parseInt(rawIndex, 10),
			from: match.index + match[0].length,
		});
	}
	return entries.map((entry) => ({
		index: entry.index,
		text: userText.slice(entry.from, entry.end).trim(),
	}));
};

const buildOpenAIContent = (
	messages: Array<{ role: string; content: string }>,
	revision: number,
): { content: string; reasoning?: string } => {
	const systemText = messages
		.filter((m) => m.role === "system")
		.map((m) => m.content)
		.join("\n");
	const userText =
		messages.filter((m) => m.role === "user").at(-1)?.content ?? "";
	const dst = extractTargetLanguage(systemText);
	const revTag = revision > 1 ? `#${revision}` : "";

	if (/^==== \d+/m.test(userText)) {
		const items = splitBatchInputSections(userText);
		const output = items
			.map((item) => `==== ${item.index}\n\n[LLM${revTag}:${dst}] ${item.text}`)
			.join("\n\n");
		return { content: output };
	}

	const targetMatch = userText.match(/<target>([\s\S]*?)<\/target>/);
	const target = (targetMatch?.[1] ?? userText).trim();

	if (systemText.includes("context_explanation")) {
		const payload = {
			context_explanation: `Context explanation${revTag} for **${target}** in ${dst}.`,
			text_explanation: `Detailed text explanation${revTag} for **${target}**.`,
			examples: [
				{
					text: `The **${target}** service operates reliably.`,
					translation: `[Example${revTag}:${dst}] ${target}`,
				},
			],
		};
		return {
			content: JSON.stringify(payload),
			reasoning: `Analyzing "${target}" for explanation${revTag}.`,
		};
	}

	return {
		content: `[LLM${revTag}:${dst}] ${target}`,
	};
};

const sendJson = (res: ServerResponse, status: number, body: unknown) => {
	res.writeHead(status, {
		"Content-Type": "application/json; charset=utf-8",
		"Access-Control-Allow-Origin": "*",
	});
	res.end(JSON.stringify(body));
};

export async function createMockServer(): Promise<MockServerController> {
	const requests: RecordedRequest[] = [];
	let delayMs = 0;
	let revision = 1;
	let nextError: { status: number; message: string } | null = null;

	const handleRequest = async (req: IncomingMessage, res: ServerResponse) => {
		if (req.method === "OPTIONS") {
			res.writeHead(204, {
				"Access-Control-Allow-Origin": "*",
				"Access-Control-Allow-Headers": "*",
				"Access-Control-Allow-Methods": "*",
			});
			res.end();
			return;
		}

		const requestUrl = new URL(req.url || "/", "http://127.0.0.1");
		const path = requestUrl.pathname;

		if (req.method === "GET" && path in PAGES) {
			res.writeHead(200, { "Content-Type": "text/html; charset=utf-8" });
			res.end(PAGES[path]);
			return;
		}

		const rawBody = await readBody(req);
		const parsedBody = parseJsonSafe(rawBody);
		const query: Record<string, string> = {};
		requestUrl.searchParams.forEach((value, key) => {
			query[key] = value;
		});

		requests.push({
			method: req.method || "GET",
			path,
			query,
			headers: req.headers,
			body: parsedBody,
		});

		if (delayMs > 0) {
			await sleep(delayMs);
		}

		if (nextError) {
			const err = nextError;
			nextError = null;
			sendJson(res, err.status, {
				error: { message: err.message, type: "mock_error" },
			});
			return;
		}

		if (req.method === "GET" && path === "/v1/models") {
			sendJson(res, 200, {
				object: "list",
				data: [
					{
						id: "mock-gpt-4o",
						object: "model",
						created: 1700000000,
						owned_by: "mock",
					},
				],
			});
			return;
		}

		if (req.method === "POST" && path === "/v1/chat/completions") {
			const payload = (parsedBody || {}) as {
				model?: string;
				stream?: boolean;
				messages?: Array<{ role: string; content: string }>;
			};
			const { content, reasoning } = buildOpenAIContent(
				payload.messages || [],
				revision,
			);
			const model = payload.model || "mock-gpt-4o";

			if (payload.stream) {
				res.writeHead(200, {
					"Content-Type": "text/event-stream; charset=utf-8",
					"Cache-Control": "no-cache",
					Connection: "keep-alive",
					"Access-Control-Allow-Origin": "*",
				});

				const writeChunk = (chunk: unknown) => {
					res.write(`data: ${JSON.stringify(chunk)}\n\n`);
				};

				if (reasoning) {
					writeChunk({
						id: "chatcmpl-mock",
						object: "chat.completion.chunk",
						created: 1700000000,
						model,
						choices: [
							{
								index: 0,
								delta: { reasoning_content: reasoning },
								finish_reason: null,
							},
						],
					});
					await sleep(10);
				}

				const midpoint = Math.max(1, Math.floor(content.length / 2));
				const parts =
					content.length > 1
						? [content.slice(0, midpoint), content.slice(midpoint)]
						: [content];
				for (const part of parts) {
					writeChunk({
						id: "chatcmpl-mock",
						object: "chat.completion.chunk",
						created: 1700000000,
						model,
						choices: [
							{
								index: 0,
								delta: { content: part },
								finish_reason: null,
							},
						],
					});
					await sleep(10);
				}

				writeChunk({
					id: "chatcmpl-mock",
					object: "chat.completion.chunk",
					created: 1700000000,
					model,
					choices: [{ index: 0, delta: {}, finish_reason: "stop" }],
				});
				writeChunk({
					id: "chatcmpl-mock",
					object: "chat.completion.chunk",
					created: 1700000000,
					model,
					choices: [],
					usage: {
						prompt_tokens: 10,
						completion_tokens: 20,
						total_tokens: 30,
					},
				});
				res.write("data: [DONE]\n\n");
				res.end();
				return;
			}

			sendJson(res, 200, {
				id: "chatcmpl-mock",
				object: "chat.completion",
				created: 1700000000,
				model,
				choices: [
					{
						index: 0,
						message: {
							role: "assistant",
							content,
							...(reasoning ? { reasoning_content: reasoning } : {}),
						},
						finish_reason: "stop",
					},
				],
				usage: {
					prompt_tokens: 10,
					completion_tokens: 20,
					total_tokens: 30,
				},
			});
			return;
		}

		if (req.method === "POST" && path === "/microsoft/translate") {
			const to = query.to || "en";
			const items = Array.isArray(parsedBody)
				? (parsedBody as Array<string | { Text?: string }>)
				: [];
			const revTag = revision > 1 ? `#${revision}` : "";
			sendJson(
				res,
				200,
				items.map((item) => {
					const text = typeof item === "string" ? item : (item?.Text ?? "");
					return {
						translations: [
							{
								text: `[MS${revTag}:${to}] ${text}`,
								to,
							},
						],
					};
				}),
			);
			return;
		}

		if (req.method === "POST" && path === "/google/translate") {
			const payload = (parsedBody || {}) as {
				q?: string[] | string;
				target?: string;
			};
			const texts = Array.isArray(payload.q)
				? payload.q
				: payload.q
					? [payload.q]
					: [];
			const target = payload.target || "en";
			const revTag = revision > 1 ? `#${revision}` : "";
			sendJson(res, 200, {
				data: {
					translations: texts.map((text) => ({
						translatedText: `[Google${revTag}:${target}] ${text}`,
					})),
				},
			});
			return;
		}

		if (req.method === "POST" && path === "/deepl/translate") {
			const payload = (parsedBody || {}) as {
				text?: string[];
				target_lang?: string;
			};
			const texts = Array.isArray(payload.text) ? payload.text : [];
			const target = payload.target_lang || "EN";
			const revTag = revision > 1 ? `#${revision}` : "";
			sendJson(res, 200, {
				translations: texts.map((text) => ({
					text: `[DeepL${revTag}:${target}] ${text}`,
				})),
			});
			return;
		}

		res.writeHead(404, { "Content-Type": "text/plain; charset=utf-8" });
		res.end("Not found");
	};

	const server: Server = createServer((req, res) => {
		void handleRequest(req, res);
	});

	await new Promise<void>((resolve, reject) => {
		server.once("error", reject);
		server.listen(0, () => {
			server.off("error", reject);
			resolve();
		});
	});

	const address = server.address() as AddressInfo;
	const port = address.port;

	return {
		url: `http://127.0.0.1:${port}`,
		localhostUrl: `http://localhost:${port}`,
		port,
		requests,
		setDelayMs: (ms: number) => {
			delayMs = ms;
		},
		setRevision: (rev: number) => {
			revision = rev;
		},
		setNextStatusError: (status: number | null, message = "Mock error") => {
			nextError = status === null ? null : { status, message };
		},
		reset: () => {
			requests.length = 0;
			delayMs = 0;
			revision = 1;
			nextError = null;
		},
		close: () =>
			new Promise<void>((resolve, reject) => {
				server.close((err) => (err ? reject(err) : resolve()));
			}),
	};
}
